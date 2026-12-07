"""PAS 在线分析平台标准 MCP（Model Context Protocol）服务端。

将南极秦岭站交直流微电网 PAS 全站核心能力封装为标准化 MCP Tools / Resources / Prompts，
供各类 AI 智能体与统一 MCP 聚合网关直接调用。

核心设计规范：
1. **传输协议**：推荐统一使用 **Streamable HTTP**，已原生挂载在 PAS Web 同端口
   ``POST /mcp`` 与 ``POST /api/mcp``（免起第二进程、零写锁冲突），同时也支持独立启动
   ``python -m pas.mcp_server --transport streamable-http`` 及 ``stdio`` / ``sse``；
2. **标准能力**：完整支持 ``initialize``、``notifications/initialized``、``ping``、
   ``tools/list``、``tools/call``、``resources/list``、``resources/read``、``prompts/list``、``prompts/get``；
3. **命名与安全标注**：所有工具名统一采用 ``pas_<module>_<action>`` 模块前缀，并附带官方 MCP
   ``ToolAnnotations``（``readOnlyHint`` / ``destructiveHint`` / ``idempotentHint`` / ``openWorldHint``）
   与显性风险等级标识（``[只读]`` / ``[触发计算]`` / ``[高危·写配置]`` / ``[高危·控机]``）。
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any, Literal

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from .config import get_host, get_port
from .runtime_log import (
    DailyRuntimeLogger,
    _parse_retention_days,
    configure_runtime_logger,
    get_runtime_logger,
)

_ALLOWED_LOG_LEVELS = {"DEBUG", "INFO", "WARNING", "ERROR"}


def _normalize_query_level(level: str | None) -> str:
    """校验并规整运行日志级别过滤参数（支持 INFO / WARNING / ERROR 或留空）。"""
    raw = str(level or "").strip().upper()
    if raw in {"", "ALL"}:
        return ""
    if raw == "WARN":
        return "WARNING"
    if raw in {"CRITICAL", "FATAL"}:
        return "ERROR"
    if raw in _ALLOWED_LOG_LEVELS:
        return raw
    raise ValueError("level 仅支持 INFO / WARNING / ERROR（或留空表示全部）")


def _split_filename_filter(filename: str | None) -> tuple[str, str]:
    """区分精确 .log 文件名与模糊名称子串，并拦截路径穿越字符。"""
    clean = str(filename or "").strip()
    if not clean:
        return "", ""
    if "/" in clean or "\\" in clean or ".." in clean:
        raise ValueError("无效的日志文件名")
    if clean.lower().endswith(".log"):
        return clean, ""
    return "", clean


def _resolve_runtime_logger(web_app: Any | None = None) -> DailyRuntimeLogger:
    """获取当前 PAS 运行日志文件器；独立进程未注册时按默认目录懒初始化。"""
    cur = get_runtime_logger()
    if cur is not None:
        return cur
    if web_app is not None:
        app_logger = getattr(web_app, "runtime_log", None)
        if isinstance(app_logger, DailyRuntimeLogger):
            return app_logger
    project_root = Path(__file__).resolve().parent.parent
    return configure_runtime_logger(project_root / "logs", module="pas", env_prefix="PAS")


def _default_base_url() -> str:
    """根据本模块 config.py 与本地 TLS 证书配置动态构造默认的 PAS Web 服务基地址。"""
    from .web_tls import resolve_tls_paths

    host = get_host()
    connect_host = "127.0.0.1" if host in ("0.0.0.0", "::", "[::]") else host
    host_part = f"[{connect_host}]" if ":" in connect_host and not connect_host.startswith("[") else connect_host
    project_root = Path(__file__).resolve().parent.parent
    try:
        tls_enabled = resolve_tls_paths(auto_discover=True, project_root=project_root) is not None
    except (OSError, ValueError):
        tls_enabled = False
    scheme = "https" if tls_enabled else "http"
    return f"{scheme}://{host_part}:{get_port('web')}"


def _local_ssl_context() -> ssl.SSLContext:
    """构建本机 HTTPS 客户端上下文，自动信任共享证书目录中的 rootCA.crt。"""
    from .web_tls import default_cert_search_dirs

    ctx = ssl.create_default_context()
    project_root = Path(__file__).resolve().parent.parent
    for directory in default_cert_search_dirs(project_root):
        ca_file = directory / "rootCA.crt"
        if ca_file.is_file():
            try:
                ctx.load_verify_locations(cafile=str(ca_file))
                break
            except (OSError, ssl.SSLError):
                pass
    return ctx


DEFAULT_BASE_URL = _default_base_url()
MCP_PROTOCOL_VERSION = "2025-03-26"
MCP_SERVER_NAME = "pas-online-analysis"
MCP_SERVER_VERSION = "2.1.0"

MCP_INSTRUCTIONS = (
    "你是南极秦岭站综合能量管理系统 PAS（Power Analysis Service）在线分析平台的专属 AI 工具接口。\n"
    "平台包含四大在线分析模块（SE 状态估计 → LF 潮流分析 → CA 静态安全 → EW 未来24h态势预警与电-氢-热CHP耦合）、"
    "AGC/能量调度安全审批联动及历史典型日模板库。\n"
    "安全使用准则：\n"
    "1. 优先调用标注为 [只读] 的工具掌握实时状态，严禁虚构量测或预测数据；\n"
    "2. 标注为 [高危·写配置] 的工具会修改在线参数、覆写、调度或演练锁；\n"
    "3. 标注为 [高危·控机] 的工具涉及控制指令审批/签发/闭环策略，后端强制执行 Safety Guard（物理边界、AGC fail-closed 闭锁与可选双人复核），AI 调用前必须经值班员明确确认。"
)


def _ann_readonly(title: str) -> ToolAnnotations:
    return ToolAnnotations(
        title=f"[只读] {title}",
        readOnlyHint=True,
        destructiveHint=False,
        idempotentHint=True,
        openWorldHint=False,
    )


def _ann_compute(title: str) -> ToolAnnotations:
    return ToolAnnotations(
        title=f"[触发计算] {title}",
        readOnlyHint=False,
        destructiveHint=False,
        idempotentHint=False,
        openWorldHint=False,
    )


def _ann_write_config(title: str) -> ToolAnnotations:
    return ToolAnnotations(
        title=f"[高危·写配置] {title}",
        readOnlyHint=False,
        destructiveHint=True,
        idempotentHint=False,
        openWorldHint=False,
    )


def _ann_high_risk_control(title: str) -> ToolAnnotations:
    return ToolAnnotations(
        title=f"[高危·控机] {title}",
        readOnlyHint=False,
        destructiveHint=True,
        idempotentHint=False,
        openWorldHint=True,
    )


class PasBackendClient:
    """PAS 后端统一适配器：支持 HTTP 代理与进程内 PasWebApp 直连双模式。"""

    def __init__(
        self,
        *,
        base_url: str | None = None,
        web_app: Any | None = None,
        timeout: float = 30.0,
    ) -> None:
        self.web_app = web_app
        self.base_url = (base_url or os.environ.get("PAS_MCP_BASE_URL") or _default_base_url()).rstrip("/")
        self.timeout = float(timeout)

    @property
    def mode(self) -> str:
        return "in_process" if self.web_app is not None else f"http:{self.base_url}"

    @staticmethod
    def _build_path(path: str, params: dict[str, Any] | None = None) -> str:
        clean_path = path if path.startswith("/") else f"/{path}"
        if not params:
            return clean_path
        filtered = {k: str(v) for k, v in params.items() if v is not None and str(v) != ""}
        if not filtered:
            return clean_path
        sep = "&" if "?" in clean_path else "?"
        return f"{clean_path}{sep}{urllib.parse.urlencode(filtered)}"

    def get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        full_path = self._build_path(path, params)
        if self.web_app is not None:
            return self.web_app.api_get(full_path)
        req = urllib.request.Request(
            f"{self.base_url}{full_path}",
            headers={"Accept": "application/json"},
            method="GET",
        )
        try:
            ctx = _local_ssl_context() if self.base_url.startswith("https://") else None
            with urllib.request.urlopen(req, timeout=self.timeout, context=ctx) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            try:
                return json.loads(body)
            except json.JSONDecodeError:
                return {"ok": False, "error": f"HTTP {exc.code}: {body[:300]}"}
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            return {
                "ok": False,
                "error": f"无法连接 PAS Web 服务 ({self.base_url})：{exc}。请确认 PAS Web 已启动或改用 --config 直连模式。",
            }

    def post(self, path: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        clean_path = path if path.startswith("/") else f"/{path}"
        body_dict = payload or {}
        if self.web_app is not None:
            return self.web_app.api_post(clean_path, body_dict)
        req = urllib.request.Request(
            f"{self.base_url}{clean_path}",
            data=json.dumps(body_dict, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json", "Accept": "application/json"},
            method="POST",
        )
        try:
            ctx = _local_ssl_context() if self.base_url.startswith("https://") else None
            with urllib.request.urlopen(req, timeout=self.timeout, context=ctx) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            try:
                return json.loads(body)
            except json.JSONDecodeError:
                return {"ok": False, "error": f"HTTP {exc.code}: {body[:300]}"}
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            return {
                "ok": False,
                "error": f"无法连接 PAS Web 服务 ({self.base_url})：{exc}",
            }


def _dump_json(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2, default=str)


def _unwrap_or_error(resp: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(resp, dict):
        return {"ok": False, "error": f"unexpected_response: {type(resp).__name__}"}
    return resp


def _classify_tool_risk(name: str, annotations: ToolAnnotations | None) -> dict[str, Any]:
    """根据工具名称与 ToolAnnotations 提取模块前缀和显性风险等级。"""
    parts = name.split("_")
    module = parts[1] if len(parts) >= 3 and parts[0] == "pas" else "core"
    ro = bool(getattr(annotations, "readOnlyHint", False))
    dest = bool(getattr(annotations, "destructiveHint", False))
    ow = bool(getattr(annotations, "openWorldHint", False))
    if ro:
        risk_level, risk_badge = "read_only", "只读"
    elif dest and ow:
        risk_level, risk_badge = "high_risk_control", "高危·控机"
    elif dest:
        risk_level, risk_badge = "high_risk_write", "高危·写配置"
    else:
        risk_level, risk_badge = "compute", "触发计算"
    return {
        "module": module,
        "risk_level": risk_level,
        "risk_badge": risk_badge,
        "is_high_risk": risk_level in ("high_risk_write", "high_risk_control"),
        "annotations": annotations.model_dump(exclude_none=True) if annotations is not None else {},
    }


def create_pas_mcp_server(
    *,
    base_url: str | None = None,
    web_app: Any | None = None,
    host: str | None = None,
    port: int | None = None,
    timeout: float = 30.0,
) -> FastMCP:
    """构建并注册全部 PAS MCP Tools / Resources / Prompts（全工具统一模块前缀 + 安全标注）。"""
    resolved_host = get_host(host)
    if port is None:
        resolved_port = get_port("mcp")
    elif not isinstance(port, bool) and int(port) == 0:
        resolved_port = 0
    else:
        resolved_port = get_port("mcp", override=port)
    client = PasBackendClient(base_url=base_url, web_app=web_app, timeout=timeout)
    mcp = FastMCP(
        name=MCP_SERVER_NAME,
        instructions=MCP_INSTRUCTIONS,
        host=resolved_host,
        port=resolved_port,
    )

    # =========================================================================
    # 一、全链路管线（pas_pipeline_*）与系统巡检（pas_system_*）
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("全平台管线态势查询"))
    def pas_pipeline_status(include_trends: bool = False) -> dict[str, Any]:
        """[只读] 获取 PAS 全平台实时态势：SE→LF→CA→EW 四级溯源同步态、级联策略、南极气象、重点告警、调度待审批数与典型日数量。

        Args:
            include_trends: 是否附带各模块近期历史趋势序列（默认 False，节省上下文 Token）。
        """
        resp = client.get("/api/pipeline/status")
        if not resp.get("ok") or include_trends:
            return _unwrap_or_error(resp)
        data = dict(resp.get("data") or {})
        for mod in ("se", "lf", "ca"):
            if isinstance(data.get(mod), dict):
                data[mod] = {k: v for k, v in data[mod].items() if k != "trend"}
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_readonly("历史断面 A/B 差异对比"))
    def pas_pipeline_diff(
        module: Literal["se", "lf", "ca"] = "lf",
        run_a: int | None = None,
        run_b: int | None = None,
    ) -> dict[str, Any]:
        """[只读] 对比同一模块两次历史运行断面（A/B Diff），定位指标突变与越限变化。

        Args:
            module: 分析模块（se / lf / ca）。
            run_a: 基准运行编号（省略时由后端自动选取最近次新断面）。
            run_b: 对比运行编号（省略时默认最新断面）。
        """
        return _unwrap_or_error(client.get("/api/diff", {"module": module, "a": run_a, "b": run_b}))

    @mcp.tool(annotations=_ann_write_config("修改全链路级联策略"))
    def pas_pipeline_cascade(
        se_to_lf: bool | None = None,
        lf_to_ca: bool | None = None,
        lf_to_ew: bool | None = None,
    ) -> dict[str, Any]:
        """[高危·写配置] 更新全链路自动级联触发策略（SE→LF、LF→CA、LF→EW），会直接影响后台自动联动行为。

        Args:
            se_to_lf: SE 收敛后是否自动触发 LF。
            lf_to_ca: LF 收敛后是否自动触发 CA。
            lf_to_ew: LF/CA 完成后是否自动触发 EW 未来 24h 预警。
        """
        payload: dict[str, Any] = {}
        if se_to_lf is not None:
            payload["se_to_lf"] = bool(se_to_lf)
        if lf_to_ca is not None:
            payload["lf_to_ca"] = bool(lf_to_ca)
        if lf_to_ew is not None:
            payload["lf_to_ew"] = bool(lf_to_ew)
        return _unwrap_or_error(client.post("/api/pipeline/cascade", payload))

    @mcp.tool(annotations=_ann_compute("手动触发单个分析任务"))
    def pas_pipeline_trigger(task: Literal["se", "lf", "ca"]) -> dict[str, Any]:
        """[触发计算] 立即手动触发单个在线分析任务（se / lf / ca），受当前级联策略联动下游。

        Args:
            task: 目标任务名称（se / lf / ca）。
        """
        return _unwrap_or_error(client.post("/api/actions/trigger", {"task": task}))

    @mcp.tool(annotations=_ann_compute("一键串联执行全链路分析"))
    def pas_pipeline_run_chain(
        tasks: list[Literal["se", "lf", "ca", "ew"]] | None = None,
        run_async: bool = False,
    ) -> dict[str, Any]:
        """[触发计算] 按严格先后顺序一键串联执行全链路分析（默认 SE → LF → CA → EW），上游不收敛时安全中止下游。

        Args:
            tasks: 自定义任务序列，如 ['se', 'lf', 'ca', 'ew']；留空则按当前级联策略自动确定。
            run_async: 是否后台异步执行（默认 False 同步返回各步骤结果与耗时）。
        """
        payload: dict[str, Any] = {"async": bool(run_async)}
        if tasks:
            payload["tasks"] = list(tasks)
        return _unwrap_or_error(client.post("/api/actions/run-chain", payload))

    @mcp.tool(annotations=_ann_readonly("四库与数据源健康体检"))
    def pas_system_health(deep_check: bool = False) -> dict[str, Any]:
        """[只读] 检查 PAS 平台健康状态：四库（pas/se/lf/ca）连通性与大小、工作目录及输入模型/量测文件就绪体检。

        Args:
            deep_check: 是否执行 SQLite 全表完整性深检（默认 False 使用轻量快检，避免 GB 级大库阻塞）。
        """
        health = client.get("/api/health", {"lite": "0" if deep_check else "1"})
        ds = client.get("/api/datasources/health")
        cfg = client.get("/api/config")
        return {
            "ok": bool(health.get("ok")),
            "backend_mode": client.mode,
            "health": health.get("data"),
            "datasources": ds.get("data") if ds.get("ok") else ds.get("error"),
            "config": cfg.get("data") if cfg.get("ok") else cfg.get("error"),
        }

    @mcp.tool(annotations=_ann_readonly("单设备 360° 全景画像"))
    def pas_system_device_profile(device_name: str) -> dict[str, Any]:
        """[只读] 查询单台设备的 360° 全景画像，聚合其在 SE、LF、CA 中的实时量测、电压/负载状态与触发风险列表。

        Args:
            device_name: 设备名称（如 '电化学储能-1'、'交流柴油发电机-27'、'交流线路-1'）。
        """
        return _unwrap_or_error(client.get("/api/device/profile", {"name": device_name}))

    @mcp.tool(annotations=_ann_readonly("运行历史流水查询"))
    def pas_system_runs(task: str = "", limit: int = 20) -> dict[str, Any]:
        """[只读] 查询平台运行历史流水记录。

        Args:
            task: 可选按模块过滤（se / lf / ca），留空返回全部。
            limit: 返回条数上限（1~200，默认 20）。
        """
        return _unwrap_or_error(client.get("/api/runs", {"task": task, "limit": max(1, min(200, int(limit)))}))

    @mcp.tool(annotations=_ann_write_config("查询/调整周期调度参数"))
    def pas_system_schedules(
        task: Literal["se", "lf", "ca"] | None = None,
        enabled: bool | None = None,
        period_seconds: int | None = None,
    ) -> dict[str, Any]:
        """[高危·写配置] 查询全部模块周期调度配置；传入 task 时在线修改对应模块的启停开关与执行周期（秒）。

        Args:
            task: 为空时仅只读返回全部调度；指定 se/lf/ca 时持久化更新对应调度。
            enabled: 是否启用定时调度。
            period_seconds: 调度执行周期（秒）。
        """
        if not task:
            return _unwrap_or_error(client.get("/api/schedules"))
        payload: dict[str, Any] = {}
        if enabled is not None:
            payload["enabled"] = bool(enabled)
        if period_seconds is not None:
            payload["period_seconds"] = int(period_seconds)
        return _unwrap_or_error(client.post(f"/api/schedules/{task}", payload))

    @mcp.tool(annotations=_ann_readonly("列出按天运行日志文件"))
    def pas_system_list_runtime_logs(date: str = "", filename: str = "") -> dict[str, Any]:
        """[只读] 列出 PAS 按天滚动存储的运行日志文件清单，支持按日期（YYYY-MM-DD）和文件名子串过滤。

        Args:
            date: 可选日期过滤（如 2026-04-01），留空返回全部日期。
            filename: 可选文件名过滤关键字（不区分大小写），留空返回全部文件。
        """
        rlog = _resolve_runtime_logger(web_app)
        data = rlog.list_files(date_str=str(date or "").strip(), name_filter=str(filename or "").strip())
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_readonly("查询按天运行日志内容"))
    def pas_system_query_runtime_logs(
        date: str = "",
        filename: str = "",
        keyword: str = "",
        level: str = "",
        limit: int = 200,
    ) -> dict[str, Any]:
        """[只读] 查询 PAS 按天运行日志内容，支持日期、文件名、关键字、日志级别（INFO/WARNING/ERROR）与返回条数过滤。

        Args:
            date: 可选日期过滤（YYYY-MM-DD），未指定 filename 时自动定位该日最新文件。
            filename: 可选精确 .log 文件名或文件名子串过滤。
            keyword: 可选正文关键字过滤（不区分大小写）。
            level: 可选级别过滤（INFO / WARNING / ERROR），留空返回全部级别。
            limit: 返回日志条数上限（1~5000，默认 200）。
        """
        try:
            file_name_arg, name_filter_arg = _split_filename_filter(filename)
            norm_level = _normalize_query_level(level)
            max_n = max(1, min(5000, int(limit)))
            rlog = _resolve_runtime_logger(web_app)
            data = rlog.read_logs(
                file_name=file_name_arg,
                date_str=str(date or "").strip(),
                name_filter=name_filter_arg,
                level=norm_level,
                keyword=str(keyword or "").strip(),
                limit=max_n,
            )
            return {"ok": True, "data": data}
        except (ValueError, FileNotFoundError) as exc:
            return {"ok": False, "error": str(exc)}

    @mcp.tool(annotations=_ann_readonly("获取运行日志保留策略"))
    def pas_system_get_runtime_log_retention() -> dict[str, Any]:
        """[只读] 获取 PAS 按天运行日志的当前保留天数策略、日志目录与默认保留天数。"""
        rlog = _resolve_runtime_logger(web_app)
        return {"ok": True, "data": rlog.get_config()}

    @mcp.tool(annotations=_ann_write_config("设置运行日志保留天数并清理过期日志"))
    def pas_system_set_runtime_log_retention(retention_days: int) -> dict[str, Any]:
        """[高危·写配置] 设置 PAS 按天运行日志保留天数（1..3650）并立即扫描删除已过期的 .log 文件。

        Args:
            retention_days: 日志保留天数，必须为 1 到 3650 之间的整数。
        """
        try:
            days = _parse_retention_days(retention_days)
            rlog = _resolve_runtime_logger(web_app)
            cfg = rlog.set_retention_days(days)
            cleanup = rlog.cleanup_expired(force=True)
            return {
                "ok": True,
                "data": {
                    **cfg,
                    "cleanup": cleanup,
                    "removed_files": cleanup.get("removed_files", 0),
                    "freed_bytes": cleanup.get("freed_bytes", 0),
                },
            }
        except ValueError as exc:
            return {"ok": False, "error": str(exc)}

    # =========================================================================
    # 二、状态估计（pas_se_*）
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("状态估计 SE 概览"))
    def pas_se_overview() -> dict[str, Any]:
        """[只读] 获取状态估计（SE）概览：最新收敛状态、量测补齐率、坏数据率、残差/迭代次数及基态滞后提示。"""
        return _unwrap_or_error(client.get("/api/se/overview"))

    @mcp.tool(annotations=_ann_readonly("SE 坏数据辨识明细"))
    def pas_se_bad_data(scope: Literal["current", "abnormal", "history"] = "current", limit: int = 50) -> dict[str, Any]:
        """[只读] 查询状态估计（SE）坏数据辨识结果。

        Args:
            scope: current（当前坏数据）/ abnormal（越限与异常量测）/ history（历史坏数据记录）。
            limit: 返回条数上限。
        """
        path_map = {
            "current": "/api/se/bad/current",
            "abnormal": "/api/se/bad/abnormal",
            "history": "/api/se/bad/history",
        }
        return _unwrap_or_error(client.get(path_map[scope], {"limit": max(1, min(200, int(limit)))}))

    @mcp.tool(annotations=_ann_write_config("确认 SE 坏数据记录"))
    def pas_se_ack_bad_data(bad_id: int, note: str = "AI 巡检已确认") -> dict[str, Any]:
        """[高危·写配置] 人工确认一条状态估计坏数据记录并写入审计备注。

        Args:
            bad_id: 坏数据记录 ID。
            note: 确认备注。
        """
        return _unwrap_or_error(client.post("/api/se/bad/ack", {"id": int(bad_id), "note": note}))

    @mcp.tool(annotations=_ann_readonly("SE 量测与估计结果明细"))
    def pas_se_measurements(q: str = "", status: str = "all", limit: int = 60) -> dict[str, Any]:
        """[只读] 查询 SE 量测值、估计值与标准化残差明细。

        Args:
            q: 按设备名或测点名关键字过滤。
            status: 过滤状态（all / bad / normal 等）。
            limit: 返回条数上限（1~200）。
        """
        return _unwrap_or_error(client.get("/api/se/measurements", {"q": q, "status": status, "limit": max(1, min(200, int(limit)))}))

    @mcp.tool(annotations=_ann_write_config("查询/修改/重置 SE 参数"))
    def pas_se_params(updates: dict[str, Any] | None = None, reset: bool = False) -> dict[str, Any]:
        """[高危·写配置] 查询、修改或重置状态估计（SE）算法参数（最大迭代次数、收敛精度、坏数据门槛、执行周期等）。

        Args:
            updates: 需要修改的参数字典；留空且 reset=False 时仅查询当前参数。
            reset: 为 True 时恢复默认参数。
        """
        if reset:
            return _unwrap_or_error(client.post("/api/se/params/reset", {}))
        if updates:
            return _unwrap_or_error(client.post("/api/se/params", updates))
        return _unwrap_or_error(client.get("/api/se/params"))

    # =========================================================================
    # 三、潮流分析（pas_lf_*）
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("潮流分析 LF 主画面摘要"))
    def pas_lf_home(include_trend: bool = False) -> dict[str, Any]:
        """[只读] 获取潮流分析（LF）主画面摘要：溯源 SE 编号、收敛状态、交直流总发电/总负荷、全网网损率、最大负载率与越限数。

        Args:
            include_trend: 是否附带历史趋势序列（默认 False）。
        """
        resp = client.get("/api/lf/home")
        if not resp.get("ok") or include_trend:
            return _unwrap_or_error(resp)
        data = dict(resp.get("data") or {})
        data.pop("trend_series", None)
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_readonly("LF 母线/支路潮流与越限明细"))
    def pas_lf_results(
        domain: Literal["all", "bus", "branch", "ac", "dc"] = "all",
        only_violations: bool = False,
        q: str = "",
        limit: int = 80,
    ) -> dict[str, Any]:
        """[只读] 查询在线潮流（LF）母线电压、支路/换流器潮流与越限明细。

        Args:
            domain: 过滤域（all / bus / branch / ac / dc）。
            only_violations: 仅看电压越限或重载/过载设备。
            q: 设备名关键词筛选。
            limit: 返回条数上限。
        """
        return _unwrap_or_error(
            client.get(
                "/api/lf/results",
                {
                    "domain": domain,
                    "only_violations": "1" if only_violations else "0",
                    "q": q,
                    "limit": max(1, min(300, int(limit))),
                },
            )
        )

    @mcp.tool(annotations=_ann_write_config("查询/修改/重置 LF 参数"))
    def pas_lf_params(updates: dict[str, Any] | None = None, reset: bool = False) -> dict[str, Any]:
        """[高危·写配置] 查询、修改或重置潮流计算（LF）算法参数与限值。"""
        if reset:
            return _unwrap_or_error(client.post("/api/lf/params/reset", {}))
        if updates:
            return _unwrap_or_error(client.post("/api/lf/params", updates))
        return _unwrap_or_error(client.get("/api/lf/params"))

    @mcp.tool(annotations=_ann_write_config("管理 LF 方式覆写"))
    def pas_lf_overrides(
        action: Literal["list", "save", "clear"] = "list",
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """[高危·写配置] 管理潮流分析（LF）方式覆写（模拟修改发电机/负荷出力或母线电压定值，action=clear 会清空方案覆写）。

        Args:
            action: list（查询列表）/ save（新增或更新覆写项）/ clear（清空覆写）。
            payload: save 时的覆写字段字典，或 clear 时的 scheme_name。
        """
        if action == "save":
            return _unwrap_or_error(client.post("/api/lf/overrides", payload or {}))
        if action == "clear":
            return _unwrap_or_error(client.post("/api/lf/overrides/clear", payload or {}))
        return _unwrap_or_error(client.get("/api/lf/overrides"))

    # =========================================================================
    # 四、静态安全评估（pas_ca_*）与南极气象耦合（pas_weather_*）
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("静态安全 CA 主画面摘要"))
    def pas_ca_home(include_history: bool = False) -> dict[str, Any]:
        """[只读] 获取静态安全分析（CA）主画面摘要：健康评分/等级、N-0/N-1/气象风险统计、最严重预想故障与脆弱设备排行。

        Args:
            include_history: 是否包含完整健康历史与趋势序列（默认 False，节省 Token）。
        """
        resp = client.get("/api/ca/home")
        if not resp.get("ok") or include_history:
            return _unwrap_or_error(resp)
        data = dict(resp.get("data") or {})
        data.pop("health_history", None)
        data.pop("trend_series", None)
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_readonly("CA 风险越限明细查询"))
    def pas_ca_risks(
        category: Literal["all", "N-0", "N-1", "Weather", "N-k"] = "all",
        severity: Literal["all", "critical", "high", "medium", "low"] = "all",
        q: str = "",
        limit: int = 50,
    ) -> dict[str, Any]:
        """[只读] 查询静态安全分析（CA）风险越限明细。

        Args:
            category: 风险场景分类（all / N-0 / N-1 / Weather / N-k）。
            severity: 严重等级（all / critical / high / medium / low）。
            q: 按故障名或设备名搜索。
            limit: 返回条数上限（1~200）。
        """
        return _unwrap_or_error(
            client.get(
                "/api/ca/risks",
                {"category": category, "severity": severity, "q": q, "limit": max(1, min(200, int(limit)))},
            )
        )

    @mcp.tool(annotations=_ann_readonly("CA 预想故障定义集查询"))
    def pas_ca_contingencies(enabled_only: bool = False) -> dict[str, Any]:
        """[只读] 查询静态安全（CA）预想故障定义集（N-1 支路/设备开断与南极极端气象扰动项）。"""
        return _unwrap_or_error(client.get("/api/ca/contingencies/defs", {"enabled_only": "1" if enabled_only else "0"}))

    @mcp.tool(annotations=_ann_write_config("查询/修改/重置 CA 参数与限值"))
    def pas_ca_params(updates: dict[str, Any] | None = None, reset: bool = False) -> dict[str, Any]:
        """[高危·写配置] 查询、修改或重置静态安全（CA）扫描参数与电压/过载安全限值（max_scan_count / v_min_pu / overload_limit_pct 等）。"""
        if reset:
            return _unwrap_or_error(client.post("/api/ca/params/reset", {}))
        if updates:
            return _unwrap_or_error(client.post("/api/ca/params", updates))
        return _unwrap_or_error(client.get("/api/ca/params"))

    @mcp.tool(annotations=_ann_readonly("当前南极气象与风光储出力"))
    def pas_weather_get() -> dict[str, Any]:
        """[只读] 获取当前南极气象条件（太阳辐照、风速、气温、吹雪/覆冰等级）、6 种极地预设工况及风光储耦合可用出力。"""
        return _unwrap_or_error(client.get("/api/weather/current"))

    @mcp.tool(annotations=_ann_write_config("修改南极气象工况并可选重算 CA"))
    def pas_weather_set(
        preset: str | None = None,
        irradiance_wm2: float | None = None,
        wind_speed_ms: float | None = None,
        ambient_temp_c: float | None = None,
        snow_icing_level: int | None = None,
        trigger_ca: bool = False,
    ) -> dict[str, Any]:
        """[高危·写配置] 调整南极气象工况（预设工况或自定义参数），会影响全站风光储耦合出力与 CA/EW 评估结果。

        Args:
            preset: 可选预设工况键名（可先通过 pas_weather_get 查看 presets 列表）。
            irradiance_wm2: 太阳辐照度 (W/m²)。
            wind_speed_ms: 风速 (m/s)。
            ambient_temp_c: 环境气温 (℃)。
            snow_icing_level: 吹雪/覆冰等级 (0~3)。
            trigger_ca: 保存后是否立即异步触发一次 CA 评估。
        """
        payload: dict[str, Any] = {"trigger_ca": bool(trigger_ca)}
        if preset:
            payload["preset"] = preset
        if irradiance_wm2 is not None:
            payload["irradiance_wm2"] = float(irradiance_wm2)
        if wind_speed_ms is not None:
            payload["wind_speed_ms"] = float(wind_speed_ms)
        if ambient_temp_c is not None:
            payload["ambient_temp_c"] = float(ambient_temp_c)
        if snow_icing_level is not None:
            payload["snow_icing_level"] = int(snow_icing_level)
        return _unwrap_or_error(client.post("/api/weather/current", payload))

    # =========================================================================
    # 五、态势预警（pas_ew_*）与氢能电-热-冷 CHP 精细耦合
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("未来 24h 态势预警 EW 摘要"))
    def pas_ew_home(include_points: bool = False) -> dict[str, Any]:
        """[只读] 获取未来 24h 态势预警（EW）摘要：三大预测库连接态与缺失告警、纯电储/电-氢/CHP 维生时长、24h 极值负载率与最低电压。

        Args:
            include_points: 是否返回全部 96 个 15 分钟时序点（默认 False，避免上下文过大）。
        """
        resp = client.get("/api/ew/home")
        if not resp.get("ok") or include_points:
            return _unwrap_or_error(resp)
        data = dict(resp.get("data") or {})
        data["points_count"] = len(data.get("points") or [])
        data.pop("points", None)
        data.pop("history", None)
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_readonly("氢能与电热冷 CHP 耦合结果"))
    def pas_ew_coupling(include_points: bool = False) -> dict[str, Any]:
        """[只读] 获取氢能（电制氢/储氢罐/燃料电池）与站区柔性电采暖 CHP 精细耦合结果、三组维生时长对照及热电联供调度建议。

        Args:
            include_points: 是否附带 96 点氢热耦合轨迹（默认 False）。
        """
        resp = client.get("/api/ew/coupling")
        if not resp.get("ok") or include_points:
            return _unwrap_or_error(resp)
        data = dict(resp.get("data") or {})
        data["points_count"] = len(data.get("points") or [])
        data.pop("points", None)
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_readonly("EW 24h 风险明细查询"))
    def pas_ew_risks(
        category: Literal["all", "Green", "N-1", "Weather", "N-0", "Forecast"] = "all",
        severity: Literal["all", "critical", "high", "medium", "low"] = "all",
        q: str = "",
        limit: int = 50,
    ) -> dict[str, Any]:
        """[只读] 查询未来 24h 态势预警（EW）分时点风险明细及处置建议（含 Forecast 预测缺失告警）。"""
        return _unwrap_or_error(
            client.get(
                "/api/ew/risks",
                {"category": category, "severity": severity, "q": q, "limit": max(1, min(200, int(limit)))},
            )
        )

    @mcp.tool(annotations=_ann_write_config("查询/修改 EW 参数与预测源路径"))
    def pas_ew_params(updates: dict[str, Any] | None = None, trigger_run: bool = False) -> dict[str, Any]:
        """[高危·写配置] 查询或修改 EW 预警参数与三大预测库路径（renewgen_db_path / load_db_path / weather_db_path / do_cycle 等）。

        Args:
            updates: 待修改参数字典；为空时仅查询当前配置与可选预测库文件列表。
            trigger_run: 保存参数后是否立即重跑一次 EW。
        """
        if updates:
            payload = dict(updates)
            payload["trigger_run"] = bool(trigger_run)
            return _unwrap_or_error(client.post("/api/ew/params", payload))
        params = client.get("/api/ew/params")
        files = client.get("/api/ew/forecast-files")
        return {
            "ok": bool(params.get("ok")),
            "params": params.get("data"),
            "available_forecast_files": files.get("data") if files.get("ok") else [],
        }

    @mcp.tool(annotations=_ann_compute("执行 EW 96 点预警与 CHP 推演"))
    def pas_ew_run(scenario: str = "", source: str = "manual") -> dict[str, Any]:
        """[触发计算] 立即执行一次未来 24h 96 点 EW 态势预警与电-氢-热 CHP 耦合推演（manual/restore_live 将自动解除离线典型日演练锁）。

        Args:
            scenario: 可选预测演变剧本（auto / polar_day_clear / blizzard_transit / polar_night / katabatic_cutout / extreme_cold_calm）。
            source: 运行来源标记（默认 manual）。
        """
        payload: dict[str, Any] = {"source": source or "manual"}
        if scenario:
            payload["scenario"] = scenario
        resp = client.post("/api/ew/run", payload)
        if not resp.get("ok"):
            return _unwrap_or_error(resp)
        home = dict(resp.get("data") or {})
        home.pop("points", None)
        home.pop("history", None)
        return {"ok": True, "ew_run_id": resp.get("ew_run_id"), "data": home}

    # =========================================================================
    # 六、站内 AGC / 能量调度安全审批与闭环联动（pas_dispatch_*）
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("AGC/调度联动总览与可控台账"))
    def pas_dispatch_overview(
        status: Literal["all", "draft", "pending_approval", "approved", "dispatched", "dry_run_verified", "rejected", "revoked"] = "all",
        limit: int = 50,
    ) -> dict[str, Any]:
        """[只读] 获取 AGC/能量调度联动总览：AGC 开闭环连通态、Schedule 计划态、可控与 AGC 闭锁设备边界台账、指令审批队列及审计流水。"""
        return _unwrap_or_error(client.get("/api/dispatch/overview", {"status": status, "limit": max(1, min(200, int(limit)))}))

    @mcp.tool(annotations=_ann_compute("从 CA/EW 自动生成调控草案"))
    def pas_dispatch_generate_drafts(actor: str = "AI-Assistant") -> dict[str, Any]:
        """[触发计算] 根据最新 CA 安全风险与 EW 电-氢-热 CHP 调度建议，自动生成待审批控制指令草案（仅入待审队列，不会直接控机）。"""
        return _unwrap_or_error(client.post("/api/dispatch/generate", {"actor": actor}))

    @mcp.tool(annotations=_ann_compute("创建待审批控制指令草案"))
    def pas_dispatch_create_order(
        device_name: str,
        action_type: Literal["shed_flexible_load", "start_diesel", "start_fuel_cell", "start_electrolyzer", "adjust_storage"],
        target_kw: float,
        reason: str = "",
        effective_window: str = "立即",
        priority: Literal["critical", "high", "medium"] = "high",
        actor: str = "AI-Assistant",
    ) -> dict[str, Any]:
        """[触发计算] 创建一条结构化控制指令草案并提交至待审批队列（自动执行 Safety Guard 物理边界与 AGC 闭锁初审，不直接下发设备）。

        Args:
            device_name: 目标可控设备名称（须与 pas_dispatch_overview 中 controllable_devices 一致）。
            action_type: 调控动作类型。
            target_kw: 目标有功功率设定值 (kW)。
            reason: 调度原因说明。
            effective_window: 建议执行时机。
            priority: 优先级（critical / high / medium）。
            actor: 发起人标识。
        """
        return _unwrap_or_error(
            client.post(
                "/api/dispatch/orders",
                {
                    "source_module": "AI-MCP",
                    "device_name": device_name,
                    "action_type": action_type,
                    "target_kw": float(target_kw),
                    "reason": reason,
                    "effective_window": effective_window,
                    "priority": priority,
                    "status": "pending_approval",
                    "actor": actor,
                },
            )
        )

    @mcp.tool(annotations=_ann_high_risk_control("审批/签发/下发单条控机指令"))
    def pas_dispatch_transition_order(
        order_id: int,
        action: Literal["submit", "approve", "reject", "revoke", "dispatch"],
        actor: str = "值班调度员",
        note: str = "",
    ) -> dict[str, Any]:
        """[高危·控机] 对单条控制指令执行安全审批流状态跃迁或下发（强制经过物理边界、AGC fail-closed 闭锁与双人复核门禁，调用前须经值班员明确确认）。

        Args:
            order_id: 指令单号。
            action: submit（送审）/ approve（批准）/ reject（驳回）/ revoke（撤销）/ dispatch（签发下发或 Dry-Run 仿真校核）。
            actor: 操作员姓名/角色。
            note: 审批或执行备注。
        """
        return _unwrap_or_error(
            client.post(
                f"/api/dispatch/orders/{int(order_id)}/transition",
                {"action": action, "actor": actor, "note": note},
            )
        )

    @mcp.tool(annotations=_ann_high_risk_control("批量审批/签发/撤销控机指令"))
    def pas_dispatch_batch_transition(
        order_ids: list[int],
        action: Literal["approve", "reject", "revoke", "dispatch"],
        actor: str = "值班调度员",
        note: str = "",
    ) -> dict[str, Any]:
        """[高危·控机] 批量对多条控制指令执行批准/驳回/撤销/签发（逐条经过 Safety Guard 强检，高危控机动作调用前须经值班员确认）。"""
        return _unwrap_or_error(
            client.post(
                "/api/dispatch/orders/batch",
                {"order_ids": [int(x) for x in order_ids], "action": action, "actor": actor, "note": note},
            )
        )

    @mcp.tool(annotations=_ann_readonly("导出标准控制协议 JSON 报文"))
    def pas_dispatch_export_package(order_id: int) -> dict[str, Any]:
        """[只读] 导出指定控制指令的标准协议 JSON 控制报文（PAS-AGC-SCHEDULE-CTRL-V1），用于联调核对或交由站内 AGC 执行。"""
        return _unwrap_or_error(client.get(f"/api/dispatch/orders/{int(order_id)}/export"))

    @mcp.tool(annotations=_ann_high_risk_control("修改控机联动模式与安全门禁策略"))
    def pas_dispatch_update_config(
        control_mode: Literal["dry_run", "semi_auto", "closed_loop_reserved"] | None = None,
        require_approval: bool | None = None,
        dual_person_review: bool | None = None,
        enforce_agc_lock_guard: bool | None = None,
        enforce_power_bounds: bool | None = None,
        max_load_shed_kw: float | None = None,
        webhook_url: str | None = None,
    ) -> dict[str, Any]:
        """[高危·控机] 修改 AGC/能量调度联动模式（Dry-Run / 半自动 / 闭环预留）、安全门禁开关（审批/双人复核/AGC 闭锁/边界）或外部 Webhook 回调地址。"""
        payload: dict[str, Any] = {}
        if control_mode is not None:
            payload["control_mode"] = control_mode
        if require_approval is not None:
            payload["require_approval"] = 1 if require_approval else 0
        if dual_person_review is not None:
            payload["dual_person_review"] = 1 if dual_person_review else 0
        if enforce_agc_lock_guard is not None:
            payload["enforce_agc_lock_guard"] = 1 if enforce_agc_lock_guard else 0
        if enforce_power_bounds is not None:
            payload["enforce_power_bounds"] = 1 if enforce_power_bounds else 0
        if max_load_shed_kw is not None:
            payload["max_load_shed_kw"] = float(max_load_shed_kw)
        if webhook_url is not None:
            payload["webhook_url"] = webhook_url
        return _unwrap_or_error(client.post("/api/dispatch/config", payload))

    # =========================================================================
    # 七、多历史典型日模板库与离线实操演练（pas_templates_*）
    # =========================================================================

    @mcp.tool(annotations=_ann_readonly("查询历史典型日模板库目录"))
    def pas_templates_list(
        tag: Literal["all", "polar_day", "polar_night", "blizzard", "extreme_cold", "custom"] = "all",
    ) -> dict[str, Any]:
        """[只读] 列出历史典型日模板库清单（极昼高光伏、暴风雪强风、极寒高采暖、极夜低光及现场沉淀断面摘要）。"""
        return _unwrap_or_error(client.get("/api/templates", {"tag": tag, "auto_discover": "1"}))

    @mcp.tool(annotations=_ann_compute("扫描历史预测库自动挖掘四大极值日"))
    def pas_templates_discover(force: bool = True) -> dict[str, Any]:
        """[触发计算] 扫描秦岭站真实历史预测库（按 MAX(run_id) 去重），自动挖掘更新四大极地极端典型日模板。"""
        return _unwrap_or_error(client.post("/api/templates/discover", {"force": bool(force)}))

    @mcp.tool(annotations=_ann_compute("沉淀当前在线断面为演练模板"))
    def pas_templates_capture_live(
        name: str,
        tag: Literal["custom", "polar_day", "polar_night", "blizzard", "extreme_cold"] = "custom",
        training_notes: str = "",
    ) -> dict[str, Any]:
        """[触发计算] 将当前最新在线运行的 EW 96 点断面、气象与储氢初态一键沉淀为自定义仿真演练模板。"""
        return _unwrap_or_error(
            client.post("/api/templates/capture", {"name": name, "tag": tag, "training_notes": training_notes})
        )

    @mcp.tool(annotations=_ann_write_config("加锁载入典型日模板离线演练"))
    def pas_templates_replay(template_id: int) -> dict[str, Any]:
        """[高危·写配置] 将指定历史典型日模板载入 EW 开展 96 点离线演练，并开启演练保护锁暂停后台周期覆盖（演练结束后需调 pas_templates_restore_live 恢复在线）。"""
        resp = client.post(f"/api/templates/{int(template_id)}/replay", {})
        if not resp.get("ok"):
            return _unwrap_or_error(resp)
        data = dict(resp.get("data") or {})
        if isinstance(data.get("home"), dict):
            data["home"] = {k: v for k, v in data["home"].items() if k not in ("points", "history")}
        return {"ok": True, "data": data}

    @mcp.tool(annotations=_ann_write_config("解除演练锁并恢复实时在线预测"))
    def pas_templates_restore_live() -> dict[str, Any]:
        """[高危·写配置] 解除离线典型日演练保护锁，立即恢复秦岭站实时在线三大预测库并重算 EW。"""
        resp = client.post("/api/ew/run", {"source": "restore_live"})
        if not resp.get("ok"):
            return _unwrap_or_error(resp)
        home = dict(resp.get("data") or {})
        home.pop("points", None)
        home.pop("history", None)
        return {"ok": True, "ew_run_id": resp.get("ew_run_id"), "restored_live": True, "data": home}

    # =========================================================================
    # 八、通用受控扩展工具（pas_api_request）
    # =========================================================================

    @mcp.tool(annotations=_ann_high_risk_control("通用 PAS REST API 受控调用"))
    def pas_api_request(
        method: Literal["GET", "POST"],
        path: str,
        params: dict[str, Any] | None = None,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """[高危·控机] 通用 PAS REST API 调用入口（仅允许 /api/ 前缀，POST 请求可能修改配置或触发控机审批，请优先使用专用工具）。

        Args:
            method: GET 或 POST。
            path: 必须以 '/api/' 开头（如 '/api/se/prefilter/overview'、'/api/ca/logs'）。
            params: GET 查询参数字典。
            payload: POST JSON 请求体。
        """
        clean = str(path or "").strip()
        if not clean.startswith("/api/"):
            return {"ok": False, "error": "仅允许调用 /api/ 前缀的 PAS 接口路径"}
        if method == "GET":
            return _unwrap_or_error(client.get(clean, params))
        return _unwrap_or_error(client.post(clean, payload or {}))

    # =========================================================================
    # 九、MCP Resources（只读实时上下文资源）
    # =========================================================================

    @mcp.resource("pas://status/pipeline", mime_type="application/json")
    def resource_pipeline_status() -> str:
        """PAS 全平台 SE→LF→CA→EW 实时态势、告警与调度待办摘要。"""
        return _dump_json(pas_pipeline_status(include_trends=False))

    @mcp.resource("pas://status/weather", mime_type="application/json")
    def resource_weather_current() -> str:
        """南极秦岭站当前气象条件与风光储耦合出力。"""
        return _dump_json(client.get("/api/weather/current"))

    @mcp.resource("pas://ew/coupling", mime_type="application/json")
    def resource_ew_coupling() -> str:
        """未来 24h 氢能与电-热-冷 CHP 耦合维生结果及热电联供调度建议。"""
        return _dump_json(pas_ew_coupling(include_points=False))

    @mcp.resource("pas://dispatch/overview", mime_type="application/json")
    def resource_dispatch_overview() -> str:
        """站内 AGC / Schedule 连通态、可控与闭锁设备边界及审批队列。"""
        return _dump_json(client.get("/api/dispatch/overview", {"limit": 30}))

    @mcp.resource("pas://templates/list", mime_type="application/json")
    def resource_templates_list() -> str:
        """极地多历史典型日模板库目录。"""
        return _dump_json(client.get("/api/templates", {"auto_discover": "1"}))

    @mcp.resource("pas://system/health", mime_type="application/json")
    def resource_system_health() -> str:
        """四库健康体检、数据源路径及当前工作目录配置。"""
        return _dump_json(pas_system_health())

    # =========================================================================
    # 十、MCP Prompts（开箱即用的值班运维提示模板）
    # =========================================================================

    @mcp.prompt()
    def pas_shift_handover(operator_name: str = "值班调度员") -> str:
        """生成南极秦岭站 PAS 交接班全网巡检与未来 24h 风险简报。"""
        return (
            f"请作为南极秦岭站微电网调度助手，为「{operator_name}」生成一份精炼、数据准确的交接班巡检报告：\n"
            "1. 调用 pas_pipeline_status 与 pas_system_health，核查 SE→LF→CA→EW 四级是否同步、四库与预测源是否健康；\n"
            "2. 调用 pas_ew_coupling，对比汇报未来 24h 纯电储 / 电-氢联合 / 电-氢-热 CHP 协同维生时长、储氢罐消耗与余热采暖收益；\n"
            "3. 调用 pas_ca_risks(severity='critical') 与 pas_dispatch_overview(status='pending_approval')，列出当前最高危风险与待审批控制指令；\n"
            "4. 按「运行结论 → 关键指标表 → 重点风险与处置建议 → 待办交接项」四段输出，严禁编造任何未从工具获取的数值。"
        )

    @mcp.prompt()
    def pas_risk_to_dispatch(focus: str = "绿电触底与越限风险") -> str:
        """从最新 CA/EW 风险自动生成并审核 AGC/能量调度控制预案（高危控机动作需人工确认）。"""
        return (
            f"请围绕「{focus}」完成一次风险诊断到调控预案的安全闭环分析：\n"
            "1. 先调用 pas_ca_risks 与 pas_ew_coupling 获取最新高危风险与热电联供建议；\n"
            "2. 调用 pas_dispatch_overview 检查 AGC 实时开闭环态、15 台可控设备物理边界及 fail-closed 闭锁清单；\n"
            "3. 如需补充草案，调用 pas_dispatch_generate_drafts 生成待审批工单，并逐条解释每条指令的物理边界安全门禁结果；\n"
            "4. 未经值班员明确确认前，只生成草案并导出报文预览，不要擅自调用 [高危·控机] 工具执行 approve 或 dispatch。"
        )

    @mcp.prompt()
    def pas_polar_drill(scenario_tag: str = "blizzard") -> str:
        """使用历史典型日模板库开展极地极端天气离线演练与复盘指导。"""
        return (
            f"请带领值班员开展一次「{scenario_tag}」极地极端工况离线仿真演练：\n"
            "1. 调用 pas_templates_list(tag=...) 查找对应真实历史极值典型日（若无则先调 pas_templates_discover 挖掘）；\n"
            "2. 调用 pas_templates_replay(template_id) 加锁载入 EW 离线演练，并调用 pas_ew_coupling 与 pas_ew_risks 分析该极端日下的电-氢-热维生极限与越限风险；\n"
            "3. 给出分时段操作预案（何时柔性削减电采暖、何时启燃料电池 CHP、何时提前预热柴发）；\n"
            "4. 演练结束后提醒值班员调用 pas_templates_restore_live 解除演练锁并恢复秦岭站实时在线预测。"
        )

    return mcp


class PasStreamableHttpHandler:
    """符合 MCP 2025-03-26 Streamable HTTP 规范的同步 JSON-RPC 分发器。

    直接挂载在 PAS Web 的 ``POST /mcp`` 与 ``POST /api/mcp``，复用进程内 ``PasWebApp``，
    支持 ``initialize``、``notifications/initialized``、``ping``、``tools/list``、``tools/call``、
    ``resources/list``、``resources/read``、``prompts/list``、``prompts/get`` 及批量请求。
    """

    def __init__(self, web_app: Any) -> None:
        self.mcp = create_pas_mcp_server(web_app=web_app)
        self._lock = threading.Lock()
        self._sessions: dict[str, float] = {}
        # 预构建只读工具表与 tools/list 缓存，避免每次调用反复反射 Pydantic Schema
        self._tools_by_name: dict[str, Any] = {}
        self._cached_tools_list: list[dict[str, Any]] = []
        for t in self.mcp._tool_manager.list_tools():
            self._tools_by_name[t.name] = t
            meta = _classify_tool_risk(t.name, t.annotations)
            self._cached_tools_list.append(
                {
                    "name": t.name,
                    "description": t.description or "",
                    "inputSchema": t.parameters or {"type": "object", "properties": {}},
                    "annotations": meta["annotations"],
                }
            )

    def _prune_sessions(self) -> None:
        now = time.monotonic()
        expired = [sid for sid, ts in self._sessions.items() if now - ts > 3600.0]
        for sid in expired:
            self._sessions.pop(sid, None)

    def _new_session(self) -> str:
        sid = uuid.uuid4().hex
        with self._lock:
            self._prune_sessions()
            self._sessions[sid] = time.monotonic()
        return sid

    def close_session(self, session_id: str | None) -> bool:
        if not session_id:
            return False
        with self._lock:
            return self._sessions.pop(session_id.strip(), None) is not None

    @staticmethod
    def _jsonrpc_error(req_id: Any, code: int, message: str, data: Any = None) -> dict[str, Any]:
        err: dict[str, Any] = {"code": code, "message": message}
        if data is not None:
            err["data"] = data
        return {"jsonrpc": "2.0", "id": req_id, "error": err}

    def _run_coro(self, coro: Any) -> Any:
        loop = asyncio.new_event_loop()
        try:
            return loop.run_until_complete(coro)
        finally:
            loop.close()

    def _handle_single(self, msg: Any, session_id: str | None) -> tuple[dict[str, Any] | None, str | None]:
        if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or "method" not in msg:
            return self._jsonrpc_error(None, -32600, "Invalid JSON-RPC 2.0 request"), session_id
        req_id = msg.get("id")
        method = str(msg.get("method") or "")
        params = msg.get("params") or {}
        if not isinstance(params, dict):
            return self._jsonrpc_error(req_id, -32602, "params must be an object"), session_id

        # 通知类消息（无 id）按规范不返回 JSON-RPC body
        if method == "notifications/initialized" or (method.startswith("notifications/") and req_id is None):
            return None, session_id

        try:
            if method == "initialize":
                new_sid = session_id or self._new_session()
                client_ver = str(params.get("protocolVersion") or MCP_PROTOCOL_VERSION)
                return (
                    {
                        "jsonrpc": "2.0",
                        "id": req_id,
                        "result": {
                            "protocolVersion": MCP_PROTOCOL_VERSION if client_ver >= "2025-03-26" else client_ver,
                            "capabilities": {
                                "tools": {"listChanged": False},
                                "resources": {"subscribe": False, "listChanged": False},
                                "prompts": {"listChanged": False},
                            },
                            "serverInfo": {
                                "name": MCP_SERVER_NAME,
                                "version": MCP_SERVER_VERSION,
                            },
                            "instructions": MCP_INSTRUCTIONS,
                        },
                    },
                    new_sid,
                )

            if method == "ping":
                return {"jsonrpc": "2.0", "id": req_id, "result": {}}, session_id

            if method == "tools/list":
                return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": self._cached_tools_list}}, session_id

            if method == "tools/call":
                tool_name = str(params.get("name") or "").strip()
                arguments = params.get("arguments") or {}
                if not tool_name:
                    return self._jsonrpc_error(req_id, -32602, "Missing required parameter: name"), session_id
                if not isinstance(arguments, dict):
                    return self._jsonrpc_error(req_id, -32602, "arguments must be an object"), session_id
                tool_obj = self._tools_by_name.get(tool_name)
                if tool_obj is None:
                    return self._jsonrpc_error(req_id, -32602, f"Unknown tool: {tool_name}"), session_id

                # 快路径：同步 MCP 工具直接做参数校验并同步执行，避免每次在 Windows 上建/拆 ProactorEventLoop
                if not getattr(tool_obj, "is_async", True) and callable(getattr(tool_obj, "fn", None)):
                    fn_meta = getattr(tool_obj, "fn_metadata", None)
                    arg_model = getattr(fn_meta, "arg_model", None) if fn_meta is not None else None
                    if arg_model is not None:
                        validated = arg_model.model_validate(arguments)
                        call_kwargs = {
                            k: getattr(validated, k)
                            for k in getattr(arg_model, "model_fields", {}).keys()
                        }
                        out = tool_obj.fn(**call_kwargs)
                    else:
                        out = tool_obj.fn(**arguments)
                    structured = out if isinstance(out, dict) else {"result": out}
                    content_list = [{"type": "text", "text": _dump_json(structured)}]
                    is_err = bool(isinstance(structured, dict) and structured.get("ok") is False)
                    result_body: dict[str, Any] = {
                        "content": content_list,
                        "isError": is_err,
                        "structuredContent": structured,
                    }
                    return {"jsonrpc": "2.0", "id": req_id, "result": result_body}, session_id

                raw = self._run_coro(self.mcp.call_tool(tool_name, arguments))
                structured: Any = None
                if isinstance(raw, tuple) and len(raw) == 2:
                    blocks, structured = raw
                else:
                    blocks = raw
                content_list = []
                for b in blocks or []:
                    b_type = getattr(b, "type", "text")
                    if b_type == "text":
                        content_list.append({"type": "text", "text": str(getattr(b, "text", ""))})
                    else:
                        content_list.append(b.model_dump() if hasattr(b, "model_dump") else {"type": "text", "text": str(b)})
                if not content_list and structured is not None:
                    content_list.append({"type": "text", "text": _dump_json(structured)})
                is_err = bool(isinstance(structured, dict) and structured.get("ok") is False)
                result_body = {"content": content_list, "isError": is_err}
                if isinstance(structured, dict):
                    result_body["structuredContent"] = structured
                return {"jsonrpc": "2.0", "id": req_id, "result": result_body}, session_id

            if method == "resources/list":
                res_out = [
                    {
                        "uri": str(r.uri),
                        "name": r.name,
                        "description": (r.description or "").strip(),
                        "mimeType": r.mime_type or "application/json",
                    }
                    for r in self.mcp._resource_manager.list_resources()
                ]
                return {"jsonrpc": "2.0", "id": req_id, "result": {"resources": res_out}}, session_id

            if method == "resources/read":
                uri = str(params.get("uri") or "").strip()
                if not uri:
                    return self._jsonrpc_error(req_id, -32602, "Missing required parameter: uri"), session_id
                blocks = self._run_coro(self.mcp.read_resource(uri))
                contents = [
                    {
                        "uri": uri,
                        "mimeType": getattr(b, "mime_type", None) or "application/json",
                        "text": str(getattr(b, "content", getattr(b, "text", ""))),
                    }
                    for b in (blocks or [])
                ]
                return {"jsonrpc": "2.0", "id": req_id, "result": {"contents": contents}}, session_id

            if method == "prompts/list":
                prompts_out = [
                    {
                        "name": p.name,
                        "description": (p.description or "").strip(),
                        "arguments": [
                            {
                                "name": a.name,
                                "description": a.description or "",
                                "required": bool(a.required),
                            }
                            for a in (p.arguments or [])
                        ],
                    }
                    for p in self.mcp._prompt_manager.list_prompts()
                ]
                return {"jsonrpc": "2.0", "id": req_id, "result": {"prompts": prompts_out}}, session_id

            if method == "prompts/get":
                pname = str(params.get("name") or "").strip()
                pargs = params.get("arguments") or {}
                if not pname:
                    return self._jsonrpc_error(req_id, -32602, "Missing required parameter: name"), session_id
                pres = self._run_coro(self.mcp.get_prompt(pname, pargs))
                msgs = [
                    {
                        "role": str(m.role),
                        "content": {
                            "type": getattr(m.content, "type", "text"),
                            "text": str(getattr(m.content, "text", "")),
                        },
                    }
                    for m in (pres.messages or [])
                ]
                return (
                    {
                        "jsonrpc": "2.0",
                        "id": req_id,
                        "result": {"description": pres.description or "", "messages": msgs},
                    },
                    session_id,
                )

            return self._jsonrpc_error(req_id, -32601, f"Method not found: {method}"), session_id
        except Exception as exc:
            return self._jsonrpc_error(req_id, -32603, f"Internal MCP error: {exc}"), session_id

    def handle_post(self, raw_body: bytes, session_id: str | None = None) -> tuple[int, dict[str, str], bytes]:
        """处理 Streamable HTTP POST JSON-RPC 请求（单条或批处理），返回 (status, headers, body_bytes)。"""
        try:
            payload = json.loads(raw_body.decode("utf-8")) if raw_body else None
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            err = self._jsonrpc_error(None, -32700, f"Parse error: {exc}")
            return 400, {"MCP-Protocol-Version": MCP_PROTOCOL_VERSION}, json.dumps(err, ensure_ascii=False).encode("utf-8")

        cur_sid = (session_id or "").strip() or None
        if cur_sid:
            with self._lock:
                self._sessions[cur_sid] = time.monotonic()

        headers = {"MCP-Protocol-Version": MCP_PROTOCOL_VERSION}
        if isinstance(payload, list):
            if not payload:
                err = self._jsonrpc_error(None, -32600, "Empty batch request")
                return 400, headers, json.dumps(err, ensure_ascii=False).encode("utf-8")
            responses = []
            for item in payload:
                resp, cur_sid = self._handle_single(item, cur_sid)
                if resp is not None:
                    responses.append(resp)
            if cur_sid:
                headers["Mcp-Session-Id"] = cur_sid
            if not responses:
                return 202, headers, b""
            return 200, headers, json.dumps(responses, ensure_ascii=False, default=str).encode("utf-8")

        resp, cur_sid = self._handle_single(payload, cur_sid)
        if cur_sid:
            headers["Mcp-Session-Id"] = cur_sid
        if resp is None:
            return 202, headers, b""
        return 200, headers, json.dumps(resp, ensure_ascii=False, default=str).encode("utf-8")


def _build_in_process_app(
    config_path: str | Path | None = None,
    workspace_root: str | Path | None = None,
    runtime: str | None = None,
    scenario: str | None = None,
) -> Any:
    """当用户指定 --config 或工作区/场景参数时，在进程内初始化 PasWebApp 供 MCP 离线直连。"""
    from .cli import _build_scheduler
    from .web import PasWebApp

    sched, repo = _build_scheduler(
        config_path,
        workspace_root=workspace_root,
        runtime=runtime,
        scenario=scenario,
    )
    static_root = Path(__file__).resolve().parents[1] / "web"
    return PasWebApp(sched.config, repo, scheduler=sched, static_root=static_root)


def get_mcp_catalog_summary() -> dict[str, Any]:
    """返回 MCP 服务完整能力清单、风险分类统计与 Streamable HTTP / stdio 接入示例。"""
    base_url = (os.environ.get("PAS_MCP_BASE_URL") or _default_base_url()).rstrip("/")
    mcp_host = get_host()
    mcp_port = get_port("mcp")
    srv = create_pas_mcp_server(base_url=base_url)
    tools = []
    risk_counts = {"read_only": 0, "compute": 0, "high_risk_write": 0, "high_risk_control": 0}
    for t in srv._tool_manager.list_tools():
        meta = _classify_tool_risk(t.name, t.annotations)
        risk_counts[meta["risk_level"]] = risk_counts.get(meta["risk_level"], 0) + 1
        tools.append(
            {
                "name": t.name,
                "module": meta["module"],
                "risk_level": meta["risk_level"],
                "risk_badge": meta["risk_badge"],
                "is_high_risk": meta["is_high_risk"],
                "annotations": meta["annotations"],
                "description": (t.description or "").splitlines()[0].strip(),
            }
        )
    resources = [
        {"uri": str(r.uri), "name": r.name, "description": (r.description or "").strip()}
        for r in srv._resource_manager.list_resources()
    ]
    prompts = [
        {"name": p.name, "description": (p.description or "").strip()}
        for p in srv._prompt_manager.list_prompts()
    ]
    return {
        "server_name": MCP_SERVER_NAME,
        "version": MCP_SERVER_VERSION,
        "protocol_version": MCP_PROTOCOL_VERSION,
        "recommended_transport": "streamable-http",
        "embedded_endpoints": {
            "primary": "POST /mcp",
            "alias": "POST /api/mcp",
            "session_close": "DELETE /mcp",
            "local_url": f"{base_url}/mcp",
            "local_api_url": f"{base_url}/api/mcp",
        },
        "transports": ["streamable-http", "stdio", "sse"],
        "tools_count": len(tools),
        "risk_counts": risk_counts,
        "resources_count": len(resources),
        "prompts_count": len(prompts),
        "tools": tools,
        "resources": resources,
        "prompts": prompts,
        "commands": {
            "embedded_streamable_http": f"{base_url}/mcp (随 PAS Web 同端口启动，无需另起进程)",
            "standalone_streamable_http": f"python -m pas.mcp_server --transport streamable-http --host {mcp_host} --port {mcp_port} --base-url {base_url}",
            "stdio": f"python -m pas.mcp_server --transport stdio --base-url {base_url}",
        },
    }


def _maybe_daemonize(
    service_name: str,
    *,
    module: str,
    argv: list[str],
    cwd: Path,
    log_dir: Path,
    url_hint: str = "",
) -> tuple[bool, list[str]]:
    """优先调用上级公共 web_daemon.py，缺失时平滑回退到前台运行。"""
    import importlib.util

    project_root = Path(__file__).resolve().parent.parent
    for candidate in (project_root.parent / "web_daemon.py", project_root / "web_daemon.py"):
        if candidate.is_file():
            mod_key = "_codex_web_daemon"
            mod = sys.modules.get(mod_key)
            cached = getattr(mod, "__file__", None) if mod is not None else None
            if mod is None or not cached or Path(cached).resolve() != candidate.resolve():
                spec = importlib.util.spec_from_file_location(mod_key, candidate)
                if spec is not None and spec.loader is not None:
                    loaded = importlib.util.module_from_spec(spec)
                    sys.modules[mod_key] = loaded
                    spec.loader.exec_module(loaded)
                    mod = loaded
            fn = getattr(mod, "maybe_daemonize", None)
            if callable(fn):
                return fn(
                    service_name,
                    module=module,
                    argv=argv,
                    cwd=cwd,
                    log_dir=log_dir,
                    url_hint=url_hint,
                )
    cleaned = [tok for tok in argv if tok not in {"--daemon", "--background", "--foreground"}]
    return False, cleaned


def build_parser() -> argparse.ArgumentParser:
    """构建 MCP 服务命令行参数解析器。"""
    from .config import add_workspace_arguments

    default_base_url = _default_base_url()
    default_host = get_host()
    default_port = get_port("mcp")
    parser = argparse.ArgumentParser(description="PAS 在线分析平台标准 MCP 服务")
    parser.add_argument(
        "--transport",
        choices=("streamable-http", "stdio", "sse"),
        default=os.environ.get("PAS_MCP_TRANSPORT", "streamable-http"),
        help="MCP 传输协议（推荐并默认 streamable-http，可选 stdio / sse）",
    )
    parser.add_argument(
        "--base-url",
        default=None,
        help=f"PAS Web 服务地址（HTTP 代理模式，未指定时默认 {default_base_url}）",
    )
    parser.add_argument("--config", default=None, help="可选：直接指定 PAS 配置文件路径进入进程内直连模式")
    add_workspace_arguments(parser)
    parser.add_argument("--host", default=None, help=f"streamable-http / sse 监听地址（未指定时默认使用 config.py：{default_host}）")
    parser.add_argument("--port", type=int, default=None, help=f"streamable-http / sse 监听端口（未指定时默认使用 config.py：{default_port}）")
    parser.add_argument("--timeout", type=float, default=30.0, help="HTTP 代理超时时间（秒）")
    parser.add_argument("--list-tools", action="store_true", help="仅打印可用 MCP Tools / Resources / Prompts 清单并退出")
    parser.add_argument("--daemon", "--background", dest="daemon", action="store_true", help="仅 HTTP/SSE 网络传输模式有效：强制转入后台脱离终端运行")
    parser.add_argument("--foreground", dest="foreground", action="store_true", help="强制留在前台运行（便于控制台调试）")
    return parser


def main(argv: list[str] | None = None) -> int:
    from .config import DEFAULT_CONFIG_FILE, extract_workspace_options

    raw_argv = list(sys.argv[1:] if argv is None else argv)
    parser = build_parser()
    args = parser.parse_args(raw_argv)
    workspace_options = extract_workspace_options(args)

    if args.list_tools:
        print(_dump_json(get_mcp_catalog_summary()))
        return 0

    resolved_base_url = (args.base_url or os.environ.get("PAS_MCP_BASE_URL") or _default_base_url()).rstrip("/")
    resolved_host = get_host(args.host)
    if args.port is None:
        resolved_port = get_port("mcp")
    elif not isinstance(args.port, bool) and int(args.port) == 0:
        resolved_port = 0
    else:
        resolved_port = get_port("mcp", override=args.port)

    # 仅 HTTP/SSE 网络传输模式允许转后台，stdio 模式严禁脱离控制台
    if args.transport != "stdio":
        project_root = Path(__file__).resolve().parent.parent
        url_hint = f"http://{resolved_host}:{resolved_port}/mcp" if resolved_port else f"http://{resolved_host}/mcp"
        daemonized, _ = _maybe_daemonize(
            "pas_mcp",
            module="pas.mcp_server",
            argv=raw_argv,
            cwd=project_root,
            log_dir=project_root / "log",
            url_hint=url_hint,
        )
        if daemonized:
            return 0

    web_app = None
    has_ws_override = any(v is not None for v in workspace_options.values())
    if args.config or has_ws_override:
        web_app = _build_in_process_app(
            args.config or DEFAULT_CONFIG_FILE,
            **workspace_options,
        )

    mcp = create_pas_mcp_server(
        base_url=resolved_base_url,
        web_app=web_app,
        host=resolved_host,
        port=resolved_port,
        timeout=args.timeout,
    )
    if args.transport != "stdio":
        print(
            f"[PAS MCP] listening transport={args.transport} http://{resolved_host}:{resolved_port}/mcp backend={args.config or resolved_base_url}",
            file=sys.stderr,
        )
    mcp.run(transport=args.transport)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
