"""Web server command for the PAS multi-page interface."""

from __future__ import annotations

import argparse
import importlib.util
import logging
import sys
from pathlib import Path
from typing import Sequence

from .cli import _build_scheduler
from .config import (
    DEFAULT_CONFIG_FILE,
    add_workspace_arguments,
    extract_workspace_options,
    get_host,
    get_port,
)
from .web import serve
from .web_tls import add_tls_arguments, resolve_cli_tls

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _maybe_daemonize(
    service_name: str,
    *,
    module: str,
    argv: Sequence[str],
    cwd: Path,
    log_dir: Path,
    url_hint: str = "",
) -> tuple[bool, list[str]]:
    """优先调用上级公共 web_daemon.py，缺失时平滑回退到前台运行。"""
    for candidate in (PROJECT_ROOT.parent / "web_daemon.py", PROJECT_ROOT / "web_daemon.py"):
        if candidate.is_file():
            mod_key = "_codex_web_daemon"
            mod = sys.modules.get(mod_key)
            cached = getattr(mod, "__file__", None) if mod is not None else None
            if mod is None or not cached or Path(cached).resolve() != candidate.resolve():
                spec = importlib.util.spec_from_file_location(mod_key, candidate)
                if spec is not None and spec.loader is not None:
                    loaded = importlib.util.module_from_spec(spec)
                    sys.modules[mod_key] = loaded
                    spec.loader.exec_module(loaded)
                    mod = loaded
            fn = getattr(mod, "maybe_daemonize", None)
            if callable(fn):
                return fn(
                    service_name,
                    module=module,
                    argv=argv,
                    cwd=cwd,
                    log_dir=log_dir,
                    url_hint=url_hint,
                )
    cleaned = [tok for tok in argv if tok not in {"--daemon", "--background", "--foreground"}]
    return False, cleaned


def build_parser() -> argparse.ArgumentParser:
    """构建 Web 服务命令行参数解析器。"""
    default_host = get_host()
    default_port = get_port("web")
    parser = argparse.ArgumentParser(description="PAS web UI and API")
    parser.add_argument(
        "--config",
        default=str(DEFAULT_CONFIG_FILE),
        help=f"配置文件路径（默认：{DEFAULT_CONFIG_FILE}）",
    )
    parser.add_argument("--host", default=None, help=f"监听地址（未指定时默认使用 config.py：{default_host}）")
    parser.add_argument("--port", type=int, default=None, help=f"监听端口（未指定时默认使用 config.py：{default_port}）")
    add_workspace_arguments(parser)
    add_tls_arguments(parser)
    parser.add_argument("--daemon", "--background", dest="daemon", action="store_true", help="强制转入后台脱离终端运行（关闭窗口不退出）")
    parser.add_argument("--foreground", dest="foreground", action="store_true", help="强制留在前台运行（便于控制台调试）")
    return parser


def main(argv: list[str] | None = None) -> int:
    raw_argv = list(sys.argv[1:] if argv is None else argv)
    parser = build_parser()
    args = parser.parse_args(raw_argv)
    workspace_options = extract_workspace_options(args)
    resolved_host = get_host(args.host)
    if args.port is None:
        resolved_port = get_port("web")
    elif not isinstance(args.port, bool) and int(args.port) == 0:
        resolved_port = 0
    else:
        resolved_port = get_port("web", override=args.port)
    tls_paths = resolve_cli_tls(args, project_root=PROJECT_ROOT)
    scheme = "https" if tls_paths else "http"
    url_hint = f"{scheme}://{resolved_host}:{resolved_port}/" if resolved_port else f"{scheme}://{resolved_host}/"
    daemonized, _ = _maybe_daemonize(
        "pas_web",
        module="pas.webapp",
        argv=raw_argv,
        cwd=PROJECT_ROOT,
        log_dir=PROJECT_ROOT / "log",
        url_hint=url_hint,
    )
    if daemonized:
        return 0
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    scheduler, repository = _build_scheduler(args.config, **workspace_options)
    server = serve(
        scheduler.config,
        repository,
        scheduler,
        PROJECT_ROOT / "web",
        resolved_host,
        resolved_port,
        start_daemon=True,
        ssl_cert=tls_paths[0] if tls_paths else None,
        ssl_key=tls_paths[1] if tls_paths else None,
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        return 0
    finally:
        server.app.close()
        server.server_close()
        repository.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
