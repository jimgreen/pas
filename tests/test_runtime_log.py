"""PAS 按天运行日志文件、90 天清理与检索回归测试。"""
from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path
import tempfile
import unittest

from pas.runtime_log import configure_runtime_logger, get_runtime_logger, render_runtime_log_viewer_html


class PasRuntimeLogTests(unittest.TestCase):
    def test_daily_log_and_90d_retention(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            log_dir = Path(tmp) / "logs"
            rlog = configure_runtime_logger(log_dir)
            self.assertIs(get_runtime_logger(), rlog)
            self.assertEqual(rlog.get_retention_days(), 90)

            rlog.log("WARNING", "se", "se_not_converged", "状态估计未收敛")
            rlog.log("ERROR", "ew", "ew_run_failed", "EW 态势预警计算失败")

            old_day = (datetime.now() - timedelta(days=95)).strftime("%Y%m%d")
            old_file = log_dir / f"pas-runtime-{old_day}.log"
            old_file.write_text("2025-01-01 00:00:00.000 [ERROR] [se] [old] expired\n", encoding="utf-8")

            res = rlog.read_logs(log_type="ew", keyword="态势预警")
            self.assertEqual(res["matched_lines"], 1)
            self.assertEqual(res["items"][0]["level"], "ERROR")

            cleaned = rlog.cleanup_expired(force=True)
            self.assertEqual(cleaned["removed_files"], 1)
            self.assertFalse(old_file.exists())

            html_doc = render_runtime_log_viewer_html(module_title="PAS 运行日志", api_prefix="/api/runtime-logs")
            self.assertIn("/api/runtime-logs", html_doc)


if __name__ == "__main__":
    unittest.main()
