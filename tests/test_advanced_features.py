"""三项进阶功能专项回归测试：氢能热电耦合、AGC/调度控制安全审批联动、历史典型日模板库。"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from pas.db import Repository
from pas.ew_coupling import load_station_coupling_assets, run_h2_thermal_coupling
from pas.web import PasWebApp


def _seed_workspace(ws: Path) -> None:
    """在临时工作区构建模拟秦岭站真实结构的 schedule.db、agc.db 与多日 forecast/*.db。"""
    (ws / "sqldb" / "schedule").mkdir(parents=True, exist_ok=True)
    (ws / "sqldb" / "agc").mkdir(parents=True, exist_ok=True)
    (ws / "sqldb" / "forecast").mkdir(parents=True, exist_ok=True)

    # 1. schedule.db
    cs = sqlite3.connect(ws / "sqldb" / "schedule" / "schedule.db")
    cs.executescript(
        """
        CREATE TABLE control_state (id INTEGER PRIMARY KEY, auto_hourly_enabled INTEGER, active_daily_plan_id TEXT, last_executed_plan_id TEXT);
        CREATE TABLE diesel_generators (id TEXT PRIMARY KEY, payload TEXT);
        CREATE TABLE batteries (id TEXT PRIMARY KEY, payload TEXT);
        CREATE TABLE hydrogen_systems (id TEXT PRIMARY KEY, payload TEXT);
        CREATE TABLE flexible_loads (id TEXT PRIMARY KEY, payload TEXT);
        CREATE TABLE runtime_state (id INTEGER PRIMARY KEY, payload TEXT);
        """
    )
    cs.execute("INSERT INTO control_state VALUES (1, 1, 'daily-001', 'hourly-001')")
    cs.execute(
        "INSERT INTO diesel_generators VALUES (?, ?)",
        ("dg27", json.dumps({"id": "dg27", "name": "交流柴油发电机-27", "min_power_kw": 70.0, "max_power_kw": 300.0})),
    )
    cs.execute(
        "INSERT INTO batteries VALUES (?, ?)",
        ("ac_bat23", json.dumps({"id": "ac_bat23", "name": "交流电化学储能-23", "max_charge_kw": 100.0, "max_discharge_kw": 100.0})),
    )
    cs.execute(
        "INSERT INTO hydrogen_systems VALUES (?, ?)",
        (
            "h2_sys1",
            json.dumps(
                {
                    "id": "h2_sys1",
                    "name": "交流电制氢-1 / 集装格式储氢罐-1 / 直流燃料电池-1",
                    "electrolyzer": {"id": "ely1", "name": "交流电制氢-1", "min_power_kw": 15.0, "max_power_kw": 104.0, "kwh_per_kg_h2": 52.0, "efficiency": 0.641},
                    "tank": {"id": "tank1", "name": "集装格式储氢罐-1", "capacity_kg": 119.2, "min_level_fraction": 0.12, "max_level_fraction": 0.95, "initial_level_fraction": 0.45},
                    "fuel_cell": {"id": "fc1", "name": "直流燃料电池-1", "min_power_kw": 10.0, "max_power_kw": 80.0, "kg_h2_per_kwh": 0.06, "efficiency": 0.50},
                }
            ),
        ),
    )
    cs.execute(
        "INSERT INTO flexible_loads VALUES (?, ?)",
        (
            "flex_heat",
            json.dumps({"id": "flex_heat", "name": "站区柔性电采暖负荷", "category": "thermal_flexible", "min_kw": 12.1, "max_kw": 45.4, "nominal_kw": 27.3, "shiftable_energy_kwh": 654.5}),
        ),
    )
    cs.execute("INSERT INTO runtime_state VALUES (1, ?)", (json.dumps({"hydrogen_level_kg": {"h2_sys1": 53.64}}),))
    cs.commit()
    cs.close()

    # 2. agc.db
    ca = sqlite3.connect(ws / "sqldb" / "agc" / "agc.db")
    ca.executescript(
        """
        CREATE TABLE agc_control_settings (setting_key TEXT PRIMARY KEY, value_json TEXT, updated_at TEXT);
        CREATE TABLE agc_strategy_commands (id INTEGER PRIMARY KEY, cycle INTEGER, dev_name TEXT, dev_type TEXT, category TEXT, current_kw REAL, target_kw REAL, commandable INTEGER, status_label TEXT);
        CREATE TABLE agc_control_logs (seq INTEGER PRIMARY KEY, detail TEXT);
        """
    )
    ca.execute("INSERT INTO agc_control_settings VALUES ('control_mode', '{\"loop_mode\":\"open\",\"auto_enabled\":false}', '2026-12-02T08:00:00')")
    ca.execute("INSERT INTO agc_strategy_commands VALUES (1, 10, '交流柴油发电机-27', 'ACGenerator', '柴油发电', 0.0, 70.0, 1, '可控')")
    ca.execute("INSERT INTO agc_control_logs VALUES (1, '【氢能】氢储 SOC 58.5%（5.85 MPa）· 直流燃料电池-1：闭锁（缺少边界）')")
    ca.commit()
    ca.close()

    # 3. 多日历史预测库（4 天不同极地特征）
    days = [
        ("2025-12-21", 820.0, 8.0, -5.0, 45.0, 110.0, 58.0),   # 极昼高光伏
        ("2025-06-21", 0.0, 6.5, -28.0, 35.0, 0.0, 68.0),      # 极夜无光
        ("2025-08-15", 20.0, 34.5, -24.0, 15.0, 2.0, 72.0),    # 暴风雪强风
        ("2025-07-10", 5.0, 4.0, -43.5, 18.0, 0.0, 82.0),      # 极寒高采暖
    ]
    cw = sqlite3.connect(ws / "sqldb" / "forecast" / "weather.db")
    cr = sqlite3.connect(ws / "sqldb" / "forecast" / "renewgen.db")
    cl = sqlite3.connect(ws / "sqldb" / "forecast" / "load.db")
    cw.execute("CREATE TABLE weather_forecasts (run_id INT, point_id TEXT, target_time_utc TEXT, wind_speed_mps REAL, temperature_c REAL, solar_radiation_wm2 REAL)")
    cr.execute("CREATE TABLE renewgen_forecasts (run_id INT, point_id TEXT, target_time_utc TEXT, pv_power_kw REAL, wind_power_kw REAL, renewable_power_kw REAL)")
    cl.execute("CREATE TABLE load_forecasts (run_id INT, point_id TEXT, target_time_utc TEXT, load_kw REAL)")
    for d_idx, (day, irr, wspd, temp, wkw, pvkw, lkw) in enumerate(days, start=1):
        for h in range(24):
            ts = f"{day}T{h:02d}:00:00+00:00"
            cw.execute("INSERT INTO weather_forecasts VALUES (?,?,?,?,?,?)", (d_idx, "P001", ts, wspd, temp, irr if 6 <= h <= 18 else irr * 0.2))
            cr.execute("INSERT INTO renewgen_forecasts VALUES (?,?,?,?,?,?)", (d_idx, "P001", ts, pvkw, wkw, pvkw + wkw))
            cl.execute("INSERT INTO load_forecasts VALUES (?,?,?,?)", (d_idx, "P001", ts, lkw))
    for conn in (cw, cr, cl):
        conn.commit()
        conn.close()


def test_h2_thermal_coupling_model(tmp_path: Path):
    """验证氢能 + 柔性电采暖 CHP 耦合模型读取真实资产并正确延长绿电维生时长。"""
    _seed_workspace(tmp_path)
    assets = load_station_coupling_assets(tmp_path)
    assert assets["hydrogen_connected"] is True
    assert assets["thermal_connected"] is True
    assert assets["hydrogen"]["tank"]["capacity_kg"] == 119.2
    assert assets["hydrogen"]["tank"]["init_kg"] == 53.64

    # 构造 96 点低风光持续缺口场景（纯电池 180 kWh 只能撑约 3h，接入储氢与 CHP 应明显延长）
    points = [
        {"slot_idx": i, "time_label": f"{(i * 15) // 60:02d}:{(i * 15) % 60:02d}", "load_kw": 70.0, "wind_kw": 8.0, "pv_kw": 2.0, "temperature_c": -32.0}
        for i in range(96)
    ]
    res = run_h2_thermal_coupling(
        points=points,
        assets=assets,
        battery_usable_kwh=180.0,
        battery_headroom_kwh=120.0,
        battery_max_discharge_kw=120.0,
        battery_eff=0.92,
    )
    assert res["enabled"] is True
    assert res["h2_survival_hours"] is not None and res["h2_survival_hours"] > 10.0
    assert res["chp_survival_hours"] is not None and res["chp_survival_hours"] >= res["h2_survival_hours"]
    assert res["chp_heat_recovered_kwh"] > 0.0
    assert res["flex_heat_saved_kwh"] > 0.0
    assert res["fc_elec_kwh"] > 0.0
    assert len(res["advices"]) >= 2
    assert all(p.get("h2_level_kg") is not None and p.get("heat_demand_kw") is not None for p in points)


def test_dispatch_bridge_approval_safety_guard_and_export(tmp_path: Path):
    """验证 AGC/调度控制指令安全审批流、Safety Guard 物理边界与 AGC 闭锁硬拦截、以及协议导出。"""
    _seed_workspace(tmp_path)
    repo = Repository(tmp_path / "pas.db")
    repo.initialize()

    class _Cfg:
        tasks = {}
        workspace_directory = tmp_path

    app = PasWebApp(_Cfg(), repo, scheduler=None, static_root=Path(__file__).resolve().parents[1] / "web")
    try:
        ov = app.api_get("/api/dispatch/overview")
        assert ov["ok"] is True
        assert ov["data"]["context"]["agc"]["connected"] is True
        assert ov["data"]["context"]["schedule"]["connected"] is True
        assert "直流燃料电池-1" in ov["data"]["context"]["agc"]["locked_devices"]

        # 1. 创建合法柔性电采暖减载指令 -> 批准 -> 签发 -> 导出标准 JSON 包
        c1 = app.api_post("/api/dispatch/orders", {
            "source_module": "EW",
            "action_type": "shed_flexible_load",
            "device_name": "站区柔性电采暖负荷",
            "target_kw": 12.5,
            "reason": "极寒高峰削峰",
            "status": "pending_approval",
        })
        assert c1["ok"] is True
        oid = c1["data"]["order_id"]
        assert c1["data"]["safety_status"] == "pass"

        # 未批准前直接下发必须被拦截
        bad_disp = app.api_post(f"/api/dispatch/orders/{oid}/transition", {"action": "dispatch"})
        assert bad_disp["ok"] is False

        ap = app.api_post(f"/api/dispatch/orders/{oid}/transition", {"action": "approve", "actor": "值班长"})
        assert ap["ok"] is True and ap["data"]["status"] == "approved"

        dp = app.api_post(f"/api/dispatch/orders/{oid}/transition", {"action": "dispatch", "actor": "值班长"})
        assert dp["ok"] is True and dp["data"]["status"] == "dispatched"

        exp = app.api_get(f"/api/dispatch/orders/{oid}/export")
        assert exp["ok"] is True
        assert exp["data"]["protocol"] == "PAS-AGC-SCHEDULE-CTRL-V1"
        assert exp["data"]["command"]["command_value_kw"] == 12.5

        # 2. 尝试对 AGC 闭锁设备「直流燃料电池-1」批准，必须被 Safety Guard 拦截
        c_lock = app.api_post("/api/dispatch/orders", {
            "action_type": "start_fuel_cell",
            "device_name": "直流燃料电池-1",
            "target_kw": 40.0,
            "status": "pending_approval",
        })
        assert c_lock["ok"] is True
        assert c_lock["data"]["safety_status"] == "blocked"
        ap_lock = app.api_post(f"/api/dispatch/orders/{c_lock['data']['order_id']}/transition", {"action": "approve"})
        assert ap_lock["ok"] is False

        # 3. 超出物理上限（柴发 500 kW > 300 kW）同样被拦截
        c_oob = app.api_post("/api/dispatch/orders", {
            "action_type": "start_diesel",
            "device_name": "交流柴油发电机-27",
            "target_kw": 500.0,
            "status": "pending_approval",
        })
        assert c_oob["data"]["safety_status"] == "blocked"

        # 4. 开启双人复核门禁 + 批量审批测试
        app.api_post("/api/dispatch/config", {"dual_person_review": 1})
        c_dual = app.api_post("/api/dispatch/orders", {
            "action_type": "start_diesel",
            "device_name": "交流柴油发电机-27",
            "target_kw": 85.0,
            "status": "pending_approval",
            "actor": "调度员A",
        })
        dual_id = c_dual["data"]["order_id"]
        # 同人自批必须拦截
        same_ap = app.api_post(f"/api/dispatch/orders/{dual_id}/transition", {"action": "approve", "actor": "调度员A"})
        assert same_ap["ok"] is False
        # 换人批量批准（同时混入一条闭锁工单检验部分成功）
        batch_res = app.api_post("/api/dispatch/orders/batch", {
            "order_ids": [dual_id, c_lock["data"]["order_id"]],
            "action": "approve",
            "actor": "值班长B",
        })
        assert batch_res["ok"] is True
        assert batch_res["data"]["succeeded_count"] == 1
        assert batch_res["data"]["failed_count"] == 1
    finally:
        repo.close()


def test_typical_day_templates_discover_capture_replay_and_io(tmp_path: Path):
    """验证多历史典型日模板自动挖掘、当前断面沉淀、离线 EW 演练及 JSON 导入导出。"""
    _seed_workspace(tmp_path)
    repo = Repository(tmp_path / "pas.db")
    repo.initialize()

    class _Cfg:
        tasks = {}
        workspace_directory = tmp_path

    app = PasWebApp(_Cfg(), repo, scheduler=None, static_root=Path(__file__).resolve().parents[1] / "web")
    try:
        # 1. 自动挖掘 4 类真实历史典型日
        disc = app.api_post("/api/templates/discover", {"force": True})
        assert disc["ok"] is True
        assert disc["data"]["discovered"] == 4
        tags = {x["tag"] for x in disc["data"]["items"]}
        assert tags == {"polar_day", "polar_night", "blizzard", "extreme_cold"}

        tid = disc["data"]["items"][0]["template_id"]
        # 2. 一键载入 EW 执行离线演练（自动开启演练锁防后台冲刷，且不修改在线预测库路径）
        before_params = app.api_get("/api/ew/params")["data"]
        rep = app.api_post(f"/api/templates/{tid}/replay", {})
        assert rep["ok"] is True
        assert rep["data"]["ew_run_id"] >= 1
        assert rep["data"]["home"]["latest"]["forecast_source"] == "typical_day_template"
        assert "coupling_json" not in rep["data"]["home"]["latest"]
        assert repo.ew_get_replay_lock()["locked"] is True
        # 恢复实时在线后自动解锁
        app.api_post("/api/ew/run", {"source": "restore_live"})
        assert repo.ew_get_replay_lock()["locked"] is False
        after_params = app.api_get("/api/ew/params")["data"]
        assert before_params["renewgen_db_path"] == after_params["renewgen_db_path"]

        # 3. 导出 JSON 并重新导入
        exp = app.api_get(f"/api/templates/{tid}/export")
        assert exp["ok"] is True and exp["data"]["schema"] == "PAS-TYPICAL-DAY-TEMPLATE-V1"
        imp_payload = dict(exp["data"])
        imp_payload["name"] = "导入测试极昼模板"
        imp = app.api_post("/api/templates/import", imp_payload)
        assert imp["ok"] is True and imp["data"]["source_type"] == "imported"

        # 4. 沉淀当前运行断面
        cap = app.api_post("/api/templates/capture", {"name": "当前演练断面快照", "tag": "custom", "training_notes": "培训用"})
        assert cap["ok"] is True and cap["data"]["source_type"] == "live_snapshot"

        # 5. 删除沉淀模板
        dl = app.api_post(f"/api/templates/{cap['data']['template_id']}/delete", {})
        assert dl["ok"] is True and dl["data"]["deleted"] is True
    finally:
        repo.close()


def test_dispatch_slow_webhook_does_not_block_pas_repository_and_handles_failure(tmp_path: Path, monkeypatch):
    """验证慢 Webhook 在全局锁与 SQLite 写事务外执行：绝不阻塞 PAS 并发读写、防重复推送，且失败可回滚原状态并落库回执。"""
    import threading
    import time
    import urllib.error
    import urllib.request
    from pas import dispatch_bridge

    _seed_workspace(tmp_path)
    repo = Repository(tmp_path / "pas.db")
    repo.initialize()
    try:
        repo.dispatch_config_save({
            "control_mode": "closed_loop_reserved",
            "webhook_url": "http://127.0.0.1:19999/pas-hook",
            "webhook_timeout_sec": 5.0,
        })
        order = repo.dispatch_order_create(
            {
                "source_module": "EW",
                "action_type": "shed_flexible_load",
                "device_name": "站区柔性电采暖负荷",
                "target_kw": 12.5,
                "reason": "慢 Webhook 非阻塞回归测试",
                "status": "pending_approval",
            },
            workspace_dir=tmp_path,
        )
        oid = order["order_id"]
        repo.dispatch_order_transition(oid, action="approve", actor="值班长", workspace_dir=tmp_path)

        webhook_entered = threading.Event()
        release_webhook = threading.Event()

        class _FakeResp:
            status = 200

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def read(self, _n=512):
                return b'{"accepted": true}'

        def _slow_urlopen(req, timeout=5.0):
            webhook_entered.set()
            assert release_webhook.wait(timeout=5.0)
            return _FakeResp()

        monkeypatch.setattr(urllib.request, "urlopen", _slow_urlopen)

        result_holder: dict[str, object] = {}

        def _worker():
            result_holder["res"] = repo.dispatch_order_transition(
                oid, action="dispatch", actor="值班长", workspace_dir=tmp_path
            )

        t = threading.Thread(target=_worker, daemon=True)
        t.start()
        assert webhook_entered.wait(timeout=3.0), "Webhook 未按预期进入发送阶段"

        # 慢 Webhook 阻塞期间，主线程的 PAS 读与写事务必须在 0.3s 内无阻塞完成
        t0 = time.monotonic()
        inflight = repo.dispatch_order_get(oid)
        assert inflight is not None and inflight["status"] == "dispatching"
        # 并发创建新工单（写事务）也不得被阻塞
        other = repo.dispatch_order_create(
            {
                "source_module": "MANUAL",
                "action_type": "shed_flexible_load",
                "device_name": "站区柔性电采暖负荷",
                "target_kw": 13.0,
                "status": "pending_approval",
            },
            workspace_dir=tmp_path,
        )
        elapsed = time.monotonic() - t0
        assert elapsed < 0.5, f"慢 Webhook 阻塞了 PAS 仓库读写（耗时 {elapsed:.3f}s）"
        assert other["order_id"] != oid

        # 推送中重复提交必须被原子拦截
        try:
            repo.dispatch_order_transition(oid, action="dispatch", actor="值班长", workspace_dir=tmp_path)
            assert False, "dispatching 中重复下发未被拦截"
        except ValueError as exc:
            assert "正在推送" in str(exc)

        # 放行慢 Webhook，校验最终状态与回执落库
        release_webhook.set()
        t.join(timeout=3.0)
        assert not t.is_alive()
        res = result_holder["res"]
        assert isinstance(res, dict) and res["status"] == "dispatched"
        assert res["dispatch_receipt"]["ok"] is True
        assert res["dispatch_receipt"]["http_status"] == 200

        # 验证 Webhook 失败时：批量与单条均恢复原状态 approved 并保留失败回执
        oid2 = other["order_id"]
        repo.dispatch_order_transition(oid2, action="approve", actor="值班长", workspace_dir=tmp_path)

        def _failing_urlopen(req, timeout=5.0):
            raise urllib.error.URLError("connection refused")

        monkeypatch.setattr(urllib.request, "urlopen", _failing_urlopen)
        batch = repo.dispatch_orders_batch_transition(
            [oid2], action="dispatch", actor="值班长", workspace_dir=tmp_path
        )
        assert batch["succeeded_count"] == 0
        assert batch["failed_count"] == 1
        assert "Webhook 推送失败" in batch["failed"][0]["error"]

        after_fail = repo.dispatch_order_get(oid2)
        assert after_fail is not None
        assert after_fail["status"] == "approved"
        assert after_fail["dispatch_receipt"]["ok"] is False
        assert "Webhook 推送失败" in after_fail["dispatch_receipt"]["message"]
        assert dispatch_bridge.execute_dispatch_webhook is not None
    finally:
        repo.close()
