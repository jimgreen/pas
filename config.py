"""全平台统一格式运行配置模块（workspace + runtime + scene + host + port/ports）· PAS。

前半段采用全平台统一公共标准段，后半段完整保留 PAS 专有的 ``TaskConfig`` / ``AppConfig`` /
``load_config()`` 等在线分析服务配置加载与校验逻辑。
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import threading
from dataclasses import dataclass
from pathlib import Path, PurePosixPath, PureWindowsPath
from typing import Any, Callable, Mapping

# ==================== 1. 公共基础配置（统一由上级公共 config.py 下发） ====================
MODULE_NAME: str = "pas"
ENV_PREFIX: str = "PAS"
PROJECT_ROOT: Path = Path(__file__).resolve().parent


def _load_platform_defaults(
    module_name: str,
    project_root: Path,
    fallback: Mapping[str, object],
) -> dict[str, object]:
    """优先从上级公共 config.py（如 D:\\codex\\config.py）加载公用字段，缺失时平滑回退。"""
    import importlib.util
    import sys

    shared_path = project_root.parent / "config.py"
    if shared_path.is_file():
        mod_key = "_codex_platform_config"
        shared_mod = sys.modules.get(mod_key)
        cached_file = getattr(shared_mod, "__file__", None) if shared_mod is not None else None
        if shared_mod is None or not cached_file or Path(cached_file).resolve() != shared_path.resolve():
            spec = importlib.util.spec_from_file_location(mod_key, shared_path)
            if spec is not None and spec.loader is not None:
                loaded = importlib.util.module_from_spec(spec)
                sys.modules[mod_key] = loaded
                spec.loader.exec_module(loaded)
                shared_mod = loaded
        getter = getattr(shared_mod, "get_module_config", None)
        if callable(getter):
            return dict(getter(module_name, project_root=project_root, fallback=fallback))
    return {
        "workspace": fallback["workspace"],
        "runtime": fallback["runtime"],
        "scene": fallback["scene"],
        "host": fallback["host"],
        "port": fallback["port"],
        "ports": dict(fallback["ports"]),  # type: ignore[arg-type]
    }


# 默认工作区 / 运行态 / 场景 / 监听地址 / 端口统一从公共 config.py 读取（独立部署无上级文件时使用兜底）
_PLATFORM_DEFAULTS = _load_platform_defaults(
    MODULE_NAME,
    PROJECT_ROOT,
    fallback={
        "workspace": "../workspace",
        "runtime": "realtime",
        "scene": "qinling",
        "host": "127.0.0.1",
        "port": 8091,
        "ports": {"web": 8091, "mcp": 8092},
    },
)
WORKSPACE: str = str(_PLATFORM_DEFAULTS["workspace"])
RUNTIME: str = str(_PLATFORM_DEFAULTS["runtime"])
SCENE: str = str(_PLATFORM_DEFAULTS["scene"])
HOST: str = str(_PLATFORM_DEFAULTS["host"])
PORT: int = int(_PLATFORM_DEFAULTS["port"])  # type: ignore[arg-type]
PORTS: dict[str, int] = {str(k): int(v) for k, v in dict(_PLATFORM_DEFAULTS["ports"]).items()}  # type: ignore[arg-type]


# ==================== 2. 公共标准配置核心（跨模块格式完全一致） ====================
def normalize_subpath(value: str | os.PathLike[str] | None, *, field_name: str = "subpath") -> str:
    """规范化并校验相对子路径（runtime / scene），禁止绝对路径与向上穿越（..）。"""
    if value is None:
        return ""
    raw = os.fspath(value).strip()
    if not raw or raw in (".", "./", ".\\"):
        return ""
    if PureWindowsPath(raw).is_absolute() or PurePosixPath(raw).is_absolute() or raw.startswith(("/", "\\")):
        raise ValueError(f"{field_name} 必须是相对子路径，不能使用绝对路径：{raw!r}")
    parts: list[str] = []
    for part in raw.replace("\\", "/").split("/"):
        if not part or part == ".":
            continue
        if part == "..":
            raise ValueError(f"{field_name} 不能包含向上穿越路径 '..'：{raw!r}")
        parts.append(part)
    return "/".join(parts)


def normalize_host(value: str | None, *, default: str = HOST) -> str:
    if value is None:
        return str(default).strip() or "127.0.0.1"
    text = str(value).strip()
    return text if text else (str(default).strip() or "127.0.0.1")


def normalize_port(value: int | str | None, *, default: int = PORT) -> int:
    if value is None or (isinstance(value, str) and not value.strip()):
        port = int(default)
    elif isinstance(value, bool):
        raise ValueError(f"port 必须为 1..65535 的整数，不能为布尔值：{value!r}")
    else:
        try:
            port = int(str(value).strip())
        except (TypeError, ValueError) as exc:
            raise ValueError(f"port 必须为 1..65535 的整数：{value!r}") from exc
    if not (1 <= port <= 65535):
        raise ValueError(f"port 超出合法范围（1..65535）：{port}")
    return port


def _normalize_service_key(service: str) -> str:
    key = str(service).strip().lower()
    if not key:
        raise ValueError("service 标识不能为空")
    return key


def _service_env_token(service: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", _normalize_service_key(service)).strip("_").upper()


def _resolve_workspace_path(
    value: str | os.PathLike[str],
    *,
    base_dir: Path | None = None,
) -> Path:
    path = Path(os.fspath(value)).expanduser()
    if not path.is_absolute():
        anchor = base_dir.resolve() if base_dir is not None else PROJECT_ROOT
        path = anchor / path
    return Path(os.path.abspath(path))


@dataclass(frozen=True)
class BaseRuntimeConfig:
    """全平台统一运行配置基类（workspace / runtime / scene / host / port + 多服务 ports）。"""

    workspace: Path
    runtime: str
    scene: str
    host: str
    port: int
    ports: tuple[tuple[str, int], ...] = ()
    overridden: bool = False
    path_overridden: bool = False

    @property
    def ports_dict(self) -> dict[str, int]:
        return dict(self.ports)

    def get_port(self, service: str | None = None) -> int:
        if service is None or not str(service).strip():
            return self.port
        key = _normalize_service_key(service)
        return self.ports_dict.get(key, self.port)

    @property
    def scene_root_dir(self) -> Path:
        target = Path(os.path.abspath(self.workspace / self.scene)) if self.scene else self.workspace
        try:
            target.relative_to(self.workspace)
        except ValueError as exc:
            raise ValueError(f"scene 路径不能超出 workspace 根目录：{self.scene!r}") from exc
        return target

    @property
    def runtime_dir(self) -> Path:
        base = self.scene_root_dir
        target = Path(os.path.abspath(base / self.runtime)) if self.runtime else base
        try:
            target.relative_to(self.workspace)
        except ValueError as exc:
            raise ValueError(f"runtime 路径不能超出 workspace 根目录：{self.runtime!r}") from exc
        return target

    @property
    def scene_dir(self) -> Path:
        return self.runtime_dir

    @property
    def sqldb_dir(self) -> Path:
        return self.scene_dir / "sqldb"

    def to_dict(self) -> dict[str, object]:
        return {
            "module": MODULE_NAME,
            "workspace": str(self.workspace),
            "runtime": self.runtime,
            "scene": self.scene,
            "host": self.host,
            "port": self.port,
            "ports": self.ports_dict,
            "scene_dir": str(self.scene_dir),
            "sqldb_dir": str(self.sqldb_dir),
        }


@dataclass(frozen=True)
class RuntimeConfig(BaseRuntimeConfig):
    """PAS 模块运行配置：扩展 PAS 分库目录属性。"""

    @property
    def pas_db_dir(self) -> Path:
        return self.sqldb_dir / "pas"


ConfigListener = Callable[[RuntimeConfig], None]
_CONFIG_LOCK = threading.RLock()
_LISTENERS: list[ConfigListener] = []


def _read_env(*names: str) -> str | None:
    for name in names:
        if name in os.environ:
            return os.environ[name]
    return None


def _default_ports_map() -> dict[str, int]:
    merged: dict[str, int] = {}
    for key, val in PORTS.items():
        merged[_normalize_service_key(key)] = normalize_port(val, default=PORT)
    if not merged:
        merged["default"] = normalize_port(PORT, default=PORT)
    return merged


def resolve_config(
    workspace: str | os.PathLike[str] | None = None,
    runtime: str | os.PathLike[str] | None = None,
    scene: str | os.PathLike[str] | None = None,
    host: str | None = None,
    port: int | str | None = None,
    *,
    service: str | None = None,
    ports: Mapping[str, int | str] | None = None,
    use_env: bool = True,
    base_dir: Path | None = None,
) -> RuntimeConfig:
    """无副作用地解析生效配置：显式参数 > 环境变量 > 本模块默认常量。"""
    prefix = ENV_PREFIX.strip().upper()
    ws_override = workspace is not None and bool(os.fspath(workspace).strip())
    rt_override = runtime is not None
    sc_override = scene is not None
    host_override = host is not None and bool(str(host).strip())
    port_override = port is not None and (not isinstance(port, str) or bool(port.strip()))
    ports_override = bool(ports)

    if ws_override:
        ws_raw: str | os.PathLike[str] = workspace  # type: ignore[assignment]
    else:
        env_ws = _read_env(f"{prefix}_WORKSPACE", f"{prefix}_WORKSPACE_ROOT") if (use_env and prefix) else None
        ws_raw = env_ws.strip() if (env_ws is not None and env_ws.strip()) else WORKSPACE

    if rt_override:
        rt_raw = runtime
    else:
        env_rt = _read_env(f"{prefix}_RUNTIME", f"{prefix}_RUNTIME_NAME") if (use_env and prefix) else None
        rt_raw = env_rt if env_rt is not None else RUNTIME

    if sc_override:
        sc_raw = scene
    else:
        env_sc = _read_env(f"{prefix}_SCENE", f"{prefix}_SCENE_NAME") if (use_env and prefix) else None
        sc_raw = env_sc if env_sc is not None else SCENE

    if host_override:
        host_raw: str | None = host
    else:
        env_host = _read_env(f"{prefix}_HOST") if (use_env and prefix) else None
        host_raw = env_host if (env_host is not None and env_host.strip()) else HOST

    resolved_ports = _default_ports_map()
    if use_env and prefix:
        for svc_key, default_p in list(resolved_ports.items()):
            env_svc_port = _read_env(f"{prefix}_{_service_env_token(svc_key)}_PORT")
            if env_svc_port is not None and env_svc_port.strip():
                resolved_ports[svc_key] = normalize_port(env_svc_port, default=default_p)
    if ports:
        for svc_key, val in ports.items():
            norm_key = _normalize_service_key(svc_key)
            resolved_ports[norm_key] = normalize_port(val, default=resolved_ports.get(norm_key, PORT))

    svc_key = _normalize_service_key(service) if (service is not None and str(service).strip()) else None
    if svc_key is not None:
        default_svc_port = resolved_ports.get(svc_key, normalize_port(PORT, default=PORT))
        if port_override:
            active_port = normalize_port(port, default=default_svc_port)
        elif use_env and prefix:
            env_specific = _read_env(f"{prefix}_{_service_env_token(svc_key)}_PORT")
            active_port = normalize_port(env_specific, default=default_svc_port) if (env_specific is not None and env_specific.strip()) else default_svc_port
        else:
            active_port = default_svc_port
        resolved_ports[svc_key] = active_port
    else:
        if port_override:
            active_port = normalize_port(port, default=PORT)
        else:
            env_port = _read_env(f"{prefix}_PORT") if (use_env and prefix) else None
            active_port = normalize_port(env_port, default=PORT) if (env_port is not None and env_port.strip()) else normalize_port(PORT, default=PORT)
        if port_override and not ports_override:
            for k, v in PORTS.items():
                if v == PORT:
                    resolved_ports[_normalize_service_key(k)] = active_port
                    break

    path_overridden = ws_override or rt_override or sc_override
    return RuntimeConfig(
        workspace=_resolve_workspace_path(ws_raw, base_dir=base_dir),
        runtime=normalize_subpath(rt_raw, field_name="runtime"),
        scene=normalize_subpath(sc_raw, field_name="scene"),
        host=normalize_host(host_raw, default=HOST),
        port=active_port,
        ports=tuple(resolved_ports.items()),
        overridden=path_overridden or host_override or port_override or ports_override,
        path_overridden=path_overridden,
    )


_ACTIVE_CONFIG: RuntimeConfig = resolve_config()


def get_config() -> RuntimeConfig:
    with _CONFIG_LOCK:
        return _ACTIVE_CONFIG


def get_workspace(
    override: str | os.PathLike[str] | None = None,
    *,
    root: str | os.PathLike[str] | None = None,
) -> Path:
    """获取生效的 workspace 根目录（兼容 ``root`` 基准目录参数、环境变量与动态修改 WORKSPACE）。"""
    base = Path(root).resolve() if root is not None else PROJECT_ROOT
    if override is not None and os.fspath(override).strip():
        return _resolve_workspace_path(override, base_dir=base)
    if root is not None or not get_config().path_overridden:
        return resolve_config(base_dir=base).workspace
    return get_config().workspace


def get_runtime(override: str | os.PathLike[str] | None = None) -> str:
    if override is not None:
        return normalize_subpath(override, field_name="runtime")
    return resolve_config().runtime if not get_config().path_overridden else get_config().runtime


def get_scene(override: str | os.PathLike[str] | None = None) -> str:
    if override is not None:
        return normalize_subpath(override, field_name="scene")
    return resolve_config().scene if not get_config().path_overridden else get_config().scene


def get_host(override: str | None = None) -> str:
    if override is not None and str(override).strip():
        return normalize_host(override, default=HOST)
    return resolve_config().host if not get_config().overridden else get_config().host


def get_port(service: str | None = None, *, override: int | str | None = None) -> int:
    base_cfg = resolve_config(service=service) if not get_config().overridden else get_config()
    base_port = base_cfg.get_port(service)
    if override is not None and (not isinstance(override, str) or override.strip()):
        return normalize_port(override, default=base_port)
    return base_port


def get_ports() -> dict[str, int]:
    return resolve_config().ports_dict if not get_config().overridden else get_config().ports_dict


def get_scene_dir(
    workspace: str | os.PathLike[str] | None = None,
    runtime: str | os.PathLike[str] | None = None,
    scene: str | os.PathLike[str] | None = None,
) -> Path:
    current = get_config() if get_config().path_overridden else resolve_config()
    if workspace is None and runtime is None and scene is None:
        return current.scene_dir
    return RuntimeConfig(
        workspace=get_workspace(workspace) if workspace is not None else current.workspace,
        runtime=get_runtime(runtime) if runtime is not None else current.runtime,
        scene=get_scene(scene) if scene is not None else current.scene,
        host=current.host,
        port=current.port,
        ports=current.ports,
        overridden=True,
        path_overridden=True,
    ).scene_dir


def get_sqldb_dir(
    workspace: str | os.PathLike[str] | None = None,
    runtime: str | os.PathLike[str] | None = None,
    scene: str | os.PathLike[str] | None = None,
) -> Path:
    return get_scene_dir(workspace=workspace, runtime=runtime, scene=scene) / "sqldb"


def register_config_listener(listener: ConfigListener) -> None:
    with _CONFIG_LOCK:
        if listener not in _LISTENERS:
            _LISTENERS.append(listener)


def configure(
    workspace: str | os.PathLike[str] | None = None,
    runtime: str | os.PathLike[str] | None = None,
    scene: str | os.PathLike[str] | None = None,
    host: str | None = None,
    port: int | str | None = None,
    *,
    service: str | None = None,
    ports: Mapping[str, int | str] | None = None,
    use_env: bool = True,
) -> RuntimeConfig:
    global _ACTIVE_CONFIG
    cfg = resolve_config(
        workspace=workspace,
        runtime=runtime,
        scene=scene,
        host=host,
        port=port,
        service=service,
        ports=ports,
        use_env=use_env,
    )
    with _CONFIG_LOCK:
        _ACTIVE_CONFIG = cfg
        listeners = tuple(_LISTENERS)
    for listener in listeners:
        listener(cfg)
    return cfg


def reset_config(*, use_env: bool = True) -> RuntimeConfig:
    return configure(workspace=None, runtime=None, scene=None, host=None, port=None, use_env=use_env)


def add_config_arguments(
    parser: argparse.ArgumentParser,
    *,
    service: str | None = None,
    include_server: bool = True,
) -> argparse.ArgumentParser:
    parser.add_argument(
        "--workspace", "--workspace-root", "--workspace-dir",
        dest="workspace", default=None,
        help=f"工作区根目录路径（未指定时默认使用 config.WORKSPACE: {WORKSPACE}）",
    )
    parser.add_argument(
        "--runtime", "--runtime-name",
        dest="runtime", default=None,
        help=f"运行态目录名称，空串表示跳过（默认 config.RUNTIME: {RUNTIME!r}）",
    )
    parser.add_argument(
        "--scene", "--scene-name", "--scenario",
        dest="scene", default=None,
        help=f"场景名称或子路径，空串表示跳过（默认 config.SCENE: {SCENE!r}）",
    )
    if include_server:
        default_port = _default_ports_map().get(_normalize_service_key(service), PORT) if service else PORT
        port_label = f"config.PORTS[{service!r}]: {default_port}" if service else f"config.PORT: {default_port}"
        parser.add_argument("--host", dest="host", default=None, help=f"服务监听主机地址（默认 config.HOST: {HOST}）")
        parser.add_argument("--port", dest="port", type=int, default=None, help=f"服务监听端口（默认 {port_label}）")
    return parser


def apply_cli_config(args: argparse.Namespace, *, service: str | None = None) -> RuntimeConfig:
    ws = getattr(args, "workspace", None)
    if ws is None:
        ws = getattr(args, "workspace_root", None)
    if ws is None:
        ws = getattr(args, "workspace_dir", None)
    sc = getattr(args, "scene", None)
    if sc is None:
        sc = getattr(args, "scenario", None)
    return configure(
        workspace=ws,
        runtime=getattr(args, "runtime", None),
        scene=sc,
        host=getattr(args, "host", None),
        port=getattr(args, "port", None),
        service=service,
    )


# ==================== 3. 模块专有配置与路径扩展区（PAS 专有配置加载与兼容） ====================
TASK_NAMES = ("se", "lf", "ca")
_KERNEL_MARKERS = ("secore/ac_se.py", "lfcore/hybrid_lf.py", "cacore/hybrid_ca.py")
DEFAULT_CONFIG_FILE: Path = PROJECT_ROOT / "config.example.json"
DEFAULT_HOST: str = HOST
DEFAULT_PORT: int = PORT


def get_default_workspace() -> str:
    """向后兼容：返回本模块 config.py 中配置的默认工作区绝对路径字符串。"""
    return str(_resolve_workspace_path(WORKSPACE))


def get_default_runtime() -> str:
    """向后兼容：返回本模块 config.py 中配置的默认运行态目录名（RUNTIME）。"""
    return RUNTIME


def get_default_scene() -> str:
    """向后兼容：返回本模块 config.py 中配置的默认场景名（SCENE）。"""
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
    """若用户将完整场景目录（``<workspace_root>/<scenario>/<runtime>``，含 sqldb/ 或 config/）直接传给 --workspace，自动拆解根目录/运行态/场景名。"""
    if explicit_runtime is None and explicit_scenario is None:
        if (candidate / "sqldb").is_dir() or (candidate / "config").is_dir():
            parent = candidate.parent
            grandparent = parent.parent
            if parent != candidate and grandparent != parent:
                return grandparent, candidate.name, parent.name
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
            resolved_ws_root = _path(get_workspace(), base)

        if explicit_rt is not None:
            resolved_runtime = explicit_rt
        elif "runtime" in raw:
            resolved_runtime = raw.get("runtime")
        else:
            resolved_runtime = get_runtime()

        if explicit_sc is not None:
            resolved_scenario = explicit_sc
        elif "scenario" in raw:
            resolved_scenario = raw.get("scenario")
        elif "scene" in raw:
            resolved_scenario = raw.get("scene")
        else:
            resolved_scenario = get_scene()

        if resolved_ws_root is None:
            raise ConfigError("workspace_root is required with runtime/scenario")
        resolved_runtime = _component(resolved_runtime, "runtime")
        resolved_scenario = _component(resolved_scenario, "scenario")
        workspace_dir = (resolved_ws_root / resolved_scenario / resolved_runtime).resolve()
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
