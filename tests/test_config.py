import json
from pathlib import Path

import pytest

from pas.config import AppConfig, ConfigError, load_config


def test_load_config_resolves_paths_and_task_defaults(tmp_path: Path):
    kernel = tmp_path / "kernel"
    model = tmp_path / "model.e"
    meas = tmp_path / "model.meas"
    para = tmp_path / "se.para"
    lf_para = tmp_path / "lf.para"
    limit = tmp_path / "limit.calmt"
    for path in (model, meas, para, lf_para, limit):
        path.write_text("x", encoding="utf-8")
    source = tmp_path / "config.json"
    source.write_text(json.dumps({
        "kernel_root": str(kernel),
        "database": str(tmp_path / "runs.db"),
        "tasks": {
            "se": {"enabled": True, "period_seconds": 5, "model_file": str(model), "measurement_file": str(meas), "parameter_file": str(para)},
            "lf": {"enabled": True, "period_seconds": 10, "model_file": str(model), "parameter_file": str(lf_para)},
            "ca": {"enabled": False, "period_seconds": 30, "model_file": str(model), "limit_file": str(limit)},
        },
    }), encoding="utf-8")

    config = load_config(source)

    assert isinstance(config, AppConfig)
    assert config.database == (tmp_path / "runs.db").resolve()
    assert config.databases["se"] == (tmp_path / "runs.se.db").resolve()
    assert config.databases["lf"] == (tmp_path / "runs.lf.db").resolve()
    assert config.databases["ca"] == (tmp_path / "runs.ca.db").resolve()
    assert config.tasks["se"].period_seconds == 5
    assert config.tasks["ca"].enabled is False


def test_enabled_task_requires_existing_input(tmp_path: Path):
    source = tmp_path / "config.json"
    source.write_text(json.dumps({
        "kernel_root": str(tmp_path / "kernel"),
        "database": str(tmp_path / "runs.db"),
        "tasks": {"se": {"enabled": True, "period_seconds": 1}},
    }), encoding="utf-8")

    with pytest.raises(ConfigError, match="model_file"):
        load_config(source)


def test_period_must_be_positive(tmp_path: Path):
    source = tmp_path / "config.json"
    source.write_text(json.dumps({"kernel_root": str(tmp_path / "kernel"), "database": str(tmp_path / "runs.db"), "tasks": {"lf": {"period_seconds": 0}}}), encoding="utf-8")

    with pytest.raises(ConfigError, match="period_seconds"):
        load_config(source)


def test_load_config_relocates_stale_kernel_root_and_input_paths(tmp_path: Path):
    stale_root = tmp_path / "old_kernel"
    migrated_root = tmp_path / "hybrid_power_kernel_acceptance_d1603be"
    package = migrated_root / "src" / "hybrid_power_system_analysis"
    (package / "secore").mkdir(parents=True)
    (package / "lfcore").mkdir()
    (package / "cacore").mkdir()
    (package / "secore" / "ac_se.py").write_text("", encoding="utf-8")
    (package / "lfcore" / "hybrid_lf.py").write_text("", encoding="utf-8")
    (package / "cacore" / "hybrid_ca.py").write_text("", encoding="utf-8")
    for relative in (
        "data/model/ac/ieee14.e",
        "data/meas/ac/ieee14.meas",
        "data/se/se.para",
        "data/model/hybrid/qinling.e",
        "data/lf/lf.para",
        "data/ca/qinling.calmt",
    ):
        target = migrated_root / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("x", encoding="utf-8")
    source = tmp_path / "config.json"
    source.write_text(json.dumps({
        "kernel_root": str(stale_root),
        "database": str(tmp_path / "runs.db"),
        "tasks": {
            "se": {"enabled": True, "period_seconds": 5, "model_file": str(stale_root / "data/model/ac/ieee14.e"), "measurement_file": str(stale_root / "data/meas/ac/ieee14.meas"), "parameter_file": str(stale_root / "data/se/se.para")},
            "lf": {"enabled": True, "period_seconds": 10, "model_file": str(stale_root / "data/model/hybrid/qinling.e"), "parameter_file": str(stale_root / "data/lf/lf.para")},
            "ca": {"enabled": True, "period_seconds": 30, "model_file": str(stale_root / "data/model/hybrid/qinling.e"), "limit_file": str(stale_root / "data/ca/qinling.calmt"), "scan_n1": False},
        },
    }), encoding="utf-8")

    config = load_config(source)

    assert config.kernel_root == migrated_root.resolve()
    assert config.tasks["se"].model_file == (migrated_root / "data/model/ac/ieee14.e").resolve()


def test_explicit_result_databases_are_distinct(tmp_path: Path):
    source = tmp_path / "config.json"
    paths = {name: tmp_path / f"{name}.sqlite" for name in ("se", "lf", "ca")}
    source.write_text(json.dumps({
        "kernel_root": str(tmp_path),
        "database": str(tmp_path / "control.sqlite"),
        "databases": {name: str(path) for name, path in paths.items()},
        "tasks": {},
    }), encoding="utf-8")

    config = load_config(source)

    assert config.databases == {name: path.resolve() for name, path in paths.items()}
    assert len(set(config.databases.values())) == 3


def test_load_config_uses_module_config_defaults_and_allows_cli_override(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """未显式指定工作区与场景时自动使用 pas.config 中的默认配置；有显式指定值时优先使用指定值。"""
    import pas.config as pas_config

    default_ws = tmp_path / "default_ws"
    custom_ws = tmp_path / "custom_ws"
    monkeypatch.setattr(pas_config, "WORKSPACE", str(default_ws))
    monkeypatch.setattr(pas_config, "RUNTIME", "realtime")
    monkeypatch.setattr(pas_config, "SCENE", "qinling_default")

    source = tmp_path / "config.json"
    source.write_text(json.dumps({"kernel_root": str(tmp_path), "tasks": {}}), encoding="utf-8")

    # 1. 不传参数 -> 全部回退使用 pas.config 默认配置
    cfg_default = load_config(source)
    assert cfg_default.workspace_root == default_ws.resolve()
    assert cfg_default.workspace == default_ws.resolve()
    assert cfg_default.runtime == "realtime"
    assert cfg_default.scenario == "qinling_default"
    assert cfg_default.scene == "qinling_default"
    assert cfg_default.workspace_directory == (default_ws / "realtime" / "qinling_default").resolve()

    # 2. 显式传入 workspace 与 scene -> 优先覆盖 pas.config 默认值
    cfg_override = load_config(source, workspace=custom_ws, scene="taishan")
    assert cfg_override.workspace_root == custom_ws.resolve()
    assert cfg_override.runtime == "realtime"
    assert cfg_override.scenario == "taishan"
    assert cfg_override.scene == "taishan"
    assert cfg_override.workspace_directory == (custom_ws / "realtime" / "taishan").resolve()

    # 3. --workspace 直接指向完整场景目录（含 sqldb/）时自动拆解根目录/运行态/场景名
    full_scene_dir = custom_ws / "study" / "kunlun"
    (full_scene_dir / "sqldb").mkdir(parents=True)
    cfg_full = load_config(source, workspace=full_scene_dir)
    assert cfg_full.workspace_root == custom_ws.resolve()
    assert cfg_full.runtime == "study"
    assert cfg_full.scene == "kunlun"
    assert cfg_full.workspace_directory == full_scene_dir.resolve()


def test_all_entrypoints_support_workspace_and_scene_arguments(tmp_path: Path):
    """验证 cli / webapp / mcp_server 全部入口均支持 --workspace 与 --scene 参数及无参默认回退。"""
    from pas.cli import build_parser as build_cli_parser
    from pas.config import extract_workspace_options
    from pas.webapp import build_parser as build_web_parser

    # webapp 入口：支持无参默认，也支持 --workspace / --scene
    web_default = extract_workspace_options(build_web_parser().parse_args([]))
    assert web_default == {"workspace_root": None, "runtime": None, "scenario": None}
    web_custom = extract_workspace_options(
        build_web_parser().parse_args(["--workspace", str(tmp_path), "--runtime", "study", "--scene", "zhongshan"])
    )
    assert web_custom == {"workspace_root": str(tmp_path), "runtime": "study", "scenario": "zhongshan"}

    # cli 全部子命令：均支持省略 --config 及 --workspace / --scene
    for cmd in ("init-db", "run-once", "run-se-once", "daemon", "sync-rtdb-schema"):
        parsed_default = build_cli_parser().parse_args([cmd])
        assert extract_workspace_options(parsed_default) == {"workspace_root": None, "runtime": None, "scenario": None}
        parsed_custom = build_cli_parser().parse_args([cmd, "--workspace", str(tmp_path), "--scene", "changcheng"])
        assert extract_workspace_options(parsed_custom) == {
            "workspace_root": str(tmp_path),
            "runtime": None,
            "scenario": "changcheng",
        }

    # mcp_server 入口（若当前环境安装了 mcp 依赖则一并验证）：支持 --workspace / --scene
    try:
        from pas.mcp_server import build_parser as build_mcp_parser
    except ModuleNotFoundError:
        build_mcp_parser = None
    if build_mcp_parser is not None:
        mcp_custom = extract_workspace_options(
            build_mcp_parser().parse_args(["--workspace", str(tmp_path), "--scene", "kunlun"])
        )
        assert mcp_custom == {"workspace_root": str(tmp_path), "runtime": None, "scenario": "kunlun"}
