import json

from pas.cli import main


def test_init_db_command_creates_database(tmp_path):
    config = tmp_path / "config.json"
    config.write_text(json.dumps({"kernel_root": str(tmp_path), "database": "runs.db", "tasks": {}}), encoding="utf-8")
    assert main(["init-db", "--config", str(config)]) == 0
    assert (tmp_path / "runs.db").exists()


def test_webapp_and_mcp_daemon_flags_and_stdio_guard(monkeypatch):
    """验证 pas.webapp 与 pas.mcp_server 后台脱离接入，且 stdio MCP 绝不转后台。"""
    from unittest.mock import MagicMock
    from pas import mcp_server, webapp

    # 1. pas.webapp 支持 --daemon / --foreground 并在 daemonized=True 时立即返回 0
    web_args = webapp.build_parser().parse_args(["--daemon", "--http"])
    assert web_args.daemon is True
    mock_web_daemon = MagicMock(return_value=(True, ["--http"]))
    mock_serve = MagicMock()
    monkeypatch.setattr(webapp, "_maybe_daemonize", mock_web_daemon)
    monkeypatch.setattr(webapp, "serve", mock_serve)
    assert webapp.main(["--daemon", "--http"]) == 0
    mock_web_daemon.assert_called_once()
    mock_serve.assert_not_called()

    # 2. pas.mcp_server 在 --transport stdio 模式下严禁调用 _maybe_daemonize
    fake_mcp = MagicMock()
    mock_mcp_daemon = MagicMock(return_value=(True, []))
    monkeypatch.setattr(mcp_server, "_maybe_daemonize", mock_mcp_daemon)
    monkeypatch.setattr(mcp_server, "create_pas_mcp_server", lambda **kw: fake_mcp)
    assert mcp_server.main(["--transport", "stdio", "--daemon"]) == 0
    mock_mcp_daemon.assert_not_called()
    fake_mcp.run.assert_called_once_with(transport="stdio")

    # 3. pas.mcp_server 在 streamable-http 模式下允许转后台
    assert mcp_server.main(["--transport", "streamable-http", "--daemon"]) == 0
    mock_mcp_daemon.assert_called_once()
