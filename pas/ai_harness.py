"""PAS AI 助手后端引擎：基于 DeepSeek（OpenAI 兼容接口）与 Agent Harness 执行底座。

核心能力：
1. DeepSeek 流式/非流式推理客户端：支持 deepseek-chat / deepseek-reasoner（含 reasoning_content 思考链）、
   OpenAI 兼容自定义 Base URL、API Key 持久化脱敏存储及环境变量回退。
2. MCP 42 工具零拷贝桥接：直接复用 PasStreamableHttpHandler 工具注册表与安全风险分级元数据，
   按当前页面路径与用户意图动态装配工具集与实时上下文。
3. Agent Harness 安全闭环：
   - 只读工具（read_only）自动调用并流式回传轨迹；
   - 计算工具（compute）按安全策略自动或审批执行；
   - 高危写配置（high_risk_write）与高危控机（high_risk_control）强制暂停并生成待审批动作卡片，
     操作员在前端显式确认后再执行，并将结果回喂 DeepSeek 完成总结。
4. 离线本地 Harness 兜底：当未配置 API Key 时，仍可执行多类真实数据巡检与诊断工作流，确保开箱可用。
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from .mcp_server import _classify_tool_risk

DEFAULT_DEEPSEEK_BASE_URL = "https://api.deepseek.com"
DEFAULT_DEEPSEEK_MODEL = "deepseek-chat"
AVAILABLE_MODELS = (
    {"id": "deepseek-chat", "label": "DeepSeek-V3 (deepseek-chat)", "supports_tools": True},
    {"id": "deepseek-reasoner", "label": "DeepSeek-R1 (deepseek-reasoner)", "supports_tools": True},
)

CONFIG_KEY = "ai.assistant.config"
SESSIONS_CONFIG_KEY = "ai.assistant.sessions"
COMMANDS_CONFIG_KEY = "ai.assistant.commands"
MAX_STORED_SESSIONS = 20
MAX_STORED_COMMANDS = 120
MAX_SESSION_MESSAGES = 48
MAX_TOOL_OUTPUT_CHARS = 5800
MAX_CONCURRENT_RUNS = 100
DEFAULT_CLIENT_ID = "default"


def _normalize_client_id(client_id: str | None) -> str:
    raw = re.sub(r"[^A-Za-z0-9_-]", "", str(client_id or "").strip())
    return raw[:48] if raw else DEFAULT_CLIENT_ID

# 按页面路径划分的核心上下文与优先工具路由
PAGE_ROUTE_PROFILES: dict[str, dict[str, Any]] = {
    "se": {
        "label": "状态估计 SE",
        "prefixes": ("pas_se_", "pas_pipeline_", "pas_system_"),
        "default_tools": ["pas_se_overview", "pas_se_bad_data", "pas_se_measurements", "pas_pipeline_status"],
    },
    "lf": {
        "label": "潮流分析 LF",
        "prefixes": ("pas_lf_", "pas_pipeline_", "pas_system_"),
        "default_tools": ["pas_lf_home", "pas_lf_results", "pas_lf_overrides", "pas_pipeline_status"],
    },
    "ca": {
        "label": "静态安全 CA",
        "prefixes": ("pas_ca_", "pas_dispatch_", "pas_weather_", "pas_pipeline_", "pas_system_"),
        "default_tools": ["pas_ca_home", "pas_ca_risks", "pas_ca_contingencies", "pas_dispatch_overview"],
    },
    "ew": {
        "label": "态势预警 EW 与氢能热电耦合",
        "prefixes": ("pas_ew_", "pas_weather_", "pas_dispatch_", "pas_templates_", "pas_pipeline_"),
        "default_tools": ["pas_ew_home", "pas_ew_coupling", "pas_ew_risks", "pas_weather_get", "pas_dispatch_overview"],
    },
    "dispatch": {
        "label": "AGC / 能量调度控制联动",
        "prefixes": ("pas_dispatch_", "pas_ew_", "pas_ca_", "pas_pipeline_"),
        "default_tools": ["pas_dispatch_overview", "pas_dispatch_generate_drafts", "pas_ew_coupling", "pas_ca_risks"],
    },
    "templates": {
        "label": "多历史典型日模板库与离线演练",
        "prefixes": ("pas_templates_", "pas_ew_", "pas_weather_", "pas_pipeline_"),
        "default_tools": ["pas_templates_list", "pas_ew_home", "pas_ew_coupling", "pas_weather_get"],
    },
    "overview": {
        "label": "全站综合态势",
        "prefixes": ("pas_pipeline_", "pas_system_", "pas_ew_", "pas_ca_", "pas_dispatch_", "pas_weather_", "pas_templates_"),
        "default_tools": ["pas_pipeline_status", "pas_ew_coupling", "pas_ca_risks", "pas_dispatch_overview", "pas_system_health"],
    },
}

# 关键词意图路由，确保即使用户在其他页面提问也能自动加载对应工具
INTENT_KEYWORDS: list[tuple[tuple[str, ...], tuple[str, ...]]] = [
    (("状态估计", "量测", "残差", "坏数据", "伪量测", "se", "bad data", "measurement"), ("pas_se_",)),
    (("潮流", "节点电压", "支路负载", "方式", "覆写", "lf", "load flow"), ("pas_lf_",)),
    (("静态安全", "n-1", "预想故障", "断面越限", "ca", "contingency"), ("pas_ca_",)),
    (("预警", "氢", "储氢", "热电", "chp", "维生", "采暖", "光伏", "风机", "ew", "autonomy", "hydrogen"), ("pas_ew_", "pas_weather_")),
    (("调度", "agc", "控机", "指令", "工单", "审批", "闭锁", "柴发", "削减", "dispatch", "order"), ("pas_dispatch_",)),
    (("典型日", "模板", "演练", "暴风雪", "极夜", "极昼", "极寒", "回放", "template", "replay"), ("pas_templates_",)),
    (("气象", "温度", "风速", "辐照", "weather"), ("pas_weather_",)),
    (("健康", "数据库", "周期", "调度器", "历史", "设备画像", "对比", "diff", "health", "device"), ("pas_system_", "pas_pipeline_")),
]


def _utc_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _mask_secret(secret: str) -> str:
    val = str(secret or "").strip()
    if not val:
        return ""
    if len(val) <= 8:
        return "*" * len(val)
    return f"{val[:4]}••••{val[-4:]}"


def _normalize_base_url(base_url: str | None) -> str:
    url = str(base_url or DEFAULT_DEEPSEEK_BASE_URL).strip().rstrip("/")
    if not url:
        return DEFAULT_DEEPSEEK_BASE_URL
    return url


def _completions_url(base_url: str) -> str:
    clean = _normalize_base_url(base_url)
    if clean.endswith("/chat/completions"):
        return clean
    if clean.endswith("/v1"):
        return f"{clean}/chat/completions"
    return f"{clean}/v1/chat/completions"


def _compact_json_text(obj: Any, max_chars: int = MAX_TOOL_OUTPUT_CHARS) -> str:
    """将工具返回序列化为紧凑 JSON 并执行智能裁剪，防止超长数组撑爆上下文。"""
    try:
        text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), default=str)
    except Exception:
        text = str(obj)
    if len(text) <= max_chars:
        return text
    # 尝试缩减嵌套 list 长度以保留结构完整性
    if isinstance(obj, dict):
        slim: dict[str, Any] = {}
        for k, v in obj.items():
            if isinstance(v, list) and len(v) > 12:
                slim[k] = v[:12] + [{"_truncated": f"共 {len(v)} 项，已截断展示前 12 项"}]
            elif isinstance(v, dict):
                inner: dict[str, Any] = {}
                for ik, iv in v.items():
                    if isinstance(iv, list) and len(iv) > 12:
                        inner[ik] = iv[:12] + [{"_truncated": f"共 {len(iv)} 项，已截断展示前 12 项"}]
                    else:
                        inner[ik] = iv
                slim[k] = inner
            else:
                slim[k] = v
        try:
            text2 = json.dumps(slim, ensure_ascii=False, separators=(",", ":"), default=str)
            if len(text2) <= max_chars:
                return text2
            text = text2
        except Exception:
            pass
    return text[: max_chars - 48] + f"... [已裁剪，原始长度 {len(text)} 字符]"


def _infer_page_domain(page_path: str) -> str:
    p = str(page_path or "").lower()
    if "/se-" in p or p.endswith("/measurements.html"):
        return "se"
    if "/lf-" in p or "/analysis/lf" in p:
        return "lf"
    if "/ca-" in p or "/analysis/ca" in p or p.endswith("/limits.html"):
        return "ca"
    if "/dispatch" in p:
        return "dispatch"
    if "/templates" in p:
        return "templates"
    if "/ew-" in p:
        return "ew"
    return "overview"


def _human_action_summary(tool_name: str, arguments: dict[str, Any], risk_badge: str) -> str:
    """生成面向值班员的简洁高危动作摘要。"""
    args = arguments or {}
    if tool_name == "pas_dispatch_transition_order":
        return f"[{risk_badge}] 控制指令 #{args.get('order_id')} 执行「{args.get('action')}」（操作员：{args.get('actor') or 'AI 协同'}）"
    if tool_name == "pas_dispatch_batch_transition":
        ids = args.get("order_ids") or []
        return f"[{risk_badge}] 批量对 {len(ids)} 条控制指令执行「{args.get('action')}」"
    if tool_name == "pas_dispatch_update_config":
        return f"[{risk_badge}] 修改 AGC 联动配置（模式：{args.get('control_mode') or '保持'}）"
    if tool_name == "pas_templates_replay":
        return f"[{risk_badge}] 加锁载入典型日模板 #{args.get('template_id')} 开展离线演练"
    if tool_name == "pas_templates_restore_live":
        return f"[{risk_badge}] 解除典型日演练锁并恢复实时在线预测"
    if tool_name == "pas_weather_set":
        return f"[{risk_badge}] 切换南极气象预设/参数（{args.get('preset_id') or '自定义气象'}）"
    if tool_name == "pas_api_request":
        return f"[{risk_badge}] 通用接口调用 {args.get('method', 'POST')} {args.get('path', '')}"
    return f"[{risk_badge}] 调用工具 {tool_name}"


@dataclass
class PendingApproval:
    approval_id: str
    session_id: str
    tool_call_id: str
    tool_name: str
    arguments: dict[str, Any]
    risk_level: str
    risk_badge: str
    module: str
    summary: str
    created_at: str
    client_id: str = DEFAULT_CLIENT_ID
    run_id: str = ""
    page_context: dict[str, Any] = field(default_factory=dict)
    llm_messages: list[dict[str, Any]] = field(default_factory=list)
    tool_trace: list[dict[str, Any]] = field(default_factory=list)
    status: str = "pending"  # pending / approved / rejected
    decided_at: str | None = None
    result: dict[str, Any] | None = None

    def to_public_dict(self) -> dict[str, Any]:
        return {
            "approval_id": self.approval_id,
            "session_id": self.session_id,
            "client_id": self.client_id,
            "run_id": self.run_id,
            "tool_name": self.tool_name,
            "module": self.module,
            "risk_level": self.risk_level,
            "risk_badge": self.risk_badge,
            "summary": self.summary,
            "arguments": self.arguments,
            "status": self.status,
            "created_at": self.created_at,
            "decided_at": self.decided_at,
        }


@dataclass
class ActiveRun:
    """运行中指令的线程安全控制句柄：支持多用户隔离、中途插入（Steer）与安全中止（Cancel）。"""

    run_id: str
    session_id: str
    prompt: str
    client_id: str = DEFAULT_CLIENT_ID
    started_at: float = field(default_factory=time.monotonic)
    cancel_event: threading.Event = field(default_factory=threading.Event)
    steer_lock: threading.Lock = field(default_factory=threading.Lock)
    pending_steers: list[str] = field(default_factory=list)
    applied_steers: list[dict[str, Any]] = field(default_factory=list)

    def push_steer(self, text: str) -> dict[str, Any]:
        clean = str(text or "").strip()
        entry = {"text": clean, "status": "injected", "ts": int(time.time() * 1000)}
        with self.steer_lock:
            self.pending_steers.append(clean)
            self.applied_steers.append(entry)
        return entry

    def pop_pending_steers(self) -> list[str]:
        with self.steer_lock:
            if not self.pending_steers:
                return []
            items = list(self.pending_steers)
            self.pending_steers.clear()
            return items

    def mark_steers_done(self) -> list[dict[str, Any]]:
        with self.steer_lock:
            for item in self.applied_steers:
                item["status"] = "done"
            return [dict(x) for x in self.applied_steers]

    def snapshot_steers(self) -> list[dict[str, Any]]:
        with self.steer_lock:
            return [dict(x) for x in self.applied_steers]


class DeepSeekClient:
    """零额外依赖的 DeepSeek / OpenAI 兼容 HTTP 流式客户端。"""

    def __init__(
        self,
        *,
        api_key: str,
        base_url: str = DEFAULT_DEEPSEEK_BASE_URL,
        model: str = DEFAULT_DEEPSEEK_MODEL,
        timeout: float = 90.0,
    ) -> None:
        self.api_key = str(api_key or "").strip()
        self.base_url = _normalize_base_url(base_url)
        self.model = str(model or DEFAULT_DEEPSEEK_MODEL).strip()
        self.timeout = float(timeout)

    def stream_completion(
        self,
        *,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]] | None = None,
        temperature: float = 0.2,
    ) -> Iterator[dict[str, Any]]:
        """调用 DeepSeek SSE 流式接口，逐事件 yield reasoning / delta / tool_calls / finish。"""
        url = _completions_url(self.base_url)
        body: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "stream": True,
        }
        # deepseek-reasoner 不建议强制 temperature，chat 模型使用低温度提升工程确定性
        if "reasoner" not in self.model.lower():
            body["temperature"] = temperature
        if tools:
            body["tools"] = tools
            body["tool_choice"] = "auto"

        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=raw,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Accept": "text/event-stream",
                "Authorization": f"Bearer {self.api_key}",
                "User-Agent": "PAS-AI-Harness/2.1",
            },
        )
        content_parts: list[str] = []
        reasoning_parts: list[str] = []
        tool_calls_acc: dict[int, dict[str, Any]] = {}
        usage: dict[str, Any] = {}
        finish_reason = ""

        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                for raw_line in resp:
                    line = raw_line.decode("utf-8", errors="replace").strip()
                    if not line or line.startswith(":"):
                        continue
                    if not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if data_str == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data_str)
                    except json.JSONDecodeError:
                        continue
                    if isinstance(chunk.get("usage"), dict):
                        usage = chunk["usage"]
                    choices = chunk.get("choices") or []
                    if not choices:
                        continue
                    choice = choices[0] or {}
                    if choice.get("finish_reason"):
                        finish_reason = str(choice["finish_reason"])
                    delta = choice.get("delta") or {}
                    r_text = delta.get("reasoning_content")
                    if r_text:
                        reasoning_parts.append(str(r_text))
                        yield {"type": "reasoning", "text": str(r_text)}
                    c_text = delta.get("content")
                    if c_text:
                        content_parts.append(str(c_text))
                        yield {"type": "delta", "text": str(c_text)}
                    for tc in delta.get("tool_calls") or []:
                        idx = int(tc.get("index", 0))
                        entry = tool_calls_acc.setdefault(
                            idx,
                            {
                                "id": "",
                                "type": "function",
                                "function": {"name": "", "arguments": ""},
                            },
                        )
                        if tc.get("id"):
                            entry["id"] = str(tc["id"])
                        fn = tc.get("function") or {}
                        if fn.get("name"):
                            entry["function"]["name"] += str(fn["name"])
                        if fn.get("arguments"):
                            entry["function"]["arguments"] += str(fn["arguments"])
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode("utf-8", errors="replace")[:500]
            except Exception:
                pass
            raise RuntimeError(f"DeepSeek API HTTP {exc.code}: {detail or exc.reason}") from exc
        except urllib.error.URLError as exc:
            raise RuntimeError(f"DeepSeek 网络连接失败: {exc.reason}") from exc

        ordered_tcs = [tool_calls_acc[i] for i in sorted(tool_calls_acc.keys())]
        for tc in ordered_tcs:
            if not tc["id"]:
                tc["id"] = f"call_{uuid.uuid4().hex[:12]}"
        yield {
            "type": "message_end",
            "content": "".join(content_parts),
            "reasoning_content": "".join(reasoning_parts),
            "tool_calls": ordered_tcs,
            "finish_reason": finish_reason,
            "usage": usage,
        }

    def test_connection(self) -> dict[str, Any]:
        """发送极简短对话验证 API Key、Base URL 与模型是否连通。"""
        t0 = time.monotonic()
        url = _completions_url(self.base_url)
        body = {
            "model": self.model,
            "messages": [{"role": "user", "content": "请回复 OK"}],
            "max_tokens": 16,
            "stream": False,
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
                "User-Agent": "PAS-AI-Harness/2.1",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode("utf-8", errors="replace")[:320]
            except Exception:
                pass
            return {
                "ok": False,
                "error": f"HTTP {exc.code}: {detail or exc.reason}",
                "latency_ms": round((time.monotonic() - t0) * 1000, 1),
            }
        except Exception as exc:
            return {
                "ok": False,
                "error": str(exc),
                "latency_ms": round((time.monotonic() - t0) * 1000, 1),
            }
        reply = ""
        try:
            reply = str((data.get("choices") or [{}])[0].get("message", {}).get("content") or "").strip()
        except Exception:
            pass
        return {
            "ok": True,
            "model": data.get("model") or self.model,
            "reply": reply or "OK",
            "latency_ms": round((time.monotonic() - t0) * 1000, 1),
        }


class PasAiHarness:
    """PAS 在线分析平台 DeepSeek + Agent Harness 智能体运行时。"""

    def __init__(self, web_app: Any, *, llm_client_factory: Any = None) -> None:
        self.web_app = web_app
        self._llm_client_factory = llm_client_factory
        self._lock = threading.RLock()
        self._client_locks: dict[str, threading.RLock] = {}
        self._sessions_by_client: dict[str, dict[str, dict[str, Any]]] = {}
        self._commands_by_client: dict[str, dict[str, dict[str, Any]]] = {}
        self._loaded_clients: set[str] = set()
        self._active_runs: dict[str, ActiveRun] = {}
        self._approvals: dict[str, PendingApproval] = {}
        self._run_sem = threading.BoundedSemaphore(MAX_CONCURRENT_RUNS)
        self._tools_meta_cache: list[dict[str, Any]] | None = None
        self._tools_meta_by_name: dict[str, dict[str, Any]] = {}
        self._ensure_client_loaded(DEFAULT_CLIENT_ID)

    def _get_client_lock(self, client_id: str | None) -> tuple[str, threading.RLock]:
        cid = _normalize_client_id(client_id)
        with self._lock:
            lk = self._client_locks.get(cid)
            if lk is None:
                lk = threading.RLock()
                self._client_locks[cid] = lk
            return cid, lk

    @staticmethod
    def _sessions_key(cid: str) -> str:
        return SESSIONS_CONFIG_KEY if cid == DEFAULT_CLIENT_ID else f"{SESSIONS_CONFIG_KEY}.{cid}"

    @staticmethod
    def _commands_key(cid: str) -> str:
        return COMMANDS_CONFIG_KEY if cid == DEFAULT_CLIENT_ID else f"{COMMANDS_CONFIG_KEY}.{cid}"

    def _ensure_client_loaded(self, client_id: str | None) -> tuple[str, dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
        cid, lk = self._get_client_lock(client_id)
        with lk:
            if cid not in self._loaded_clients:
                sessions_map: dict[str, dict[str, Any]] = {}
                raw_s = self._repo_get_config(self._sessions_key(cid), None)
                if isinstance(raw_s, list):
                    for item in raw_s[:MAX_STORED_SESSIONS]:
                        if isinstance(item, dict) and item.get("session_id"):
                            s_copy = dict(item)
                            s_copy["client_id"] = cid
                            sessions_map[str(s_copy["session_id"])] = s_copy

                commands_map: dict[str, dict[str, Any]] = {}
                raw_c = self._repo_get_config(self._commands_key(cid), None)
                dirty_c = False
                if isinstance(raw_c, list):
                    for item in raw_c[:MAX_STORED_COMMANDS]:
                        if isinstance(item, dict) and item.get("run_id"):
                            rec = dict(item)
                            rec["client_id"] = cid
                            if rec.get("status") == "working":
                                rec["status"] = "cancelled"
                                dirty_c = True
                            commands_map[str(rec["run_id"])] = rec

                self._sessions_by_client[cid] = sessions_map
                self._commands_by_client[cid] = commands_map
                self._loaded_clients.add(cid)
                if dirty_c:
                    self._persist_commands_locked(cid)
            return cid, self._sessions_by_client[cid], self._commands_by_client[cid]

    # =========================================================================
    # 一、配置持久化与脱敏读取
    # =========================================================================

    def _repo_get_config(self, key: str, default: Any = None) -> Any:
        repo = getattr(self.web_app, "repository", None)
        fn = getattr(repo, "get_config", None)
        if callable(fn):
            try:
                return fn(key, default)
            except Exception:
                return default
        return default

    def _repo_set_config(self, key: str, value: Any) -> None:
        repo = getattr(self.web_app, "repository", None)
        fn = getattr(repo, "set_config", None)
        if callable(fn):
            try:
                fn(key, value)
            except Exception:
                pass

    def _raw_config(self) -> dict[str, Any]:
        saved = self._repo_get_config(CONFIG_KEY, None)
        saved_dict = dict(saved) if isinstance(saved, dict) else {}
        env_key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
        env_url = os.environ.get("DEEPSEEK_BASE_URL", "").strip()
        env_model = os.environ.get("DEEPSEEK_MODEL", "").strip()

        api_key = str(saved_dict.get("api_key") or env_key or "").strip()
        key_source = "saved" if saved_dict.get("api_key") else ("env" if env_key else "none")
        base_url = _normalize_base_url(saved_dict.get("base_url") or env_url or DEFAULT_DEEPSEEK_BASE_URL)
        model = str(saved_dict.get("model") or env_model or DEFAULT_DEEPSEEK_MODEL).strip() or DEFAULT_DEEPSEEK_MODEL
        approval_policy = str(saved_dict.get("approval_policy") or "high_risk_only").strip()
        if approval_policy not in {"high_risk_only", "all_mutations"}:
            approval_policy = "high_risk_only"
        try:
            max_steps = max(2, min(16, int(saved_dict.get("max_steps", 8))))
        except (TypeError, ValueError):
            max_steps = 8
        tool_scope = str(saved_dict.get("tool_scope") or "smart").strip()
        if tool_scope not in {"smart", "all"}:
            tool_scope = "smart"
        return {
            "api_key": api_key,
            "key_source": key_source,
            "base_url": base_url,
            "model": model,
            "approval_policy": approval_policy,
            "max_steps": max_steps,
            "tool_scope": tool_scope,
        }

    def get_public_status(self, client_id: str | None = None) -> dict[str, Any]:
        cid, sessions_map, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        cfg = self._raw_config()
        tools = self._list_all_tools_meta()
        risk_counts = {"read_only": 0, "compute": 0, "high_risk_write": 0, "high_risk_control": 0}
        for t in tools:
            rl = t["risk_level"]
            risk_counts[rl] = risk_counts.get(rl, 0) + 1
        with clk:
            sessions_brief = self._sessions_brief_locked(cid)
            commands_count = len(commands_map)
        with self._lock:
            pending_approvals = [
                a.to_public_dict()
                for a in self._approvals.values()
                if a.status == "pending" and a.client_id == cid
            ]
            active_run_ids = [r.run_id for r in self._active_runs.values() if r.client_id == cid]
            total_active_runs = len(self._active_runs)
        return {
            "client_id": cid,
            "configured": bool(cfg["api_key"]),
            "mode": "deepseek" if cfg["api_key"] else "local_harness",
            "key_source": cfg["key_source"],
            "api_key_masked": _mask_secret(cfg["api_key"]),
            "base_url": cfg["base_url"],
            "model": cfg["model"],
            "available_models": list(AVAILABLE_MODELS),
            "approval_policy": cfg["approval_policy"],
            "max_steps": cfg["max_steps"],
            "tool_scope": cfg["tool_scope"],
            "tools_count": len(tools),
            "risk_counts": risk_counts,
            "pending_approvals": pending_approvals,
            "sessions": sessions_brief,
            "commands_count": commands_count,
            "active_run_ids": active_run_ids,
            "total_active_runs": total_active_runs,
            "max_concurrent_runs": MAX_CONCURRENT_RUNS,
        }

    def save_config(self, payload: dict[str, Any], client_id: str | None = None) -> dict[str, Any]:
        cur = self._repo_get_config(CONFIG_KEY, None)
        stored = dict(cur) if isinstance(cur, dict) else {}
        if "api_key" in payload:
            raw_key = str(payload.get("api_key") or "").strip()
            # 仅当用户提交非脱敏新密钥或明确传 clear_api_key 时更新
            if payload.get("clear_api_key"):
                stored.pop("api_key", None)
            elif raw_key and "••••" not in raw_key:
                stored["api_key"] = raw_key
        if payload.get("clear_api_key"):
            stored.pop("api_key", None)
        if "base_url" in payload:
            stored["base_url"] = _normalize_base_url(payload.get("base_url"))
        if "model" in payload:
            m = str(payload.get("model") or "").strip()
            if m:
                stored["model"] = m
        if "approval_policy" in payload:
            ap = str(payload.get("approval_policy") or "").strip()
            if ap in {"high_risk_only", "all_mutations"}:
                stored["approval_policy"] = ap
        if "max_steps" in payload:
            try:
                stored["max_steps"] = max(2, min(16, int(payload["max_steps"])))
            except (TypeError, ValueError):
                pass
        if "tool_scope" in payload:
            ts = str(payload.get("tool_scope") or "").strip()
            if ts in {"smart", "all"}:
                stored["tool_scope"] = ts
        self._repo_set_config(CONFIG_KEY, stored)
        return self.get_public_status(client_id=client_id)

    def test_connection(self, override: dict[str, Any] | None = None) -> dict[str, Any]:
        cfg = self._raw_config()
        ov = override or {}
        raw_key = str(ov.get("api_key") or "").strip()
        api_key = raw_key if (raw_key and "••••" not in raw_key) else cfg["api_key"]
        if not api_key:
            return {"ok": False, "error": "未配置 DeepSeek API Key，请先填入密钥或设置环境变量 DEEPSEEK_API_KEY"}
        base_url = _normalize_base_url(ov.get("base_url") or cfg["base_url"])
        model = str(ov.get("model") or cfg["model"]).strip() or DEFAULT_DEEPSEEK_MODEL
        client = self._make_llm_client(api_key=api_key, base_url=base_url, model=model)
        return client.test_connection()

    def _make_llm_client(self, *, api_key: str, base_url: str, model: str) -> Any:
        if callable(self._llm_client_factory):
            return self._llm_client_factory(api_key=api_key, base_url=base_url, model=model)
        return DeepSeekClient(api_key=api_key, base_url=base_url, model=model)

    # =========================================================================
    # 二、多用户隔离会话存储与恢复（按 client_id 分区）
    # =========================================================================

    def _persist_sessions_locked(self, client_id: str) -> None:
        cid = _normalize_client_id(client_id)
        sessions_map = self._sessions_by_client.get(cid) or {}
        ordered = sorted(
            sessions_map.values(),
            key=lambda s: str(s.get("updated_at") or ""),
            reverse=True,
        )[:MAX_STORED_SESSIONS]
        trimmed = []
        for s in ordered:
            copy_s = dict(s)
            msgs = list(s.get("messages") or [])[-MAX_SESSION_MESSAGES:]
            copy_s["messages"] = msgs
            trimmed.append(copy_s)
        self._repo_set_config(self._sessions_key(cid), trimmed)

    def _sessions_brief_locked(self, client_id: str) -> list[dict[str, Any]]:
        cid = _normalize_client_id(client_id)
        sessions_map = self._sessions_by_client.get(cid) or {}
        ordered = sorted(
            sessions_map.values(),
            key=lambda s: str(s.get("updated_at") or ""),
            reverse=True,
        )[:MAX_STORED_SESSIONS]
        return [
            {
                "session_id": s["session_id"],
                "title": s.get("title") or "新对话",
                "updated_at": s.get("updated_at"),
                "message_count": len(s.get("messages") or []),
            }
            for s in ordered
        ]

    def list_sessions(self, client_id: str | None = None) -> list[dict[str, Any]]:
        cid, _s, _c = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        with clk:
            return self._sessions_brief_locked(cid)

    def get_session(self, session_id: str, client_id: str | None = None) -> dict[str, Any] | None:
        cid, sessions_map, _c = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        with clk:
            s = sessions_map.get(str(session_id))
            if not s:
                return None
            out = dict(s)
        with self._lock:
            out["pending_approvals"] = [
                a.to_public_dict()
                for a in self._approvals.values()
                if a.session_id == session_id and a.client_id == cid and a.status == "pending"
            ]
        return out

    def delete_session(self, session_id: str, client_id: str | None = None) -> bool:
        cid, sessions_map, _c = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        with clk:
            existed = sessions_map.pop(str(session_id), None) is not None
            if existed:
                self._persist_sessions_locked(cid)
        with self._lock:
            for aid in [k for k, v in self._approvals.items() if v.session_id == session_id and v.client_id == cid]:
                self._approvals.pop(aid, None)
        return existed

    def _ensure_session(self, session_id: str | None, first_message: str = "", client_id: str | None = None) -> dict[str, Any]:
        cid, sessions_map, _c = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        with clk:
            sid = str(session_id or "").strip()
            if sid and sid in sessions_map:
                return sessions_map[sid]
            new_sid = sid or f"s_{uuid.uuid4().hex[:12]}"
            now = _utc_iso()
            title = (first_message.strip()[:28] + ("…" if len(first_message.strip()) > 28 else "")) or "新对话"
            sess = {
                "session_id": new_sid,
                "client_id": cid,
                "title": title,
                "created_at": now,
                "updated_at": now,
                "messages": [],
            }
            sessions_map[new_sid] = sess
            self._persist_sessions_locked(cid)
            return sess

    # =========================================================================
    # 二（续）、多用户隔离指令历史、运行中插入（Steer）与中止（Cancel）
    # =========================================================================

    def _persist_commands_locked(self, client_id: str) -> None:
        cid = _normalize_client_id(client_id)
        commands_map = self._commands_by_client.get(cid) or {}
        ordered = sorted(
            commands_map.values(),
            key=lambda c: float(c.get("created_ts") or 0),
            reverse=True,
        )[:MAX_STORED_COMMANDS]
        keep_ids = {str(c["run_id"]) for c in ordered}
        for stale in [k for k in list(commands_map.keys()) if k not in keep_ids]:
            commands_map.pop(stale, None)
        self._repo_set_config(self._commands_key(cid), ordered)

    @staticmethod
    def _has_embedded_html(text: str) -> bool:
        s = str(text or "")
        return bool("```" in s and re.search(r"(?:<!doctype\s+html|<html[\s>])", s, re.I) and "</html>" in s.lower())

    def _create_command_record(
        self,
        *,
        client_id: str,
        run_id: str,
        session_id: str,
        prompt: str,
        mode: str,
        model: str,
        page_path: str,
    ) -> dict[str, Any]:
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        now_ts = time.time()
        rec: dict[str, Any] = {
            "run_id": run_id,
            "client_id": cid,
            "session_id": session_id,
            "prompt": prompt,
            "steers": [],
            "status": "working",
            "mode": mode,
            "model": model,
            "page_path": page_path,
            "logs": [],
            "tool_trace": [],
            "reasoning": "",
            "reply": "",
            "reply_preview": "",
            "has_html": False,
            "created_at": _utc_iso(),
            "created_ts": now_ts,
            "finished_at": None,
            "elapsed_ms": None,
        }
        with clk:
            commands_map[run_id] = rec
            self._persist_commands_locked(cid)
        return rec

    def _update_command_record(
        self,
        run_id: str,
        *,
        client_id: str | None = None,
        status: str | None = None,
        reply: str | None = None,
        reasoning: str | None = None,
        tool_trace: list[dict[str, Any]] | None = None,
        logs: list[dict[str, Any]] | None = None,
        steers: list[dict[str, Any]] | None = None,
        elapsed_ms: float | None = None,
        persist: bool = True,
    ) -> dict[str, Any] | None:
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        with clk:
            rec = commands_map.get(run_id)
            if rec is None:
                return None
            if status is not None:
                rec["status"] = status
                if status in {"done", "error", "cancelled"}:
                    rec["finished_at"] = _utc_iso()
            if reply is not None:
                rec["reply"] = reply
                plain = re.sub(r"```[\s\S]*?```", " ", reply)
                plain = re.sub(r"[#>*_`~|\-]+", " ", plain)
                rec["reply_preview"] = re.sub(r"\s+", " ", plain).strip()[:220]
                rec["has_html"] = self._has_embedded_html(reply)
            if reasoning is not None:
                rec["reasoning"] = reasoning
            if tool_trace is not None:
                rec["tool_trace"] = list(tool_trace)
            if logs is not None:
                rec["logs"] = list(logs)
            if steers is not None:
                rec["steers"] = list(steers)
            if elapsed_ms is not None:
                rec["elapsed_ms"] = round(float(elapsed_ms), 1)
            if persist:
                self._persist_commands_locked(cid)
            return dict(rec)

    def list_commands(
        self,
        *,
        client_id: str | None = None,
        keyword: str = "",
        status: str = "all",
        limit: int = 120,
    ) -> list[dict[str, Any]]:
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        kw = str(keyword or "").strip().lower()
        st_filter = str(status or "all").strip().lower()
        lim = max(1, min(MAX_STORED_COMMANDS, int(limit or MAX_STORED_COMMANDS)))
        with clk:
            ordered = sorted(
                commands_map.values(),
                key=lambda c: float(c.get("created_ts") or 0),
                reverse=True,
            )
            out: list[dict[str, Any]] = []
            for rec in ordered:
                if st_filter != "all" and str(rec.get("status") or "").lower() != st_filter:
                    continue
                if kw:
                    steer_txt = " ".join(str(s.get("text") or "") for s in (rec.get("steers") or []))
                    hay = f"{rec.get('prompt', '')} {steer_txt} {rec.get('reply_preview', '')} {rec.get('reply', '')}".lower()
                    if kw not in hay:
                        continue
                out.append(dict(rec))
                if len(out) >= lim:
                    break
            return out

    def get_command(self, run_id: str, client_id: str | None = None) -> dict[str, Any] | None:
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        with clk:
            rec = commands_map.get(str(run_id))
            return dict(rec) if rec is not None else None

    def delete_commands(self, run_ids: list[str], client_id: str | None = None) -> dict[str, Any]:
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        deleted: list[str] = []
        skipped_working: list[str] = []
        with clk:
            for raw_id in run_ids or []:
                rid = str(raw_id or "").strip()
                if not rid or rid not in commands_map:
                    continue
                with self._lock:
                    is_active = rid in self._active_runs
                if is_active or commands_map[rid].get("status") == "working":
                    skipped_working.append(rid)
                    continue
                commands_map.pop(rid, None)
                deleted.append(rid)
            if deleted:
                self._persist_commands_locked(cid)
        return {"client_id": cid, "deleted": deleted, "deleted_count": len(deleted), "skipped_working": skipped_working}

    def clear_commands(self, client_id: str | None = None) -> dict[str, Any]:
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        deleted: list[str] = []
        kept_working: list[str] = []
        with clk:
            for rid in list(commands_map.keys()):
                with self._lock:
                    is_active = rid in self._active_runs
                if is_active or commands_map[rid].get("status") == "working":
                    kept_working.append(rid)
                    continue
                commands_map.pop(rid, None)
                deleted.append(rid)
            if deleted:
                self._persist_commands_locked(cid)
        return {"client_id": cid, "deleted_count": len(deleted), "kept_working": kept_working}

    def steer_run(self, run_id: str, text: str, client_id: str | None = None) -> dict[str, Any]:
        """向当前用户正在执行中的指令实时插入补充/修正指令（严格按 client_id 隔离）。"""
        clean = str(text or "").strip()
        if not clean:
            return {"ok": False, "error": "插入指令内容不能为空"}
        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        rid = str(run_id or "").strip()
        with self._lock:
            active = self._active_runs.get(rid)
            if active is not None and active.client_id != cid:
                return {"ok": False, "error": "无权操作其他用户的运行任务"}
            if active is None and not rid:
                own_runs = [r for r in self._active_runs.values() if r.client_id == cid]
                if own_runs:
                    active = own_runs[-1]
                    rid = active.run_id
            if active is None:
                return {"ok": True, "injected": False, "run_id": rid, "reason": "run_not_active"}
            entry = active.push_steer(clean)
            steers_snap = active.snapshot_steers()
        _, clk = self._get_client_lock(cid)
        with clk:
            if rid in commands_map:
                commands_map[rid]["steers"] = steers_snap
                self._persist_commands_locked(cid)
        return {
            "ok": True,
            "injected": True,
            "client_id": cid,
            "run_id": rid,
            "steer": entry,
            "steers_count": len(steers_snap),
        }

    def cancel_run(self, run_id: str | None = None, client_id: str | None = None) -> dict[str, Any]:
        """安全中止当前用户的指定（或全部）运行中指令，绝不影响其他在线用户。"""
        cid = _normalize_client_id(client_id)
        cancelled: list[str] = []
        with self._lock:
            if run_id:
                active = self._active_runs.get(str(run_id).strip())
                if active is not None and active.client_id == cid:
                    active.cancel_event.set()
                    cancelled.append(active.run_id)
            else:
                for active in self._active_runs.values():
                    if active.client_id == cid:
                        active.cancel_event.set()
                        cancelled.append(active.run_id)
        return {"ok": True, "client_id": cid, "cancelled_run_ids": cancelled}

    # =========================================================================
    # 三、MCP 工具注册表桥接与执行
    # =========================================================================

    def _mcp_server(self) -> Any:
        return self.web_app.mcp_handler().mcp

    def _list_all_tools_meta(self) -> list[dict[str, Any]]:
        cached = self._tools_meta_cache
        if cached is not None:
            return cached
        with self._lock:
            if self._tools_meta_cache is not None:
                return self._tools_meta_cache
            mcp = self._mcp_server()
            items = []
            by_name: dict[str, dict[str, Any]] = {}
            for t in mcp._tool_manager.list_tools():
                meta = _classify_tool_risk(t.name, t.annotations)
                row = {
                    "name": t.name,
                    "description": (t.description or "").strip(),
                    "parameters": t.parameters or {"type": "object", "properties": {}},
                    **meta,
                }
                items.append(row)
                by_name[t.name] = row
            self._tools_meta_cache = items
            self._tools_meta_by_name = by_name
            return items

    def _select_tools_for_turn(
        self,
        *,
        user_message: str,
        page_path: str,
        tool_scope: str,
    ) -> list[dict[str, Any]]:
        all_tools = self._list_all_tools_meta()
        if tool_scope == "all":
            selected = all_tools
        else:
            domain = _infer_page_domain(page_path)
            profile = PAGE_ROUTE_PROFILES.get(domain, PAGE_ROUTE_PROFILES["overview"])
            allowed_prefixes: set[str] = set(profile["prefixes"])
            allowed_prefixes.add("pas_pipeline_")
            allowed_prefixes.add("pas_system_")
            low = user_message.lower()
            for keywords, prefixes in INTENT_KEYWORDS:
                if any(k in low for k in keywords):
                    allowed_prefixes.update(prefixes)
            selected = [
                t
                for t in all_tools
                if any(t["name"].startswith(p) for p in allowed_prefixes)
            ]
            # 兜底保证至少有核心查询工具
            if not selected:
                selected = all_tools
        openai_tools = []
        for t in selected:
            first_line = t["description"].splitlines()[0] if t["description"] else t["name"]
            openai_tools.append(
                {
                    "type": "function",
                    "function": {
                        "name": t["name"],
                        "description": first_line[:240],
                        "parameters": t["parameters"],
                    },
                }
            )
        return openai_tools

    def _get_tool_meta(self, tool_name: str) -> dict[str, Any] | None:
        if self._tools_meta_cache is None:
            self._list_all_tools_meta()
        return self._tools_meta_by_name.get(tool_name)

    def _requires_approval(self, risk_level: str, approval_policy: str) -> bool:
        if risk_level in {"high_risk_write", "high_risk_control"}:
            return True
        if approval_policy == "all_mutations" and risk_level == "compute":
            return True
        return False

    def _execute_mcp_tool(self, tool_name: str, arguments: dict[str, Any]) -> tuple[dict[str, Any], float]:
        """进程内直接调用 MCP 工具，返回 (结构化结果, 耗时毫秒)。

        高并发优化：对同步 MCP 工具直接校验参数并同步调用，避免在 Windows 下 50+ 并发线程
        反复创建/销毁 ProactorEventLoop 消耗 socketpair 句柄。
        """
        t0 = time.monotonic()
        mcp = self._mcp_server()
        args = dict(arguments or {})
        tool_obj = None
        try:
            tool_obj = mcp._tool_manager.get_tool(tool_name)
        except Exception:
            tool_obj = None

        if tool_obj is not None and not getattr(tool_obj, "is_async", True) and callable(getattr(tool_obj, "fn", None)):
            try:
                fn_meta = getattr(tool_obj, "fn_metadata", None)
                arg_model = getattr(fn_meta, "arg_model", None) if fn_meta is not None else None
                if arg_model is not None:
                    validated = arg_model.model_validate(args)
                    call_kwargs = {
                        k: getattr(validated, k)
                        for k in getattr(arg_model, "model_fields", {}).keys()
                    }
                    result = tool_obj.fn(**call_kwargs)
                else:
                    result = tool_obj.fn(**args)
                elapsed_ms = round((time.monotonic() - t0) * 1000, 1)
                if isinstance(result, dict):
                    return result, elapsed_ms
                if isinstance(result, str):
                    try:
                        parsed = json.loads(result)
                        if isinstance(parsed, dict):
                            return parsed, elapsed_ms
                    except Exception:
                        pass
                    return {"ok": True, "text": result}, elapsed_ms
                return {"ok": True, "data": result}, elapsed_ms
            except Exception as exc:
                return {"ok": False, "error": str(exc)}, round((time.monotonic() - t0) * 1000, 1)

        loop = asyncio.new_event_loop()
        try:
            raw = loop.run_until_complete(mcp.call_tool(tool_name, args))
        except Exception as exc:
            return {"ok": False, "error": str(exc)}, round((time.monotonic() - t0) * 1000, 1)
        finally:
            loop.close()
        elapsed_ms = round((time.monotonic() - t0) * 1000, 1)
        structured = getattr(raw, "structured_content", None)
        if isinstance(structured, dict):
            return structured, elapsed_ms
        blocks = getattr(raw, "content", None) or []
        text = "".join(getattr(b, "text", "") for b in blocks)
        try:
            parsed = json.loads(text)
            if isinstance(parsed, dict):
                return parsed, elapsed_ms
        except Exception:
            pass
        return {"ok": True, "text": text}, elapsed_ms

    # =========================================================================
    # 四、系统提示词与页面实时上下文构造
    # =========================================================================

    def _build_system_prompt(self, page_context: dict[str, Any]) -> str:
        page_path = str(page_context.get("page_path") or "/pas-screen.html")
        page_title = str(page_context.get("page_title") or "")
        lang = str(page_context.get("lang") or "zh-CN")
        domain = _infer_page_domain(page_path)
        profile = PAGE_ROUTE_PROFILES.get(domain, PAGE_ROUTE_PROFILES["overview"])
        lang_instruction = {
            "zh-CN": "请使用专业、精炼的简体中文回答。",
            "en-US": "Please reply in clear, concise technical English.",
            "ru-RU": "Отвечайте кратко и профессионально на русском языке.",
        }.get(lang, "请使用专业、精炼的简体中文回答。")

        return (
            "你是南极秦岭站 PAS（Power Application Software）在线分析平台的内置工程智能助手，运行在 Agent Harness 上，可直接调用进程内 PAS MCP 工具。\n"
            f"{lang_instruction}\n\n"
            f"当前操作员所在页面：`{page_path}`（{page_title or profile['label']}，所属域：{profile['label']}）。\n"
            "工作原则：\n"
            "1. **数据零编造**：涉及运行状态、电压/负载、残差、24h 氢能与热电联供（CHP）维生时长、风险数量、控制指令或四库健康时，必须先调用对应只读工具获取真实数据，严禁凭空猜测数值。\n"
            "2. **结论先行、结构高密度**：优先输出「运行结论 → 关键指标表/清单 → 处置建议」，避免冗长说教。引用关键设备时用反引号包裹准确设备名（如 `电化学储能-1`），方便前端自动点击打开 360° 设备画像；需要跳转核查时可附带站内相对路径（如 `/ew-green.html`、`/dispatch.html`、`/ca-risks.html`、`/templates.html`）。\n"
            "3. **安全门禁敬畏**：调用 `[高危·写配置]` 或 `[高危·控机]` 类工具前，先解释原因与影响；Harness 会自动拦截等待值班员确认，若值班员拒绝则尊重决定并给出安全的只读或草案替代方案。\n"
            "4. **高效工具调用**：优先调用紧凑摘要接口（如 `include_trends=False`、`include_points=False`、`deep_check=False`），一次可并行触发多个只读工具减少等待。"
        )

    def _build_llm_messages(self, session: dict[str, Any], page_context: dict[str, Any]) -> list[dict[str, Any]]:
        msgs: list[dict[str, Any]] = [{"role": "system", "content": self._build_system_prompt(page_context)}]
        history = list(session.get("messages") or [])[-16:]
        for m in history:
            role = m.get("role")
            if role in {"user", "assistant"} and m.get("content"):
                msgs.append({"role": role, "content": str(m["content"])})
        return msgs

    # =========================================================================
    # 五、离线本地 Harness 兜底模式（无 API Key 依然可实用化交互）
    # =========================================================================

    def _run_local_harness_stream(
        self,
        *,
        session: dict[str, Any],
        user_message: str,
        page_context: dict[str, Any],
        active_run: ActiveRun | None = None,
    ) -> Iterator[tuple[str, dict[str, Any]]]:
        """当未配置 DeepSeek API Key 时，使用本地规则编排执行真实 MCP 工具并生成结构化报告。"""
        run_id = active_run.run_id if active_run else f"run_{uuid.uuid4().hex[:10]}"
        cid = active_run.client_id if active_run else _normalize_client_id(session.get("client_id"))
        _, clk = self._get_client_lock(cid)
        t_start = active_run.started_at if active_run else time.monotonic()
        low = user_message.lower()
        domain = _infer_page_domain(str(page_context.get("page_path") or ""))
        tool_trace: list[dict[str, Any]] = []
        progress_logs: list[dict[str, Any]] = []

        def emit_prog(pct: int, text: str, stage: str = "step") -> tuple[str, dict[str, Any]]:
            item = {"run_id": run_id, "percent": pct, "text": text, "stage": stage, "ts": int(time.time() * 1000)}
            progress_logs.append(item)
            return ("progress", item)

        def run_step(tname: str, args: dict[str, Any], pct: int = 45) -> dict[str, Any]:
            meta = self._get_tool_meta(tname) or {"module": "core", "risk_level": "read_only", "risk_badge": "只读"}
            step_id = f"tc_{uuid.uuid4().hex[:8]}"
            nonlocal events_buf
            events_buf.append(emit_prog(pct, f"调用 {tname}", "tool"))
            events_buf.append(
                (
                    "tool_start",
                    {
                        "id": step_id,
                        "run_id": run_id,
                        "name": tname,
                        "module": meta["module"],
                        "risk_level": meta["risk_level"],
                        "risk_badge": meta["risk_badge"],
                        "arguments": args,
                    },
                )
            )
            res, ms = self._execute_mcp_tool(tname, args)
            ok = bool(res.get("ok", True))
            trace_item = {
                "id": step_id,
                "run_id": run_id,
                "name": tname,
                "module": meta["module"],
                "risk_level": meta["risk_level"],
                "risk_badge": meta["risk_badge"],
                "arguments": args,
                "ok": ok,
                "elapsed_ms": ms,
                "preview": _compact_json_text(res, 900),
            }
            tool_trace.append(trace_item)
            events_buf.append(("tool_result", trace_item))
            return res

        events_buf: list[tuple[str, dict[str, Any]]] = []
        lines: list[str] = []

        yield emit_prog(15, "识别页面上下文与意图路由", "route")
        if active_run and active_run.cancel_event.is_set():
            elapsed_ms = (time.monotonic() - t_start) * 1000
            self._update_command_record(run_id, client_id=cid, status="cancelled", reply="已中止", logs=progress_logs, elapsed_ms=elapsed_ms)
            yield ("done", {"session_id": session["session_id"], "run_id": run_id, "client_id": cid, "mode": "local_harness", "cancelled": True})
            return

        # 识别用户意图并调用对应真实工具
        if any(k in low for k in ("健康", "体检", "数据库", "数据源", "health")):
            h = run_step("pas_system_health", {"deep_check": False}, 55)
            for ev in events_buf:
                yield ev
            events_buf.clear()
            ds_items = ((h.get("datasources") or {}).get("items") if isinstance(h.get("datasources"), dict) else []) or []
            ok_cnt = sum(1 for x in ds_items if x.get("exists") or x.get("status") == "ok")
            lines.append("### 四库与数据源健康体检（本地 Harness 实时采集）")
            lines.append(f"- 体检状态：**{'正常' if h.get('ok') else '存在异常'}**，数据源就绪：**{ok_cnt} / {len(ds_items)}**")
            if ds_items:
                lines.append("\n| 数据源 | 状态 | 路径 |")
                lines.append("|---|---|---|")
                for it in ds_items[:8]:
                    st = "就绪" if (it.get("exists") or it.get("status") == "ok") else "缺失/异常"
                    lines.append(f"| {it.get('label') or it.get('key')} | {st} | `{it.get('path') or '—'}` |")
            lines.append("\n前往核查：[/settings.html?tab=datasource](/settings.html?tab=datasource)")

        elif any(k in low for k in ("氢", "热电", "chp", "维生", "绿电", "ew", "autonomy", "hydrogen")) or domain == "ew":
            cpl = run_step("pas_ew_coupling", {"include_points": False}, 45)
            ew = run_step("pas_ew_risks", {"limit": 8}, 70)
            for ev in events_buf:
                yield ev
            events_buf.clear()
            data = cpl.get("data") or {}
            c = data.get("coupling") or {}
            latest = data.get("latest") or {}
            risks = ((ew.get("data") or {}).get("items") if isinstance(ew.get("data"), dict) else []) or []
            bess_h = latest.get("green_survival_hours")
            h2_h = c.get("h2_survival_hours")
            chp_h = c.get("chp_survival_hours")
            lines.append("### 未来 24h 电-氢-热 CHP 耦合维生分析（本地 Harness）")
            lines.append(
                f"- 氢能遥测接入：**{'已接通' if c.get('hydrogen_connected') else '未接通'}** ｜ 热电采暖接入：**{'已接通' if c.get('thermal_connected') else '未接通'}** ｜ AGC 联锁：**{'已接通' if c.get('agc_connected') else '未接通'}**"
            )
            lines.append("\n| 维度 | 实时推演值 |")
            lines.append("|---|---|")
            lines.append(f"| 纯电储绿电维生时长 | {bess_h if bess_h is not None else '—'} h |")
            lines.append(f"| 电-氢联合维生时长 | {h2_h if h2_h is not None else '—'} h |")
            lines.append(f"| 电-氢-热 CHP 协同维生时长 | {chp_h if chp_h is not None else '—'} h |")
            if c.get("h2_init_kg") is not None:
                lines.append(
                    f"| 储氢罐余量变化 | {c.get('h2_init_kg')} kg → {c.get('h2_end_kg')} kg（消耗 {c.get('h2_consumed_kg', 0)} kg） |"
                )
            if c.get("chp_heat_recovered_kwh") is not None:
                lines.append(
                    f"| 余热回收 / 柔性采暖节电 | {c.get('chp_heat_recovered_kwh')} kWh / {c.get('flex_heat_saved_kwh', 0)} kWh |"
                )
            lines.append(f"| 未来 24h 预警风险条数 | {len(risks)} 条 |")
            advices = c.get("advices") or c.get("chp_advices") or data.get("advices") or []
            if advices:
                lines.append("\n**热电联供调度建议：**")
                for adv in advices[:4]:
                    txt = adv.get("message") or adv.get("title") or str(adv) if isinstance(adv, dict) else str(adv)
                    lines.append(f"- {txt}")
            lines.append("\n详情页面：[/ew-green.html](/ew-green.html) · [/ew-risks.html](/ew-risks.html)")

        elif any(k in low for k in ("调度", "agc", "指令", "工单", "草案", "预案", "dispatch", "order")) or domain == "dispatch":
            ov = run_step("pas_dispatch_overview", {"limit": 10}, 45)
            ca = run_step("pas_ca_risks", {"limit": 6}, 70)
            for ev in events_buf:
                yield ev
            events_buf.clear()
            d = ov.get("data") or {}
            cfg = d.get("config") or {}
            counts = d.get("counts") or {}
            orders = d.get("orders") or []
            ca_items = ((ca.get("data") or {}).get("items") if isinstance(ca.get("data"), dict) else []) or []
            lines.append("### AGC / 能量调度联动与安全门禁概览（本地 Harness）")
            lines.append(
                f"- 当前控制模式：**{cfg.get('control_mode', 'advisory')}** ｜ 待审批工单：**{counts.get('pending_approval', 0)}** ｜ 已批准：**{counts.get('approved', 0)}** ｜ CA 活跃风险：**{len(ca_items)}**"
            )
            if orders:
                lines.append("\n| 工单 | 目标设备 | 动作 | 目标功率(kW) | 状态 | 门禁 |")
                lines.append("|---|---|---|---|---|---|")
                for o in orders[:6]:
                    lines.append(
                        f"| #{o.get('order_id')} | `{o.get('device_name')}` | {o.get('action_type')} | {o.get('target_kw', '—')} | {o.get('status')} | {o.get('safety_status')} |"
                    )
            lines.append("\n前往审批与导出报文：[/dispatch.html](/dispatch.html)")

        elif any(k in low for k in ("典型日", "模板", "演练", "暴风雪", "极夜", "极昼", "template")) or domain == "templates":
            tpl = run_step("pas_templates_list", {"tag": "all"}, 60)
            for ev in events_buf:
                yield ev
            events_buf.clear()
            raw_d = tpl.get("data")
            items = raw_d if isinstance(raw_d, list) else ((raw_d or {}).get("items") or [])
            lines.append(f"### 极地多历史典型日模板库（共 {len(items)} 套真实断面）")
            if items:
                lines.append("\n| ID | 典型日名称 | 标签 | 来源日期 |")
                lines.append("|---|---|---|---|")
                for it in items[:8]:
                    lines.append(f"| #{it.get('template_id')} | {it.get('name')} | {it.get('tag')} | {it.get('source_date') or '—'} |")
            lines.append("\n前往一键载入离线演练：[/templates.html](/templates.html)")

        else:
            # 默认执行全站交接班综合巡检
            pipe = run_step("pas_pipeline_status", {"include_trends": False}, 35)
            cpl = run_step("pas_ew_coupling", {"include_points": False}, 60)
            ov = run_step("pas_dispatch_overview", {"limit": 5}, 80)
            for ev in events_buf:
                yield ev
            events_buf.clear()
            p = pipe.get("data") or {}
            alerts = p.get("alerts") or []
            c = (cpl.get("data") or {}).get("coupling") or {}
            counts = (ov.get("data") or {}).get("counts") or {}
            lines.append("### PAS 全站实时态势巡检摘要（本地 Harness）")
            lines.append("\n| 模块 | 最新状态 | 关键摘要 |")
            lines.append("|---|---|---|")
            for mod_key, mod_name in (("se", "状态估计 SE"), ("lf", "潮流分析 LF"), ("ca", "静态安全 CA")):
                m = p.get(mod_key) if isinstance(p.get(mod_key), dict) else {}
                latest = m.get("latest") if isinstance(m.get("latest"), dict) else {}
                raw_st = latest.get("status") or m.get("status")
                if not raw_st:
                    conv = latest.get("converged") if "converged" in latest else m.get("converged")
                    if conv is True:
                        raw_st = "收敛"
                    elif conv is False:
                        raw_st = "未收敛"
                    else:
                        raw_st = "就绪" if (latest.get("run_id") or m.get("latest_run_id")) else "—"
                rid = latest.get("run_id") or m.get("latest_run_id") or "—"
                lines.append(f"| {mod_name} | {raw_st} | run_id=`{rid}` |")
            lines.append(
                f"| 态势预警 EW | {'耦合就绪' if c.get('hydrogen_connected') else '运行中'} | 氢能={'通' if c.get('hydrogen_connected') else '未接'} / 热电={'通' if c.get('thermal_connected') else '未接'} |"
            )
            lines.append(
                f"| AGC 调度队列 | 待审批 {counts.get('pending_approval', 0)} 条 | 已批准 {counts.get('approved', 0)} 条 |"
            )
            if alerts:
                lines.append("\n**当前重点告警：**")
                for al in alerts[:5]:
                    if isinstance(al, dict):
                        mod = str(al.get("module") or al.get("source") or "").upper()
                        sev = str(al.get("severity") or al.get("level") or "")
                        txt = str(al.get("message") or al.get("title") or al.get("text") or al.get("summary") or al.get("detail") or "")
                        prefix = f"[{mod}{('·' + sev) if sev else ''}] " if mod else ""
                        msg = f"{prefix}{txt}" if txt else json.dumps(al, ensure_ascii=False)
                    else:
                        msg = str(al)
                    lines.append(f"- {msg}")
            lines.append("\n快速跳转：[/pas-screen.html](/pas-screen.html) · [/ew-green.html](/ew-green.html) · [/dispatch.html](/dispatch.html)")

        # 检查并吸收运行期间插入的补充/修正指令
        injected_steers = active_run.pop_pending_steers() if active_run else []
        if injected_steers:
            yield ("steer_applied", {"run_id": run_id, "steers": injected_steers})
            lines.append("\n**已吸收运行中补充/修正指令：**")
            for st_txt in injected_steers:
                lines.append(f"- ↳ {st_txt}")

        lines.append(
            "\n> 当前运行在 **本地 Harness 离线模式**（尚未配置 `DEEPSEEK_API_KEY`）。点击右上角齿轮图标填入 DeepSeek API Key 后，即可启用 **DeepSeek 多步自主推理、自由追问、根因诊断与全 42 工具智能编排**。"
        )
        full_text = "\n".join(lines)
        yield emit_prog(95, "整理结果摘要", "finish")
        yield ("delta", {"text": full_text, "run_id": run_id})

        final_steers = active_run.mark_steers_done() if active_run else []
        elapsed_ms = (time.monotonic() - t_start) * 1000
        self._update_command_record(
            run_id,
            client_id=cid,
            status="done",
            reply=full_text,
            tool_trace=tool_trace,
            logs=progress_logs,
            steers=final_steers,
            elapsed_ms=elapsed_ms,
        )

        with clk:
            session["messages"].append(
                {
                    "role": "assistant",
                    "run_id": run_id,
                    "content": full_text,
                    "tool_trace": tool_trace,
                    "steers": final_steers,
                    "logs": progress_logs,
                    "mode": "local_harness",
                    "timestamp": _utc_iso(),
                }
            )
            session["updated_at"] = _utc_iso()
            self._persist_sessions_locked(cid)

        yield (
            "done",
            {
                "session_id": session["session_id"],
                "run_id": run_id,
                "client_id": cid,
                "mode": "local_harness",
                "steps": 1,
                "tool_count": len(tool_trace),
                "steers": final_steers,
                "elapsed_ms": round(elapsed_ms, 1),
                "pending_approvals": [],
            },
        )

    # =========================================================================
    # 六、DeepSeek + Harness 多步 ReAct 流式主循环（支持运行中 Steer 插入与 Cancel 中止）
    # =========================================================================

    def _run_deepseek_loop(
        self,
        *,
        session: dict[str, Any],
        llm_messages: list[dict[str, Any]],
        page_context: dict[str, Any],
        user_hint: str,
        initial_trace: list[dict[str, Any]] | None = None,
        active_run: ActiveRun | None = None,
    ) -> Iterator[tuple[str, dict[str, Any]]]:
        cfg = self._raw_config()
        run_id = active_run.run_id if active_run else f"run_{uuid.uuid4().hex[:10]}"
        cid = active_run.client_id if active_run else _normalize_client_id(session.get("client_id"))
        _, clk = self._get_client_lock(cid)
        t_start = active_run.started_at if active_run else time.monotonic()
        client = self._make_llm_client(api_key=cfg["api_key"], base_url=cfg["base_url"], model=cfg["model"])
        tools = self._select_tools_for_turn(
            user_message=user_hint,
            page_path=str(page_context.get("page_path") or ""),
            tool_scope=cfg["tool_scope"],
        )
        max_steps = cfg["max_steps"]
        approval_policy = cfg["approval_policy"]
        tool_trace: list[dict[str, Any]] = list(initial_trace or [])
        progress_logs: list[dict[str, Any]] = []
        final_content_parts: list[str] = []
        final_reasoning_parts: list[str] = []
        total_usage: dict[str, int] = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        pending_created: list[dict[str, Any]] = []
        steps_used = 0
        was_cancelled = False

        def emit_prog(pct: int, text: str, stage: str = "step") -> tuple[str, dict[str, Any]]:
            item = {"run_id": run_id, "percent": pct, "text": text, "stage": stage, "ts": int(time.time() * 1000)}
            progress_logs.append(item)
            return ("progress", item)

        def check_cancelled() -> bool:
            return bool(active_run and active_run.cancel_event.is_set())

        for step_idx in range(1, max_steps + 1):
            if check_cancelled():
                was_cancelled = True
                break

            steps_used = step_idx
            step_pct = min(88, 12 + step_idx * 12)
            yield emit_prog(step_pct, f"第 {step_idx} 步推理（{cfg['model']}）", "llm")

            step_content = ""
            step_reasoning = ""
            step_tool_calls: list[dict[str, Any]] = []

            try:
                for ev in client.stream_completion(messages=llm_messages, tools=tools):
                    if check_cancelled():
                        was_cancelled = True
                        break
                    etype = ev.get("type")
                    if etype == "reasoning":
                        txt = ev.get("text", "")
                        step_reasoning += txt
                        final_reasoning_parts.append(txt)
                        yield ("thinking", {"text": txt, "step": step_idx, "run_id": run_id})
                    elif etype == "delta":
                        txt = ev.get("text", "")
                        step_content += txt
                        yield ("delta", {"text": txt, "step": step_idx, "run_id": run_id})
                    elif etype == "message_end":
                        step_content = ev.get("content") or step_content
                        step_reasoning = ev.get("reasoning_content") or step_reasoning
                        step_tool_calls = list(ev.get("tool_calls") or [])
                        u = ev.get("usage") or {}
                        for k in ("prompt_tokens", "completion_tokens", "total_tokens"):
                            if u.get(k):
                                total_usage[k] += int(u[k])
            except Exception as exc:
                err_msg = f"DeepSeek 调用异常：{exc}"
                yield emit_prog(100, err_msg, "error")
                yield ("error", {"error": err_msg, "run_id": run_id})
                elapsed_ms = (time.monotonic() - t_start) * 1000
                self._update_command_record(
                    run_id,
                    client_id=cid,
                    status="error",
                    reply=f"⚠ {err_msg}",
                    reasoning="".join(final_reasoning_parts).strip(),
                    tool_trace=tool_trace,
                    logs=progress_logs,
                    steers=active_run.snapshot_steers() if active_run else [],
                    elapsed_ms=elapsed_ms,
                )
                with clk:
                    session["messages"].append(
                        {
                            "role": "assistant",
                            "run_id": run_id,
                            "content": f"⚠ {err_msg}",
                            "tool_trace": tool_trace,
                            "logs": progress_logs,
                            "mode": "deepseek",
                            "timestamp": _utc_iso(),
                        }
                    )
                    session["updated_at"] = _utc_iso()
                    self._persist_sessions_locked(cid)
                yield ("done", {"session_id": session["session_id"], "run_id": run_id, "client_id": cid, "mode": "deepseek", "steps": steps_used, "error": err_msg})
                return

            if was_cancelled:
                break

            if step_content:
                final_content_parts.append(step_content)

            # 模型未请求工具调用 -> 检查是否有中途插入的补充指令需要立刻落实
            if not step_tool_calls:
                extra_steers = active_run.pop_pending_steers() if active_run else []
                if extra_steers and step_idx < max_steps:
                    llm_messages.append({"role": "assistant", "content": step_content or ""})
                    steer_prompt = "【运行中实时补充/修正指令】请立即基于以下新要求补充或修正回答：\n" + "\n".join(
                        f"- {s}" for s in extra_steers
                    )
                    llm_messages.append({"role": "user", "content": steer_prompt})
                    yield ("steer_applied", {"run_id": run_id, "steers": extra_steers, "step": step_idx})
                    yield emit_prog(min(92, step_pct + 6), f"注入 {len(extra_steers)} 条补充指令继续推理", "steer")
                    continue
                break

            assistant_msg: dict[str, Any] = {"role": "assistant", "content": step_content or "", "tool_calls": step_tool_calls}
            if step_reasoning and "reasoner" in cfg["model"].lower():
                assistant_msg["reasoning_content"] = step_reasoning
            llm_messages.append(assistant_msg)

            # 逐个执行或拦截工具调用
            blocked_approval: PendingApproval | None = None
            for tc_idx, tc in enumerate(step_tool_calls):
                if check_cancelled():
                    was_cancelled = True
                    break
                tc_id = str(tc.get("id") or f"call_{uuid.uuid4().hex[:10]}")
                fn = tc.get("function") or {}
                tname = str(fn.get("name") or "").strip()
                raw_args = fn.get("arguments") or "{}"
                try:
                    parsed_args = json.loads(raw_args) if isinstance(raw_args, str) else dict(raw_args)
                    if not isinstance(parsed_args, dict):
                        parsed_args = {}
                except json.JSONDecodeError:
                    parsed_args = {}

                meta = self._get_tool_meta(tname) or {
                    "module": "core",
                    "risk_level": "high_risk_control",
                    "risk_badge": "高危·控机",
                }

                # 安全门禁：高危写配置 / 控机类工具必须暂停等待人工显式确认
                if self._requires_approval(meta["risk_level"], approval_policy):
                    llm_messages[-1]["tool_calls"] = step_tool_calls[: tc_idx + 1]
                    summary = _human_action_summary(tname, parsed_args, meta["risk_badge"])
                    ap = PendingApproval(
                        approval_id=f"ap_{uuid.uuid4().hex[:10]}",
                        session_id=session["session_id"],
                        tool_call_id=tc_id,
                        tool_name=tname,
                        arguments=parsed_args,
                        risk_level=meta["risk_level"],
                        risk_badge=meta["risk_badge"],
                        module=meta["module"],
                        summary=summary,
                        created_at=_utc_iso(),
                        client_id=cid,
                        run_id=run_id,
                        page_context=dict(page_context),
                        llm_messages=list(llm_messages),
                        tool_trace=list(tool_trace),
                    )
                    with self._lock:
                        self._approvals[ap.approval_id] = ap
                    blocked_approval = ap
                    pending_created.append(ap.to_public_dict())
                    yield emit_prog(step_pct, f"高危门禁拦截：{tname}", "approval")
                    yield ("approval_required", ap.to_public_dict())
                    break

                # 允许自动执行的工具：实时推送 tool_start -> 执行 -> tool_result
                yield emit_prog(min(90, step_pct + 4), f"执行工具 {tname}", "tool")
                yield (
                    "tool_start",
                    {
                        "id": tc_id,
                        "run_id": run_id,
                        "name": tname,
                        "module": meta["module"],
                        "risk_level": meta["risk_level"],
                        "risk_badge": meta["risk_badge"],
                        "arguments": parsed_args,
                        "step": step_idx,
                    },
                )
                res, ms = self._execute_mcp_tool(tname, parsed_args)
                ok = bool(res.get("ok", True))
                compact_res = _compact_json_text(res)
                trace_item = {
                    "id": tc_id,
                    "run_id": run_id,
                    "name": tname,
                    "module": meta["module"],
                    "risk_level": meta["risk_level"],
                    "risk_badge": meta["risk_badge"],
                    "arguments": parsed_args,
                    "ok": ok,
                    "elapsed_ms": ms,
                    "preview": _compact_json_text(res, 900),
                }
                tool_trace.append(trace_item)
                yield ("tool_result", trace_item)
                llm_messages.append({"role": "tool", "tool_call_id": tc_id, "content": compact_res})

            if was_cancelled:
                break

            if blocked_approval is not None:
                pause_note = (
                    f"\n\n⏸ 已按 Harness 安全门禁暂停高危操作：**{blocked_approval.summary}**，请在下方确认卡片中核对参数后选择「确认执行」或「拒绝」。"
                )
                final_content_parts.append(pause_note)
                yield ("delta", {"text": pause_note, "step": step_idx, "run_id": run_id})
                break

            # 工具执行完毕进入下一轮前，消费运行中插入的补充指令
            extra_steers = active_run.pop_pending_steers() if active_run else []
            if extra_steers:
                steer_prompt = "【运行中实时补充/修正指令】请结合刚才的工具结果一并落实：\n" + "\n".join(
                    f"- {s}" for s in extra_steers
                )
                llm_messages.append({"role": "user", "content": steer_prompt})
                yield ("steer_applied", {"run_id": run_id, "steers": extra_steers, "step": step_idx})
                yield emit_prog(min(92, step_pct + 6), f"注入 {len(extra_steers)} 条补充指令", "steer")

        if was_cancelled:
            cancel_note = "\n*(已由操作员中止)*"
            final_content_parts.append(cancel_note)
            yield emit_prog(100, "任务已中止", "cancelled")
            yield ("delta", {"text": cancel_note, "run_id": run_id})

        final_text = "".join(final_content_parts).strip()
        if not final_text and tool_trace and not pending_created and not was_cancelled:
            final_text = "已完成工具调用（达到最大推理步数上限），请查看上方工具轨迹或继续追问。"
            yield ("delta", {"text": final_text, "step": steps_used, "run_id": run_id})

        final_steers = active_run.mark_steers_done() if (active_run and not was_cancelled) else (active_run.snapshot_steers() if active_run else [])
        final_status = "cancelled" if was_cancelled else "done"
        elapsed_ms = (time.monotonic() - t_start) * 1000
        self._update_command_record(
            run_id,
            client_id=cid,
            status=final_status,
            reply=final_text,
            reasoning="".join(final_reasoning_parts).strip(),
            tool_trace=tool_trace,
            logs=progress_logs,
            steers=final_steers,
            elapsed_ms=elapsed_ms,
        )

        with clk:
            session["messages"].append(
                {
                    "role": "assistant",
                    "run_id": run_id,
                    "content": final_text,
                    "reasoning": "".join(final_reasoning_parts).strip() or None,
                    "tool_trace": tool_trace,
                    "logs": progress_logs,
                    "steers": final_steers,
                    "pending_approvals": pending_created,
                    "mode": "deepseek",
                    "model": cfg["model"],
                    "usage": total_usage,
                    "status": final_status,
                    "timestamp": _utc_iso(),
                }
            )
            session["updated_at"] = _utc_iso()
            self._persist_sessions_locked(cid)

        yield (
            "done",
            {
                "session_id": session["session_id"],
                "run_id": run_id,
                "client_id": cid,
                "mode": "deepseek",
                "model": cfg["model"],
                "steps": steps_used,
                "tool_count": len(tool_trace),
                "steers": final_steers,
                "usage": total_usage,
                "cancelled": was_cancelled,
                "elapsed_ms": round(elapsed_ms, 1),
                "pending_approvals": pending_created,
            },
        )

    # =========================================================================
    # 七、对外统一流式与同步入口（聊天 + 高危审批续跑，支持 50+ 人高并发隔离）
    # =========================================================================

    def stream_chat(
        self,
        *,
        message: str,
        session_id: str | None = None,
        page_context: dict[str, Any] | None = None,
        client_id: str | None = None,
    ) -> Iterator[tuple[str, dict[str, Any]]]:
        text = str(message or "").strip()
        if not text:
            yield ("error", {"error": "消息内容不能为空"})
            return

        if not self._run_sem.acquire(blocking=False):
            yield ("error", {"error": f"当前并发 AI 任务已满（上限 {MAX_CONCURRENT_RUNS}），请稍后重试"})
            return

        cid, _s, commands_map = self._ensure_client_loaded(client_id)
        _, clk = self._get_client_lock(cid)
        ctx = dict(page_context or {})
        run_id = f"run_{uuid.uuid4().hex[:10]}"
        registered = False
        try:
            session = self._ensure_session(session_id, first_message=text, client_id=cid)
            cfg = self._raw_config()
            mode = "deepseek" if cfg["api_key"] else "local_harness"
            active_run = ActiveRun(run_id=run_id, session_id=session["session_id"], prompt=text, client_id=cid)

            self._create_command_record(
                run_id=run_id,
                session_id=session["session_id"],
                client_id=cid,
                prompt=text,
                mode=mode,
                model=cfg["model"],
                page_path=str(ctx.get("page_path") or ""),
            )
            with self._lock:
                self._active_runs[run_id] = active_run
                registered = True
            with clk:
                session["messages"].append(
                    {
                        "role": "user",
                        "run_id": run_id,
                        "content": text,
                        "page_path": ctx.get("page_path") or "",
                        "timestamp": _utc_iso(),
                    }
                )
                session["updated_at"] = _utc_iso()
                self._persist_sessions_locked(cid)

            yield (
                "meta",
                {
                    "session_id": session["session_id"],
                    "run_id": run_id,
                    "client_id": cid,
                    "title": session["title"],
                    "mode": mode,
                    "model": cfg["model"],
                },
            )

            if not cfg["api_key"]:
                yield from self._run_local_harness_stream(
                    session=session,
                    user_message=text,
                    page_context=ctx,
                    active_run=active_run,
                )
                return

            llm_messages = self._build_llm_messages(session, ctx)
            yield from self._run_deepseek_loop(
                session=session,
                llm_messages=llm_messages,
                page_context=ctx,
                user_hint=text,
                active_run=active_run,
            )
        finally:
            if registered:
                with self._lock:
                    self._active_runs.pop(run_id, None)
            with clk:
                rec = commands_map.get(run_id)
                if rec and rec.get("status") == "working":
                    rec["status"] = "cancelled"
                    rec["finished_at"] = _utc_iso()
                    self._persist_commands_locked(cid)
            self._run_sem.release()

    def chat_sync(
        self,
        *,
        message: str,
        session_id: str | None = None,
        page_context: dict[str, Any] | None = None,
        client_id: str | None = None,
    ) -> dict[str, Any]:
        return self._collect_stream(
            self.stream_chat(message=message, session_id=session_id, page_context=page_context, client_id=client_id)
        )

    def stream_decide_approval(
        self,
        *,
        approval_id: str,
        approved: bool,
        actor: str = "值班员",
        client_id: str | None = None,
    ) -> Iterator[tuple[str, dict[str, Any]]]:
        req_cid = _normalize_client_id(client_id) if client_id is not None else None
        with self._lock:
            ap = self._approvals.get(str(approval_id))
            if ap is None:
                yield ("error", {"error": f"未找到待审批动作: {approval_id}"})
                return
            if req_cid is not None and ap.client_id != req_cid:
                yield ("error", {"error": "无权审批其他用户的待确认动作"})
                return
            if ap.status != "pending":
                yield ("error", {"error": f"该审批动作已处理（状态：{ap.status}）"})
                return
            ap.status = "approved" if approved else "rejected"
            ap.decided_at = _utc_iso()
            ap_cid = ap.client_id

        session = self._ensure_session(ap.session_id, client_id=ap_cid)
        _, clk = self._get_client_lock(ap_cid)

        yield (
            "meta",
            {
                "session_id": session["session_id"],
                "client_id": ap_cid,
                "run_id": ap.run_id,
                "approval_id": ap.approval_id,
                "decision": ap.status,
            },
        )

        tool_trace = list(ap.tool_trace)
        llm_messages = list(ap.llm_messages)

        if approved:
            yield (
                "tool_start",
                {
                    "id": ap.tool_call_id,
                    "run_id": ap.run_id,
                    "name": ap.tool_name,
                    "module": ap.module,
                    "risk_level": ap.risk_level,
                    "risk_badge": ap.risk_badge,
                    "arguments": ap.arguments,
                    "approved_by": actor,
                },
            )
            res, ms = self._execute_mcp_tool(ap.tool_name, ap.arguments)
            ap.result = res
            ok = bool(res.get("ok", True))
            trace_item = {
                "id": ap.tool_call_id,
                "run_id": ap.run_id,
                "name": ap.tool_name,
                "module": ap.module,
                "risk_level": ap.risk_level,
                "risk_badge": ap.risk_badge,
                "arguments": ap.arguments,
                "ok": ok,
                "elapsed_ms": ms,
                "approved_by": actor,
                "preview": _compact_json_text(res, 900),
            }
            tool_trace.append(trace_item)
            yield ("tool_result", trace_item)
            llm_messages.append(
                {
                    "role": "tool",
                    "tool_call_id": ap.tool_call_id,
                    "content": _compact_json_text(res),
                }
            )
        else:
            reject_payload = {
                "ok": False,
                "rejected_by_operator": True,
                "actor": actor,
                "message": "值班员已拒绝执行该高危操作，请勿重复尝试，直接给出安全说明或只读替代方案。",
            }
            ap.result = reject_payload
            trace_item = {
                "id": ap.tool_call_id,
                "run_id": ap.run_id,
                "name": ap.tool_name,
                "module": ap.module,
                "risk_level": ap.risk_level,
                "risk_badge": ap.risk_badge,
                "arguments": ap.arguments,
                "ok": False,
                "elapsed_ms": 0.0,
                "rejected_by": actor,
                "preview": json.dumps(reject_payload, ensure_ascii=False),
            }
            tool_trace.append(trace_item)
            yield ("tool_result", trace_item)
            llm_messages.append(
                {
                    "role": "tool",
                    "tool_call_id": ap.tool_call_id,
                    "content": json.dumps(reject_payload, ensure_ascii=False),
                }
            )

        cfg = self._raw_config()
        if not cfg["api_key"]:
            summary = (
                f"已执行 **{ap.summary}**，结果：`{_compact_json_text(ap.result, 400)}`"
                if approved
                else f"已取消高危动作 **{ap.summary}**。"
            )
            yield ("delta", {"text": summary, "run_id": ap.run_id})
            with clk:
                session["messages"].append(
                    {
                        "role": "assistant",
                        "run_id": ap.run_id,
                        "content": summary,
                        "tool_trace": [tool_trace[-1]],
                        "mode": "local_harness",
                        "timestamp": _utc_iso(),
                    }
                )
                session["updated_at"] = _utc_iso()
                self._persist_sessions_locked(ap_cid)
            yield (
                "done",
                {
                    "session_id": session["session_id"],
                    "client_id": ap_cid,
                    "run_id": ap.run_id,
                    "decision": ap.status,
                    "tool_result": ap.result,
                },
            )
            return

        if not self._run_sem.acquire(blocking=False):
            yield ("error", {"error": f"当前并发 AI 任务已满（上限 {MAX_CONCURRENT_RUNS}），审批动作已处理但续跑排队已满"})
            return
        follow_run = ActiveRun(
            run_id=ap.run_id or f"run_{uuid.uuid4().hex[:10]}",
            session_id=session["session_id"],
            prompt=ap.summary,
            client_id=ap_cid,
        )
        try:
            yield from self._run_deepseek_loop(
                session=session,
                llm_messages=llm_messages,
                page_context=ap.page_context,
                user_hint=ap.tool_name,
                initial_trace=[tool_trace[-1]],
                active_run=follow_run,
            )
        finally:
            self._run_sem.release()

    def decide_approval_sync(
        self,
        *,
        approval_id: str,
        approved: bool,
        actor: str = "值班员",
        client_id: str | None = None,
    ) -> dict[str, Any]:
        return self._collect_stream(
            self.stream_decide_approval(
                approval_id=approval_id,
                approved=approved,
                actor=actor,
                client_id=client_id,
            )
        )

    @staticmethod
    def _collect_stream(events: Iterator[tuple[str, dict[str, Any]]]) -> dict[str, Any]:
        meta: dict[str, Any] = {}
        content_parts: list[str] = []
        reasoning_parts: list[str] = []
        tool_trace: list[dict[str, Any]] = []
        logs: list[dict[str, Any]] = []
        steers: list[dict[str, Any]] = []
        pending_approvals: list[dict[str, Any]] = []
        done_info: dict[str, Any] = {}
        error_msg: str | None = None
        for ev_name, data in events:
            if ev_name == "meta":
                meta.update(data)
            elif ev_name == "thinking":
                reasoning_parts.append(str(data.get("text") or ""))
            elif ev_name == "delta":
                content_parts.append(str(data.get("text") or ""))
            elif ev_name == "progress":
                logs.append(data)
            elif ev_name == "steer_applied":
                steers.append(data)
            elif ev_name == "tool_result":
                tool_trace.append(data)
            elif ev_name == "approval_required":
                pending_approvals.append(data)
            elif ev_name == "done":
                done_info = data
            elif ev_name == "error":
                error_msg = str(data.get("error") or "unknown_error")
        if error_msg and not content_parts:
            return {"ok": False, "error": error_msg, "meta": meta}
        return {
            "ok": error_msg is None,
            "error": error_msg,
            "session_id": done_info.get("session_id") or meta.get("session_id"),
            "run_id": done_info.get("run_id") or meta.get("run_id"),
            "client_id": done_info.get("client_id") or meta.get("client_id"),
            "mode": done_info.get("mode") or meta.get("mode"),
            "model": done_info.get("model") or meta.get("model"),
            "content": "".join(content_parts),
            "reasoning": "".join(reasoning_parts) or None,
            "tool_trace": tool_trace,
            "logs": logs,
            "steers": steers,
            "pending_approvals": pending_approvals,
            "done": done_info,
        }
