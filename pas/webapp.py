"""Web server command for the PAS multi-page interface."""

from __future__ import annotations

import argparse
import logging
from pathlib import Path

from .cli import _build_scheduler
from .config import (
    DEFAULT_CONFIG_FILE,
    DEFAULT_HOST,
    DEFAULT_PORT,
    add_workspace_arguments,
    extract_workspace_options,
)
from .web import serve


def build_parser() -> argparse.ArgumentParser:
    """构建 Web 服务命令行参数解析器。"""
    parser = argparse.ArgumentParser(description="PAS web UI and API")
    parser.add_argument(
        "--config",
        default=str(DEFAULT_CONFIG_FILE),
        help=f"配置文件路径（默认：{DEFAULT_CONFIG_FILE}）",
    )
    parser.add_argument("--host", default=DEFAULT_HOST, help=f"监听地址（默认：{DEFAULT_HOST}）")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help=f"监听端口（默认：{DEFAULT_PORT}）")
    add_workspace_arguments(parser)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    workspace_options = extract_workspace_options(args)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    scheduler, repository = _build_scheduler(args.config, **workspace_options)
    server = serve(scheduler.config, repository, scheduler, Path(__file__).resolve().parent.parent / "web", args.host, args.port, start_daemon=True)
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
