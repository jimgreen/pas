"""Configuration loading and validation for the online analysis service."""

from __future__ import annotations

import json
import math
import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any


TASK_NAMES = ("se", "lf", "ca")
_KERNEL_MARKERS = ("secore/ac_se.py", "lfcore/hybrid_lf.py", "cacore/hybrid_ca.py")

# ============================================================================
# 本模块统一默认运行配置（所有程序与入口统一从此处读取，不在业务代码中写死）
# - 命令行或调用方显式指定参数时，优先使用指定值；
# - 未指定时，自动回退使用此处的 WORKSPACE / RUNTIME / SCENE 等默认配置。
# ============================================================================
WORKSPACE: str = "D:/codex/workspace"
RUNTIME: str = "realtime"
SCENE: str = "qinling"
DEFAULT_CONFIG_FILE: Path = Path(__file__).resolve().parent.parent / "config.example.json"
DEFAULT_HOST: str = "127.0.0.1"
DEFAULT_PORT: int = 8091


def get_default_workspace() -> str:
    """返回本模块 config.py 中配置的默认工作区路径（WORKSPACE）。"""
    return WORKSPACE


def get_default_runtime() -> str:
    """返回本模块 config.py 中配置的默认运行态目录名（RUNTIME）。"""
    return RUNTIME


def get_default_scene() -> str:
    """返回本模块 config.py 中配置的默认场景名（SCENE）。"""
    return SCENE


class ConfigError(ValueError):
    """Raised when the service configuration is invalid."""


@dataclass(frozen=True)
class TaskConfig:
    name: str
    enabled: bool = False
    period_seconds: float = 60.0
    model_file: Path | None = None
    measurement_file: Path | None = None
    parameter_file: Path | None = None
    limit_file: Path | None = None
    scan_n1: bool = True
    scada_source_file: Path | None = None
    point_catalog_file: Path | None = None


@dataclass(frozen=True)
class AppConfig:
    source: Path
    kernel_root: Path
    database: Path
    databases: dict[str, Path]
    tick_seconds: float
    retry_seconds: float
    tasks: dict[str, TaskConfig]
    workspace_root: Path | None = None
    runtime: str | None = None
    scenario: str | None = None
    workspace_directory: Path | None = None

    @property
    def workspace(self) -> Path | None:
        """工作区根目录别名，与 workspace_root 保持一致。"""
        return self.workspace_root

    @property
    def scene(self) -> str | None:
        """场景名别名，与 scenario 保持一致。"""
        return self.scenario


def _path(value: Any, base: Path) -> Path | None:
    if value is None or str(value).strip() == "":
        return None
    result = Path(str(value)).expanduser()
    if not result.is_absolute():
        result = base / result
    return result.resolve()


def _kernel_layout(root: Path) -> bool:
    """Return whether *root* contains the reference kernel packages."""
    nested = root / "src" / "hybrid_power_system_analysis"
    package = nested if nested.is_dir() else root
    return all((package / marker).is_file() for marker in _KERNEL_MARKERS)


def _kernel_score(root: Path) -> int:
    if not _kernel_layout(root):
        return -1
    package = root / "src" / "hybrid_power_system_analysis"
    if not package.is_dir():
        package = root
    score = len(_KERNEL_MARKERS)
    for relative in (
        "data/model/ac/ieee14.e",
        "data/meas/ac/ieee14.meas",
        "data/se/se.para",
        "data/model/hybrid/qinling.e",
        "data/lf/lf.para",
        "data/ca/qinling.calmt",
    ):
        if (root / relative).is_file():
            score += 1
    return score


def _discover_kernel_root(configured: Path) -> Path:
    """Resolve a migrated kernel root while preserving explicit valid roots."""
    if _kernel_layout(configured):
        return configured
    candidates: list[Path] = []
    env_root = os.environ.get("PAS_KERNEL_ROOT")
    if env_root:
        candidates.append(Path(env_root).expanduser())
    candidates.extend(
        [
            configured.parent,
            Path("D:/codex"),
            Path("C:/Users/wangbin/Documents/ChatGPT/核心计算"),
        ]
    )
    expanded: list[Path] = []
    for parent in candidates:
        parent = parent.resolve()
        expanded.append(parent)
        try:
            expanded.extend(item for item in parent.iterdir() if item.is_dir())
        except OSError:
            continue
    valid = []
    seen = set()
    for candidate in expanded:
        candidate = candidate.resolve()
        if candidate in seen:
            continue
        seen.add(candidate)
        score = _kernel_score(candidate)
        if score >= 0:
            valid.append((score, candidate))
    if valid:
        valid.sort(key=lambda item: (-item[0], str(item[1])))
        return valid[0][1]
    return configured


def _relocated_path(value: Any, base: Path, old_root: Path, new_root: Path) -> Path | None:
    """Resolve an input path and remap stale absolute paths below old_root."""
    if value is None or str(value).strip() == "":
        return None
    original = Path(str(value)).expanduser()
    candidate = _path(value, base)
    if candidate is not None and candidate.is_file():
        return candidate
    relative = None
    if original.is_absolute():
        try:
            relative = original.resolve().relative_to(old_root)
        except ValueError:
            relative = None
    else:
        relative = original
    if relative is not None:
        relocated = (new_root / relative).resolve()
        if relocated.is_file():
            return relocated
    return candidate


def _positive(value: Any, field: str, default: float) -> float:
    try:
        number = float(default if value is None else value)
    except (TypeError, ValueError) as exc:
        raise ConfigError(f"{field} must be a positive number") from exc
    if not math.isfinite(number) or number <= 0:
        raise ConfigError(f"{field} must be a positive number")
    return number


def add_workspace_arguments(parser: Any) -> None:
    """为任意入口程序的 ArgumentParser 注册统一的工作区与场景命令行参数。"""
    parser.add_argument(
        "--workspace",
        "--workspace-root",
        dest="workspace_root",
        default=None,
        help=f"工作区根目录或完整场景目录（未指定时使用 pas.config.WORKSPACE，当前默认：{WORKSPACE}）",
    )
    parser.add_argument(
        "--runtime",
        default=None,
        help=f"运行态目录名（未指定时使用 pas.config.RUNTIME，当前默认：{RUNTIME}）",
    )
    parser.add_argument(
        "--scene",
        "--scenario",
        dest="scenario",
        default=None,
        help=f"场景名称（未指定时使用 pas.config.SCENE，当前默认：{SCENE}）",
    )


def extract_workspace_options(args: Any) -> dict[str, Any]:
    """从 argparse 解析结果中提取显式传入的工作区与场景覆盖参数。"""
    workspace_val = getattr(args, "workspace_root", None)
    if workspace_val is None:
        workspace_val = getattr(args, "workspace", None)
    runtime_val = getattr(args, "runtime", None)
    scenario_val = getattr(args, "scenario", None)
    if scenario_val is None:
        scenario_val = getattr(args, "scene", None)
    return {
        "workspace_root": workspace_val,
        "runtime": runtime_val,
        "scenario": scenario_val,
    }


def _split_full_workspace_path(
    candidate: Path,
    explicit_runtime: str | None,
    explicit_scenario: str | None,
) -> tuple[Path, str | None, str | None]:
    """若用户将完整场景目录（包含 sqldb/ 或 config/）直接传给 --workspace，自动拆解根目录/运行态/场景名。"""
    if explicit_runtime is None and explicit_scenario is None:
        if (candidate / "sqldb").is_dir() or (candidate / "config").is_dir():
            parent = candidate.parent
            grandparent = parent.parent
            if parent != candidate and grandparent != parent:
                return grandparent, parent.name, candidate.name
    return candidate, explicit_runtime, explicit_scenario


def _component(value: Any, field: str) -> str:
    text = str(value or "")
    if (not re.fullmatch(r"[\w-]+", text) or
            text.upper() in {"CON", "PRN", "AUX", "NUL", *[f"COM{i}" for i in range(1, 10)], *[f"LPT{i}" for i in range(1, 10)]}):
        raise ConfigError(f"{field} must be a single safe directory name")
    return text


def _resolve_external_db(path: Path | None) -> Path | None:
    """外部只读源库优先使用 *.db；若磁盘上尚未迁移而同名 *.sqlite3 存在，则自动兼容回退。"""
    if path is None:
        return None
    if path.is_file():
        return path
    if path.suffix.lower() == ".db":
        legacy = path.with_suffix(".sqlite3")
        if legacy.is_file():
            return legacy.resolve()
    return path


def load_config(
    path: str | Path | None = None,
    *,
    workspace_root: str | Path | None = None,
    workspace: str | Path | None = None,
    runtime: str | None = None,
    scenario: str | None = None,
    scene: str | None = None,
) -> AppConfig:
    """加载服务配置；工作区与场景优先级为：显式参数 > JSON 配置 > 本模块 config.py 默认值。"""
    source = Path(DEFAULT_CONFIG_FILE if path is None else path).expanduser().resolve()
    try:
        raw = json.loads(source.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise ConfigError(f"configuration file not found: {source}") from exc
    except json.JSONDecodeError as exc:
        raise ConfigError(f"invalid JSON configuration: {exc}") from exc
    if not isinstance(raw, dict):
        raise ConfigError("configuration root must be an object")
    base = source.parent

    # 统一合并参数别名（workspace / workspace_root，scene / scenario）
    explicit_ws = workspace_root if workspace_root is not None else workspace
    explicit_rt = runtime
    explicit_sc = scenario if scenario is not None else scene

    has_explicit_ws = any(v is not None for v in (explicit_ws, explicit_rt, explicit_sc))
    has_raw_ws = any(k in raw for k in ("workspace_root", "workspace", "runtime", "scenario", "scene"))
    has_standalone_db = ("database" in raw or "databases" in raw) and not has_raw_ws and not has_explicit_ws

    # 显式传参、JSON 含工作区键，或 JSON 未配置独立单文件 database 时，均启用工作区模式并按需回退到本模块 config.py 默认值
    use_workspace_mode = has_explicit_ws or has_raw_ws or not has_standalone_db

    resolved_ws_root: Path | None = None
    resolved_runtime: str | None = None
    resolved_scenario: str | None = None
    workspace_dir: Path | None = None

    if use_workspace_mode:
        if explicit_ws is not None:
            cand_ws = _path(explicit_ws, Path.cwd())
            assert cand_ws is not None
            resolved_ws_root, explicit_rt, explicit_sc = _split_full_workspace_path(cand_ws, explicit_rt, explicit_sc)
        elif "workspace_root" in raw or "workspace" in raw:
            raw_ws = raw.get("workspace_root") if "workspace_root" in raw else raw.get("workspace")
            resolved_ws_root = _path(raw_ws, base)
        else:
            resolved_ws_root = _path(get_default_workspace(), base)

        if explicit_rt is not None:
            resolved_runtime = explicit_rt
        elif "runtime" in raw:
            resolved_runtime = raw.get("runtime")
        else:
            resolved_runtime = get_default_runtime()

        if explicit_sc is not None:
            resolved_scenario = explicit_sc
        elif "scenario" in raw:
            resolved_scenario = raw.get("scenario")
        elif "scene" in raw:
            resolved_scenario = raw.get("scene")
        else:
            resolved_scenario = get_default_scene()

        if resolved_ws_root is None:
            raise ConfigError("workspace_root is required with runtime/scenario")
        resolved_runtime = _component(resolved_runtime, "runtime")
        resolved_scenario = _component(resolved_scenario, "scenario")
        workspace_dir = (resolved_ws_root / resolved_runtime / resolved_scenario).resolve()
        if not workspace_dir.is_relative_to(resolved_ws_root):
            raise ConfigError("workspace directory must stay inside workspace_root")

    workspace_root = resolved_ws_root
    runtime = resolved_runtime
    scenario = resolved_scenario
    workspace = workspace_dir
    configured_kernel_root = _path(raw.get("kernel_root"), base)
    kernel_root = _discover_kernel_root(configured_kernel_root) if configured_kernel_root is not None else None
    if kernel_root is None:
        raise ConfigError("kernel_root is required")
    database = (workspace / "sqldb/pas/pas.db").resolve() if workspace else _path(raw.get("database", "runs.db"), base)
    assert database is not None
    raw_databases = raw.get("databases") or {}
    if not isinstance(raw_databases, dict):
        raise ConfigError("databases must be an object")
    databases: dict[str, Path] = {}
    for name in TASK_NAMES:
        configured = (workspace / f"sqldb/pas/{name}.db").resolve() if workspace else _path(raw_databases.get(name), base)
        if configured is None:
            suffix = database.suffix or ".db"
            configured = database.with_name(f"{database.stem}.{name}{suffix}")
        databases[name] = configured
    if len(set(databases.values())) != len(TASK_NAMES):
        raise ConfigError("databases.se, databases.lf, and databases.ca must be distinct")
    if database in databases.values():
        raise ConfigError("database (pas control database) must differ from result databases")
    if workspace and any(not target.is_relative_to(workspace) for target in [database, *databases.values()]):
        raise ConfigError("workspace database paths must stay inside workspace directory")
    scheduler = raw.get("scheduler") or {}
    tick_seconds = _positive(scheduler.get("tick_seconds"), "scheduler.tick_seconds", 1.0)
    retry_seconds = _positive(scheduler.get("retry_seconds"), "scheduler.retry_seconds", 60.0)
    raw_tasks = raw.get("tasks") or {}
    if not isinstance(raw_tasks, dict):
        raise ConfigError("tasks must be an object")
    tasks: dict[str, TaskConfig] = {}
    for name in TASK_NAMES:
        values = raw_tasks.get(name) or {}
        if not isinstance(values, dict):
            raise ConfigError(f"tasks.{name} must be an object")
        enabled = bool(values.get("enabled", False))
        def input_path(field: str) -> Path | None:
            if workspace is not None:
                if field == "model_file":
                    model = _resolve_external_db((workspace / "sqldb/model/devices.db").resolve())
                    assert model is not None
                    if not model.is_relative_to(workspace):
                        raise ConfigError("model path must stay inside workspace directory")
                    return model
                defaults = {"measurement_file": "sqldb/scada/devices.db", "parameter_file": f"config/{name}.para", "limit_file": "sqldb/pas/ca.db",
                            "scada_source_file": "sqldb/fes/scdfe_c.db", "point_catalog_file": "sqldb/scada/point_catalog.json"}
                if field == "measurement_file" and field not in values:
                    for cand_rel in ("sqldb/scada/scdfe_d.db", "sqldb/scada/scdfe_d.sqlite3"):
                        cand = (workspace / cand_rel).resolve()
                        if cand.is_file():
                            return cand
                if field == "scada_source_file" and field not in values:
                    for cand_rel in ("sqldb/fes/scdfe_c.db", "sqldb/fes/scdfe_c.sqlite3", "sqldb/scada/scdfe_c.db", "sqldb/scada/scdfe_c.sqlite3"):
                        cand = (workspace / cand_rel).resolve()
                        if cand.is_file():
                            return cand
                resolved = _path(values.get(field, defaults[field]), workspace)
                if field in ("measurement_file", "scada_source_file"):
                    resolved = _resolve_external_db(resolved)
                return resolved
            return _relocated_path(values.get(field), base, configured_kernel_root or kernel_root, kernel_root)

        task = TaskConfig(
            name=name,
            enabled=enabled,
            period_seconds=_positive(values.get("period_seconds"), f"tasks.{name}.period_seconds", 60.0),
            model_file=input_path("model_file"),
            measurement_file=input_path("measurement_file") if name == "se" else None,
            parameter_file=input_path("parameter_file") if name != "ca" else None,
            limit_file=input_path("limit_file") if name == "ca" else None,
            scan_n1=bool(values.get("scan_n1", True)),
            scada_source_file=input_path("scada_source_file") if name == "se" else None,
            point_catalog_file=input_path("point_catalog_file") if name == "se" else None,
        )
        if enabled:
            required = {"se": ("model_file", task.model_file, "measurement_file", task.measurement_file, "parameter_file", task.parameter_file),
                        "lf": ("model_file", task.model_file, "parameter_file", task.parameter_file),
                        "ca": ("model_file", task.model_file, "limit_file", task.limit_file)}[name]
            for field, candidate in zip(required[::2], required[1::2]):
                if candidate is None:
                    raise ConfigError(f"tasks.{name}.{field} is required")
                if not candidate.is_file():
                    managed = workspace is not None and (
                        name == 'se' and field == 'measurement_file' and candidate in (workspace / 'sqldb/scada/devices.db', workspace / 'sqldb/scada/devices.sqlite3') or
                        name == 'ca' and field == 'limit_file' and candidate == databases['ca'])
                    if managed:
                        continue  # Created by initialize_inputs before scheduler startup.
                    raise ConfigError(f"tasks.{name}.{field} does not exist: {candidate}")
        tasks[name] = task
    return AppConfig(source, kernel_root, database, databases, tick_seconds, retry_seconds, tasks,
                     workspace_root, runtime, scenario, workspace)


def validate_task_inputs(task: TaskConfig, *, scada_snapshot: bool = False) -> None:
    required = {"se": ("model_file", "measurement_file", "parameter_file"),
                "lf": ("model_file", "parameter_file"), "ca": ("model_file", "limit_file")}
    for field in required[task.name]:
        value = getattr(task, field, None)
        if value is None or not Path(value).is_file():
            raise ConfigError(f"tasks.{task.name}.{field} does not exist: {value}")
    if task.name == 'se' and not scada_snapshot and task.measurement_file.suffix.lower() in {'.sqlite3','.sqlite','.db'}:
        from .input_store import is_scdfe_d_wide_db
        if is_scdfe_d_wide_db(task.measurement_file):
            return
        if task.scada_source_file is None or not task.scada_source_file.is_file():
            raise ConfigError(f"tasks.se.scada_source_file does not exist: {task.scada_source_file}")
