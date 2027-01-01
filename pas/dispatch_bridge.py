"""站内 AGC / 能量调度控制指令联动预留与安全审批模块。

核心能力：
1. 只读感知站内 ``sqldb/agc/agc.db`` 与 ``sqldb/schedule/schedule.db`` 的实时控制模式、
   最新设备出力及物理边界（``p_min / p_max``、fail-closed 闭锁态），绝不直接写外部业务库锁表；
2. 将 CA（静态安全越限/N-1 风险）与 EW（未来 24h 储氢/储能触底、CHP 热电联供、柔性采暖削峰）
   建议一键转化为标准化控制指令草案；
3. 提供完整的安全审批流（``draft -> pending_approval -> approved -> dispatched / dry_run_verified``
   以及 ``rejected / revoked``）、Safety Guard 物理边界与 AGC 闭锁硬校验、审计留痕、
   标准 JSON 控制包导出与可选 HTTP Webhook 闭环对接接口预留。
"""

from __future__ import annotations

import json
import math
import sqlite3
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


DEFAULT_DISPATCH_CONFIG: dict[str, Any] = {
    "control_mode": "semi_auto",  # dry_run | semi_auto | closed_loop_reserved
    "require_approval": 1,
    "dual_person_review": 0,
    "enforce_agc_lock_guard": 1,
    "enforce_power_bounds": 1,
    "max_load_shed_kw": 80.0,
    "max_diesel_start_kw": 300.0,
    "webhook_url": "",
    "webhook_timeout_sec": 5.0,
    "operator_default": "值班调度员",
}

_DISP_SCHEMA_CHECKED_FILES: set[tuple[str, int]] = set()


def _conn_file_key(conn: sqlite3.Connection) -> tuple[str, int] | None:
    try:
        row = conn.execute("PRAGMA database_list").fetchone()
        fpath = str(row[2] or "") if row else ""
        if not fpath:
            return None
        return (fpath, Path(fpath).stat().st_ino)
    except (sqlite3.Error, OSError):
        return None

ACTION_META: dict[str, dict[str, str]] = {
    "shed_flexible_load": {"label": "柔性负荷削峰/减载", "target_system": "schedule", "set_type": "p_limit"},
    "start_diesel": {"label": "柴发提前并网/增出力", "target_system": "agc", "set_type": "p_set"},
    "start_fuel_cell": {"label": "燃料电池 CHP 启机补能", "target_system": "agc", "set_type": "p_set"},
    "start_electrolyzer": {"label": "电制氢装置消纳制氢", "target_system": "agc", "set_type": "p_set"},
    "adjust_storage": {"label": "储能充放电策略微调", "target_system": "agc", "set_type": "p_set"},
}

VALID_MODES = ("dry_run", "semi_auto", "closed_loop_reserved")


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        v = float(val)
        return v if math.isfinite(v) else default
    except (TypeError, ValueError):
        return default


def _connect_ro(path: Path) -> sqlite3.Connection | None:
    if not path or not path.is_file():
        return None
    try:
        conn = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout = 10000")
        return conn
    except sqlite3.Error:
        return None


def ensure_dispatch_schema(conn: sqlite3.Connection) -> None:
    """幂等创建控制指令配置、工单及审计留痕三张表（按文件 inode 缓存避免重复 DDL）。"""
    fkey = _conn_file_key(conn)
    if fkey is not None and fkey in _DISP_SCHEMA_CHECKED_FILES:
        return
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS pas_dispatch_config (
            id INTEGER PRIMARY KEY CHECK(id = 1),
            control_mode TEXT NOT NULL DEFAULT 'semi_auto',
            require_approval INTEGER NOT NULL DEFAULT 1,
            dual_person_review INTEGER NOT NULL DEFAULT 0,
            enforce_agc_lock_guard INTEGER NOT NULL DEFAULT 1,
            enforce_power_bounds INTEGER NOT NULL DEFAULT 1,
            max_load_shed_kw REAL NOT NULL DEFAULT 80.0,
            max_diesel_start_kw REAL NOT NULL DEFAULT 300.0,
            webhook_url TEXT NOT NULL DEFAULT '',
            webhook_timeout_sec REAL NOT NULL DEFAULT 5.0,
            operator_default TEXT NOT NULL DEFAULT '值班调度员',
            updated_at TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS pas_dispatch_orders (
            order_id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            source_module TEXT NOT NULL DEFAULT 'EW',
            source_run_id INTEGER,
            target_system TEXT NOT NULL DEFAULT 'agc',
            action_type TEXT NOT NULL DEFAULT 'shed_flexible_load',
            device_name TEXT NOT NULL,
            device_type TEXT NOT NULL DEFAULT '',
            set_type TEXT NOT NULL DEFAULT 'p_set',
            current_kw REAL,
            target_kw REAL NOT NULL,
            delta_kw REAL,
            p_min_kw REAL,
            p_max_kw REAL,
            effective_window TEXT NOT NULL DEFAULT '立即',
            priority TEXT NOT NULL DEFAULT 'high',
            reason TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'draft',
            safety_status TEXT NOT NULL DEFAULT 'pass',
            safety_notes TEXT NOT NULL DEFAULT '',
            created_by TEXT NOT NULL DEFAULT 'PAS-Engine',
            approved_by TEXT NOT NULL DEFAULT '',
            approved_at TEXT NOT NULL DEFAULT '',
            dispatched_at TEXT NOT NULL DEFAULT '',
            dispatch_mode TEXT NOT NULL DEFAULT '',
            dispatch_receipt_json TEXT NOT NULL DEFAULT '{}'
        );
        CREATE INDEX IF NOT EXISTS idx_dispatch_orders_status ON pas_dispatch_orders(status, created_at DESC);
        CREATE TABLE IF NOT EXISTS pas_dispatch_audit (
            audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL REFERENCES pas_dispatch_orders(order_id) ON DELETE CASCADE,
            acted_at TEXT NOT NULL,
            actor TEXT NOT NULL DEFAULT '值班调度员',
            action TEXT NOT NULL,
            from_status TEXT NOT NULL DEFAULT '',
            to_status TEXT NOT NULL DEFAULT '',
            note TEXT NOT NULL DEFAULT '',
            detail_json TEXT NOT NULL DEFAULT '{}'
        );
        CREATE INDEX IF NOT EXISTS idx_dispatch_audit_order ON pas_dispatch_audit(order_id, audit_id DESC);
        """
    )
    cols = {r[1] for r in conn.execute("PRAGMA table_info(pas_dispatch_config)").fetchall()}
    if "dual_person_review" not in cols:
        conn.execute("ALTER TABLE pas_dispatch_config ADD COLUMN dual_person_review INTEGER NOT NULL DEFAULT 0")
    row = conn.execute("SELECT id FROM pas_dispatch_config WHERE id = 1").fetchone()
    if row is None:
        d = DEFAULT_DISPATCH_CONFIG
        conn.execute(
            """INSERT INTO pas_dispatch_config(
                   id, control_mode, require_approval, dual_person_review, enforce_agc_lock_guard,
                   enforce_power_bounds, max_load_shed_kw, max_diesel_start_kw,
                   webhook_url, webhook_timeout_sec, operator_default, updated_at
               ) VALUES (1,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                d["control_mode"], d["require_approval"], d["dual_person_review"], d["enforce_agc_lock_guard"],
                d["enforce_power_bounds"], d["max_load_shed_kw"], d["max_diesel_start_kw"],
                d["webhook_url"], d["webhook_timeout_sec"], d["operator_default"], _utc_now(),
            ),
        )
    if fkey is not None:
        _DISP_SCHEMA_CHECKED_FILES.add(fkey)


def get_dispatch_config(conn: sqlite3.Connection) -> dict[str, Any]:
    ensure_dispatch_schema(conn)
    row = conn.execute("SELECT * FROM pas_dispatch_config WHERE id = 1").fetchone()
    return dict(row) if row else dict(DEFAULT_DISPATCH_CONFIG)


def save_dispatch_config(conn: sqlite3.Connection, payload: dict[str, Any]) -> dict[str, Any]:
    ensure_dispatch_schema(conn)
    cur = get_dispatch_config(conn)
    mode = str(payload.get("control_mode", cur["control_mode"]) or "semi_auto").strip()
    if mode not in VALID_MODES:
        raise ValueError(f"不支持的联动模式：{mode}")
    req_appr = 1 if int(payload.get("require_approval", cur["require_approval"])) else 0
    dual_rev = 1 if int(payload.get("dual_person_review", cur.get("dual_person_review", 0))) else 0
    lock_guard = 1 if int(payload.get("enforce_agc_lock_guard", cur["enforce_agc_lock_guard"])) else 0
    bound_guard = 1 if int(payload.get("enforce_power_bounds", cur["enforce_power_bounds"])) else 0
    max_shed = max(5.0, min(500.0, _safe_float(payload.get("max_load_shed_kw", cur["max_load_shed_kw"]), 80.0)))
    max_dg = max(20.0, min(1200.0, _safe_float(payload.get("max_diesel_start_kw", cur["max_diesel_start_kw"]), 300.0)))
    webhook = str(payload.get("webhook_url", cur["webhook_url"]) or "").strip()
    if webhook and not (webhook.startswith("http://") or webhook.startswith("https://")):
        raise ValueError("Webhook 回调地址必须以 http:// 或 https:// 开头")
    timeout_s = max(1.0, min(30.0, _safe_float(payload.get("webhook_timeout_sec", cur["webhook_timeout_sec"]), 5.0)))
    op = str(payload.get("operator_default", cur["operator_default"]) or "值班调度员").strip()[:48]
    now = _utc_now()
    conn.execute(
        """UPDATE pas_dispatch_config
           SET control_mode=?, require_approval=?, dual_person_review=?, enforce_agc_lock_guard=?,
               enforce_power_bounds=?, max_load_shed_kw=?, max_diesel_start_kw=?,
               webhook_url=?, webhook_timeout_sec=?, operator_default=?, updated_at=?
           WHERE id = 1""",
        (mode, req_appr, dual_rev, lock_guard, bound_guard, max_shed, max_dg, webhook, timeout_s, op, now),
    )
    return get_dispatch_config(conn)


def inspect_station_control_context(workspace_dir: Path | None) -> dict[str, Any]:
    """只读采集站内 AGC 与 Schedule 实时状态、可控设备台账与边界约束。"""
    ctx: dict[str, Any] = {
        "agc": {
            "connected": False,
            "db_path": None,
            "loop_mode": "unknown",
            "auto_enabled": False,
            "latest_cycle": None,
            "latest_at": "",
            "commandable_count": 0,
            "locked_devices": [],
        },
        "schedule": {
            "connected": False,
            "db_path": None,
            "active_daily_plan_id": None,
            "last_executed_plan_id": None,
            "auto_hourly_enabled": False,
        },
        "controllable_devices": [],
        "device_map": {},
    }
    if not workspace_dir:
        return ctx
    ws = Path(workspace_dir)
    agc_db = ws / "sqldb" / "agc" / "agc.db"
    sched_db = ws / "sqldb" / "schedule" / "schedule.db"
    devices: dict[str, dict[str, Any]] = {}

    # 1. 读取 Schedule 设备物理边界
    conn_s = _connect_ro(sched_db)
    if conn_s is not None:
        ctx["schedule"]["connected"] = True
        ctx["schedule"]["db_path"] = str(sched_db)
        try:
            tables = {r[0] for r in conn_s.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if "control_state" in tables:
                r = conn_s.execute("SELECT * FROM control_state LIMIT 1").fetchone()
                if r:
                    rd = dict(r)
                    ctx["schedule"]["active_daily_plan_id"] = rd.get("active_daily_plan_id")
                    ctx["schedule"]["last_executed_plan_id"] = rd.get("last_executed_plan_id")
                    ctx["schedule"]["auto_hourly_enabled"] = bool(rd.get("auto_hourly_enabled"))
            if "diesel_generators" in tables:
                for r in conn_s.execute("SELECT id, payload FROM diesel_generators").fetchall():
                    d = json.loads(r["payload"])
                    name = str(d.get("name") or r["id"])
                    devices[name] = {
                        "device_name": name,
                        "device_type": "ACGenerator",
                        "category": "柴油发电",
                        "target_system": "agc",
                        "set_type": "p_set",
                        "p_min_kw": _safe_float(d.get("min_power_kw"), 70.0),
                        "p_max_kw": _safe_float(d.get("max_power_kw"), 300.0),
                        "current_kw": 0.0,
                        "agc_locked": False,
                        "lock_reason": "",
                        "source": "schedule.diesel_generators",
                    }
            if "batteries" in tables:
                for r in conn_s.execute("SELECT id, payload FROM batteries").fetchall():
                    d = json.loads(r["payload"])
                    name = str(d.get("name") or r["id"])
                    devices[name] = {
                        "device_name": name,
                        "device_type": "ACGenerator" if "交流" in name else "DCGenerator",
                        "category": "电化学储能",
                        "target_system": "agc",
                        "set_type": "p_set",
                        "p_min_kw": -_safe_float(d.get("max_charge_kw"), 60.0),
                        "p_max_kw": _safe_float(d.get("max_discharge_kw"), 60.0),
                        "current_kw": 0.0,
                        "agc_locked": False,
                        "lock_reason": "",
                        "source": "schedule.batteries",
                    }
            if "hydrogen_systems" in tables:
                for r in conn_s.execute("SELECT id, payload FROM hydrogen_systems").fetchall():
                    d = json.loads(r["payload"])
                    ely = d.get("electrolyzer") or {}
                    fc = d.get("fuel_cell") or {}
                    if ely:
                        ename = str(ely.get("name") or "交流电制氢-1")
                        devices[ename] = {
                            "device_name": ename,
                            "device_type": "ACLoad",
                            "category": "电制氢",
                            "target_system": "agc",
                            "set_type": "p_set",
                            "p_min_kw": _safe_float(ely.get("min_power_kw"), 15.0),
                            "p_max_kw": _safe_float(ely.get("max_power_kw"), 104.0),
                            "current_kw": 0.0,
                            "agc_locked": False,
                            "lock_reason": "",
                            "source": "schedule.hydrogen_systems",
                        }
                    if fc:
                        fname = str(fc.get("name") or "直流燃料电池-1")
                        devices[fname] = {
                            "device_name": fname,
                            "device_type": "DCGenerator",
                            "category": "燃料电池",
                            "target_system": "agc",
                            "set_type": "p_set",
                            "p_min_kw": _safe_float(fc.get("min_power_kw"), 10.0),
                            "p_max_kw": _safe_float(fc.get("max_power_kw"), 80.0),
                            "current_kw": 0.0,
                            "agc_locked": False,
                            "lock_reason": "",
                            "source": "schedule.hydrogen_systems",
                        }
            if "flexible_loads" in tables:
                for r in conn_s.execute("SELECT id, payload FROM flexible_loads").fetchall():
                    d = json.loads(r["payload"])
                    lname = str(d.get("name") or "站区柔性电采暖负荷")
                    devices[lname] = {
                        "device_name": lname,
                        "device_type": "FlexibleLoad",
                        "category": "柔性电采暖",
                        "target_system": "schedule",
                        "set_type": "p_limit",
                        "p_min_kw": _safe_float(d.get("min_kw"), 12.1),
                        "p_max_kw": _safe_float(d.get("max_kw"), 45.4),
                        "current_kw": _safe_float(d.get("nominal_kw"), 27.3),
                        "agc_locked": False,
                        "lock_reason": "",
                        "source": "schedule.flexible_loads",
                    }
        except (sqlite3.Error, json.JSONDecodeError):
            pass
        finally:
            conn_s.close()

    # 2. 只读融合 AGC 控制模式、实时出力与闭锁保护清单
    conn_a = _connect_ro(agc_db)
    if conn_a is not None:
        ctx["agc"]["connected"] = True
        ctx["agc"]["db_path"] = str(agc_db)
        try:
            r_mode = conn_a.execute(
                "SELECT value_json, updated_at FROM agc_control_settings WHERE setting_key='control_mode' LIMIT 1"
            ).fetchone()
            if r_mode and r_mode["value_json"]:
                cm = json.loads(r_mode["value_json"])
                ctx["agc"]["loop_mode"] = str(cm.get("loop_mode") or "open")
                ctx["agc"]["auto_enabled"] = bool(cm.get("auto_enabled"))
                ctx["agc"]["latest_at"] = str(r_mode["updated_at"] or "")
            r_cyc = conn_a.execute("SELECT MAX(cycle) FROM agc_strategy_commands").fetchone()
            max_cyc = int(r_cyc[0]) if r_cyc and r_cyc[0] is not None else None
            ctx["agc"]["latest_cycle"] = max_cyc
            if max_cyc is not None:
                rows = conn_a.execute(
                    """SELECT dev_name, dev_type, category, current_kw, target_kw, commandable, status_label
                       FROM agc_strategy_commands WHERE cycle = ?""",
                    (max_cyc,),
                ).fetchall()
                ctx["agc"]["commandable_count"] = sum(1 for r in rows if int(r["commandable"] or 0) == 1)
                for r in rows:
                    dn = str(r["dev_name"] or "")
                    if dn in devices:
                        devices[dn]["current_kw"] = round(_safe_float(r["current_kw"], 0.0), 2)
            r_log = conn_a.execute(
                "SELECT detail FROM agc_control_logs WHERE detail LIKE '%闭锁%' ORDER BY seq DESC LIMIT 1"
            ).fetchone()
            locked: list[str] = []
            if r_log and r_log["detail"]:
                import re
                clauses = [
                    seg for seg in re.split(r"[\r\n；;]+", str(r_log["detail"]))
                    if "闭锁" in seg or "fail closed" in seg.lower()
                ]
                for dn, info in devices.items():
                    if any(dn in seg for seg in clauses):
                        info["agc_locked"] = True
                        info["lock_reason"] = "AGC fail-closed 边界闭锁（缺少有效 p_min/p_max 或流量边界）"
                        locked.append(dn)
            ctx["agc"]["locked_devices"] = locked
        except (sqlite3.Error, json.JSONDecodeError):
            pass
        finally:
            conn_a.close()

    ctx["controllable_devices"] = sorted(devices.values(), key=lambda x: (x["category"], x["device_name"]))
    ctx["device_map"] = devices
    return ctx


def evaluate_order_safety(
    order: dict[str, Any],
    cfg: dict[str, Any],
    ctx: dict[str, Any],
) -> tuple[str, list[str]]:
    """Safety Guard：审批/下发前对单条控制指令执行物理边界、AGC 闭锁与幅度校核。"""
    notes: list[str] = []
    status = "pass"
    dev_name = str(order.get("device_name") or "")
    dev_info = (ctx.get("device_map") or {}).get(dev_name)
    target_kw = _safe_float(order.get("target_kw"), 0.0)
    action = str(order.get("action_type") or "")

    p_min = order.get("p_min_kw")
    p_max = order.get("p_max_kw")
    if dev_info:
        if p_min is None:
            p_min = dev_info.get("p_min_kw")
        if p_max is None:
            p_max = dev_info.get("p_max_kw")

    if int(cfg.get("enforce_power_bounds", 1)):
        if p_min is not None and target_kw < _safe_float(p_min) - 1e-6:
            status = "blocked"
            notes.append(f"目标功率 {target_kw:.1f} kW 低于设备允许下限 {float(p_min):.1f} kW")
        if p_max is not None and target_kw > _safe_float(p_max) + 1e-6:
            status = "blocked"
            notes.append(f"目标功率 {target_kw:.1f} kW 超出设备允许上限 {float(p_max):.1f} kW")

    if action == "start_diesel" and target_kw > _safe_float(cfg.get("max_diesel_start_kw"), 300.0):
        status = "blocked"
        notes.append(f"柴发目标功率超出安全策略上限 {cfg.get('max_diesel_start_kw')} kW")

    if action == "shed_flexible_load":
        cur_kw = _safe_float(order.get("current_kw"), target_kw)
        shed_kw = max(0.0, cur_kw - target_kw)
        if shed_kw > _safe_float(cfg.get("max_load_shed_kw"), 80.0):
            status = "blocked"
            notes.append(f"单次减载量 {shed_kw:.1f} kW 超出策略上限 {cfg.get('max_load_shed_kw')} kW")

    if dev_info and dev_info.get("agc_locked"):
        if int(cfg.get("enforce_agc_lock_guard", 1)):
            status = "blocked"
            notes.append(f"设备「{dev_name}」在 AGC 处于 fail-closed 闭锁保护，禁止直接下发")
        else:
            if status == "pass":
                status = "warn"
            notes.append(f"提示：设备「{dev_name}」在 AGC 存在边界闭锁，仅建议仿真演练")

    if not notes:
        notes.append("物理边界与 AGC 安全门禁校核通过")
    return status, notes


def _record_audit(
    conn: sqlite3.Connection,
    order_id: int,
    *,
    actor: str,
    action: str,
    from_status: str,
    to_status: str,
    note: str = "",
    detail: dict[str, Any] | None = None,
) -> None:
    conn.execute(
        """INSERT INTO pas_dispatch_audit(order_id, acted_at, actor, action, from_status, to_status, note, detail_json)
           VALUES (?,?,?,?,?,?,?,?)""",
        (order_id, _utc_now(), actor, action, from_status, to_status, note, json.dumps(detail or {}, ensure_ascii=False)),
    )


def create_dispatch_order(
    conn: sqlite3.Connection,
    payload: dict[str, Any],
    *,
    workspace_dir: Path | None = None,
    actor: str = "值班调度员",
) -> dict[str, Any]:
    """创建一条结构化控制指令草案并自动执行 Safety Guard 边界初审。"""
    ensure_dispatch_schema(conn)
    cfg = get_dispatch_config(conn)
    ctx = inspect_station_control_context(workspace_dir)

    action_type = str(payload.get("action_type") or "shed_flexible_load").strip()
    meta = ACTION_META.get(action_type, ACTION_META["shed_flexible_load"])
    device_name = str(payload.get("device_name") or "").strip()
    if not device_name:
        raise ValueError("必须指定控制目标设备名称")
    target_kw = _safe_float(payload.get("target_kw"), float("nan"))
    if not math.isfinite(target_kw):
        raise ValueError("目标功率 target_kw 必须为有效数值")

    dev_info = (ctx.get("device_map") or {}).get(device_name) or {}
    current_kw = _safe_float(payload.get("current_kw"), dev_info.get("current_kw", 0.0))
    p_min = payload.get("p_min_kw") if payload.get("p_min_kw") is not None else dev_info.get("p_min_kw")
    p_max = payload.get("p_max_kw") if payload.get("p_max_kw") is not None else dev_info.get("p_max_kw")
    delta_kw = round(target_kw - current_kw, 2)

    draft = {
        "device_name": device_name,
        "action_type": action_type,
        "current_kw": current_kw,
        "target_kw": target_kw,
        "p_min_kw": p_min,
        "p_max_kw": p_max,
    }
    safety_status, safety_notes = evaluate_order_safety(draft, cfg, ctx)
    now = _utc_now()
    init_status = str(payload.get("status") or "draft")
    if init_status not in ("draft", "pending_approval"):
        init_status = "draft"

    cur = conn.execute(
        """INSERT INTO pas_dispatch_orders(
               created_at, updated_at, source_module, source_run_id, target_system,
               action_type, device_name, device_type, set_type,
               current_kw, target_kw, delta_kw, p_min_kw, p_max_kw,
               effective_window, priority, reason, status,
               safety_status, safety_notes, created_by
           ) VALUES (?,?,?,?,?, ?,?,?,?, ?,?,?,?,?, ?,?,?,?, ?,?,?)""",
        (
            now, now,
            str(payload.get("source_module") or "MANUAL").upper(),
            payload.get("source_run_id"),
            str(payload.get("target_system") or dev_info.get("target_system") or meta["target_system"]),
            action_type,
            device_name,
            str(payload.get("device_type") or dev_info.get("device_type") or ""),
            str(payload.get("set_type") or dev_info.get("set_type") or meta["set_type"]),
            round(current_kw, 2),
            round(target_kw, 2),
            delta_kw,
            round(float(p_min), 2) if p_min is not None else None,
            round(float(p_max), 2) if p_max is not None else None,
            str(payload.get("effective_window") or "立即"),
            str(payload.get("priority") or "high"),
            str(payload.get("reason") or ""),
            init_status,
            safety_status,
            "；".join(safety_notes),
            str(payload.get("created_by") or actor),
        ),
    )
    oid = int(cur.lastrowid or 0)
    _record_audit(
        conn, oid, actor=actor, action="create",
        from_status="", to_status=init_status,
        note=f"创建控制指令草案：{device_name} → {target_kw:.1f} kW",
        detail={"safety_status": safety_status, "safety_notes": safety_notes},
    )
    return get_dispatch_order(conn, oid)  # type: ignore[return-value]


def generate_orders_from_analysis(
    conn: sqlite3.Connection,
    *,
    ew_home: dict[str, Any] | None,
    ca_overview: dict[str, Any] | None,
    workspace_dir: Path | None,
    actor: str = "PAS-Engine",
) -> list[dict[str, Any]]:
    """根据最新 EW（含电-氢-热耦合建议）与 CA 风险摘要一键生成调控建议指令草案（自动防重）。"""
    ensure_dispatch_schema(conn)
    existing_keys = {
        (r["source_module"], r["device_name"], r["action_type"])
        for r in conn.execute(
            "SELECT source_module, device_name, action_type FROM pas_dispatch_orders WHERE status IN ('draft','pending_approval','approved')"
        ).fetchall()
    }
    created: list[dict[str, Any]] = []
    candidates: list[dict[str, Any]] = []

    # 1. 来自 EW 电-氢-热耦合建议与绿电耗尽预警
    ew_latest = (ew_home or {}).get("latest") or {}
    ew_run_id = ew_latest.get("ew_run_id")
    coupling_raw = ew_latest.get("coupling_json")
    coupling: dict[str, Any] = {}
    if isinstance(coupling_raw, str) and coupling_raw.strip():
        try:
            coupling = json.loads(coupling_raw)
        except json.JSONDecodeError:
            coupling = {}
    elif isinstance(ew_latest.get("coupling"), dict):
        coupling = ew_latest["coupling"]

    for adv in coupling.get("advices") or []:
        act = adv.get("suggested_action")
        if not isinstance(act, dict):
            continue
        candidates.append(
            {
                "source_module": "EW",
                "source_run_id": ew_run_id,
                "action_type": act.get("action_type", "shed_flexible_load"),
                "device_name": act.get("device_name", ""),
                "target_kw": act.get("target_kw", 0.0),
                "effective_window": str(adv.get("window") or "未来24h"),
                "priority": str(adv.get("priority") or "high"),
                "reason": f"{adv.get('title', '')}：{adv.get('detail', '')}",
                "status": "pending_approval",
            }
        )

    # 若耦合未产出任何建议但纯绿电维生时长不足 12h，兜底提出柔性采暖减载 + 柴发预热
    g_hours = ew_latest.get("green_survival_hours")
    if not candidates and g_hours is not None and _safe_float(g_hours, 24.0) < 12.0:
        exhaust_t = ew_latest.get("green_exhaust_time") or "触底前"
        candidates.append(
            {
                "source_module": "EW",
                "source_run_id": ew_run_id,
                "action_type": "shed_flexible_load",
                "device_name": "站区柔性电采暖负荷",
                "target_kw": 12.1,
                "effective_window": f"{exhaust_t} 前 1 小时",
                "priority": "high",
                "reason": f"EW 预测纯绿电维生仅 {float(g_hours):.2f}h（{exhaust_t} 触底），建议下调柔性电采暖至保底功率延寿",
                "status": "pending_approval",
            }
        )
        candidates.append(
            {
                "source_module": "EW",
                "source_run_id": ew_run_id,
                "action_type": "start_diesel",
                "device_name": "交流柴油发电机-27",
                "target_kw": 85.0,
                "effective_window": f"{exhaust_t} 前 30 分钟",
                "priority": "critical",
                "reason": f"EW 预测储能将在 {exhaust_t} 触及保护下限，建议提前启动 1 台柴发并网接续供电",
                "status": "pending_approval",
            }
        )

    # 2. 来自 CA 静态安全风险（严重/高危 N-0 或气象扰动风险）
    ca_latest = (ca_overview or {}).get("latest") or {}
    ca_run_id = ca_latest.get("run_id")
    ca_risk_lv = str(ca_latest.get("risk_level") or "")
    n0_cnt = int(ca_latest.get("n0_risk_count") or 0)
    n1_cnt = int(ca_latest.get("n1_risk_count") or 0)
    if ca_run_id and (ca_risk_lv in ("严重", "紧急", "高危", "预警") or n0_cnt > 0 or n1_cnt > 0):
        candidates.append(
            {
                "source_module": "CA",
                "source_run_id": ca_run_id,
                "action_type": "adjust_storage",
                "device_name": "交流电化学储能-23",
                "target_kw": 30.0,
                "effective_window": "立即（当前断面）",
                "priority": "high" if ca_risk_lv in ("严重", "紧急") else "medium",
                "reason": f"CA #{ca_run_id} 检出安全风险（N-0:{n0_cnt} / N-1:{n1_cnt}，等级：{ca_risk_lv}），建议提升交流构网储能有功支撑以抬升薄弱母线电压与缓解线路负载",
                "status": "pending_approval",
            }
        )

    for c in candidates:
        key = (c["source_module"], c["device_name"], c["action_type"])
        if not c["device_name"] or key in existing_keys:
            continue
        existing_keys.add(key)
        created.append(create_dispatch_order(conn, c, workspace_dir=workspace_dir, actor=actor))
    return created


def get_dispatch_order(conn: sqlite3.Connection, order_id: int) -> dict[str, Any] | None:
    ensure_dispatch_schema(conn)
    row = conn.execute("SELECT * FROM pas_dispatch_orders WHERE order_id = ?", (int(order_id),)).fetchone()
    if not row:
        return None
    d = dict(row)
    try:
        d["dispatch_receipt"] = json.loads(d.get("dispatch_receipt_json") or "{}")
    except json.JSONDecodeError:
        d["dispatch_receipt"] = {}
    d["action_label"] = ACTION_META.get(d["action_type"], {}).get("label", d["action_type"])
    return d


def build_control_package(order: dict[str, Any], cfg: dict[str, Any]) -> dict[str, Any]:
    """将已审批指令打包为兼容站内 AGC / Schedule 的标准控制协议 JSON 包。"""
    return {
        "protocol": "PAS-AGC-SCHEDULE-CTRL-V1",
        "generated_at": _utc_now(),
        "control_mode": cfg.get("control_mode", "semi_auto"),
        "order_id": order["order_id"],
        "source": {"module": order["source_module"], "run_id": order.get("source_run_id")},
        "target_system": order["target_system"],
        "approval": {
            "status": order["status"],
            "approved_by": order.get("approved_by") or "",
            "approved_at": order.get("approved_at") or "",
        },
        "command": {
            "action_type": order["action_type"],
            "dev_type": order.get("device_type") or "",
            "dev_name": order["device_name"],
            "set_type": order.get("set_type") or "p_set",
            "measured_value_kw": order.get("current_kw"),
            "command_value_kw": order["target_kw"],
            "delta_kw": order.get("delta_kw"),
            "bounds_kw": [order.get("p_min_kw"), order.get("p_max_kw")],
            "effective_window": order.get("effective_window") or "立即",
        },
        "reason": order.get("reason") or "",
    }


def execute_dispatch_webhook(
    webhook: str,
    pkg: dict[str, Any],
    *,
    timeout_sec: float = 5.0,
) -> dict[str, Any]:
    """在锁与数据库事务之外执行同步 HTTP Webhook 推送，返回结构化回执结果。"""
    try:
        req = urllib.request.Request(
            webhook,
            data=json.dumps(pkg, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=float(timeout_sec or 5.0)) as resp:
            body = resp.read(512).decode("utf-8", errors="replace")
            return {
                "ok": True,
                "channel": f"webhook:{webhook}",
                "http_status": resp.status,
                "response_preview": body,
                "message": f"已通过 Webhook 推送至外部控制接口（HTTP {resp.status}）",
                "error": None,
            }
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        from .runtime_log import get_runtime_logger
        rlog = get_runtime_logger()
        if rlog is not None:
            rlog.log("WARNING", "dispatch", "webhook_failed", f"指令 Webhook 推送失败（已降级本地控制包）：{webhook}", exc=exc)
        return {
            "ok": False,
            "channel": f"webhook:{webhook}",
            "message": f"Webhook 推送失败（已降级保留标准控制包）：{exc}",
            "error": exc,
        }


def prepare_dispatch_transition(
    conn: sqlite3.Connection,
    order_id: int,
    *,
    action: str,
    actor: str = "值班调度员",
    note: str = "",
    workspace_dir: Path | None = None,
    ctx: dict[str, Any] | None = None,
) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    """短事务阶段：校验审批门禁与 Safety Guard，非 Webhook 动作直接落库；
    需外部 Webhook 推送时仅原子暂存为 dispatching 状态并返回待锁外执行的任务载荷。
    """
    ensure_dispatch_schema(conn)
    order = get_dispatch_order(conn, order_id)
    if order is None:
        raise ValueError(f"未找到指令单 #{order_id}")
    cfg = get_dispatch_config(conn)
    ctrl_ctx = ctx if ctx is not None else inspect_station_control_context(workspace_dir)
    cur_st = order["status"]
    now = _utc_now()
    act = str(action or "").strip().lower()

    if cur_st == "dispatching":
        raise ValueError(f"指令 #{order_id} 正在推送 Webhook，请稍候完成后再操作")

    if act == "submit":
        if cur_st != "draft":
            raise ValueError(f"当前状态 {cur_st} 不允许提交审批")
        safety_st, safety_notes = evaluate_order_safety(order, cfg, ctrl_ctx)
        conn.execute(
            "UPDATE pas_dispatch_orders SET status='pending_approval', safety_status=?, safety_notes=?, updated_at=? WHERE order_id=?",
            (safety_st, "；".join(safety_notes), now, order_id),
        )
        _record_audit(conn, order_id, actor=actor, action="submit", from_status=cur_st, to_status="pending_approval", note=note or "提交安全审批")

    elif act == "approve":
        if cur_st not in ("draft", "pending_approval"):
            raise ValueError(f"当前状态 {cur_st} 不允许批准")
        if int(cfg.get("dual_person_review", 0)):
            creator = str(order.get("created_by") or "").strip()
            if creator and creator != "PAS-Engine" and creator == str(actor or "").strip():
                raise ValueError(f"已开启双人复核门禁：发起人（{creator}）不可自行批准本指令，请由其他值班员审批")
        safety_st, safety_notes = evaluate_order_safety(order, cfg, ctrl_ctx)
        if safety_st == "blocked":
            raise ValueError(f"安全门禁拦截，无法批准：{'；'.join(safety_notes)}")
        conn.execute(
            """UPDATE pas_dispatch_orders
               SET status='approved', safety_status=?, safety_notes=?, approved_by=?, approved_at=?, updated_at=?
               WHERE order_id=?""",
            (safety_st, "；".join(safety_notes), actor, now, now, order_id),
        )
        _record_audit(conn, order_id, actor=actor, action="approve", from_status=cur_st, to_status="approved", note=note or "安全审批通过")

    elif act == "reject":
        if cur_st in ("dispatched", "dry_run_verified", "revoked"):
            raise ValueError(f"当前状态 {cur_st} 不允许驳回")
        conn.execute(
            "UPDATE pas_dispatch_orders SET status='rejected', updated_at=? WHERE order_id=?",
            (now, order_id),
        )
        _record_audit(conn, order_id, actor=actor, action="reject", from_status=cur_st, to_status="rejected", note=note or "审批驳回")

    elif act == "revoke":
        if cur_st in ("revoked",):
            raise ValueError("指令已撤销")
        conn.execute(
            "UPDATE pas_dispatch_orders SET status='revoked', updated_at=? WHERE order_id=?",
            (now, order_id),
        )
        _record_audit(conn, order_id, actor=actor, action="revoke", from_status=cur_st, to_status="revoked", note=note or "人工撤销指令")

    elif act == "dispatch":
        if int(cfg.get("require_approval", 1)) and cur_st != "approved":
            raise ValueError("已开启安全审批门禁，必须先批准通过后方可执行下发")
        if cur_st in ("rejected", "revoked"):
            raise ValueError(f"状态 {cur_st} 禁止下发")
        safety_st, safety_notes = evaluate_order_safety(order, cfg, ctrl_ctx)
        if safety_st == "blocked":
            raise ValueError(f"安全门禁拦截，禁止下发：{'；'.join(safety_notes)}")

        mode = str(cfg.get("control_mode") or "semi_auto")
        pkg = build_control_package({**order, "status": "approved"}, cfg)
        receipt: dict[str, Any] = {
            "dispatched_at": now,
            "mode": mode,
            "channel": "dry_run_simulator",
            "ok": True,
            "message": "",
            "package": pkg,
        }
        next_st = "dry_run_verified"
        if mode == "dry_run":
            receipt["message"] = "仿真校核模式（Dry-Run）：已完成安全边界校验并生成标准控制包，未向真实外部设备写指令"
            next_st = "dry_run_verified"
        else:
            webhook = str(cfg.get("webhook_url") or "").strip()
            if webhook:
                # 阶段 1：短事务内原子标记为 dispatching 并暂存待推回执，随后释放全局锁与事务后再发起 HTTP 请求
                pending_receipt = {
                    **receipt,
                    "channel": f"webhook:{webhook}",
                    "pending": True,
                    "message": "正在通过 Webhook 推送至外部控制接口",
                }
                cur = conn.execute(
                    """UPDATE pas_dispatch_orders
                       SET status='dispatching', safety_status=?, safety_notes=?,
                           dispatch_mode=?, dispatch_receipt_json=?, updated_at=?
                       WHERE order_id=? AND status=?""",
                    (
                        safety_st, "；".join(safety_notes),
                        mode, json.dumps(pending_receipt, ensure_ascii=False), now,
                        order_id, cur_st,
                    ),
                )
                if cur.rowcount == 0:
                    raise ValueError(f"指令 #{order_id} 状态已变更，无法重复下发")
                return None, {
                    "order_id": int(order_id),
                    "orig_status": cur_st,
                    "actor": actor,
                    "note": note,
                    "now": now,
                    "mode": mode,
                    "safety_st": safety_st,
                    "safety_notes": safety_notes,
                    "webhook": webhook,
                    "timeout_sec": float(cfg.get("webhook_timeout_sec") or 5.0),
                    "pkg": pkg,
                    "receipt_base": receipt,
                }
            receipt["channel"] = "local_control_package"
            receipt["message"] = (
                "半自动审批已签发：标准 AGC/Schedule 控制指令包已归档，可点击「导出指令包」交由站内 AGC 执行"
                if mode == "semi_auto"
                else "闭环预留通道就绪（尚未配置外部 Webhook 地址）：标准指令包已签发归档"
            )
            next_st = "dispatched"

        conn.execute(
            """UPDATE pas_dispatch_orders
               SET status=?, safety_status=?, safety_notes=?, dispatched_at=?,
                   dispatch_mode=?, dispatch_receipt_json=?, updated_at=?
               WHERE order_id=?""",
            (
                next_st, safety_st, "；".join(safety_notes), now,
                mode, json.dumps(receipt, ensure_ascii=False), now, order_id,
            ),
        )
        _record_audit(
            conn, order_id, actor=actor, action="dispatch",
            from_status=cur_st, to_status=next_st,
            note=note or receipt["message"],
            detail={"mode": mode, "channel": receipt["channel"]},
        )
    else:
        raise ValueError(f"不支持的状态动作：{act}")

    return get_dispatch_order(conn, order_id), None


def finalize_dispatch_webhook(
    conn: sqlite3.Connection,
    pending: dict[str, Any],
    webhook_result: dict[str, Any],
) -> tuple[dict[str, Any] | None, ValueError | None]:
    """阶段 3：短事务内落库 Webhook 推送回执；成功转 dispatched，失败恢复原状态并保留失败回执。"""
    ensure_dispatch_schema(conn)
    order_id = int(pending["order_id"])
    orig_status = str(pending["orig_status"])
    actor = str(pending["actor"])
    note = str(pending["note"])
    mode = str(pending["mode"])
    safety_st = str(pending["safety_st"])
    safety_notes = list(pending["safety_notes"])
    finished_at = _utc_now()

    receipt = dict(pending["receipt_base"])
    receipt["dispatched_at"] = finished_at
    receipt["channel"] = webhook_result.get("channel", f"webhook:{pending['webhook']}")
    receipt["ok"] = bool(webhook_result.get("ok"))
    receipt["message"] = str(webhook_result.get("message") or "")
    if "http_status" in webhook_result:
        receipt["http_status"] = webhook_result["http_status"]
    if "response_preview" in webhook_result:
        receipt["response_preview"] = webhook_result["response_preview"]

    if receipt["ok"]:
        conn.execute(
            """UPDATE pas_dispatch_orders
               SET status='dispatched', safety_status=?, safety_notes=?, dispatched_at=?,
                   dispatch_mode=?, dispatch_receipt_json=?, updated_at=?
               WHERE order_id=?""",
            (
                safety_st, "；".join(safety_notes), finished_at,
                mode, json.dumps(receipt, ensure_ascii=False), finished_at, order_id,
            ),
        )
        _record_audit(
            conn, order_id, actor=actor, action="dispatch",
            from_status=orig_status, to_status="dispatched",
            note=note or receipt["message"],
            detail={"mode": mode, "channel": receipt["channel"]},
        )
        return get_dispatch_order(conn, order_id), None

    # Webhook 推送失败：恢复原状态允许重试，同时落库失败回执便于排查
    conn.execute(
        """UPDATE pas_dispatch_orders
           SET status=?, dispatch_receipt_json=?, updated_at=?
           WHERE order_id=? AND status='dispatching'""",
        (orig_status, json.dumps(receipt, ensure_ascii=False), finished_at, order_id),
    )
    err = ValueError(receipt["message"])
    if webhook_result.get("error") is not None:
        err.__cause__ = webhook_result["error"]
    return None, err


def transition_dispatch_order(
    conn: sqlite3.Connection,
    order_id: int,
    *,
    action: str,
    actor: str = "值班调度员",
    note: str = "",
    workspace_dir: Path | None = None,
) -> dict[str, Any]:
    """执行控制指令安全审批流状态跃迁与半自动/闭环下发（含 Safety Guard 二次强检）。"""
    order, pending = prepare_dispatch_transition(
        conn, order_id, action=action, actor=actor, note=note, workspace_dir=workspace_dir
    )
    if pending is None:
        return order  # type: ignore[return-value]
    webhook_res = execute_dispatch_webhook(
        pending["webhook"], pending["pkg"], timeout_sec=pending["timeout_sec"]
    )
    final_order, err = finalize_dispatch_webhook(conn, pending, webhook_res)
    if err is not None:
        raise err
    return final_order  # type: ignore[return-value]


def dispatch_overview(
    conn: sqlite3.Connection,
    *,
    workspace_dir: Path | None = None,
    status_filter: str = "all",
    limit: int = 80,
) -> dict[str, Any]:
    """返回 AGC/调度联动总览：外部系统连通态、策略配置、工单列表、状态统计与审计日志。"""
    ensure_dispatch_schema(conn)
    cfg = get_dispatch_config(conn)
    ctx = inspect_station_control_context(workspace_dir)

    where = ""
    params: list[Any] = []
    if status_filter and status_filter != "all":
        where = "WHERE status = ?"
        params.append(status_filter)
    rows = conn.execute(
        f"SELECT * FROM pas_dispatch_orders {where} ORDER BY order_id DESC LIMIT ?",
        [*params, max(1, min(300, int(limit)))],
    ).fetchall()
    orders = []
    for r in rows:
        d = dict(r)
        d["action_label"] = ACTION_META.get(d["action_type"], {}).get("label", d["action_type"])
        try:
            d["dispatch_receipt"] = json.loads(d.get("dispatch_receipt_json") or "{}")
        except json.JSONDecodeError:
            d["dispatch_receipt"] = {}
        orders.append(d)

    counts = {"total": 0, "draft": 0, "pending_approval": 0, "approved": 0, "dispatched": 0, "dry_run_verified": 0, "rejected": 0, "revoked": 0}
    for st_name, cnt in conn.execute("SELECT status, COUNT(*) FROM pas_dispatch_orders GROUP BY status").fetchall():
        counts[str(st_name)] = int(cnt)
        counts["total"] += int(cnt)

    audits = [
        dict(r)
        for r in conn.execute("SELECT * FROM pas_dispatch_audit ORDER BY audit_id DESC LIMIT 40").fetchall()
    ]
    return {
        "config": cfg,
        "context": {
            "agc": ctx["agc"],
            "schedule": ctx["schedule"],
            "controllable_devices": ctx["controllable_devices"],
        },
        "action_types": [{"key": k, **v} for k, v in ACTION_META.items()],
        "counts": counts,
        "orders": orders,
        "audits": audits,
    }


def batch_transition_orders(
    conn: sqlite3.Connection,
    order_ids: list[int],
    *,
    action: str,
    actor: str = "值班调度员",
    note: str = "",
    workspace_dir: Path | None = None,
) -> dict[str, Any]:
    """批量执行审批/签发/驳回/撤销，逐单通过 Safety Guard 校验并汇总成功与拦截明细。"""
    ensure_dispatch_schema(conn)
    succeeded: list[dict[str, Any]] = []
    failed: list[dict[str, Any]] = []
    for raw_id in order_ids:
        try:
            oid = int(raw_id)
        except (TypeError, ValueError):
            continue
        try:
            res = transition_dispatch_order(
                conn, oid, action=action, actor=actor, note=note, workspace_dir=workspace_dir
            )
            succeeded.append({"order_id": oid, "status": res["status"], "device_name": res["device_name"]})
        except (ValueError, TypeError, sqlite3.Error) as exc:
            failed.append({"order_id": oid, "error": str(exc)})
    return {
        "action": action,
        "total": len(order_ids),
        "succeeded_count": len(succeeded),
        "failed_count": len(failed),
        "succeeded": succeeded,
        "failed": failed,
    }
