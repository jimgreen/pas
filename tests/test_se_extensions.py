"""覆盖 SE 伪量测、坏量测、运行日志（存储/读取/定期删除）及 Web API 的单元测试。"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from pas.db import Repository
from pas.dbdef import build_dbdef_rows
from pas.input_store import measurement_input
from pas.se_bad import detect_suspect_statuses
from pas.se_log import maybe_auto_purge_se_logs, preview_purge_se_logs, purge_se_logs, record_se_log
from pas.se_pseudo import ensure_se_pseudo_columns
from pas.web import PasWebApp


def _build_temp_wide_scada(path: Path) -> Path:
    """构造最小只读宽表 scdfe_d 测试库。"""
    conn = sqlite3.connect(path)
    try:
        conn.execute(
            """CREATE TABLE ACNode (
                   idx INTEGER PRIMARY KEY, name TEXT,
                   uab REAL, uab_qual INTEGER, uab_pre REAL, uab_time INTEGER, uab_notuse INTEGER, uab_weight REAL, uab_rtu INTEGER, uab_pnt INTEGER
               )"""
        )
        conn.execute("INSERT INTO ACNode VALUES (1, 'Bus1', 380.0, 0, 380.0, 1700000000000, 0, 1.0, 1, 1)")
        conn.execute("INSERT INTO ACNode VALUES (2, 'Bus2', NULL, 1, NULL, 1700000000000, 0, 1.0, 1, 2)")
        conn.execute(
            """CREATE TABLE ACBreak (
                   idx INTEGER PRIMARY KEY, name TEXT,
                   position INTEGER, position_qual INTEGER, position_notuse INTEGER,
                   ia REAL, ia_qual INTEGER, ia_pre REAL, ia_time INTEGER, ia_notuse INTEGER, ia_weight REAL, ia_rtu INTEGER, ia_pnt INTEGER
               )"""
        )
        conn.execute("INSERT INTO ACBreak VALUES (1, 'Brk1', 1, 0, 0, 12.5, 0, 12.5, 1700000000000, 0, 1.0, 1, 3)")
        conn.commit()
    finally:
        conn.close()
    return path


def _make_dummy_app(tmp_path: Path) -> tuple[PasWebApp, Repository]:
    db_path = tmp_path / "se.db"
    repo = Repository(db_path)
    repo.initialize()
    cfg = SimpleNamespace(
        kernel_root=tmp_path,
        database=db_path,
        databases={"se": db_path},
        tasks={
            "se": SimpleNamespace(
                name="se",
                enabled=True,
                period_seconds=60,
                model_file=None,
                measurement_file=None,
                parameter_file=None,
                limit_file=None,
            ),
            "lf": SimpleNamespace(name="lf", enabled=False, period_seconds=60, model_file=None, parameter_file=None),
            "ca": SimpleNamespace(name="ca", enabled=False, period_seconds=300, model_file=None, limit_file=None, scan_n1=False),
        },
        workspace_root=str(tmp_path),
        runtime="realtime",
        scenario="test",
        workspace_directory=str(tmp_path),
    )
    sched = SimpleNamespace(status=lambda: {"active_tasks": [], "pending_tasks": [], "jobs": [], "schedules": []})
    web_root = Path(__file__).resolve().parent.parent / "web"
    return PasWebApp(cfg, repo, sched, web_root), repo


def test_pseudo_meas_and_stat_crud_and_legacy_cleanup(tmp_path: Path) -> None:
    """验证伪量测/伪状态 CRUD、历史污染清理以及 dbdef 不再污染配置表。"""
    repo = Repository(tmp_path / "se.db")
    repo.initialize()
    try:
        # 模拟历史上 dbdef 误写入 pas_se_psemeas_define 的脏数据（id >= 1_000_000 且无 device_type）
        with repo._lock:
            conn = repo._connection()
            conn.execute(
                "INSERT INTO pas_se_psemeas_define(id, meas_id, meas_name, dev_name, meas_type, meas_value, meas_weight, meas_useflag) VALUES (894000001, 1, 'dirty', 'Brk1', 1, 0.0, 1e-8, 1)"
            )
            conn.commit()
            cleaned = ensure_se_pseudo_columns(conn)
            conn.commit()
            assert cleaned == 1

        # 新增伪量测定义并检验去重更新与审计日志
        saved = repo.se_pseudo_meas_save(
            {
                "device_type": "ACNode",
                "device_idx": 1,
                "device_name": "Bus1",
                "metric": "uab",
                "meas_value": 380.5,
                "meas_weight": 0.01,
                "meas_useflag": 1,
                "source_mode": "manual",
                "note": "测试母线伪量测",
            }
        )
        assert saved["id"] == 1
        assert saved["se_type"] == "V"
        assert saved["unit"] == "V"

        # 同设备同指标再次保存应执行更新而非重复插入
        updated = repo.se_pseudo_meas_save(
            {
                "device_type": "ACNode",
                "device_idx": 1,
                "device_name": "Bus1",
                "metric": "uab",
                "meas_value": 382.0,
                "meas_weight": 0.02,
                "meas_useflag": 1,
            }
        )
        assert updated["id"] == saved["id"]
        assert len(repo.se_pseudo_meas_list()) == 1

        # 伪状态 CRUD
        pstat = repo.se_pseudo_stat_save(
            {
                "device_type": "ACBreak",
                "device_idx": 1,
                "device_name": "Brk1",
                "stat_value": 0,
                "stat_useflag": 1,
                "note": "强制分位",
            }
        )
        assert pstat["metric"] == "status"
        assert len(repo.se_pseudo_stat_list(enabled_only=True)) == 1

        # 验证 build_dbdef_rows 不再写入 pas_se_psemeas_define
        dbdef_rows = build_dbdef_rows(
            "se",
            {
                "converged": True,
                "measurements": [{"idx": 1, "name": "p1", "device_name": "Brk1", "meas_type": "P_FROM", "value": 0.0, "estimated_value": 0.0, "valid": True, "source": "pseudo", "reason": "observability"}],
                "missing_measurements": [{"device_idx": 2, "meas_name": "ACNode.2.uab", "device_name": "Bus2", "se_type": "V_MAG", "raw_value": None, "reason": "missing_sample"}],
            },
            run_id=10,
        )
        assert "pas_se_psemeas_define" not in dbdef_rows
        assert "pas_se_psemeas" in dbdef_rows
        assert len(dbdef_rows["pas_se_nomeas"]) == 1

        assert repo.se_pseudo_meas_delete(saved["id"]) is True
        assert repo.se_pseudo_stat_delete(pstat["id"]) is True
        # 验证变更审计均统一记录到 se_run_log
        logs = repo.se_logs_list(stage="pseudo_change")
        assert logs["total"] >= 4
    finally:
        repo.close()


def test_measurement_input_applies_bad_policy_and_pseudo_injection(tmp_path: Path) -> None:
    """验证坏量测屏蔽策略与人工伪量测/伪状态能够正确生成带 status 列的 .meas 与内存拓扑覆盖。"""
    scada_db = _build_temp_wide_scada(tmp_path / "scdfe_d.db")
    model = {
        "Model": [{"u_unit": "V", "p_unit": "kW", "i_unit": "A"}],
        "ACNode": [{"idx": 1, "name": "Bus1"}, {"idx": 2, "name": "Bus2"}],
        "ACBreak": [{"idx": 1, "name": "Brk1", "status": 1}],
    }
    task = SimpleNamespace(measurement_file=scada_db, model_file=None, point_catalog_file=None)
    bad_policies = [{"id": 7, "device_type": "ACNode", "device_name": "Bus1", "metric": "uab", "action": "suppress", "enabled": 1, "reason": "漂移"}]
    pseudo_meas = [{"id": 3, "device_type": "ACNode", "device_idx": 2, "dev_name": "Bus2", "metric": "uab", "se_type": "V_MAG", "unit": "V", "meas_value": 379.5, "meas_weight": 0.001, "meas_useflag": 1, "note": "人工补测"}]
    pseudo_stat = [{"id": 2, "device_type": "ACBreak", "device_idx": 1, "dev_name": "Brk1", "metric": "status", "stat_value": 0, "stat_useflag": 1}]

    with measurement_input(
        task,
        model,
        scada_snapshot=True,
        bad_policies=bad_policies,
        pseudo_meas_defines=pseudo_meas,
        pseudo_stat_defines=pseudo_stat,
    ) as (meas_path, meta):
        text = meas_path.read_text(encoding="utf-8")
        assert "@ idx name dev_type dev_name meas_type weight valid value status" in text
        assert meta["policy_suppressed_count"] == 1
        assert meta["user_pseudo_injected"] == 1
        assert meta["pseudo_stat_applied"] == 1
        assert meta["topology_overrides"]["ACBreak"][1]["status"] == 0
        assert len(meta["missing_measurements"]) == 1
        # Bus1.uab 被置 valid=0 status=1；Bus2.uab 作为伪量测置 valid=1 status=2
        lines = [ln for ln in text.splitlines() if ln.startswith("# ")]
        assert any("Bus1" in ln and ln.endswith(" 0 380.0 1") for ln in lines)
        assert any("Bus2" in ln and ln.endswith(" 1 379.5 2") for ln in lines)


def test_bad_data_workflow_ack_suppress_convert_and_suspect_status(tmp_path: Path) -> None:
    """验证坏量测确认、屏蔽策略、一键转伪量测、跨运行保留确认状态以及可疑遥信识别。"""
    repo = Repository(tmp_path / "se.db")
    repo.initialize()
    try:
        sid = repo.upsert_schedule("se", True, 60, {})
        run1 = repo.start_run(sid, "se", "2026-11-25T00:00:00+00:00", str(tmp_path), "fp1", "manual")
        sample_result = {
            "converged": True,
            "observable": True,
            "iterations": 4,
            "objective": 12.5,
            "max_correction": 1e-6,
            "residual_inf": 15.0,
            "measurements": [
                {
                    "idx": 1,
                    "name": "ACNode.1.uab",
                    "device_type": "ACNode",
                    "device_idx": 1,
                    "device_name": "Bus1",
                    "metric": "uab",
                    "meas_type": "V_MAG",
                    "unit": "V",
                    "value": 420.0,
                    "estimated_value": 380.0,
                    "residual": 40.0,
                    "normalized_residual": 9.5,
                    "weight": 1.0,
                    "valid": False,
                    "is_bad": 1,
                    "is_good": 0,
                    "source": "bad_data",
                    "reason": "norm_residual_exceeded",
                },
                {
                    "idx": 2,
                    "name": "ACBreak.1.p",
                    "device_type": "ACBreak",
                    "device_idx": 1,
                    "device_name": "Brk1",
                    "metric": "i_p",
                    "meas_type": "P_FROM",
                    "unit": "kW",
                    "value": 0.0,
                    "estimated_value": 0.0,
                    "residual": 0.0,
                    "weight": 1e-8,
                    "valid": True,
                    "is_bad": 0,
                    "is_good": 0,
                    "is_pseudo": 1,
                    "pseudo_origin": "kernel_auto",
                    "source": "pseudo",
                    "reason": "observability",
                },
            ],
            "suspect_statuses": [
                {
                    "device_type": "ACBreak",
                    "device_idx": 1,
                    "device_name": "Brk1",
                    "metric": "status",
                    "scada_status": 0,
                    "model_status": 1,
                    "se_inferred_status": 1,
                    "evidence": "ia_meas=25.00 A",
                    "reason": "breaker_open_with_live_current",
                }
            ],
            "se_statistics": {"meas_count": 1, "valid_meas_count": 1, "good_meas_count": 0, "pass_rate": 0.0, "bad_data_count": 1},
        }
        with repo.result_transaction():
            repo.store_se_result(run1, sample_result)

        bad_list = repo.se_bad_current()
        assert len(bad_list) == 1
        assert bad_list[0]["ack_status"] == "unacked"

        # 确认消警并在下一次运行同点再现时保留 acked 状态
        acked = repo.se_bad_ack(bad_list[0]["id"], ack_status="acked", ack_note="现场校验中")
        assert acked["ack_status"] == "acked"

        run2 = repo.start_run(sid, "se", "2026-11-25T00:01:00+00:00", str(tmp_path), "fp2", "manual")
        with repo.result_transaction():
            repo.store_se_result(run2, sample_result)
        bad_list2 = repo.se_bad_current()
        assert bad_list2[0]["ack_status"] == "acked"

        # 一键转伪量测
        conv = repo.se_bad_convert_pseudo(bad_id=bad_list2[0]["id"])
        assert conv["policy"]["action"] == "replace_pseudo"
        assert conv["pseudo_define"]["meas_value"] == pytest.approx(380.0)
        assert conv["pseudo_define"]["source_mode"] == "bad_replace"

        # 验证可疑遥信识别函数
        suspects = detect_suspect_statuses(
            {"ACBreak": [{"idx": 1, "name": "Brk1", "status": 1}]},
            {"ACBreak": [{"idx": 1, "name": "Brk1", "ia_se": 30.0}]},
            {("ACBreak", 1, "ia"): {"meas_value": 28.0}},
            {"ACBreak": {1: {"status": 0}}},
        )
        assert len(suspects) == 1
        assert suspects[0]["reason"] == "breaker_open_with_live_current"
        abn = repo.se_bad_abnormal(category="susstat")
        assert abn["total"] == 1
    finally:
        repo.close()


def test_se_run_log_storage_query_retention_and_auto_purge(tmp_path: Path) -> None:
    """验证 SE 运行日志的级别过滤、多维检索、CSV 导出以及按天数与条数上限的定期自动删除。"""
    repo = Repository(tmp_path / "se.db")
    repo.initialize()
    try:
        now_dt = datetime(2026, 11, 25, 12, 0, 0, tzinfo=timezone.utc)
        with repo._lock:
            conn = repo._connection()
            # min_level 默认 INFO，DEBUG 应被过滤
            skipped = record_se_log(conn, level="DEBUG", stage="solve", message="debug skipped", calc_time=now_dt.isoformat(timespec="milliseconds"))
            assert skipped is None
            # 插入 40 天前的 INFO（超 30 天应删除）、40 天前的 ERROR（未超 90 天应保留）、100 天前的 ERROR（应删除）和今日 INFO
            record_se_log(conn, level="INFO", stage="solve", run_id=1, message="old info", calc_time=(now_dt - timedelta(days=40)).isoformat(timespec="milliseconds"))
            record_se_log(conn, level="ERROR", stage="error", run_id=2, message="mid error keep", calc_time=(now_dt - timedelta(days=40)).isoformat(timespec="milliseconds"))
            record_se_log(conn, level="ERROR", stage="error", run_id=3, message="ancient error drop", calc_time=(now_dt - timedelta(days=100)).isoformat(timespec="milliseconds"))
            record_se_log(conn, level="INFO", stage="persist", run_id=4, message="fresh info", calc_time=now_dt.isoformat(timespec="milliseconds"))
            conn.commit()

            preview = preview_purge_se_logs(conn, now_dt=now_dt)
            assert preview["expired_count"] == 2
            assert preview["total_to_delete"] == 2

            # 首次到期自动清理应生效
            auto_res = maybe_auto_purge_se_logs(conn, now_dt=now_dt)
            conn.commit()
            assert auto_res is not None
            assert auto_res["deleted"] == 2

            # 间隔未到（1 小时后）再次调用不触发清理
            assert maybe_auto_purge_se_logs(conn, now_dt=now_dt + timedelta(hours=1)) is None

            # 超过 max_rows 裁剪测试
            for i in range(12):
                record_se_log(conn, level="INFO", stage="solve", run_id=100 + i, message=f"batch {i}", calc_time=(now_dt + timedelta(seconds=i)).isoformat(timespec="milliseconds"))
            conn.commit()
            trim_res = purge_se_logs(conn, retention_days=365, keep_error_days=365, max_rows=5, source="operator", now_dt=now_dt + timedelta(hours=10))
            conn.commit()
            assert trim_res["overflow_count"] > 0

        # 检验查询与 CSV 导出
        page = repo.se_logs_list(stage="cleanup")
        assert page["total"] >= 1
        csv_text = repo.se_logs_export_csv(stage="cleanup")
        assert "log_id,run_id,calc_time,level,stage" in csv_text
        assert "cleanup" in csv_text
    finally:
        repo.close()


def test_se_extensions_web_api_and_static_pages(tmp_path: Path) -> None:
    """验证三模块 REST API（GET/POST/PUT/DELETE）及独立 HTML 页面的 1 级/2 级导航一致性。"""
    app, repo = _make_dummy_app(tmp_path)
    try:
        # 1. 伪量测 API 闭环
        assert app.api_get("/api/se/pseudo/overview")["ok"] is True
        created = app.api_post(
            "/api/se/pseudo/meas",
            {"device_type": "ACNode", "device_name": "Bus1", "metric": "uab", "meas_value": 380.0, "meas_weight": 0.01},
        )
        assert created["ok"] is True
        pid = created["data"]["id"]
        assert app.api_put(f"/api/se/pseudo/meas/{pid}", {"device_type": "ACNode", "device_name": "Bus1", "metric": "uab", "meas_value": 385.0, "meas_weight": 0.01})["ok"] is True
        assert app.api_delete(f"/api/se/pseudo/meas/{pid}")["data"]["deleted"] is True

        # 2. 坏量测策略 API 闭环
        assert app.api_get("/api/se/bad/overview")["ok"] is True
        pol = app.api_post(
            "/api/se/bad/policies",
            {"device_type": "ACNode", "device_name": "Bus1", "metric": "uab", "action": "suppress", "enabled": 1},
        )
        assert pol["ok"] is True
        pol_id = pol["data"]["id"]
        assert app.api_delete(f"/api/se/bad/policies/{pol_id}")["data"]["deleted"] is True

        # 3. 运行日志 API 闭环
        assert app.api_get("/api/se/logs/summary")["ok"] is True
        pol_upd = app.api_post("/api/se/logs/policy", {"retention_days": 15, "keep_error_days": 60, "max_rows": 20000, "cleanup_interval_hours": 12, "min_level": "INFO", "enabled": 1})
        assert pol_upd["ok"] is True
        assert pol_upd["data"]["retention_days"] == 15
        dry = app.api_post("/api/se/logs/purge", {"dry_run": True})
        assert dry["ok"] is True

        # 4. 验证全部 10 套独立 SE 子页面静态路径、新三栏主画面、潮流图页及 1 级/2 级导航结构
        home_api = app.api_get("/api/se/home")
        assert home_api["ok"] is True
        assert "observability" in home_api["data"]
        assert "core_metrics" in home_api["data"]
        assert "core_history" in home_api["data"]
        assert "completion" in home_api["data"]["core_metrics"]
        assert "bad_rate" in home_api["data"]["core_metrics"]
        assert "pass_rate_series" in home_api["data"]
        assert "today_stats" in home_api["data"]

        for html_name in (
            "se-main.html",
            "se-flow.html",
            "se-curves.html",
            "se-measurements.html",
            "se-params.html",
            "se-prefilter.html",
            "se-pseudo.html",
            "se-bad.html",
            "se-logs.html",
        ):
            p = app.static_path(f"/{html_name}")
            assert p is not None and p.is_file()
            text = p.read_text(encoding="utf-8")
            assert 'class="nav-sub"' in text
            for sub_link in (
                "/se-flow.html",
                "/se-curves.html",
                "/se-measurements.html",
                "/se-params.html",
                "/se-prefilter.html",
                "/se-pseudo.html",
                "/se-bad.html",
                "/se-logs.html",
            ):
                assert sub_link in text
            assert "/analysis/se.html" not in text
            assert "/se-devices.html" not in text
        # 新主画面为三栏总控布局，潮流图独立于 /se-flow.html
        main_html = app.static_path("/se-main.html").read_text(encoding="utf-8")
        assert 'class="se-home-grid"' in main_html
        assert "/assets/se-home.js" in main_html
        flow_html = app.static_path("/se-flow.html").read_text(encoding="utf-8")
        assert 'data-se-view="topology"' in flow_html
        assert 'id="se-view-tabs"' not in flow_html
        # 运行与调度已并入运行日志页
        logs_html = app.static_path("/se-logs.html").read_text(encoding="utf-8")
        assert 'id="se-schedule-form"' in logs_html
        # 坏量测页已去重移除“预过滤”分段按钮
        bad_html = app.static_path("/se-bad.html").read_text(encoding="utf-8")
        assert 'data-cat="filter"' not in bad_html
        # 非 SE 页面应保持 1 级导航清爽（无 nav-sub）
        lf_html = app.static_path("/analysis/lf.html").read_text(encoding="utf-8")
        assert 'class="nav-sub"' not in lf_html
        assert 'data-route="se-root"' in lf_html
    finally:
        repo.close()


def test_prefilter_rules_input_exclusion_persistence_and_api(tmp_path: Path) -> None:
    """验证预过滤规则 CRUD、SE 输入拦截、结果落库、分布分析及 Web API 闭环。"""
    app, repo = _make_dummy_app(tmp_path)
    try:
        # 1. 创建按设备类上下限越界规则（380V 电压节点上限设为 370V 以触发命中）
        created = app.api_post(
            "/api/se/prefilter/rules",
            {
                "scope": "device_type",
                "device_type": "ACNode",
                "metric": "uab",
                "rule_type": "range",
                "min_value": 300.0,
                "max_value": 370.0,
                "enabled": 1,
                "note": "电压上限预过滤测试",
            },
        )
        assert created["ok"] is True
        rid = created["data"]["id"]
        assert created["data"]["device_name"] == "*"

        # 2. 验证 measurement_input 命中规则并将 Bus1.uab=380.0 标为 valid=0 status=1
        scada_db = _build_temp_wide_scada(tmp_path / "scdfe_d_pf.db")
        model = {
            "Model": [{"u_unit": "V", "p_unit": "kW", "i_unit": "A"}],
            "ACNode": [{"idx": 1, "name": "Bus1"}, {"idx": 2, "name": "Bus2"}],
            "ACBreak": [{"idx": 1, "name": "Brk1", "status": 1}],
        }
        task = SimpleNamespace(measurement_file=scada_db, model_file=None, point_catalog_file=None)
        rules = repo.se_prefilter_rules(enabled_only=True)
        with measurement_input(task, model, scada_snapshot=True, prefilter_rules=rules) as (meas_path, meta):
            text = meas_path.read_text(encoding="utf-8")
            assert meta["rule_prefiltered_count"] == 1
            lines = [ln for ln in text.splitlines() if ln.startswith("# ")]
            assert any("Bus1" in ln and ln.endswith(" 0 380.0 1") for ln in lines)

        # 3. 验证 store_se_result 写入 se_prefilter_result 与分析统计接口
        sid = repo.upsert_schedule("se", True, 60, {})
        run1 = repo.start_run(sid, "se", "2026-11-25T10:00:00+00:00", str(tmp_path), "fp-pf", "manual")
        with repo.result_transaction():
            repo.store_se_result(
                run1,
                {
                    "converged": True,
                    "observable": True,
                    "iterations": 2,
                    "measurements": [
                        {
                            "idx": 1,
                            "name": "ACNode.1.uab",
                            "device_type": "ACNode",
                            "device_idx": 1,
                            "device_name": "Bus1",
                            "metric": "uab",
                            "meas_type": "V",
                            "unit": "V",
                            "value": 380.0,
                            "min_value": 300.0,
                            "max_value": 370.0,
                            "valid": False,
                            "source": "prefiltered",
                            "prefilter_origin": "rule",
                            "prefilter_rule_id": rid,
                            "reason": "above_max(380.000 > 370.000)",
                        }
                    ],
                    "se_statistics": {"meas_count": 1, "prefiltered_count": 1},
                },
            )
        ov = app.api_get("/api/se/prefilter/overview")
        assert ov["ok"] is True
        assert ov["data"]["total"] == 1
        assert ov["data"]["by_rule"] == 1
        res_page = app.api_get("/api/se/prefilter/results?origin=rule")
        assert res_page["ok"] is True and res_page["data"]["total"] == 1
        ana = app.api_get("/api/se/prefilter/analysis")
        assert ana["ok"] is True and len(ana["data"]["by_reason"]) == 1

        # 4. PUT 更新与 DELETE 删除及审计日志检查
        upd = app.api_put(
            f"/api/se/prefilter/rules/{rid}",
            {"scope": "device_type", "device_type": "ACNode", "metric": "uab", "rule_type": "force_filter", "enabled": 0},
        )
        assert upd["ok"] is True and upd["data"]["rule_type"] == "force_filter"
        deleted = app.api_delete(f"/api/se/prefilter/rules/{rid}")
        assert deleted["ok"] is True and deleted["data"]["deleted"] is True
        logs = repo.se_logs_list(stage="prefilter_change")
        assert logs["total"] >= 3
    finally:
        repo.close()


def test_se_optimizations_regressions(tmp_path: Path) -> None:
    """回归验证：NaN 清洗、单次聚合潮流快照、大残差过滤与全量导出、lite 探活、单位感知可疑遥信及僵尸任务回收。"""
    import math
    from pas.kernels import _json_value, _number
    from pas.se_bad import detect_suspect_statuses
    from pas.se_log import VALID_LOG_STAGES
    from pas.web import _sanitize_json

    # 1. NaN / Inf 清洗保护
    assert _number(float("nan"), -1.0) == -1.0
    assert _number(float("inf"), 0.0) == 0.0
    assert _json_value({"a": float("nan"), "b": [1.5, float("-inf")]}) == {"a": None, "b": [1.5, None]}
    assert _sanitize_json({"x": float("nan"), "y": (2.0, float("inf"))}) == {"x": None, "y": [2.0, None]}
    assert "prefilter_change" in VALID_LOG_STAGES

    # 2. 可疑遥信按工程单位换算（kA 下 0.01 kA = 10 A > 0.005 kA 应命中；0.002 kA = 2 A 不应误报）
    suspects_ka = detect_suspect_statuses(
        {"Model": [{"i_unit": "kA", "p_unit": "MW"}], "ACBreak": [{"idx": 1, "name": "CB1", "status": 1}, {"idx": 2, "name": "CB2", "status": 1}]},
        {"ACBreak": []},
        {("ACBreak", 1, "ia"): {"meas_value": 0.01}, ("ACBreak", 2, "ia"): {"meas_value": 0.002}},
        {"ACBreak": {1: {"status": 0}, 2: {"status": 0}}},
    )
    assert [s["device_name"] for s in suspects_ka] == ["CB1"]
    assert "kA" in suspects_ka[0]["evidence"]

    # 3. 僵尸 running 任务回收 + se_topology_snapshot + high_residual_only + CSV 全量导出 + /api/health?lite=1
    app, repo = _make_dummy_app(tmp_path)
    try:
        sid = repo.upsert_schedule("se", True, 60, {})
        z_run = repo.start_run(sid, "se", "2026-11-25T00:00:00Z", "k", "fp", "schedule")
        assert repo.get_run(z_run)["status"] == "running"
        repo.initialize()
        assert repo.get_run(z_run)["status"] == "failed"

        run_id = repo.start_run(sid, "se", "2026-11-25T01:00:00Z", "k", "fp", "manual")
        with repo.result_transaction():
            repo.store_se_result(
                run_id,
                {
                    "converged": True,
                    "observable": True,
                    "iterations": 3,
                    "measurements": [
                        {
                            "idx": 1, "name": "ACNode.1.uab", "device_type": "ACNode", "device_idx": 1,
                            "device_name": "Bus1", "metric": "uab", "meas_type": "V", "unit": "V",
                            "value": 380.0, "estimated_value": 379.5, "residual": 0.5,
                            "normalized_residual": 0.4, "valid": True, "source": "normal",
                        },
                        {
                            "idx": 2, "name": "ACNode.2.uab", "device_type": "ACNode", "device_idx": 2,
                            "device_name": "Bus2", "metric": "uab", "meas_type": "V", "unit": "V",
                            "value": 395.0, "estimated_value": 380.0, "residual": 15.0,
                            "normalized_residual": 2.6, "valid": True, "source": "normal",
                        },
                    ],
                    "device_tables": {"ACNode": [{"idx": 1, "name": "Bus1", "uab_meas": 380.0, "uab_se": 379.5}, {"idx": 2, "name": "Bus2", "uab_meas": 395.0, "uab_se": 380.0}]},
                    "se_statistics": {"meas_count": 2, "valid_meas_count": 2, "good_meas_count": 2, "pass_rate": 1.0},
                },
            )
        snap = repo.se_topology_snapshot()
        assert len(snap["measurements"]) == 2
        assert len(snap["devices_by_type"]["ACNode"]) == 2

        hr = app.api_get("/api/se/measurements?source=normal&high_residual_only=1")
        assert hr["ok"] is True
        assert hr["data"]["meta"]["total"] == 1
        assert hr["data"]["rows"][0]["device_name"] == "Bus2"
        assert hr["data"]["counts"]["high_residual"] == 1

        csv_bytes = repo.se_measurements_export_csv(source="normal", high_residual_only=True)
        csv_str = csv_bytes.decode("utf-8-sig")
        assert "Bus2" in csv_str and "Bus1" not in csv_str

        h_lite = app.api_get("/api/health?lite=1")
        assert h_lite["ok"] is True
        assert "databases" in h_lite["data"]
    finally:
        repo.close()


def test_se_interactive_enhancements_weights_balance_batch_and_replay(tmp_path: Path) -> None:
    """验证三批交互升级：量测权重规则与求解器注入、批量处置、母线 KCL 平衡及历史收敛断面回放。"""
    app, repo = _make_dummy_app(tmp_path)
    try:
        # 1. 量测权重规则 CRUD（设备类 + 单设备优先级）及 measurement_input 注入验证
        w_type = app.api_post(
            "/api/se/weights",
            {"scope": "device_type", "device_type": "ACNode", "metric": "uab", "weight": 0.25, "enabled": 1, "note": "type rule"},
        )
        assert w_type["ok"] is True
        w_dev = app.api_post(
            "/api/se/weights",
            {"scope": "device", "device_type": "ACNode", "device_idx": 1, "device_name": "Bus1", "metric": "uab", "weight": 2.5, "enabled": 1, "note": "dev rule"},
        )
        assert w_dev["ok"] is True
        wid = w_dev["data"]["id"]

        listed = app.api_get("/api/se/weights?device_type=ACNode")
        assert listed["ok"] is True and len(listed["data"]) == 2

        scada_db = _build_temp_wide_scada(tmp_path / "scdfe_d_wt.db")
        with sqlite3.connect(scada_db) as sc_conn:
            sc_conn.execute("UPDATE ACNode SET uab = 379.0, uab_qual = 0 WHERE idx = 2")
            sc_conn.commit()
        model = {
            "Model": [{"u_unit": "V", "p_unit": "kW", "i_unit": "A"}],
            "ACNode": [{"idx": 1, "name": "Bus1"}, {"idx": 2, "name": "Bus2"}],
            "ACBreak": [{"idx": 1, "name": "Brk1", "status": 1}],
        }
        task = SimpleNamespace(measurement_file=scada_db, model_file=None, point_catalog_file=None)
        w_rules = repo.se_weight_rules(enabled_only=True)
        with measurement_input(task, model, scada_snapshot=True, weight_rules=w_rules) as (meas_path, _meta):
            lines = [ln for ln in meas_path.read_text(encoding="utf-8").splitlines() if ln.startswith("# ")]
            bus1_line = next(ln for ln in lines if "Bus1" in ln)
            bus2_line = next(ln for ln in lines if "Bus2" in ln)
            assert " 2.5 " in bus1_line
            assert " 0.25 " in bus2_line

        upd = app.api_put(
            f"/api/se/weights/{wid}",
            {"scope": "device", "device_type": "ACNode", "device_idx": 1, "device_name": "Bus1", "metric": "uab", "weight": 5.0, "enabled": 1},
        )
        assert upd["ok"] is True and upd["data"]["weight"] == 5.0
        assert app.api_delete(f"/api/se/weights/{wid}")["data"]["deleted"] is True

        # 2. 批量屏蔽与批量预过滤 API
        b_pol = app.api_post(
            "/api/se/bad/policies/batch",
            {
                "items": [
                    {"device_type": "ACNode", "device_name": "Bus1", "metric": "uab", "action": "suppress", "enabled": 1},
                    {"device_type": "ACNode", "device_name": "Bus2", "metric": "uab", "action": "suppress", "enabled": 1},
                ]
            },
        )
        assert b_pol["ok"] is True and len(b_pol["data"]) == 2
        b_pf = app.api_post(
            "/api/se/prefilter/rules/batch",
            {
                "items": [
                    {"scope": "device", "device_type": "ACNode", "device_name": "Bus1", "metric": "uab", "rule_type": "force_filter", "enabled": 1},
                    {"scope": "device", "device_type": "ACNode", "device_name": "Bus2", "metric": "uab", "rule_type": "force_filter", "enabled": 1},
                ]
            },
        )
        assert b_pf["ok"] is True and len(b_pf["data"]) == 2

        # 3. 构造两次历史收敛断面并验证 /api/se/runs/converged、历史断面回放、历史导出与 /api/se/balance
        sid = repo.upsert_schedule("se", True, 60, {})
        run1 = repo.start_run(sid, "se", "2026-11-26T00:00:00Z", "k", "fp1", "manual")
        with repo.result_transaction():
            repo.store_se_result(
                run1,
                {
                    "converged": True,
                    "observable": True,
                    "iterations": 2,
                    "measurements": [
                        {
                            "idx": 1, "name": "ACNode.1.uab", "device_type": "ACNode", "device_idx": 1,
                            "device_name": "Bus1", "metric": "uab", "meas_type": "V", "unit": "V",
                            "value": 381.0, "estimated_value": 380.2, "residual": 0.8,
                            "normalized_residual": 0.5, "valid": True, "source": "normal",
                        }
                    ],
                    "device_tables": {"ACNode": [{"idx": 1, "name": "Bus1", "uab_meas": 381.0, "uab_se": 380.2}]},
                    "se_statistics": {"meas_count": 1, "valid_meas_count": 1, "good_meas_count": 1, "pass_rate": 1.0},
                },
            )
        repo.finish_run(run1, "succeeded", "2026-11-26T00:00:01Z", 1.0, 0)

        run2 = repo.start_run(sid, "se", "2026-11-26T00:05:00Z", "k", "fp2", "manual")
        with repo.result_transaction():
            repo.store_se_result(
                run2,
                {
                    "converged": True,
                    "observable": True,
                    "iterations": 3,
                    "measurements": [
                        {
                            "idx": 1, "name": "ACNode.1.uab", "device_type": "ACNode", "device_idx": 1,
                            "device_name": "Bus1", "metric": "uab", "meas_type": "V", "unit": "V",
                            "value": 399.0, "estimated_value": 380.0, "residual": 19.0,
                            "normalized_residual": 3.5, "valid": True, "source": "normal", "is_bad_data": True,
                        }
                    ],
                    "device_tables": {"ACNode": [{"idx": 1, "name": "Bus1", "uab_meas": 399.0, "uab_se": 380.0}]},
                    "se_statistics": {"meas_count": 1, "valid_meas_count": 1, "good_meas_count": 0, "bad_data_count": 1, "pass_rate": 0.0},
                },
            )
        repo.finish_run(run2, "succeeded", "2026-11-26T00:05:01Z", 1.0, 0)

        conv = app.api_get("/api/se/runs/converged?limit=10")
        assert conv["ok"] is True
        assert [r["run_id"] for r in conv["data"][:2]] == [run2, run1]

        hist_meas = app.api_get(f"/api/se/measurements?run_id={run1}")
        assert hist_meas["ok"] is True
        assert hist_meas["data"]["meta"]["run_id"] == run1
        assert hist_meas["data"]["rows"][0]["meas_value"] == 381.0

        hist_csv = repo.se_measurements_export_csv(run_id=run1).decode("utf-8-sig")
        assert "381.0" in hist_csv and "399.0" not in hist_csv

        hist_topo = app.api_get(f"/api/se/topology-values?run_id={run1}")
        assert hist_topo["ok"] is True
        assert hist_topo["data"]["run_id"] == run1
        assert hist_topo["data"]["is_history"] is True

        hist_dev = app.api_get(f"/api/se/devices?type=ACNode&run_id={run1}")
        assert hist_dev["ok"] is True
        assert hist_dev["data"]["is_history"] is True
        assert hist_dev["data"]["run_id"] == run1
        assert hist_dev["data"]["rows"][0]["uab_meas"] == 381.0

        bal = app.api_get("/api/se/balance")
        assert bal["ok"] is True
        assert "summary" in bal["data"] and "rows" in bal["data"]
    finally:
        repo.close()


def _build_rtdb_model_db(path: Path, tables: dict[str, tuple[list[str], list[tuple]]]) -> Path:
    """构造内嵌 RTDB 格式的测试模型 SQLite 库，供 read_model_tables 只读读取。"""
    with sqlite3.connect(path) as conn:
        conn.execute("CREATE TABLE rtdb_schema_tables (ordinal INTEGER, table_name TEXT)")
        conn.execute("CREATE TABLE rtdb_schema_columns (table_name TEXT, ordinal INTEGER, eng_name TEXT)")
        for t_ord, (tname, (cols, rows)) in enumerate(tables.items()):
            conn.execute("INSERT INTO rtdb_schema_tables VALUES (?, ?)", (t_ord, tname))
            for c_ord, cname in enumerate(cols):
                conn.execute("INSERT INTO rtdb_schema_columns VALUES (?, ?, ?)", (tname, c_ord, cname))
            col_defs = ", ".join(f"c{i}" for i in range(len(cols)))
            conn.execute(f'CREATE TABLE "rtdb_data_{tname}" (_pos INTEGER, {col_defs})')
            placeholders = ", ".join("?" for _ in range(len(cols) + 1))
            for pos, r in enumerate(rows):
                conn.execute(f'INSERT INTO "rtdb_data_{tname}" VALUES ({placeholders})', (pos, *r))
        conn.commit()
    return path


def test_se_balance_topological_bus_merge_and_history(tmp_path: Path) -> None:
    """验证母线 KCL 平衡按合位断路器归并拓扑母线（消除端节点假不平衡）并支持历史 run_id 回放。"""
    model_db = _build_rtdb_model_db(
        tmp_path / "devices.db",
        {
            "Model": (["u_unit", "p_unit", "i_unit"], [("V", "kW", "A")]),
            "ACNode": (["idx", "name"], [(1, "BusNode"), (2, "GenNode"), (3, "LoadNode")]),
            "ACRealBs": (["idx", "name", "node"], [(10, "380V主母线", 1)]),
            "ACBreak": (["idx", "name", "i_node", "j_node", "status"], [(1, "CB_Gen", 2, 1, 1), (2, "CB_Load", 1, 3, 1)]),
            "ACGenerator": (["idx", "name", "node"], [(1, "Gen1", 2)]),
            "ACLoad": (["idx", "name", "node"], [(1, "Load1", 3)]),
        },
    )

    app, repo = _make_dummy_app(tmp_path)
    app.config.tasks["se"].model_file = model_db
    try:
        sid = repo.upsert_schedule("se", True, 60, {})
        run1 = repo.start_run(sid, "se", "2026-11-26T01:00:00Z", "k", "fp-bal1", "manual")
        with repo.result_transaction():
            repo.store_se_result(
                run1,
                {
                    "converged": True,
                    "observable": True,
                    "iterations": 2,
                    "measurements": [
                        {"idx": 1, "name": "ACNode.1.uab", "device_type": "ACNode", "device_idx": 1, "device_name": "BusNode", "metric": "uab", "meas_type": "V", "unit": "V", "value": 380.0, "estimated_value": 380.0, "valid": True, "source": "normal"},
                        {"idx": 2, "name": "ACGenerator.1.p", "device_type": "ACGenerator", "device_idx": 1, "device_name": "Gen1", "metric": "p", "meas_type": "P_GEN", "unit": "kW", "value": 100.0, "estimated_value": 100.0, "valid": True, "source": "normal"},
                        {"idx": 3, "name": "ACLoad.1.p", "device_type": "ACLoad", "device_idx": 1, "device_name": "Load1", "metric": "p", "meas_type": "P_LOAD", "unit": "kW", "value": 99.5, "estimated_value": 100.0, "valid": True, "source": "normal"},
                    ],
                    "device_tables": {
                        "ACNode": [{"idx": 1, "name": "BusNode", "uab_meas": 380.0, "uab_se": 380.0}, {"idx": 2, "name": "GenNode", "uab_meas": 380.0, "uab_se": 380.0}, {"idx": 3, "name": "LoadNode", "uab_meas": 380.0, "uab_se": 380.0}],
                        "ACGenerator": [{"idx": 1, "name": "Gen1", "p_meas": 100.0, "p_se": 100.0}],
                        "ACLoad": [{"idx": 1, "name": "Load1", "p_meas": 99.5, "p_se": 100.0}],
                    },
                    "se_statistics": {"meas_count": 3, "valid_meas_count": 3, "good_meas_count": 3, "pass_rate": 1.0},
                },
            )
        repo.finish_run(run1, "succeeded", "2026-11-26T01:00:01Z", 0.5, 0)

        # 再写入一次存在真实实测不平衡的新断面 run2，用于对比最新 vs 历史回放
        run2 = repo.start_run(sid, "se", "2026-11-26T01:05:00Z", "k", "fp-bal2", "manual")
        with repo.result_transaction():
            repo.store_se_result(
                run2,
                {
                    "converged": True,
                    "observable": True,
                    "iterations": 2,
                    "measurements": [
                        {"idx": 1, "name": "ACNode.1.uab", "device_type": "ACNode", "device_idx": 1, "device_name": "BusNode", "metric": "uab", "meas_type": "V", "unit": "V", "value": 380.0, "estimated_value": 380.0, "valid": True, "source": "normal"},
                        {"idx": 2, "name": "ACGenerator.1.p", "device_type": "ACGenerator", "device_idx": 1, "device_name": "Gen1", "metric": "p", "meas_type": "P_GEN", "unit": "kW", "value": 120.0, "estimated_value": 100.0, "valid": True, "source": "normal"},
                        {"idx": 3, "name": "ACLoad.1.p", "device_type": "ACLoad", "device_idx": 1, "device_name": "Load1", "metric": "p", "meas_type": "P_LOAD", "unit": "kW", "value": 95.0, "estimated_value": 100.0, "valid": True, "source": "normal"},
                    ],
                    "device_tables": {
                        "ACNode": [{"idx": 1, "name": "BusNode", "uab_meas": 380.0, "uab_se": 380.0}, {"idx": 2, "name": "GenNode", "uab_meas": 380.0, "uab_se": 380.0}, {"idx": 3, "name": "LoadNode", "uab_meas": 380.0, "uab_se": 380.0}],
                        "ACGenerator": [{"idx": 1, "name": "Gen1", "p_meas": 120.0, "p_se": 100.0}],
                        "ACLoad": [{"idx": 1, "name": "Load1", "p_meas": 95.0, "p_se": 100.0}],
                    },
                    "se_statistics": {"meas_count": 3, "valid_meas_count": 3, "good_meas_count": 3, "pass_rate": 1.0},
                },
            )
        repo.finish_run(run2, "succeeded", "2026-11-26T01:05:01Z", 0.5, 0)

        # 最新断面 run2：3 个节点归并为 1 条“380V主母线”，SE 估计 ΔP=0，实测 ΔP=+25 kW 被准确识别为不平衡
        latest_bal = app.api_get("/api/se/balance")
        assert latest_bal["ok"] is True
        assert latest_bal["data"]["summary"]["bus_total"] == 1
        assert latest_bal["data"]["summary"]["raw_node_total"] == 3
        assert latest_bal["data"]["summary"]["imbalanced_count"] == 1
        row = latest_bal["data"]["rows"][0]
        assert row["name"] == "380V主母线"
        assert row["focus_dev_id"] == "ACRealBs-10"
        assert row["node_cnt"] == 3
        assert abs(row["dp_se"]) < 1e-6
        assert abs(row["dp_meas"] - 25.0) < 1e-6

        # 历史断面 run1 回放：实测 ΔP=+0.5 kW，正常平衡（无误报）
        hist_bal = app.api_get(f"/api/se/balance?run_id={run1}")
        assert hist_bal["ok"] is True
        assert hist_bal["data"]["is_history"] is True
        assert hist_bal["data"]["run_id"] == run1
        assert hist_bal["data"]["summary"]["imbalanced_count"] == 0
        assert abs(hist_bal["data"]["rows"][0]["dp_meas"] - 0.5) < 1e-6
    finally:
        repo.close()
