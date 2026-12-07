"""Web server command for the PAS multi-page interface."""

from __future__ import annotations

import argparse
import logging
from pathlib import Path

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
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    workspace_options = extract_workspace_options(args)
    resolved_host = get_host(args.host)
    if args.port is None:
        resolved_port = get_port("web")
    elif not isinstance(args.port, bool) and int(args.port) == 0:
        resolved_port = 0
    else:
        resolved_port = get_port("web", override=args.port)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    scheduler, repository = _build_scheduler(args.config, **workspace_options)
    tls_paths = resolve_cli_tls(args, project_root=Path(__file__).resolve().parent.parent)
    server = serve(
        scheduler.config,
        repository,
        scheduler,
        Path(__file__).resolve().parent.parent / "web",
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
