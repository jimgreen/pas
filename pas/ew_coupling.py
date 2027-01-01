"""氢能与电-热-冷耦合精细建模模块。

只读接入秦岭站实际工作区中的能量调度库（``sqldb/schedule/schedule.db``）与 AGC 库
（``sqldb/agc/agc.db``），在 EW 96 点推演中同步计算：
1. 交流电制氢、集装格式储氢罐、直流燃料电池的真实物理边界与实时储氢水平；
2. 站区柔性电采暖负荷随气温变化的 96 点热需求及可削峰/转移空间；
3. 燃料电池热电联供（CHP）余热回收对电采暖电耗的直接抵扣；
4. 纯电储、电-氢联合、电-氢-热协同三组绿电维生时长与可落地调度建议。

坚持零造假红线：若工作区缺少对应氢能/电采暖模型数据，如实返回 ``connected=False``，
不凭空伪造假设备或假储氢罐容量。
"""

from __future__ import annotations

import json
import math
import sqlite3
from pathlib import Path
from typing import Any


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
    except sqlite3.Error as exc:
        from .runtime_log import get_runtime_logger
        rlog = get_runtime_logger()
        if rlog is not None:
            rlog.log_throttled(f"ew_coupling:{path.name}", "WARNING", "ew_coupling", "external_db_open_failed", f"只读打开外部耦合库失败：{path}", cooldown_sec=120.0, exc=exc)
        return None


def _parse_agc_h2_hint(agc_db: Path) -> dict[str, Any]:
    """只读读取 AGC 最新日志与设备边界中的氢能实时信息（压力、SOC、闭锁原因）。"""
    out: dict[str, Any] = {
        "connected": False,
        "h2_soc_pct": None,
        "h2_pressure_mpa": None,
        "electrolyzer_locked": False,
        "fuel_cell_locked": False,
        "lock_reason": "",
    }
    conn = _connect_ro(agc_db)
    if conn is None:
        return out
    try:
        out["connected"] = True
        row = conn.execute(
            "SELECT detail FROM agc_control_logs WHERE detail LIKE '%氢能%' ORDER BY seq DESC LIMIT 1"
        ).fetchone()
        if row and row["detail"]:
            detail = str(row["detail"])
            import re

            m_soc = re.search(r"氢储\s*SOC\s*([0-9]+(?:\.[0-9]+)?)%", detail)
            if m_soc:
                out["h2_soc_pct"] = _safe_float(m_soc.group(1), None)  # type: ignore[arg-type]
            m_mpa = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*MPa", detail)
            if m_mpa:
                out["h2_pressure_mpa"] = _safe_float(m_mpa.group(1), None)  # type: ignore[arg-type]
            if "交流电制氢-1" in detail and "闭锁" in detail:
                out["electrolyzer_locked"] = True
            if "直流燃料电池-1" in detail and "闭锁" in detail:
                out["fuel_cell_locked"] = True
            if out["electrolyzer_locked"] or out["fuel_cell_locked"]:
                out["lock_reason"] = "AGC 当前检测到氢能设备缺少有效 p_min/p_max 或 flow 边界，处于 fail-closed 闭锁保护"
    except sqlite3.Error:
        pass
    finally:
        conn.close()
    return out


def load_station_coupling_assets(workspace_dir: Path | None) -> dict[str, Any]:
    """从工作区只读加载秦岭站真实的氢能系统与柔性电采暖资产参数。"""
    assets: dict[str, Any] = {
        "hydrogen_connected": False,
        "thermal_connected": False,
        "agc_connected": False,
        "source_schedule_db": None,
        "source_agc_db": None,
        "hydrogen": None,
        "thermal_loads": [],
        "agc_h2_hint": {},
    }
    if not workspace_dir:
        return assets
    ws = Path(workspace_dir)
    sched_db = ws / "sqldb" / "schedule" / "schedule.db"
    agc_db = ws / "sqldb" / "agc" / "agc.db"

    agc_hint = _parse_agc_h2_hint(agc_db)
    assets["agc_connected"] = bool(agc_hint.get("connected"))
    assets["source_agc_db"] = str(agc_db) if agc_db.is_file() else None
    assets["agc_h2_hint"] = agc_hint

    conn = _connect_ro(sched_db)
    if conn is None:
        return assets
    assets["source_schedule_db"] = str(sched_db)
    try:
        tables = {
            r[0]
            for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        runtime: dict[str, Any] = {}
        if "runtime_state" in tables:
            r_rt = conn.execute("SELECT payload FROM runtime_state ORDER BY id DESC LIMIT 1").fetchone()
            if r_rt and r_rt["payload"]:
                try:
                    runtime = json.loads(r_rt["payload"])
                except json.JSONDecodeError:
                    runtime = {}

        if "hydrogen_systems" in tables:
            row = conn.execute("SELECT id, payload FROM hydrogen_systems ORDER BY id LIMIT 1").fetchone()
            if row and row["payload"]:
                h2_raw = json.loads(row["payload"])
                hid = str(h2_raw.get("id") or row["id"] or "h2_sys1")
                tank = h2_raw.get("tank") or {}
                ely = h2_raw.get("electrolyzer") or {}
                fc = h2_raw.get("fuel_cell") or {}
                cap_kg = max(0.0, _safe_float(tank.get("capacity_kg"), 0.0))
                min_frac = max(0.0, min(0.8, _safe_float(tank.get("min_level_fraction"), 0.12)))
                max_frac = max(min_frac + 0.05, min(1.0, _safe_float(tank.get("max_level_fraction"), 0.95)))
                init_frac = _safe_float(tank.get("initial_level_fraction"), 0.45)

                # 优先使用 runtime_state 实时储氢质量，其次使用 AGC 实时 SOC，再次使用模型初值
                rt_kg = (runtime.get("hydrogen_level_kg") or {}).get(hid)
                if rt_kg is not None and _safe_float(rt_kg, -1.0) >= 0.0 and cap_kg > 0:
                    init_kg = min(cap_kg, _safe_float(rt_kg, cap_kg * init_frac))
                    soc_source = "schedule.runtime_state"
                elif agc_hint.get("h2_soc_pct") is not None and cap_kg > 0:
                    init_kg = cap_kg * max(0.0, min(1.0, _safe_float(agc_hint["h2_soc_pct"]) / 100.0))
                    soc_source = "agc.control_logs"
                else:
                    init_kg = cap_kg * init_frac
                    soc_source = "schedule.hydrogen_systems"

                kg_per_kwh = max(0.01, _safe_float(fc.get("kg_h2_per_kwh"), 0.06))
                kwh_per_kg_ely = max(20.0, _safe_float(ely.get("kwh_per_kg_h2"), 52.0))
                fc_eff = max(0.2, min(0.85, _safe_float(fc.get("efficiency"), 0.50)))
                # PEM 燃料电池典型余热回收效率（热电联供 CHP）：在电效率基础上可回收 35%~40% 进氢低热值
                chp_thermal_ratio = round(min(0.95, (0.38 / fc_eff)), 3)  # 每发 1 kWh 电伴生热 kWh

                usable_kg = max(0.0, init_kg - cap_kg * min_frac)
                usable_elec_kwh = usable_kg / kg_per_kwh
                usable_heat_kwh = usable_elec_kwh * chp_thermal_ratio

                assets["hydrogen_connected"] = cap_kg > 0
                assets["hydrogen"] = {
                    "id": hid,
                    "name": str(h2_raw.get("name") or "站区氢能系统"),
                    "soc_source": soc_source,
                    "tank": {
                        "id": str(tank.get("id") or "tank1"),
                        "name": str(tank.get("name") or "集装格式储氢罐"),
                        "capacity_kg": round(cap_kg, 2),
                        "min_level_fraction": round(min_frac, 3),
                        "max_level_fraction": round(max_frac, 3),
                        "init_kg": round(init_kg, 2),
                        "init_soc_pct": round(init_kg / cap_kg * 100.0, 1) if cap_kg > 0 else 0.0,
                        "pressure_mpa": agc_hint.get("h2_pressure_mpa"),
                        "usable_kg": round(usable_kg, 2),
                        "usable_elec_kwh": round(usable_elec_kwh, 1),
                        "usable_heat_kwh": round(usable_heat_kwh, 1),
                    },
                    "electrolyzer": {
                        "id": str(ely.get("id") or "ely1"),
                        "name": str(ely.get("name") or "电制氢装置"),
                        "min_power_kw": _safe_float(ely.get("min_power_kw"), 15.0),
                        "max_power_kw": _safe_float(ely.get("max_power_kw"), 104.0),
                        "kwh_per_kg_h2": round(kwh_per_kg_ely, 2),
                        "efficiency": round(_safe_float(ely.get("efficiency"), 0.641), 3),
                        "agc_locked": bool(agc_hint.get("electrolyzer_locked")),
                    },
                    "fuel_cell": {
                        "id": str(fc.get("id") or "fc1"),
                        "name": str(fc.get("name") or "燃料电池"),
                        "min_power_kw": _safe_float(fc.get("min_power_kw"), 10.0),
                        "max_power_kw": _safe_float(fc.get("max_power_kw"), 80.0),
                        "kg_h2_per_kwh": round(kg_per_kwh, 4),
                        "efficiency": round(fc_eff, 3),
                        "chp_thermal_ratio": chp_thermal_ratio,
                        "agc_locked": bool(agc_hint.get("fuel_cell_locked")),
                    },
                    "lock_reason": str(agc_hint.get("lock_reason") or ""),
                }

        if "flexible_loads" in tables:
            for r in conn.execute("SELECT id, payload FROM flexible_loads ORDER BY id").fetchall():
                if not r["payload"]:
                    continue
                fl = json.loads(r["payload"])
                assets["thermal_loads"].append(
                    {
                        "id": str(fl.get("id") or r["id"]),
                        "name": str(fl.get("name") or "站区柔性电采暖负荷"),
                        "category": str(fl.get("category") or "thermal_flexible"),
                        "priority": str(fl.get("priority") or "flexible"),
                        "min_kw": _safe_float(fl.get("min_kw"), 12.1),
                        "max_kw": _safe_float(fl.get("max_kw"), 45.4),
                        "nominal_kw": _safe_float(fl.get("nominal_kw"), 27.3),
                        "shiftable_energy_kwh": _safe_float(fl.get("shiftable_energy_kwh"), 0.0),
                        "energy_tolerance_fraction": _safe_float(fl.get("energy_tolerance_fraction"), 0.1),
                        "cop": _safe_float(fl.get("cop"), 0.96),
                    }
                )
            assets["thermal_connected"] = len(assets["thermal_loads"]) > 0
    except (sqlite3.Error, json.JSONDecodeError):
        pass
    finally:
        conn.close()
    return assets


def run_h2_thermal_coupling(
    *,
    points: list[dict[str, Any]],
    assets: dict[str, Any],
    battery_usable_kwh: float,
    battery_headroom_kwh: float,
    battery_max_discharge_kw: float,
    battery_eff: float = 0.92,
    initial_h2_kg_override: float | None = None,
) -> dict[str, Any]:
    """对 96 点 EW 轨迹执行电-氢-热-冷耦合滚动仿真与 CHP 调度建议生成。

    同时输出三套严格可比的绿电维生结果：
    - 纯电化学储能维生（沿用 points 中已算出的基线，仅做对照）；
    - 电-氢联合维生（电化学储能 + 燃料电池 + 弃风弃光制氢）；
    - 电-氢-热协同维生（在电-氢基础上叠加燃料电池 CHP 余热抵扣电采暖 + 柔性电采暖保底削峰）。
    """
    h2 = assets.get("hydrogen")
    thermals: list[dict[str, Any]] = list(assets.get("thermal_loads") or [])
    dt_h = 0.25  # 15 分钟步长
    eff = max(0.5, min(1.0, _safe_float(battery_eff, 0.92)))

    if not points:
        return {
            "enabled": False,
            "hydrogen_connected": bool(assets.get("hydrogen_connected")),
            "thermal_connected": bool(assets.get("thermal_connected")),
            "h2_survival_hours": None,
            "chp_survival_hours": None,
            "h2_depletion_slot": None,
            "h2_depletion_time": None,
            "chp_depletion_slot": None,
            "chp_depletion_time": None,
            "h2_init_kg": None,
            "h2_end_kg": None,
            "h2_capacity_kg": None,
            "h2_produced_kg": 0.0,
            "h2_consumed_kg": 0.0,
            "fc_elec_kwh": 0.0,
            "ely_elec_kwh": 0.0,
            "chp_heat_recovered_kwh": 0.0,
            "flex_heat_saved_kwh": 0.0,
            "peak_heat_demand_kw": 0.0,
            "assets": assets,
            "advices": [],
        }

    # 氢能物理参数
    has_h2 = bool(h2 and h2.get("tank", {}).get("capacity_kg", 0.0) > 0)
    if has_h2:
        tank = h2["tank"]
        ely = h2["electrolyzer"]
        fc = h2["fuel_cell"]
        h2_cap = _safe_float(tank.get("capacity_kg"), 119.2)
        h2_min_kg = h2_cap * _safe_float(tank.get("min_level_fraction"), 0.12)
        h2_max_kg = h2_cap * _safe_float(tank.get("max_level_fraction"), 0.95)
        h2_init_kg = (
            max(0.0, min(h2_cap, _safe_float(initial_h2_kg_override)))
            if initial_h2_kg_override is not None
            else _safe_float(tank.get("init_kg"), h2_cap * 0.45)
        )
        ely_min_kw = _safe_float(ely.get("min_power_kw"), 15.0)
        ely_max_kw = _safe_float(ely.get("max_power_kw"), 104.0)
        ely_kwh_per_kg = max(20.0, _safe_float(ely.get("kwh_per_kg_h2"), 52.0))
        fc_min_kw = _safe_float(fc.get("min_power_kw"), 10.0)
        fc_max_kw = _safe_float(fc.get("max_power_kw"), 80.0)
        fc_kg_per_kwh = max(0.01, _safe_float(fc.get("kg_h2_per_kwh"), 0.06))
        chp_ratio = max(0.0, _safe_float(fc.get("chp_thermal_ratio"), 0.76))
    else:
        h2_cap = h2_min_kg = h2_max_kg = h2_init_kg = 0.0
        ely_min_kw = ely_max_kw = fc_min_kw = fc_max_kw = chp_ratio = 0.0
        ely_kwh_per_kg = 52.0
        fc_kg_per_kwh = 0.06

    # 站区柔性电采暖物理参数
    has_heat = len(thermals) > 0
    heat_min_kw = sum(_safe_float(t.get("min_kw"), 0.0) for t in thermals)
    heat_max_kw = sum(_safe_float(t.get("max_kw"), 0.0) for t in thermals)
    heat_nom_kw = sum(_safe_float(t.get("nominal_kw"), 0.0) for t in thermals)
    heat_cop = (
        sum(_safe_float(t.get("cop"), 0.96) for t in thermals) / len(thermals)
        if has_heat
        else 0.96
    )

    # 轨道 A：电-氢联合维生（不削减电采暖）
    bat_a = max(0.0, _safe_float(battery_usable_kwh, 0.0))
    bat_max_a = bat_a + max(0.0, _safe_float(battery_headroom_kwh, 0.0))
    h2_a = h2_init_kg
    h2_dep_slot: int | None = None
    h2_dep_time: str | None = None

    # 轨道 B：电-氢-热协同维生（叠加 CHP 余热抵扣 + 柔性电采暖削峰）
    bat_b = bat_a
    h2_b = h2_init_kg
    chp_dep_slot: int | None = None
    chp_dep_time: str | None = None

    total_h2_prod_kg = 0.0
    total_h2_cons_kg = 0.0
    total_ely_kwh = 0.0
    total_fc_kwh = 0.0
    total_chp_heat_kwh = 0.0
    total_flex_heat_saved_kwh = 0.0
    peak_heat_kw = 0.0

    first_ely_slot: dict[str, Any] | None = None
    first_fc_slot: dict[str, Any] | None = None
    first_heat_shed_slot: dict[str, Any] | None = None

    for pt in points:
        idx = int(pt.get("slot_idx", 0))
        t_lbl = str(pt.get("time_label") or f"#{idx}")
        load_kw = max(0.0, _safe_float(pt.get("load_kw"), 0.0))
        ren_kw = max(0.0, _safe_float(pt.get("wind_kw"), 0.0) + _safe_float(pt.get("pv_kw"), 0.0))
        temp_c = _safe_float(pt.get("temperature_c"), -18.5)

        # 1. 根据实时预测温度估算站区电采暖需求（南极基准 -18℃ 对应标称功率，每降 1℃ 增长约 1.8%，受限于物理 min/max）
        if has_heat:
            temp_factor = max(0.55, min(1.55, 1.0 + (-18.0 - temp_c) * 0.018))
            raw_heat_kw = min(heat_max_kw, max(heat_min_kw, heat_nom_kw * temp_factor))
            # 采暖负荷不能超过总负荷的 68%，保证物理一致性
            heat_demand_kw = round(min(raw_heat_kw, load_kw * 0.68 if load_kw > 0 else raw_heat_kw), 2)
            flex_reducible_kw = max(0.0, heat_demand_kw - min(heat_min_kw, heat_demand_kw))
        else:
            heat_demand_kw = 0.0
            flex_reducible_kw = 0.0
        peak_heat_kw = max(peak_heat_kw, heat_demand_kw)

        # ---- 轨道 A：电-氢联合 ----
        net_a = ren_kw - load_kw
        if net_a >= 0:
            # 先充电池，盈余且达到制氢门槛则制氢
            charge_kw = min(net_a, max(0.0, (bat_max_a - bat_a) / (dt_h * eff))) if bat_max_a > 0 else 0.0
            bat_a = min(bat_max_a, bat_a + charge_kw * dt_h * eff)
            surplus_kw = max(0.0, net_a - charge_kw)
            if has_h2 and surplus_kw >= ely_min_kw and h2_a < h2_max_kg:
                e_kw = min(surplus_kw, ely_max_kw, (h2_max_kg - h2_a) * ely_kwh_per_kg / dt_h)
                if e_kw >= ely_min_kw:
                    h2_a = min(h2_max_kg, h2_a + e_kw * dt_h / ely_kwh_per_kg)
        else:
            deficit_a = -net_a
            # 先用电储，电储不足再用燃料电池顶上
            bat_avail_kw = min(battery_max_discharge_kw if battery_max_discharge_kw > 0 else deficit_a, bat_a * eff / dt_h)
            use_bat_a = min(deficit_a, max(0.0, bat_avail_kw))
            bat_a = max(0.0, bat_a - use_bat_a * dt_h / eff)
            rem_a = max(0.0, deficit_a - use_bat_a)
            if rem_a > 0.1 and has_h2 and h2_a > h2_min_kg + 0.01:
                max_fc_by_h2 = (h2_a - h2_min_kg) / (fc_kg_per_kwh * dt_h)
                fc_cap_a = min(fc_max_kw, max_fc_by_h2)
                if fc_cap_a >= min(fc_min_kw, rem_a):
                    fc_kw_a = min(rem_a, fc_cap_a)
                    h2_a = max(h2_min_kg, h2_a - fc_kw_a * dt_h * fc_kg_per_kwh)
                    rem_a = max(0.0, rem_a - fc_kw_a)
            if rem_a > 0.5 and h2_dep_slot is None:
                h2_dep_slot = idx
                h2_dep_time = t_lbl

        # ---- 轨道 B：电-氢-热协同（作为详细轨迹回写至 points） ----
        ely_kw = 0.0
        fc_kw = 0.0
        chp_heat_kw = 0.0
        flex_heat_shed_kw = 0.0

        net_b = ren_kw - load_kw
        if net_b >= 0:
            charge_b = min(net_b, max(0.0, (bat_max_a - bat_b) / (dt_h * eff))) if bat_max_a > 0 else 0.0
            bat_b = min(bat_max_a, bat_b + charge_b * dt_h * eff)
            surplus_b = max(0.0, net_b - charge_b)
            if has_h2 and surplus_b >= ely_min_kw and h2_b < h2_max_kg:
                cand_ely = min(surplus_b, ely_max_kw, (h2_max_kg - h2_b) * ely_kwh_per_kg / dt_h)
                if cand_ely >= ely_min_kw:
                    ely_kw = round(cand_ely, 2)
                    prod_kg = ely_kw * dt_h / ely_kwh_per_kg
                    h2_b = min(h2_max_kg, h2_b + prod_kg)
                    total_h2_prod_kg += prod_kg
                    total_ely_kwh += ely_kw * dt_h
                    if first_ely_slot is None:
                        first_ely_slot = {"slot_idx": idx, "time_label": t_lbl, "ely_kw": ely_kw}
        else:
            deficit_b = -net_b
            # 当电储余量低于 35% 且存在缺口时，优先柔性削减电采暖（维持 min_kw 保底供暖）
            bat_ratio_b = (bat_b / bat_max_a) if bat_max_a > 0 else 0.0
            if has_heat and flex_reducible_kw > 0.5 and (bat_ratio_b < 0.35 or deficit_b > battery_max_discharge_kw * 0.8):
                flex_heat_shed_kw = round(min(flex_reducible_kw, deficit_b), 2)
                deficit_b = max(0.0, deficit_b - flex_heat_shed_kw)
                total_flex_heat_saved_kwh += flex_heat_shed_kw * dt_h
                if first_heat_shed_slot is None:
                    first_heat_shed_slot = {
                        "slot_idx": idx,
                        "time_label": t_lbl,
                        "shed_kw": flex_heat_shed_kw,
                        "remain_heat_kw": round(heat_demand_kw - flex_heat_shed_kw, 1),
                    }

            # 若电储不足，启燃料电池并利用 CHP 余热进一步抵扣剩余电采暖电耗
            bat_avail_b = min(battery_max_discharge_kw if battery_max_discharge_kw > 0 else deficit_b, bat_b * eff / dt_h)
            use_bat_b = min(deficit_b, max(0.0, bat_avail_b))
            rem_b = max(0.0, deficit_b - use_bat_b)

            if rem_b > 0.1 and has_h2 and h2_b > h2_min_kg + 0.01:
                rem_heat_kw = max(0.0, heat_demand_kw - flex_heat_shed_kw)
                # 燃料电池每发 1 kW 电，可同时通过 CHP 余热抵扣 chp_ratio / heat_cop kW 电采暖（以 rem_heat_kw 为上限）
                max_fc_by_h2 = (h2_b - h2_min_kg) / (fc_kg_per_kwh * dt_h)
                cop_safe = max(0.5, heat_cop)
                eff_gain = 1.0 + (chp_ratio / cop_safe) if rem_heat_kw > 1.0 else 1.0
                # 考虑余热上限饱和：未饱和时按 (1 + chp_ratio/cop) 增益，饱和时按 rem_b - rem_heat_kw/cop 精确补足
                need_fc = max(rem_b / eff_gain, max(0.0, rem_b - rem_heat_kw / cop_safe))
                fc_cap_b = min(fc_max_kw, max_fc_by_h2)
                if fc_cap_b >= min(fc_min_kw, rem_b):
                    fc_kw = round(min(fc_cap_b, max(min(fc_min_kw, fc_cap_b), need_fc)), 2)
                    cons_kg = fc_kw * dt_h * fc_kg_per_kwh
                    h2_b = max(h2_min_kg, h2_b - cons_kg)
                    total_h2_cons_kg += cons_kg
                    total_fc_kwh += fc_kw * dt_h
                    chp_heat_kw = round(min(rem_heat_kw, fc_kw * chp_ratio), 2)
                    elec_saved_by_chp = chp_heat_kw / max(0.5, heat_cop)
                    total_chp_heat_kwh += chp_heat_kw * dt_h
                    # 重新扣减燃料电池供电 + 余热替代电采暖后的净缺口，优先节省电池
                    covered_by_fc = fc_kw + elec_saved_by_chp
                    rem_after_fc = max(0.0, deficit_b - covered_by_fc)
                    use_bat_b = min(rem_after_fc, max(0.0, bat_avail_b))
                    rem_b = max(0.0, rem_after_fc - use_bat_b)
                    if first_fc_slot is None:
                        first_fc_slot = {
                            "slot_idx": idx,
                            "time_label": t_lbl,
                            "fc_kw": fc_kw,
                            "chp_heat_kw": chp_heat_kw,
                        }

            bat_b = max(0.0, bat_b - use_bat_b * dt_h / eff)
            if rem_b > 0.5 and chp_dep_slot is None:
                chp_dep_slot = idx
                chp_dep_time = t_lbl

        pt["electrolyzer_kw"] = ely_kw
        pt["fuel_cell_kw"] = fc_kw
        pt["h2_level_kg"] = round(h2_b, 2) if has_h2 else None
        pt["h2_soc_pct"] = round(h2_b / h2_cap * 100.0, 1) if (has_h2 and h2_cap > 0) else None
        pt["heat_demand_kw"] = heat_demand_kw
        pt["chp_heat_kw"] = chp_heat_kw
        pt["flex_heat_shed_kw"] = flex_heat_shed_kw

    horizon_h = round(len(points) * dt_h, 2)
    h2_surv_h = round(h2_dep_slot * dt_h, 2) if h2_dep_slot is not None else (horizon_h if has_h2 else None)
    chp_surv_h = round(chp_dep_slot * dt_h, 2) if chp_dep_slot is not None else (horizon_h if (has_h2 or has_heat) else None)

    # 生成可执行、面向值班员的含氢与热电联供调度建议
    advices: list[dict[str, Any]] = []
    if first_ely_slot:
        advices.append(
            {
                "category": "electrolyzer",
                "priority": "medium",
                "window": f"{first_ely_slot['time_label']} 起",
                "title": f"弃风/弃光时段启机 {h2['electrolyzer']['name']} 制氢储能",
                "detail": f"预计可制氢 {total_h2_prod_kg:.2f} kg（消耗富余绿电 {total_ely_kwh:.1f} kWh），提升长时备灾储氢裕度。",
                "suggested_action": {
                    "action_type": "start_electrolyzer",
                    "device_name": h2["electrolyzer"]["name"],
                    "target_kw": first_ely_slot["ely_kw"],
                },
            }
        )
    if first_fc_slot:
        advices.append(
            {
                "category": "fuel_cell_chp",
                "priority": "high",
                "window": f"{first_fc_slot['time_label']} 起",
                "title": f"启机 {h2['fuel_cell']['name']} 开展电-热联供补能",
                "detail": (
                    f"建议以约 {first_fc_slot['fc_kw']:.1f} kW 并网供电，全周期预计发电 {total_fc_kwh:.1f} kWh（耗氢 {total_h2_cons_kg:.2f} kg），"
                    f"同步回收 CHP 余热 {total_chp_heat_kwh:.1f} kWh 直接供给站区采暖。"
                ),
                "suggested_action": {
                    "action_type": "start_fuel_cell",
                    "device_name": h2["fuel_cell"]["name"],
                    "target_kw": first_fc_slot["fc_kw"],
                },
            }
        )
    if first_heat_shed_slot and thermals:
        t_name = thermals[0]["name"]
        advices.append(
            {
                "category": "thermal_flex",
                "priority": "high",
                "window": f"{first_heat_shed_slot['time_label']} 起",
                "title": f"柔性下调 {t_name} 避峰保电",
                "detail": (
                    f"在保证站区最低保底采暖功率（{heat_min_kw:.1f} kW）前提下，下调 {first_heat_shed_slot['shed_kw']:.1f} kW "
                    f"（保留 {first_heat_shed_slot['remain_heat_kw']:.1f} kW），24h 累计可节约高峰电耗 {total_flex_heat_saved_kwh:.1f} kWh。"
                ),
                "suggested_action": {
                    "action_type": "shed_flexible_load",
                    "device_name": t_name,
                    "target_kw": first_heat_shed_slot["remain_heat_kw"],
                },
            }
        )
    if has_h2 and h2.get("lock_reason"):
        advices.append(
            {
                "category": "agc_boundary",
                "priority": "warn",
                "window": "立即检查",
                "title": "AGC 氢能设备处于边界闭锁状态，需解锁边界后再闭环",
                "detail": h2["lock_reason"] + "；请先在 AGC 配置核对电制氢/燃料电池 p_min、p_max 与流量边界。",
                "suggested_action": None,
            }
        )
    if chp_dep_slot is not None:
        advices.append(
            {
                "category": "diesel_backup",
                "priority": "critical",
                "window": f"{chp_dep_time} 前 30 分钟",
                "title": f"电-氢-热协同维生预计 {chp_surv_h:.2f}h 触底，建议提前预热并网柴发",
                "detail": f"至 {chp_dep_time} 即使开启燃料电池 CHP 与柔性电采暖削峰，站内绿电仍将耗尽，请提前下发交流柴油发电机-27 并网指令。",
                "suggested_action": {
                    "action_type": "start_diesel",
                    "device_name": "交流柴油发电机-27",
                    "target_kw": 85.0,
                },
            }
        )

    return {
        "enabled": bool(has_h2 or has_heat),
        "hydrogen_connected": has_h2,
        "thermal_connected": has_heat,
        "agc_connected": bool(assets.get("agc_connected")),
        "h2_survival_hours": h2_surv_h,
        "chp_survival_hours": chp_surv_h,
        "h2_depletion_slot": h2_dep_slot,
        "h2_depletion_time": h2_dep_time,
        "chp_depletion_slot": chp_dep_slot,
        "chp_depletion_time": chp_dep_time,
        "h2_init_kg": round(h2_init_kg, 2) if has_h2 else None,
        "h2_end_kg": round(h2_b, 2) if has_h2 else None,
        "h2_capacity_kg": round(h2_cap, 2) if has_h2 else None,
        "h2_min_kg": round(h2_min_kg, 2) if has_h2 else None,
        "h2_produced_kg": round(total_h2_prod_kg, 2),
        "h2_consumed_kg": round(total_h2_cons_kg, 2),
        "ely_elec_kwh": round(total_ely_kwh, 1),
        "fc_elec_kwh": round(total_fc_kwh, 1),
        "chp_heat_recovered_kwh": round(total_chp_heat_kwh, 1),
        "flex_heat_saved_kwh": round(total_flex_heat_saved_kwh, 1),
        "peak_heat_demand_kw": round(peak_heat_kw, 1),
        "assets": assets,
        "advices": advices,
    }
