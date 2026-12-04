"""PAS DeepSeek + Agent Harness AI 助手自动化测试。

覆盖：
1. 配置持久化、API Key 全链路脱敏与环境变量回退；
2. 离线本地 Harness 兜底调用真实进程内 MCP 工具与会话管理；
3. Mock DeepSeek 多步 ReAct 工具调用、deepseek-reasoner 思考链与真实工具回喂；
4. 高危写配置 / 控机安全门禁（HITL 拦截、拒绝与批准续跑）及真实 HTTP SSE 流式端点。
"""

from __future__ import annotations

import concurrent.futures
import json
import threading
import time
from pathlib import Path
from urllib import request as urllib_request

from pas.ai_harness import PasAiHarness
from pas.db import Repository
from pas.web import PasWebApp, serve
from tests.test_advanced_features import _seed_workspace


class _FakeDeepSeekClient:
    """按预设剧本吐出流式事件的 Mock DeepSeek 客户端，用于确定性验证 Harness 状态机。"""

    def __init__(self, script: list[list[dict]], recorded_calls: list[dict]) -> None:
        self._script = script
        self._recorded = recorded_calls

    def stream_completion(self, *, messages, tools=None, temperature=0.2):
        self._recorded.append({"messages": list(messages), "tools_count": len(tools or [])})
        idx = len(self._recorded) - 1
        step_events = self._script[min(idx, len(self._script) - 1)]
        for ev in step_events:
            yield ev

    def test_connection(self):
        return {"ok": True, "model": "deepseek-chat", "reply": "OK", "latency_ms": 12.3}


def _make_app(tmp_path: Path, *, script: list[list[dict]] | None = None, recorded: list[dict] | None = None):
    _seed_workspace(tmp_path)
    repo = Repository(tmp_path / "pas.db")
    repo.initialize()

    class _Cfg:
        kernel_root = tmp_path
        tasks = {"se": type("_Se", (), {"enabled": False, "period_seconds": 60})()}
        workspace_directory = tmp_path

    class _DummyScheduler:
        def shutdown(self) -> None:
            return None

    app = PasWebApp(_Cfg(), repo, scheduler=_DummyScheduler(), static_root=Path(__file__).resolve().parents[1] / "web")
    if script is not None:
        rec = recorded if recorded is not None else []
        app._ai_harness = PasAiHarness(
            app,
            llm_client_factory=lambda **kw: _FakeDeepSeekClient(script, rec),
        )
    return app, repo


def _parse_sse(raw_bytes: bytes) -> list[tuple[str, dict]]:
    text = raw_bytes.decode("utf-8")
    events: list[tuple[str, dict]] = []
    for block in text.split("\n\n"):
        block = block.strip()
        if not block:
            continue
        ev_name = "message"
        data_lines = []
        for line in block.splitlines():
            if line.startswith("event:"):
                ev_name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            events.append((ev_name, json.loads("\n".join(data_lines))))
    return events


def test_ai_config_persistence_masking_and_env_fallback(tmp_path: Path, monkeypatch):
    """验证配置保存、明文密钥脱敏（含 /api/config 防泄露）及环境变量回退。"""
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    app, repo = _make_app(tmp_path)
    try:
        st0 = app.api_get("/api/ai/status")
        assert st0["ok"] is True
        assert st0["data"]["configured"] is False
        assert st0["data"]["mode"] == "local_harness"
        assert st0["data"]["tools_count"] == 42

        # 保存密钥后对外全链路脱敏
        saved = app.api_post(
            "/api/ai/config",
            {
                "api_key": "sk-secret-deepseek-987654321",
                "base_url": "https://api.deepseek.com",
                "model": "deepseek-reasoner",
                "approval_policy": "high_risk_only",
                "max_steps": 10,
            },
        )
        assert saved["ok"] is True
        assert saved["data"]["configured"] is True
        assert saved["data"]["mode"] == "deepseek"
        assert "987654321" not in saved["data"]["api_key_masked"]
        assert saved["data"]["api_key_masked"].startswith("sk-s")

        # /api/config 也不会泄露明文密钥
        cfg_resp = app.api_get("/api/config")
        assert cfg_resp["ok"] is True
        assert "sk-secret-deepseek-987654321" not in json.dumps(cfg_resp, ensure_ascii=False)

        # 清空数据库密钥后自动回退到环境变量
        monkeypatch.setenv("DEEPSEEK_API_KEY", "sk-env-fallback-11223344")
        cleared = app.api_post("/api/ai/config", {"clear_api_key": True})
        assert cleared["ok"] is True
        assert cleared["data"]["configured"] is True
        assert cleared["data"]["key_source"] == "env"
    finally:
        repo.close()


def test_local_harness_fallback_executes_real_mcp_tools(tmp_path: Path, monkeypatch):
    """未配置 API Key 时，本地 Harness 仍调用真实进程内 MCP 工具并持久化会话。"""
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    app, repo = _make_app(tmp_path)
    try:
        # 先准备一条 EW 耦合运行结果
        app.api_post("/api/ew/run", {"source": "manual"})

        resp = app.api_post(
            "/api/ai/chat",
            {
                "message": "请分析未来 24h 氢能与热电联供 CHP 维生时长",
                "page_context": {"page_path": "/ew-green.html", "page_title": "绿电维生", "lang": "zh-CN"},
            },
        )
        assert resp["ok"] is True
        data = resp["data"]
        assert data["mode"] == "local_harness"
        assert data["session_id"]
        called = [t["name"] for t in data["tool_trace"]]
        assert "pas_ew_coupling" in called
        assert "电-氢-热" in data["content"]

        # 会话列表与删除
        sessions = app.api_get("/api/ai/sessions")
        assert sessions["ok"] is True and len(sessions["data"]) == 1
        sid = data["session_id"]
        detail = app.api_get(f"/api/ai/sessions/{sid}")
        assert detail["ok"] is True and len(detail["data"]["messages"]) == 2
        deleted = app.api_delete(f"/api/ai/sessions/{sid}")
        assert deleted["ok"] is True and deleted["data"]["deleted"] is True
    finally:
        repo.close()


def test_deepseek_harness_react_tool_loop_and_reasoning(tmp_path: Path):
    """验证 DeepSeek 多步 ReAct 工具调用、思考链透传及真实 MCP 数据回喂。"""
    recorded: list[dict] = []
    script = [
        # 第 1 步：deepseek-reasoner 思考 + 触发 EW 计算并读取耦合结果
        [
            {"type": "reasoning", "text": "先运行一次 EW 并查询电氢热耦合数据。"},
            {
                "type": "message_end",
                "content": "",
                "reasoning_content": "先运行一次 EW 并查询电氢热耦合数据。",
                "tool_calls": [
                    {"id": "call_ew_run", "type": "function", "function": {"name": "pas_ew_run", "arguments": '{"source":"manual"}'}},
                    {"id": "call_ew_cpl", "type": "function", "function": {"name": "pas_ew_coupling", "arguments": '{"include_points":false}'}},
                ],
                "usage": {"prompt_tokens": 200, "completion_tokens": 50, "total_tokens": 250},
            },
        ],
        # 第 2 步：基于真实工具结果输出最终结论
        [
            {"type": "delta", "text": "已完成 24h 氢能热电耦合分析：氢能与采暖遥测均已接通。"},
            {
                "type": "message_end",
                "content": "已完成 24h 氢能热电耦合分析：氢能与采暖遥测均已接通。",
                "reasoning_content": "",
                "tool_calls": [],
                "usage": {"prompt_tokens": 420, "completion_tokens": 40, "total_tokens": 460},
            },
        ],
    ]
    app, repo = _make_app(tmp_path, script=script, recorded=recorded)
    try:
        app.api_post("/api/ai/config", {"api_key": "sk-mock-test-key", "model": "deepseek-reasoner"})
        resp = app.api_post(
            "/api/ai/chat",
            {
                "message": "帮我重算并分析 24h 氢能热电耦合维生结果",
                "page_context": {"page_path": "/ew-green.html", "lang": "zh-CN"},
            },
        )
        assert resp["ok"] is True
        d = resp["data"]
        assert d["mode"] == "deepseek"
        assert "氢能与采暖遥测均已接通" in d["content"]
        assert "先运行一次 EW" in (d["reasoning"] or "")
        assert [t["name"] for t in d["tool_trace"]] == ["pas_ew_run", "pas_ew_coupling"]
        assert all(t["ok"] for t in d["tool_trace"])
        # 校验第 2 轮发给 DeepSeek 的 messages 中确实回喂了真实氢能耦合 JSON
        assert len(recorded) == 2
        tool_msgs = [m for m in recorded[1]["messages"] if m.get("role") == "tool"]
        assert len(tool_msgs) == 2
        assert "hydrogen_connected" in tool_msgs[1]["content"]
    finally:
        repo.close()


def test_deepseek_harness_high_risk_approval_and_http_sse(tmp_path: Path):
    """验证高危控机工具拦截审批（拒绝 + 批准双分支）与真实 HTTP SSE 流式端点。"""
    # 先准备两条真实调度工单：1 条待测试拒绝，1 条待测试批准
    recorded: list[dict] = []
    app, repo = _make_app(tmp_path, script=[], recorded=recorded)
    ord1 = app.api_post(
        "/api/dispatch/orders",
        {
            "device_name": "站区柔性电采暖负荷",
            "action_type": "shed_flexible_load",
            "target_kw": 10.0,
            "reason": "AI 审批测试-拒绝",
        },
    )["data"]
    ord2 = app.api_post(
        "/api/dispatch/orders",
        {
            "device_name": "站区柔性电采暖负荷",
            "action_type": "shed_flexible_load",
            "target_kw": 15.0,
            "reason": "AI 审批测试-批准",
        },
    )["data"]

    script = [
        # 对话 1：请求高危控机批准 ord1 -> 被拦截
        [
            {
                "type": "message_end",
                "content": "准备批准柔性削峰工单。",
                "reasoning_content": "",
                "tool_calls": [
                    {
                        "id": "call_ap_1",
                        "type": "function",
                        "function": {
                            "name": "pas_dispatch_transition_order",
                            "arguments": json.dumps({"order_id": ord1["order_id"], "action": "approve", "actor": "值班长"}),
                        },
                    }
                ],
                "usage": {},
            }
        ],
        # 拒绝后模型续跑总结
        [
            {"type": "delta", "text": "已尊重您的决定，未批准工单。"},
            {"type": "message_end", "content": "已尊重您的决定，未批准工单。", "reasoning_content": "", "tool_calls": [], "usage": {}},
        ],
        # 对话 2（经真实 HTTP SSE）：请求高危控机批准 ord2 -> 被拦截
        [
            {"type": "reasoning", "text": "核对柔性负荷物理边界后申请批准。"},
            {
                "type": "message_end",
                "content": "申请批准工单。",
                "reasoning_content": "核对柔性负荷物理边界后申请批准。",
                "tool_calls": [
                    {
                        "id": "call_ap_2",
                        "type": "function",
                        "function": {
                            "name": "pas_dispatch_transition_order",
                            "arguments": json.dumps({"order_id": ord2["order_id"], "action": "approve", "actor": "值班长"}),
                        },
                    }
                ],
                "usage": {},
            },
        ],
        # 批准后模型续跑总结
        [
            {"type": "delta", "text": f"工单 #{ord2['order_id']} 已批准完成。"},
            {"type": "message_end", "content": f"工单 #{ord2['order_id']} 已批准完成。", "reasoning_content": "", "tool_calls": [], "usage": {}},
        ],
    ]
    app._ai_harness = PasAiHarness(
        app,
        llm_client_factory=lambda **kw: _FakeDeepSeekClient(script, recorded),
    )
    app.api_post("/api/ai/config", {"api_key": "sk-mock-test-key", "model": "deepseek-chat"})

    server = serve(
        app.config,
        repo,
        app.scheduler,
        static_root=Path(__file__).resolve().parents[1] / "web",
        host="127.0.0.1",
        port=0,
        start_daemon=False,
    )
    # 复用注入了 Mock 客户端的 harness
    server.app._ai_harness = app._ai_harness
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    port = server.server_address[1]

    try:
        # 分支 A：高危控机拦截 -> 值班员拒绝
        r1 = server.app.api_post("/api/ai/chat", {"message": "批准工单1", "page_context": {"page_path": "/dispatch.html"}})
        assert r1["ok"] is True
        aps1 = r1["data"]["pending_approvals"]
        assert len(aps1) == 1
        assert aps1[0]["risk_level"] == "high_risk_control"
        assert aps1[0]["tool_name"] == "pas_dispatch_transition_order"

        rej = server.app.api_post(
            f"/api/ai/approvals/{aps1[0]['approval_id']}/decide",
            {"approved": False, "actor": "值班长"},
        )
        assert rej["ok"] is True
        assert "未批准" in rej["data"]["content"]
        # 确认 ord1 状态保持未变更，绝未被偷偷执行
        ov_after_rej = server.app.api_get("/api/dispatch/overview")["data"]["orders"]
        o1_now = next(o for o in ov_after_rej if o["order_id"] == ord1["order_id"])
        assert o1_now["status"] == ord1["status"] and o1_now["status"] != "approved"

        # 分支 B：通过真实 HTTP POST /api/ai/chat/stream 与 decide/stream 完成流式审批闭环
        req_chat = urllib_request.Request(
            f"http://127.0.0.1:{port}/api/ai/chat/stream",
            data=json.dumps({"message": "批准工单2", "page_context": {"page_path": "/dispatch.html"}}).encode("utf-8"),
            method="POST",
            headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        )
        with urllib_request.urlopen(req_chat, timeout=15) as resp:
            assert resp.status == 200
            assert "text/event-stream" in (resp.headers.get("Content-Type") or "")
            evs = _parse_sse(resp.read())
        ev_names = [e[0] for e in evs]
        assert "meta" in ev_names and "thinking" in ev_names and "approval_required" in ev_names and "done" in ev_names
        ap2_id = next(e[1]["approval_id"] for e in evs if e[0] == "approval_required")

        req_ap = urllib_request.Request(
            f"http://127.0.0.1:{port}/api/ai/approvals/{ap2_id}/decide/stream",
            data=json.dumps({"approved": True, "actor": "值班长"}).encode("utf-8"),
            method="POST",
            headers={"Content-Type": "application/json", "Accept": "text/event-stream"},
        )
        with urllib_request.urlopen(req_ap, timeout=15) as resp:
            assert resp.status == 200
            evs2 = _parse_sse(resp.read())
        ev2_names = [e[0] for e in evs2]
        assert "tool_start" in ev2_names and "tool_result" in ev2_names and "delta" in ev2_names and "done" in ev2_names
        tr2 = next(e[1] for e in evs2 if e[0] == "tool_result")
        assert tr2["ok"] is True

        # 验证 ord2 在数据库中真正变为 approved
        ov_after_ap = server.app.api_get("/api/dispatch/overview")["data"]["orders"]
        o2_now = next(o for o in ov_after_ap if o["order_id"] == ord2["order_id"])
        assert o2_now["status"] == "approved"
    finally:
        server.shutdown()
        server.server_close()
        repo.close()


def test_ai_commands_history_filter_and_delete(tmp_path: Path, monkeypatch):
    """验证历史指令查询、关键词/状态过滤、单删、批量删与清空。"""
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    app, repo = _make_app(tmp_path)
    try:
        r1 = app.api_post("/api/ai/chat", {"message": "巡检全站流水线状态"}, client_id="op-alpha")
        r2 = app.api_post("/api/ai/chat", {"message": "排查静态安全 N-1 越限风险"}, client_id="op-alpha")
        r3 = app.api_post("/api/ai/chat", {"message": "查询氢能储罐与热电耦合 KEY_UNIQUE_H2"}, client_id="op-alpha")
        assert r1["ok"] and r2["ok"] and r3["ok"]

        all_cmds = app.api_get("/api/ai/commands", client_id="op-alpha")
        assert all_cmds["ok"] is True
        assert len(all_cmds["data"]) == 3

        # 关键词检索
        kw_cmds = app.api_get("/api/ai/commands?keyword=KEY_UNIQUE_H2", client_id="op-alpha")
        assert kw_cmds["ok"] is True
        assert len(kw_cmds["data"]) == 1
        assert kw_cmds["data"][0]["run_id"] == r3["data"]["run_id"]

        # 单条删除（DELETE）
        del_one = app.api_delete(f"/api/ai/commands/{r1['data']['run_id']}", client_id="op-alpha")
        assert del_one["ok"] is True and del_one["data"]["deleted_count"] == 1
        assert len(app.api_get("/api/ai/commands", client_id="op-alpha")["data"]) == 2

        # 清空当前用户全部历史
        cleared = app.api_post("/api/ai/commands/delete", {"clear_all": True}, client_id="op-alpha")
        assert cleared["ok"] is True and cleared["data"]["deleted_count"] == 2
        assert app.api_get("/api/ai/commands", client_id="op-alpha")["data"] == []
    finally:
        repo.close()


def test_ai_live_steer_cancel_and_cross_user_isolation(tmp_path: Path):
    """验证运行中实时插入（Steer）、安全中止（Cancel）以及跨用户越权防护。"""
    step1_entered = threading.Event()
    allow_step1_finish = threading.Event()
    recorded: list[dict] = []

    class _SteerableClient:
        def __init__(self) -> None:
            self._n = 0

        def stream_completion(self, *, messages, tools=None, temperature=0.2):
            self._n += 1
            recorded.append(list(messages))
            if self._n == 1:
                step1_entered.set()
                allow_step1_finish.wait(timeout=5.0)
                yield {"type": "delta", "text": "初版结果。"}
                yield {"type": "message_end", "content": "初版结果。", "reasoning_content": "", "tool_calls": [], "usage": {}}
            else:
                # 第 2 轮应收到实时插入的补充指令
                last_user = messages[-1]["content"]
                yield {"type": "delta", "text": f"已落实补充：{last_user}"}
                yield {"type": "message_end", "content": f"已落实补充：{last_user}", "reasoning_content": "", "tool_calls": [], "usage": {}}

    app, repo = _make_app(tmp_path)
    try:
        app._ai_harness = PasAiHarness(app, llm_client_factory=lambda **kw: _SteerableClient())
        app.api_post("/api/ai/config", {"api_key": "sk-mock-steer-key", "model": "deepseek-chat"})

        result_holder: dict = {}

        def _worker():
            result_holder["res"] = app.api_post(
                "/api/ai/chat",
                {"message": "生成站区态势简报", "page_context": {"page_path": "/pas-screen.html"}},
                client_id="user-A",
            )

        t = threading.Thread(target=_worker, daemon=True)
        t.start()
        assert step1_entered.wait(timeout=5.0)

        # 获取 user-A 当前运行中的 run_id
        st_a = app.api_get("/api/ai/status", client_id="user-A")["data"]
        assert len(st_a["active_run_ids"]) == 1
        rid_a = st_a["active_run_ids"][0]

        # 验证 user-B 越权操作 user-A 任务会被拒绝 / 忽略
        bad_steer = app.api_post(f"/api/ai/runs/{rid_a}/steer", {"text": "越权插入"}, client_id="user-B")
        assert bad_steer["ok"] is False
        bad_cancel = app.api_post(f"/api/ai/runs/{rid_a}/cancel", {}, client_id="user-B")
        assert bad_cancel["ok"] is True and bad_cancel["data"]["cancelled_run_ids"] == []
        # 运行中的指令受保护不可被删除
        prot_del = app.api_delete(f"/api/ai/commands/{rid_a}", client_id="user-A")
        assert prot_del["ok"] is True and prot_del["data"]["deleted_count"] == 0 and rid_a in prot_del["data"]["skipped_working"]

        # user-A 合法插入补充指令
        good_steer = app.api_post(f"/api/ai/runs/{rid_a}/steer", {"text": "请补充储氢余量表"}, client_id="user-A")
        assert good_steer["ok"] is True and good_steer["data"]["injected"] is True

        allow_step1_finish.set()
        t.join(timeout=8.0)
        res = result_holder["res"]
        assert res["ok"] is True
        assert "请补充储氢余量表" in res["data"]["content"]
        assert len(res["data"]["steers"]) == 1
        assert len(recorded) == 2

        # 验证 Cancel：另起慢流并由 user-A 自己中止
        cancel_entered = threading.Event()

        class _SlowCancelClient:
            def stream_completion(self, *, messages, tools=None, temperature=0.2):
                cancel_entered.set()
                for idx in range(40):
                    time.sleep(0.03)
                    yield {"type": "delta", "text": f"p{idx}"}
                yield {"type": "message_end", "content": "all", "reasoning_content": "", "tool_calls": [], "usage": {}}

        app._ai_harness._llm_client_factory = lambda **kw: _SlowCancelClient()
        cancel_holder: dict = {}

        def _cancel_worker():
            cancel_holder["res"] = app.api_post("/api/ai/chat", {"message": "长任务测试"}, client_id="user-A")

        t2 = threading.Thread(target=_cancel_worker, daemon=True)
        t2.start()
        assert cancel_entered.wait(timeout=5.0)
        rid_c = app.api_get("/api/ai/status", client_id="user-A")["data"]["active_run_ids"][0]
        c_resp = app.api_post(f"/api/ai/runs/{rid_c}/cancel", {}, client_id="user-A")
        assert c_resp["ok"] is True and rid_c in c_resp["data"]["cancelled_run_ids"]
        t2.join(timeout=8.0)
        assert cancel_holder["res"]["data"]["done"]["cancelled"] is True
    finally:
        repo.close()


def test_ai_multi_user_55_concurrent_http_no_conflict(tmp_path: Path, monkeypatch):
    """验证后端支持不少于 50 人（实测 55 并发用户）通过真实 HTTP SSE 独立交互、零冲突、零串台。"""
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    app, repo = _make_app(tmp_path)
    # 预先准备真实 EW 数据，让并发工具调用真实读库
    app.api_post("/api/ew/run", {"source": "manual"})

    server = serve(
        app.config,
        repo,
        app.scheduler,
        static_root=Path(__file__).resolve().parents[1] / "web",
        host="127.0.0.1",
        port=0,
        start_daemon=False,
    )
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    port = server.server_address[1]

    num_users = 55
    barrier = threading.Barrier(num_users, timeout=15.0)

    def _run_user(i: int) -> dict:
        cid = f"operator-{i:02d}"
        prompt = f"工位{i:02d}巡检氢能与流水线状态 TAG_{i:02d}"
        barrier.wait()

        # 1. 并发发起真实 HTTP SSE 流式对话
        req = urllib_request.Request(
            f"http://127.0.0.1:{port}/api/ai/chat/stream",
            data=json.dumps({"message": prompt, "page_context": {"page_path": "/ew-green.html"}}).encode("utf-8"),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Accept": "text/event-stream",
                "X-PAS-Client-Id": cid,
            },
        )
        with urllib_request.urlopen(req, timeout=30) as resp:
            assert resp.status == 200
            evs = _parse_sse(resp.read())

        ev_map = {e[0]: e[1] for e in evs}
        assert "meta" in ev_map and "done" in ev_map, f"{cid} missing meta/done: {evs}"
        assert ev_map["meta"]["client_id"] == cid
        assert ev_map["done"]["client_id"] == cid
        run_id = ev_map["meta"]["run_id"]

        # 2. 并发读取各自历史指令，断言零串台
        req_hist = urllib_request.Request(
            f"http://127.0.0.1:{port}/api/ai/commands",
            method="GET",
            headers={"X-PAS-Client-Id": cid},
        )
        with urllib_request.urlopen(req_hist, timeout=15) as resp:
            hist = json.loads(resp.read().decode("utf-8"))
        assert hist["ok"] is True
        assert len(hist["data"]) == 1, f"{cid} expected 1 command, got {len(hist['data'])}"
        assert hist["data"][0]["run_id"] == run_id
        assert f"TAG_{i:02d}" in hist["data"][0]["prompt"]

        # 3. 偶数工位并发清空自己的历史，验证不影响奇数工位
        if i % 2 == 0:
            req_clr = urllib_request.Request(
                f"http://127.0.0.1:{port}/api/ai/commands/delete",
                data=json.dumps({"clear_all": True}).encode("utf-8"),
                method="POST",
                headers={"Content-Type": "application/json", "X-PAS-Client-Id": cid},
            )
            with urllib_request.urlopen(req_clr, timeout=15) as resp:
                clr = json.loads(resp.read().decode("utf-8"))
            assert clr["ok"] is True and clr["data"]["deleted_count"] == 1

        return {"cid": cid, "run_id": run_id, "even": (i % 2 == 0)}

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=num_users) as pool:
            futs = [pool.submit(_run_user, i) for i in range(num_users)]
            results = [f.result(timeout=45) for f in futs]

        assert len(results) == num_users
        # 所有 55 个 run_id 必须两两唯一
        assert len({r["run_id"] for r in results}) == num_users

        # 复核：奇数工位历史全部完整保留，偶数工位已清空，互零干扰
        for i in range(num_users):
            cid = f"operator-{i:02d}"
            cmds = server.app.api_get("/api/ai/commands", client_id=cid)["data"]
            if i % 2 == 0:
                assert cmds == []
            else:
                assert len(cmds) == 1 and f"TAG_{i:02d}" in cmds[0]["prompt"]

        # 复核：并发结束后无泄漏活跃任务、/api/config 正确脱敏汇总不返回原始数组
        st = server.app.api_get("/api/ai/status", client_id="operator-01")["data"]
        assert st["total_active_runs"] == 0
        assert st["max_concurrent_runs"] >= 50
        cfg = server.app.api_get("/api/config")["data"]["pas_config"]
        cmd_rows = [r for r in cfg if str(r.get("config_key") or "").startswith("ai.assistant.commands.")]
        assert len(cmd_rows) == num_users
        assert all(isinstance(r.get("value"), dict) and "commands_count" in r["value"] for r in cmd_rows)
    finally:
        server.shutdown()
        server.server_close()
        repo.close()
