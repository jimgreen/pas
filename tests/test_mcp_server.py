"""PAS MCP 服务自动化测试：验证模块前缀规范、高危安全标注、进程内闭环与 Streamable HTTP 协议端点。"""

from __future__ import annotations

import asyncio
import json
import threading
from pathlib import Path
from urllib import error as urllib_error
from urllib import request as urllib_request

from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp_types import (
    CLIENT_CAPABILITIES_META_KEY,
    CLIENT_INFO_META_KEY,
    PROTOCOL_VERSION_META_KEY,
)
from mcp_types.version import LATEST_PROTOCOL_VERSION

from pas.db import Repository
from pas.mcp_server import MCP_PROTOCOL_VERSION, create_pas_mcp_server, get_mcp_catalog_summary
from pas.web import PasWebApp, serve
from tests.test_advanced_features import _seed_workspace

ALLOWED_MODULE_PREFIXES = (
    "pas_pipeline_",
    "pas_system_",
    "pas_se_",
    "pas_lf_",
    "pas_ca_",
    "pas_weather_",
    "pas_ew_",
    "pas_dispatch_",
    "pas_templates_",
)


def _call_tool_sync(mcp, name: str, arguments: dict | None = None) -> dict:
    """通过 MCPServer 2.4.1 call_tool 执行工具并从 CallToolResult 提取字典结果。"""
    res = asyncio.run(mcp.call_tool(name, arguments or {}))
    structured = getattr(res, "structured_content", None)
    if isinstance(structured, dict):
        return structured
    blocks = getattr(res, "content", None) or []
    text = "".join(getattr(b, "text", "") for b in blocks)
    return json.loads(text) if text.strip().startswith("{") else {"raw": text}


def _build_modern_rpc(
    method: str,
    params: dict | None = None,
    *,
    req_id: int = 1,
    client_name: str = "pytest-mcp-client",
) -> tuple[dict[str, str], bytes]:
    """构造符合 MCP 2026-07-28 协议规范的无状态请求头与 JSON-RPC 字节体。"""
    p = dict(params or {})
    p["_meta"] = {
        PROTOCOL_VERSION_META_KEY: LATEST_PROTOCOL_VERSION,
        CLIENT_CAPABILITIES_META_KEY: {},
        CLIENT_INFO_META_KEY: {"name": client_name, "version": "1.0"},
    }
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": LATEST_PROTOCOL_VERSION,
        "MCP-Method": method,
    }
    if method in {"tools/call", "prompts/get"} and "name" in p:
        headers["MCP-Name"] = str(p["name"])
    elif method == "resources/read" and "uri" in p:
        headers["MCP-Name"] = str(p["uri"])
    body = json.dumps({"jsonrpc": "2.0", "id": req_id, "method": method, "params": p}).encode("utf-8")
    return headers, body


def _http_call(
    url: str,
    *,
    method: str = "POST",
    body: bytes | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    """发起原始 HTTP 请求，返回 (status_code, lower_headers, raw_body)。"""
    req = urllib_request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib_request.urlopen(req, timeout=15) as resp:
            hdrs = {k.lower(): v for k, v in resp.headers.items()}
            return resp.status, hdrs, resp.read()
    except urllib_error.HTTPError as exc:
        hdrs = {k.lower(): v for k, v in exc.headers.items()}
        return exc.code, hdrs, exc.read()


def test_mcp_catalog_prefixes_and_safety_annotations():
    """验证 MCP 目录的统一模块前缀规范、4 档风险分级与官方 ToolAnnotations 标注。"""
    cat = get_mcp_catalog_summary()
    assert cat["server_name"] == "pas-online-analysis"
    assert cat["recommended_transport"] == "streamable-http"
    assert cat["embedded_endpoints"]["primary"] == "POST /mcp"
    assert cat["embedded_endpoints"]["alias"] == "POST /api/mcp"
    assert cat["tools_count"] == 46
    assert cat["resources_count"] == 6
    assert cat["prompts_count"] == 3

    by_name = {t["name"]: t for t in cat["tools"]}

    # 所有工具必须带统一模块前缀（或受控通用 pas_api_request）
    for name, item in by_name.items():
        assert name == "pas_api_request" or name.startswith(ALLOWED_MODULE_PREFIXES), f"工具名不符合模块前缀规范: {name}"
        assert item["annotations"], f"缺少 annotations: {name}"
        assert item["risk_badge"] in {"只读", "触发计算", "高危·写配置", "高危·控机"}
        badge_tag = f"[{item['risk_badge']}]"
        assert item["description"].startswith(badge_tag), f"描述首行缺少风险徽标: {name} -> {item['description']}"
        assert item["annotations"]["title"].startswith(badge_tag), f"title 缺少风险徽标: {name}"

    # 校验高危控机工具标注清晰
    high_risk_control = {
        "pas_dispatch_transition_order",
        "pas_dispatch_batch_transition",
        "pas_dispatch_update_config",
        "pas_api_request",
    }
    for name in high_risk_control:
        item = by_name[name]
        assert item["risk_level"] == "high_risk_control"
        assert item["risk_badge"] == "高危·控机"
        assert item["is_high_risk"] is True
        assert item["annotations"]["destructiveHint"] is True
        assert item["annotations"]["openWorldHint"] is True
        assert item["annotations"]["readOnlyHint"] is False

    # 校验高危写配置工具标注清晰
    for name in (
        "pas_se_params",
        "pas_lf_params",
        "pas_weather_set",
        "pas_templates_replay",
        "pas_templates_restore_live",
        "pas_system_set_runtime_log_retention",
    ):
        item = by_name[name]
        assert item["risk_level"] == "high_risk_write"
        assert item["risk_badge"] == "高危·写配置"
        assert item["is_high_risk"] is True
        assert item["annotations"]["destructiveHint"] is True
        assert item["annotations"]["readOnlyHint"] is False

    # 校验只读工具标注清晰
    for name in (
        "pas_pipeline_status",
        "pas_system_health",
        "pas_system_list_runtime_logs",
        "pas_system_query_runtime_logs",
        "pas_system_get_runtime_log_retention",
        "pas_se_overview",
        "pas_lf_home",
        "pas_ca_home",
        "pas_ew_coupling",
        "pas_dispatch_overview",
        "pas_templates_list",
    ):
        item = by_name[name]
        assert item["risk_level"] == "read_only"
        assert item["risk_badge"] == "只读"
        assert item["is_high_risk"] is False
        assert item["annotations"]["readOnlyHint"] is True
        assert item["annotations"]["destructiveHint"] is False


def test_mcp_in_process_full_workflow_and_safety_guard(tmp_path: Path):
    """验证进程内直连模式下通过 MCP 协议完成 EW 耦合、典型日演练锁与 AGC 安全门禁闭环。"""
    _seed_workspace(tmp_path)
    repo = Repository(tmp_path / "pas.db")
    repo.initialize()

    class _Cfg:
        tasks = {}
        workspace_directory = tmp_path

    app = PasWebApp(_Cfg(), repo, scheduler=None, static_root=Path(__file__).resolve().parents[1] / "web")
    mcp = create_pas_mcp_server(web_app=app)
    try:
        # 1. MCP /api/mcp/info 路由可用
        info = app.api_get("/api/mcp/info")
        assert info["ok"] is True and info["data"]["tools_count"] == 46

        # 2. 触发 EW 推演并读取氢能热电耦合结果
        ew_run = _call_tool_sync(mcp, "pas_ew_run", {"source": "manual"})
        assert ew_run["ok"] is True and ew_run["ew_run_id"] >= 1
        cpl = _call_tool_sync(mcp, "pas_ew_coupling", {"include_points": False})
        assert cpl["ok"] is True
        assert cpl["data"]["coupling"]["hydrogen_connected"] is True
        assert cpl["data"]["coupling"]["thermal_connected"] is True
        assert "points" not in cpl["data"]

        # 3. 典型日自动挖掘 + 加锁演练 + 恢复实时在线
        disc = _call_tool_sync(mcp, "pas_templates_discover", {"force": True})
        assert disc["ok"] is True and disc["data"]["discovered"] == 4
        tid = disc["data"]["items"][0]["template_id"]
        rep = _call_tool_sync(mcp, "pas_templates_replay", {"template_id": tid})
        assert rep["ok"] is True
        assert repo.ew_get_replay_lock()["locked"] is True
        rest = _call_tool_sync(mcp, "pas_templates_restore_live", {})
        assert rest["ok"] is True and rest["restored_live"] is True
        assert repo.ew_get_replay_lock()["locked"] is False

        # 4. AGC/调度控制指令创建 + 安全门禁拦截（闭锁设备禁止批准）+ 合法指令审批导出
        locked_ord = _call_tool_sync(
            mcp,
            "pas_dispatch_create_order",
            {
                "device_name": "直流燃料电池-1",
                "action_type": "start_fuel_cell",
                "target_kw": 40.0,
                "reason": "MCP 测试闭锁拦截",
            },
        )
        assert locked_ord["ok"] is True and locked_ord["data"]["safety_status"] == "blocked"
        blocked_ap = _call_tool_sync(
            mcp,
            "pas_dispatch_transition_order",
            {"order_id": locked_ord["data"]["order_id"], "action": "approve", "actor": "值班长"},
        )
        assert blocked_ap["ok"] is False

        ok_ord = _call_tool_sync(
            mcp,
            "pas_dispatch_create_order",
            {
                "device_name": "站区柔性电采暖负荷",
                "action_type": "shed_flexible_load",
                "target_kw": 12.5,
                "reason": "MCP 测试柔性削峰",
            },
        )
        assert ok_ord["ok"] is True and ok_ord["data"]["safety_status"] == "pass"
        oid = ok_ord["data"]["order_id"]
        ap = _call_tool_sync(
            mcp, "pas_dispatch_transition_order", {"order_id": oid, "action": "approve", "actor": "值班长"}
        )
        assert ap["ok"] is True and ap["data"]["status"] == "approved"
        pkg = _call_tool_sync(mcp, "pas_dispatch_export_package", {"order_id": oid})
        assert pkg["ok"] is True and pkg["data"]["protocol"] == "PAS-AGC-SCHEDULE-CTRL-V1"

        # 5. 受控通用接口仅允许 /api/ 前缀
        denied = _call_tool_sync(mcp, "pas_api_request", {"method": "GET", "path": "/etc/passwd"})
        assert denied["ok"] is False

        # 6. 读取只读 MCP Resource 与 Prompt
        res_blocks = asyncio.run(mcp.read_resource("pas://ew/coupling"))
        res_text = "".join(getattr(b, "content", getattr(b, "text", "")) for b in res_blocks)
        assert "hydrogen_connected" in res_text
        prompt_res = asyncio.run(mcp.get_prompt("pas_shift_handover", {"operator_name": "测试值班员"}))
        assert prompt_res.messages and "测试值班员" in prompt_res.messages[0].content.text
    finally:
        repo.close()


def test_mcp_streamable_http_endpoints_end_to_end(tmp_path: Path):
    """启动真实 HTTP 服务，验证 POST /mcp 与 POST /api/mcp 全套 MCP 2026-07-28 Streamable HTTP 协议。"""
    _seed_workspace(tmp_path)
    repo = Repository(tmp_path / "pas.db")
    repo.initialize()

    class _Cfg:
        tasks = {}
        workspace_directory = tmp_path

    class _DummyScheduler:
        def shutdown(self) -> None:
            return None

    server = serve(
        _Cfg(),
        repo,
        _DummyScheduler(),
        static_root=Path(__file__).resolve().parents[1] / "web",
        host="127.0.0.1",
        port=0,
        start_daemon=False,
    )
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    port = server.server_address[1]
    url_primary = f"http://127.0.0.1:{port}/mcp"
    url_alias = f"http://127.0.0.1:{port}/api/mcp"

    try:
        # 1. OPTIONS 预检与 GET 协议自述
        st_opt, hdr_opt, _ = _http_call(url_primary, method="OPTIONS")
        assert st_opt == 204
        assert "MCP-Method" in hdr_opt.get("access-control-allow-headers", "")
        assert "MCP-Protocol-Version" in hdr_opt.get("access-control-expose-headers", "")

        st_get, hdr_get, body_get = _http_call(url_alias, method="GET")
        assert st_get == 200
        assert hdr_get.get("mcp-protocol-version") == LATEST_PROTOCOL_VERSION
        get_doc = json.loads(body_get.decode("utf-8"))
        assert get_doc["ok"] is True and get_doc["transport"] == "streamable-http"
        assert get_doc["protocolVersion"] == LATEST_PROTOCOL_VERSION
        assert get_doc["catalog"]["tools_count"] == 46

        # 2. 原生 2026-07-28 server/discover（/mcp 与 /api/mcp 双端点）
        for ep_url in (url_primary, url_alias):
            h_disc, b_disc = _build_modern_rpc("server/discover", {}, req_id=1)
            st_disc, _, body_disc = _http_call(ep_url, body=b_disc, headers=h_disc)
            assert st_disc == 200
            disc_doc = json.loads(body_disc.decode("utf-8"))["result"]
            assert LATEST_PROTOCOL_VERSION in disc_doc["supportedVersions"]
            assert disc_doc["_meta"]["io.modelcontextprotocol/serverInfo"]["name"] == "pas-online-analysis"
            assert "tools" in disc_doc["capabilities"]
            assert "resources" in disc_doc["capabilities"]

        # 3. 在 /api/mcp 别名端点验证无状态 tools/list 及 annotations
        h_list, b_list = _build_modern_rpc("tools/list", {}, req_id=2)
        st_list, _, body_list = _http_call(url_alias, body=b_list, headers=h_list)
        assert st_list == 200
        tools = json.loads(body_list.decode("utf-8"))["result"]["tools"]
        assert len(tools) == 46
        tools_by_name = {t["name"]: t for t in tools}
        assert tools_by_name["pas_dispatch_transition_order"]["annotations"]["destructiveHint"] is True
        assert tools_by_name["pas_pipeline_status"]["annotations"]["readOnlyHint"] is True

        # 4. 无状态 tools/call 执行 EW 推演与验证闭锁设备安全门禁
        h_run, b_run = _build_modern_rpc(
            "tools/call",
            {"name": "pas_ew_run", "arguments": {"source": "manual"}},
            req_id=3,
        )
        st_run, _, body_run = _http_call(url_primary, body=b_run, headers=h_run)
        assert st_run == 200
        run_res = json.loads(body_run.decode("utf-8"))["result"]
        assert run_res["isError"] is False
        assert run_res["structuredContent"]["ok"] is True

        h_ord, b_ord = _build_modern_rpc(
            "tools/call",
            {
                "name": "pas_dispatch_create_order",
                "arguments": {
                    "device_name": "直流燃料电池-1",
                    "action_type": "start_fuel_cell",
                    "target_kw": 35.0,
                    "reason": "HTTP 门禁测试",
                },
            },
            req_id=4,
        )
        st_ord, _, body_ord = _http_call(url_alias, body=b_ord, headers=h_ord)
        assert st_ord == 200
        blocked_oid = json.loads(body_ord.decode("utf-8"))["result"]["structuredContent"]["data"]["order_id"]

        h_blk, b_blk = _build_modern_rpc(
            "tools/call",
            {
                "name": "pas_dispatch_transition_order",
                "arguments": {"order_id": blocked_oid, "action": "approve", "actor": "值班长"},
            },
            req_id=5,
        )
        st_blk, _, body_blk = _http_call(url_primary, body=b_blk, headers=h_blk)
        assert st_blk == 200
        blk_res = json.loads(body_blk.decode("utf-8"))["result"]
        assert blk_res["structuredContent"]["ok"] is False

        # 5. 无状态 resources/list / resources/read / prompts/list / prompts/get
        h_rlist, b_rlist = _build_modern_rpc("resources/list", {}, req_id=6)
        st_rlist, _, body_rlist = _http_call(url_primary, body=b_rlist, headers=h_rlist)
        assert st_rlist == 200 and len(json.loads(body_rlist.decode("utf-8"))["result"]["resources"]) == 6

        h_rread, b_rread = _build_modern_rpc("resources/read", {"uri": "pas://ew/coupling"}, req_id=7)
        st_rread, _, body_rread = _http_call(url_primary, body=b_rread, headers=h_rread)
        assert st_rread == 200
        assert "hydrogen_connected" in json.loads(body_rread.decode("utf-8"))["result"]["contents"][0]["text"]

        h_plist, b_plist = _build_modern_rpc("prompts/list", {}, req_id=8)
        st_plist, _, body_plist = _http_call(url_primary, body=b_plist, headers=h_plist)
        assert st_plist == 200 and len(json.loads(body_plist.decode("utf-8"))["result"]["prompts"]) == 3

        h_pget, b_pget = _build_modern_rpc(
            "prompts/get",
            {"name": "pas_polar_drill", "arguments": {"scenario_tag": "blizzard"}},
            req_id=9,
        )
        st_pget, _, body_pget = _http_call(url_primary, body=b_pget, headers=h_pget)
        assert st_pget == 200
        assert "blizzard" in json.loads(body_pget.decode("utf-8"))["result"]["messages"][0]["content"]["text"]

        # 6. 非法 JSON 返回 400 + JSON-RPC Parse error (-32700)
        st_bad, _, body_bad = _http_call(
            url_primary,
            body=b"{not-json",
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json, text/event-stream",
                "MCP-Protocol-Version": LATEST_PROTOCOL_VERSION,
                "MCP-Method": "tools/list",
            },
        )
        assert st_bad == 400
        assert json.loads(body_bad.decode("utf-8"))["error"]["code"] == -32700

        # 7. 官方 streamable_http_client + ClientSession.discover() 端到端连接 /mcp 与 /api/mcp
        async def _run_sdk_client() -> None:
            for ep_url in (url_primary, url_alias):
                async with streamable_http_client(ep_url) as (read_stream, write_stream):
                    async with ClientSession(read_stream, write_stream) as session:
                        disc = await session.discover()
                        assert session.protocol_version == LATEST_PROTOCOL_VERSION
                        assert LATEST_PROTOCOL_VERSION in disc.supported_versions
                        assert session.server_info is not None
                        assert session.server_info.name == "pas-online-analysis"
                        tl = await session.list_tools()
                        assert len(tl.tools) == 46
                        res = await session.call_tool("pas_ew_coupling", {"include_points": False})
                        assert not res.is_error
                        assert isinstance(res.structured_content, dict) and res.structured_content["ok"] is True

        asyncio.run(_run_sdk_client())
    finally:
        server.shutdown()
        server.server_close()
        server.app.close_mcp_handler()
        repo.close()


def test_mcp_ca_lf_se_recent_runs_use_covering_index(tmp_path: Path):
    """回归断言：CA/LF/SE 最近运行查询必须命中 idx_calculation_run_task_time，绝不退化为临时 B-Tree 全表排序。"""
    repo = Repository(tmp_path / "perf.db")
    repo.initialize()
    try:
        conn = repo._connection()
        for task, join_tbl in (("ca", "ca_statistics"), ("lf", "lf_statistics")):
            plan = [
                row[3]
                for row in conn.execute(
                    f"""EXPLAIN QUERY PLAN
                        SELECT r.run_id FROM calculation_run r
                        LEFT JOIN {join_tbl} s ON s.run_id = r.run_id
                        WHERE r.task_type = ?
                        ORDER BY r.started_at DESC, r.run_id DESC LIMIT 30""",
                    (task,),
                )
            ]
            joined = " | ".join(plan)
            assert "idx_calculation_run_task_time" in joined, f"{task} plan missed index: {joined}"
            assert "USE TEMP B-TREE FOR ORDER BY" not in joined, f"{task} regressed to temp B-tree sort: {joined}"

        se_plan = " | ".join(
            row[3]
            for row in conn.execute(
                """EXPLAIN QUERY PLAN
                   SELECT run_id, status, started_at FROM calculation_run
                   WHERE task_type = 'se' ORDER BY started_at DESC, run_id DESC LIMIT 1200"""
            )
        )
        assert "idx_calculation_run_task_time" in se_plan
        assert "USE TEMP B-TREE FOR ORDER BY" not in se_plan
    finally:
        repo.close()


def test_mcp_runtime_log_tools_end_to_end(tmp_path: Path):
    """回归验证 PAS 按天运行日志 4 个 MCP 工具：列表、内容筛选、保留策略查询与设置清理。"""
    from datetime import date, timedelta
    from pas import runtime_log as rlog_mod

    orig_logger = rlog_mod._GLOBAL_LOGGER
    try:
        log_dir = tmp_path / "pas_logs"
        logger = rlog_mod.configure_runtime_logger(log_dir, module="pas", env_prefix="PAS")
        today_str = date.today().isoformat()
        old_day = (date.today() - timedelta(days=35)).strftime("%Y%m%d")
        old_file = log_dir / f"pas-runtime-{old_day}.log"
        old_file.write_text("2025-01-01 00:00:00.000 [INFO] [sys] [old] expired pas log\n", encoding="utf-8")

        logger.log("INFO", "pipeline", "run_ok", "PAS SE/LF/CA completed")
        logger.log("WARNING", "ew", "forecast_gap", "weather forecast gap warning")
        logger.log("ERROR", "dispatch", "guard_block", "dispatch safety blocked keyword_pas")

        mcp = create_pas_mcp_server()

        listed = _call_tool_sync(mcp, "pas_system_list_runtime_logs", {"date": today_str, "filename": "pas"})
        assert listed["ok"] is True
        assert len(listed["data"]["files"]) == 1
        today_fname = listed["data"]["files"][0]["name"]

        queried = _call_tool_sync(
            mcp,
            "pas_system_query_runtime_logs",
            {"date": today_str, "filename": today_fname, "keyword": "keyword_pas", "level": "ERROR", "limit": 20},
        )
        assert queried["ok"] is True
        assert queried["data"]["matched_lines"] == 1
        assert queried["data"]["items"][0]["level"] == "ERROR"

        warn_res = _call_tool_sync(mcp, "pas_system_query_runtime_logs", {"level": "WARNING", "limit": 10})
        assert warn_res["ok"] is True
        assert warn_res["data"]["matched_lines"] == 1
        assert warn_res["data"]["items"][0]["level"] == "WARNING"

        # 路径穿越与非法保留天数拦截
        bad_file = _call_tool_sync(mcp, "pas_system_query_runtime_logs", {"filename": "../evil.log"})
        assert bad_file["ok"] is False
        bad_days_low = _call_tool_sync(mcp, "pas_system_set_runtime_log_retention", {"retention_days": 0})
        assert bad_days_low["ok"] is False
        bad_days_high = _call_tool_sync(mcp, "pas_system_set_runtime_log_retention", {"retention_days": 3651})
        assert bad_days_high["ok"] is False

        cfg = _call_tool_sync(mcp, "pas_system_get_runtime_log_retention", {})
        assert cfg["ok"] is True and cfg["data"]["retention_days"] == 90

        upd = _call_tool_sync(mcp, "pas_system_set_runtime_log_retention", {"retention_days": 14})
        assert upd["ok"] is True
        assert upd["data"]["retention_days"] == 14
        assert upd["data"]["removed_files"] == 1
        assert not old_file.exists()

        cfg2 = _call_tool_sync(mcp, "pas_system_get_runtime_log_retention", {})
        assert cfg2["ok"] is True and cfg2["data"]["retention_days"] == 14
    finally:
        rlog_mod._GLOBAL_LOGGER = orig_logger
