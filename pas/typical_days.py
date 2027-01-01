"""多历史典型日模板库与离线实操演练模块。

核心能力：
1. 从秦岭站真实历史预测库（``weather.db`` / ``renewgen.db`` / ``load.db``）按真实气象与出力极值
   自动挖掘 4 类典型南极断面（极昼高光伏日、极夜低光日、暴风雪强风日、极寒高采暖日），绝不伪造历史数据；
2. 支持将当前在线运行的最新断面（EW 96 点曲线 + 实时气象 + 储能/储氢初态 + LF/CA 摘要）一键沉淀为新模板；
3. 支持一键载入 EW 开展离线仿真演练（不篡改在线预测源路径）、多模板指标对比以及标准 JSON 导入/导出，
   供新一批越冬队员出发前开展离线实操培训。
"""

from __future__ import annotations

import json
import math
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


TAG_LABELS: dict[str, str] = {
    "polar_day": "极昼高光伏",
    "polar_night": "极夜低光",
    "blizzard": "暴风雪强风",
    "extreme_cold": "极寒高采暖",
    "custom": "现场断面沉淀",
}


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


_TPL_SCHEMA_CHECKED_FILES: set[tuple[str, int]] = set()


def _conn_file_key(conn: sqlite3.Connection) -> tuple[str, int] | None:
    try:
        row = conn.execute("PRAGMA database_list").fetchone()
        fpath = str(row[2] or "") if row else ""
        if not fpath:
            return None
        return (fpath, Path(fpath).stat().st_ino)
    except (sqlite3.Error, OSError):
        return None


def ensure_templates_schema(conn: sqlite3.Connection) -> None:
    """幂等创建历史典型日模板表（按文件 inode 缓存避免重复 DDL）。"""
    fkey = _conn_file_key(conn)
    if fkey is not None and fkey in _TPL_SCHEMA_CHECKED_FILES:
        return
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS pas_typical_day_templates (
            template_id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_key TEXT UNIQUE,
            name TEXT NOT NULL,
            tag TEXT NOT NULL DEFAULT 'custom',
            source_type TEXT NOT NULL DEFAULT 'live_snapshot',
            date_label TEXT NOT NULL DEFAULT '',
            raw_sample_points INTEGER NOT NULL DEFAULT 96,
            weather_state_json TEXT NOT NULL DEFAULT '{}',
            initial_state_json TEXT NOT NULL DEFAULT '{}',
            points_96_json TEXT NOT NULL DEFAULT '[]',
            summary_json TEXT NOT NULL DEFAULT '{}',
            training_notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_tpl_tag_time ON pas_typical_day_templates(tag, updated_at DESC);
        """
    )
    if fkey is not None:
        _TPL_SCHEMA_CHECKED_FILES.add(fkey)


def _compute_points_summary(points: list[dict[str, Any]]) -> dict[str, Any]:
    if not points:
        return {
            "point_count": 0,
            "load_peak_kw": 0.0,
            "load_avg_kw": 0.0,
            "wind_peak_kw": 0.0,
            "pv_peak_kw": 0.0,
            "ren_peak_kw": 0.0,
            "max_irr_wm2": 0.0,
            "max_wind_ms": 0.0,
            "min_temp_c": 0.0,
            "avg_temp_c": 0.0,
        }
    loads = [_safe_float(p.get("load_kw")) for p in points]
    winds = [_safe_float(p.get("wind_kw")) for p in points]
    pvs = [_safe_float(p.get("pv_kw")) for p in points]
    rens = [w + pv for w, pv in zip(winds, pvs)]
    irrs = [_safe_float(p.get("irradiance_wm2")) for p in points]
    wspds = [_safe_float(p.get("wind_speed_ms")) for p in points]
    temps = [_safe_float(p.get("ambient_temp_c", p.get("temperature_c")), -18.5) for p in points]
    return {
        "point_count": len(points),
        "load_peak_kw": round(max(loads), 2),
        "load_avg_kw": round(sum(loads) / len(loads), 2),
        "wind_peak_kw": round(max(winds), 2),
        "pv_peak_kw": round(max(pvs), 2),
        "ren_peak_kw": round(max(rens), 2),
        "max_irr_wm2": round(max(irrs), 1),
        "max_wind_ms": round(max(wspds), 1),
        "min_temp_c": round(min(temps), 1),
        "avg_temp_c": round(sum(temps) / len(temps), 1),
    }


def _resample_to_96(raw_pts: list[dict[str, Any]], date_str: str) -> list[dict[str, Any]]:
    """将某日真实历史采样序列（24~96 点）线性等距插值到标准 96 点（15min 步长）。"""
    if not raw_pts:
        return []
    n = len(raw_pts)
    if n == 96:
        out = []
        for i, p in enumerate(raw_pts):
            hh, mm = divmod(i * 15, 60)
            out.append({
                "slot_idx": i,
                "time_label": f"{hh:02d}:{mm:02d}",
                "timestamp": str(p.get("timestamp") or f"{date_str}T{hh:02d}:{mm:02d}:00Z"),
                "load_kw": round(_safe_float(p.get("load_kw")), 2),
                "wind_kw": round(_safe_float(p.get("wind_kw")), 2),
                "pv_kw": round(_safe_float(p.get("pv_kw")), 2),
                "irradiance_wm2": round(_safe_float(p.get("irradiance_wm2")), 1),
                "wind_speed_ms": round(_safe_float(p.get("wind_speed_ms")), 2),
                "ambient_temp_c": round(_safe_float(p.get("ambient_temp_c"), -18.5), 1),
            })
        return out
    out = []
    for i in range(96):
        pos = (i / 95.0) * (n - 1) if n > 1 else 0.0
        lo = int(math.floor(pos))
        hi = min(n - 1, lo + 1)
        frac = pos - lo
        a, b = raw_pts[lo], raw_pts[hi]
        hh, mm = divmod(i * 15, 60)

        def _lerp(key: str, default: float = 0.0) -> float:
            va = _safe_float(a.get(key), default)
            vb = _safe_float(b.get(key), default)
            return va + (vb - va) * frac

        out.append({
            "slot_idx": i,
            "time_label": f"{hh:02d}:{mm:02d}",
            "timestamp": f"{date_str}T{hh:02d}:{mm:02d}:00Z",
            "load_kw": round(max(0.0, _lerp("load_kw")), 2),
            "wind_kw": round(max(0.0, _lerp("wind_kw")), 2),
            "pv_kw": round(max(0.0, _lerp("pv_kw")), 2),
            "irradiance_wm2": round(max(0.0, _lerp("irradiance_wm2")), 1),
            "wind_speed_ms": round(max(0.0, _lerp("wind_speed_ms")), 2),
            "ambient_temp_c": round(_lerp("ambient_temp_c", -18.5), 1),
        })
    return out


def _estimate_wind_pv_from_weather(wind_ms: float, irr_wm2: float, temp_c: float) -> tuple[float, float]:
    """当极值气象预报日超出负荷/新能源预测覆盖日期时，按秦岭站风机(151kW)与光伏(170kW)物理特性曲线推算可发出力。"""
    # 风机典型切入 3 m/s、额定 12 m/s、切出 25 m/s
    if wind_ms < 3.0 or wind_ms >= 25.0:
        w_kw = 0.0
    elif wind_ms <= 12.0:
        w_kw = 151.0 * ((wind_ms - 3.0) / 9.0) ** 3 * 0.65
    else:
        w_kw = 151.0 * 0.65
    # 光伏按辐照比 (1000 W/m2) 与极寒温度系数估算
    temp_gain = max(0.85, min(1.12, 1.0 + (25.0 - temp_c) * 0.0025))
    pv_kw = max(0.0, 170.0 * (max(0.0, irr_wm2) / 1000.0) * 0.58 * temp_gain)
    return round(w_kw, 2), round(pv_kw, 2)


def _extract_day_points(
    wx_conn: sqlite3.Connection,
    rg_conn: sqlite3.Connection | None,
    ld_conn: sqlite3.Connection | None,
    day_str: str,
) -> tuple[list[dict[str, Any]], int, str]:
    """按日期前缀（YYYY-MM-DD）从三大真实历史库抽取该日最新批次（MAX run_id）序列，杜绝多批次平均削峰。"""
    like_pat = f"{day_str}%"
    wx_rows = wx_conn.execute(
        """SELECT w.target_time_utc, w.solar_radiation_wm2 AS irr,
                  w.wind_speed_mps AS wspd, w.temperature_c AS temp
           FROM weather_forecasts w
           JOIN (
               SELECT target_time_utc, MAX(run_id) AS max_rid
               FROM weather_forecasts
               WHERE target_time_utc LIKE ?
               GROUP BY target_time_utc
           ) latest ON w.target_time_utc = latest.target_time_utc AND w.run_id = latest.max_rid
           GROUP BY w.target_time_utc
           ORDER BY w.target_time_utc ASC""",
        (like_pat,),
    ).fetchall()
    if not wx_rows:
        return [], 0, "empty"

    rg_map: dict[str, tuple[float, float]] = {}
    if rg_conn is not None:
        for r in rg_conn.execute(
            """SELECT r.target_time_utc, r.wind_power_kw AS w, r.pv_power_kw AS p
               FROM renewgen_forecasts r
               JOIN (
                   SELECT target_time_utc, MAX(run_id) AS max_rid
                   FROM renewgen_forecasts
                   WHERE target_time_utc LIKE ?
                   GROUP BY target_time_utc
               ) latest ON r.target_time_utc = latest.target_time_utc AND r.run_id = latest.max_rid
               GROUP BY r.target_time_utc""",
            (like_pat,),
        ).fetchall():
            rg_map[str(r["target_time_utc"])] = (_safe_float(r["w"]), _safe_float(r["p"]))

    ld_map: dict[str, float] = {}
    if ld_conn is not None:
        for r in ld_conn.execute(
            """SELECT l.target_time_utc, l.load_kw AS l
               FROM load_forecasts l
               JOIN (
                   SELECT target_time_utc, MAX(run_id) AS max_rid
                   FROM load_forecasts
                   WHERE target_time_utc LIKE ?
                   GROUP BY target_time_utc
               ) latest ON l.target_time_utc = latest.target_time_utc AND l.run_id = latest.max_rid
               GROUP BY l.target_time_utc""",
            (like_pat,),
        ).fetchall():
            ld_map[str(r["target_time_utc"])] = _safe_float(r["l"])

    # 若该日超出 load.db 覆盖期，则从 load.db 提取最新有效实测日按小时曲线作为基线
    fallback_ld_by_hh: dict[str, float] = {}
    if not ld_map and ld_conn is not None:
        last_day_row = ld_conn.execute(
            "SELECT substr(target_time_utc, 1, 10) AS d FROM load_forecasts GROUP BY d HAVING COUNT(DISTINCT target_time_utc) >= 12 ORDER BY d DESC LIMIT 1"
        ).fetchone()
        if last_day_row:
            for r in ld_conn.execute(
                """SELECT substr(target_time_utc, 12, 2) AS hh, AVG(load_kw) AS l
                   FROM load_forecasts WHERE target_time_utc LIKE ?
                   GROUP BY hh""",
                (f"{last_day_row[0]}%",),
            ).fetchall():
                fallback_ld_by_hh[str(r["hh"])] = _safe_float(r["l"], 60.0)

    rg_hr: dict[str, tuple[float, float]] = {k[:13]: v for k, v in rg_map.items()}
    ld_hr: dict[str, float] = {k[:13]: v for k, v in ld_map.items()}
    avg_ld = (sum(ld_map.values()) / len(ld_map)) if ld_map else (
        sum(fallback_ld_by_hh.values()) / len(fallback_ld_by_hh) if fallback_ld_by_hh else 62.0
    )

    data_basis = "三库同日实测" if (rg_map and ld_map) else "实测气象极值日 + 物理耦合出力/基线负荷"
    raw_pts: list[dict[str, Any]] = []
    for r in wx_rows:
        ts = str(r["target_time_utc"])
        irr = _safe_float(r["irr"])
        wspd = _safe_float(r["wspd"])
        temp = _safe_float(r["temp"], -18.5)
        if ts in rg_map or ts[:13] in rg_hr:
            w_kw, pv_kw = rg_map.get(ts) or rg_hr[ts[:13]]
        else:
            w_kw, pv_kw = _estimate_wind_pv_from_weather(wspd, irr, temp)
        if ts in ld_map or ts[:13] in ld_hr:
            l_kw = ld_map.get(ts, ld_hr.get(ts[:13], avg_ld))
        else:
            hh = ts[11:13] if len(ts) >= 13 else "12"
            base_l = fallback_ld_by_hh.get(hh, avg_ld)
            # 气温越低采暖负荷略有抬升
            cold_mul = max(0.85, min(1.35, 1.0 + (-5.0 - temp) * 0.012))
            l_kw = round(base_l * cold_mul, 2)
        raw_pts.append({
            "timestamp": ts,
            "irradiance_wm2": irr,
            "wind_speed_ms": wspd,
            "ambient_temp_c": temp,
            "wind_kw": max(0.0, w_kw),
            "pv_kw": max(0.0, pv_kw),
            "load_kw": max(0.0, l_kw),
        })
    return _resample_to_96(raw_pts, day_str), len(raw_pts), data_basis


def discover_typical_days_from_forecast_dbs(
    conn: sqlite3.Connection,
    workspace_dir: Path | None,
    *,
    force_refresh: bool = False,
) -> dict[str, Any]:
    """扫描秦岭站真实历史预测库，自动挖掘并沉淀 4 类极地典型日模板（绝不伪造数据）。"""
    ensure_templates_schema(conn)
    if not workspace_dir:
        return {"discovered": 0, "skipped": 0, "reason": "workspace_dir_missing", "items": []}
    fdir = Path(workspace_dir) / "sqldb" / "forecast"
    wx_conn = _connect_ro(fdir / "weather.db")
    rg_conn = _connect_ro(fdir / "renewgen.db")
    ld_conn = _connect_ro(fdir / "load.db")
    if wx_conn is None:
        if rg_conn:
            rg_conn.close()
        if ld_conn:
            ld_conn.close()
        return {"discovered": 0, "skipped": 0, "reason": "weather_db_missing", "items": []}

    try:
        # 以 weather.db 全部具备完整日数据（>=12 个唯一时刻）的历史日为主轴，
        # 避免因 load/renewgen 覆盖期短于未来 7 天气象预报而滤掉真正的强风/极寒/极昼极值日
        day_rows = wx_conn.execute(
            """SELECT substr(w.target_time_utc, 1, 10) AS day,
                      COUNT(DISTINCT w.target_time_utc) AS n_pts,
                      MAX(w.solar_radiation_wm2) AS max_irr,
                      AVG(w.solar_radiation_wm2) AS avg_irr,
                      MAX(w.wind_speed_mps) AS max_wind,
                      MIN(w.temperature_c) AS min_temp,
                      AVG(w.temperature_c) AS avg_temp
               FROM weather_forecasts w
               JOIN (
                   SELECT target_time_utc, MAX(run_id) AS max_rid
                   FROM weather_forecasts
                   GROUP BY target_time_utc
               ) latest ON w.target_time_utc = latest.target_time_utc AND w.run_id = latest.max_rid
               GROUP BY day
               HAVING n_pts >= 12
               ORDER BY day ASC"""
        ).fetchall()

        valid_days = [dict(r) for r in day_rows]
        if not valid_days:
            return {"discovered": 0, "skipped": 0, "reason": "no_history_days", "items": []}

        # 选出 4 类最具代表性的真实历史日（尽量选取不同日期）
        used_days: set[str] = set()

        def _pick(key_fn, reverse: bool = True) -> dict[str, Any]:
            ordered = sorted(valid_days, key=key_fn, reverse=reverse)
            for d in ordered:
                if d["day"] not in used_days:
                    used_days.add(d["day"])
                    return d
            return ordered[0]

        picks = [
            (
                "polar_day",
                _pick(lambda x: (_safe_float(x["max_irr"]), _safe_float(x["avg_irr"])), reverse=True),
                "极昼高光伏典型日",
                "演练目标：观测极昼高太阳辐照下的光伏大发与弃光消纳，练习启动交流电制氢-1 将富余绿电转化为储氢储备，并核查光伏高出力母线过电压风险。",
            ),
            (
                "polar_night",
                _pick(lambda x: (_safe_float(x["avg_irr"]), _safe_float(x["max_irr"])), reverse=False),
                "极夜无光低发典型日",
                "演练目标：面对全天近零辐照工况，练习对比纯电储与电-氢-热协同维生时长，演练储能触底前柔性下调电采暖并提前预热并网柴油发电机。",
            ),
            (
                "blizzard",
                _pick(lambda x: _safe_float(x["max_wind"]), reverse=True),
                "暴风雪强风冲击典型日",
                "演练目标：识别强下降风逼近切出风速的风电波动与跳机风险，结合 CA 气象扰动扫描与 EW 96 点推演制定防失电与电压支撑预案。",
            ),
            (
                "extreme_cold",
                _pick(lambda x: _safe_float(x["min_temp"]), reverse=False),
                "极寒高采暖典型日",
                "演练目标：验证极寒低温下电化学储能放电折减与电采暖负荷攀升叠加影响，练习启用燃料电池 CHP 余热回收替代电采暖电耗。",
            ),
        ]

        if force_refresh:
            # 强制刷新时清理旧版历史挖掘模板，避免不同日期的旧挖掘记录残留重复
            conn.execute("DELETE FROM pas_typical_day_templates WHERE source_type = 'forecast_history'")

        discovered = 0
        skipped = 0
        out_items: list[dict[str, Any]] = []
        now = _utc_now()
        for tag, dinfo, title_prefix, notes in picks:
            day_str = str(dinfo["day"])
            src_key = f"forecast_history:{tag}:{day_str}"
            exists = conn.execute(
                "SELECT template_id FROM pas_typical_day_templates WHERE source_key = ?", (src_key,)
            ).fetchone()
            if exists and not force_refresh:
                skipped += 1
                tpl = get_template(conn, int(exists["template_id"]))
                if tpl:
                    out_items.append(tpl)
                continue

            pts96, raw_n, data_basis = _extract_day_points(wx_conn, rg_conn, ld_conn, day_str)
            if not pts96:
                continue
            summary = _compute_points_summary(pts96)
            summary["data_basis"] = data_basis
            wx_snap = {
                "irradiance": summary["max_irr_wm2"],
                "wind_speed": summary["max_wind_ms"],
                "ambient_temp": summary["min_temp_c"],
                "snow_icing_level": 2 if tag == "blizzard" else (1 if tag == "extreme_cold" else 0),
                "source": f"{data_basis} ({day_str})",
            }
            init_state = {"storage_init_soc_pct": 50.0, "h2_init_kg": 53.64}
            name = f"{title_prefix}（{day_str}）"

            if exists:
                tid = int(exists["template_id"])
                conn.execute(
                    """UPDATE pas_typical_day_templates
                       SET name=?, tag=?, date_label=?, raw_sample_points=?,
                           weather_state_json=?, initial_state_json=?, points_96_json=?,
                           summary_json=?, training_notes=?, updated_at=?
                       WHERE template_id=?""",
                    (
                        name, tag, day_str, raw_n,
                        json.dumps(wx_snap, ensure_ascii=False),
                        json.dumps(init_state, ensure_ascii=False),
                        json.dumps(pts96, ensure_ascii=False),
                        json.dumps(summary, ensure_ascii=False),
                        notes, now, tid,
                    ),
                )
            else:
                cur = conn.execute(
                    """INSERT INTO pas_typical_day_templates(
                           source_key, name, tag, source_type, date_label, raw_sample_points,
                           weather_state_json, initial_state_json, points_96_json,
                           summary_json, training_notes, created_at, updated_at
                       ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                    (
                        src_key, name, tag, "forecast_history", day_str, raw_n,
                        json.dumps(wx_snap, ensure_ascii=False),
                        json.dumps(init_state, ensure_ascii=False),
                        json.dumps(pts96, ensure_ascii=False),
                        json.dumps(summary, ensure_ascii=False),
                        notes, now, now,
                    ),
                )
                tid = int(cur.lastrowid or 0)
            discovered += 1
            tpl = get_template(conn, tid)
            if tpl:
                out_items.append(tpl)
        return {"discovered": discovered, "skipped": skipped, "reason": "ok", "items": out_items}
    finally:
        wx_conn.close()
        if rg_conn:
            rg_conn.close()
        if ld_conn:
            ld_conn.close()


def capture_live_snapshot_as_template(
    conn: sqlite3.Connection,
    *,
    name: str,
    tag: str = "custom",
    training_notes: str = "",
    ew_home: dict[str, Any] | None,
    weather_state: dict[str, Any] | None,
) -> dict[str, Any]:
    """将当前最新在线运行的 EW 96 点与气象/储能/储氢断面一键沉淀为仿真演练模板。"""
    ensure_templates_schema(conn)
    clean_name = str(name or "").strip()
    if not clean_name:
        raise ValueError("模板名称不能为空")
    clean_tag = tag if tag in TAG_LABELS else "custom"
    raw_pts = list((ew_home or {}).get("points") or [])
    if not raw_pts:
        raise ValueError("当前尚无有效的 EW 96 点运行曲线，请先执行一次 EW 分析后再沉淀模板")

    pts96 = [
        {
            "slot_idx": int(p.get("slot_idx", i)),
            "time_label": str(p.get("time_label") or f"{(i * 15) // 60:02d}:{(i * 15) % 60:02d}"),
            "timestamp": str(p.get("timestamp") or ""),
            "load_kw": round(_safe_float(p.get("load_kw")), 2),
            "wind_kw": round(_safe_float(p.get("wind_kw")), 2),
            "pv_kw": round(_safe_float(p.get("pv_kw")), 2),
            "irradiance_wm2": round(_safe_float(p.get("irradiance_wm2")), 1),
            "wind_speed_ms": round(_safe_float(p.get("wind_speed_ms")), 2),
            "ambient_temp_c": round(_safe_float(p.get("ambient_temp_c"), -18.5), 1),
        }
        for i, p in enumerate(raw_pts[:96])
    ]
    latest = (ew_home or {}).get("latest") or {}
    summary = _compute_points_summary(pts96)
    init_state = {
        "storage_init_soc_pct": latest.get("storage_init_soc_pct"),
        "h2_init_kg": latest.get("h2_init_kg"),
        "source_ew_run_id": latest.get("ew_run_id"),
        "source_lf_run_id": latest.get("source_lf_run_id"),
        "source_ca_run_id": latest.get("source_ca_run_id"),
    }
    now = _utc_now()
    date_label = str(latest.get("calc_time") or now)[:10]
    cur = conn.execute(
        """INSERT INTO pas_typical_day_templates(
               source_key, name, tag, source_type, date_label, raw_sample_points,
               weather_state_json, initial_state_json, points_96_json,
               summary_json, training_notes, created_at, updated_at
           ) VALUES (NULL,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            clean_name, clean_tag, "live_snapshot", date_label, len(pts96),
            json.dumps(weather_state or {}, ensure_ascii=False),
            json.dumps(init_state, ensure_ascii=False),
            json.dumps(pts96, ensure_ascii=False),
            json.dumps(summary, ensure_ascii=False),
            str(training_notes or "").strip(),
            now, now,
        ),
    )
    return get_template(conn, int(cur.lastrowid or 0))  # type: ignore[return-value]


def import_template_json(conn: sqlite3.Connection, payload: dict[str, Any]) -> dict[str, Any]:
    """导入标准 JSON 典型日模板包（支持越冬队员离线拷贝导入）。"""
    ensure_templates_schema(conn)
    name = str(payload.get("name") or "").strip()
    if not name:
        raise ValueError("导入模板缺少名称字段 name")
    pts_in = payload.get("points") or payload.get("points_96") or []
    if not isinstance(pts_in, list) or len(pts_in) < 4:
        raise ValueError("导入模板必须包含至少 4 个时序采样点（points）")
    tag = str(payload.get("tag") or "custom").strip()
    if tag not in TAG_LABELS:
        tag = "custom"
    date_label = str(payload.get("date_label") or _utc_now()[:10])
    pts96 = _resample_to_96(pts_in, date_label)
    summary = _compute_points_summary(pts96)
    now = _utc_now()
    cur = conn.execute(
        """INSERT INTO pas_typical_day_templates(
               source_key, name, tag, source_type, date_label, raw_sample_points,
               weather_state_json, initial_state_json, points_96_json,
               summary_json, training_notes, created_at, updated_at
           ) VALUES (NULL,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (
            name, tag, "imported", date_label, len(pts_in),
            json.dumps(payload.get("weather_state") or {}, ensure_ascii=False),
            json.dumps(payload.get("initial_state") or {}, ensure_ascii=False),
            json.dumps(pts96, ensure_ascii=False),
            json.dumps(summary, ensure_ascii=False),
            str(payload.get("training_notes") or "").strip(),
            now, now,
        ),
    )
    return get_template(conn, int(cur.lastrowid or 0))  # type: ignore[return-value]


def _hydrate_row(row: sqlite3.Row, *, include_points: bool = False) -> dict[str, Any]:
    d = dict(row)
    out: dict[str, Any] = {
        "template_id": int(d["template_id"]),
        "source_key": d.get("source_key"),
        "name": d["name"],
        "tag": d["tag"],
        "tag_label": TAG_LABELS.get(d["tag"], d["tag"]),
        "source_type": d["source_type"],
        "date_label": d["date_label"],
        "raw_sample_points": int(d.get("raw_sample_points") or 96),
        "training_notes": d.get("training_notes") or "",
        "created_at": d["created_at"],
        "updated_at": d["updated_at"],
    }
    for jkey, out_k in (
        ("weather_state_json", "weather_state"),
        ("initial_state_json", "initial_state"),
        ("summary_json", "summary"),
    ):
        try:
            out[out_k] = json.loads(d.get(jkey) or "{}")
        except json.JSONDecodeError:
            out[out_k] = {}
    if include_points:
        try:
            out["points"] = json.loads(d.get("points_96_json") or "[]")
        except json.JSONDecodeError:
            out["points"] = []
    return out


def list_templates(conn: sqlite3.Connection, *, tag: str = "all") -> list[dict[str, Any]]:
    ensure_templates_schema(conn)
    if tag and tag != "all":
        rows = conn.execute(
            "SELECT * FROM pas_typical_day_templates WHERE tag = ? ORDER BY template_id DESC",
            (tag,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM pas_typical_day_templates ORDER BY CASE source_type WHEN 'forecast_history' THEN 0 ELSE 1 END, template_id DESC"
        ).fetchall()
    return [_hydrate_row(r, include_points=False) for r in rows]


def get_template(conn: sqlite3.Connection, template_id: int, *, include_points: bool = True) -> dict[str, Any] | None:
    ensure_templates_schema(conn)
    row = conn.execute(
        "SELECT * FROM pas_typical_day_templates WHERE template_id = ?",
        (int(template_id),),
    ).fetchone()
    return _hydrate_row(row, include_points=include_points) if row else None


def delete_template(conn: sqlite3.Connection, template_id: int) -> bool:
    ensure_templates_schema(conn)
    cur = conn.execute("DELETE FROM pas_typical_day_templates WHERE template_id = ?", (int(template_id),))
    return cur.rowcount > 0
