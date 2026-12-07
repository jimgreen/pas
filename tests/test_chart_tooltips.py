"""PAS 曲线图游标悬浮窗自适应宽度、防挤压复位、数值防截断与安全钳位回归测试。"""

from __future__ import annotations

import http.server
import html as html_mod
import json
import os
import re
import socketserver
import subprocess
import threading
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
ASSETS_DIR = REPO_ROOT / "web" / "assets"

BROWSER_CANDIDATES = (
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
)


class PasChartTooltipTests(unittest.TestCase):
    """验证 PAS 全部 7 处曲线游标及 CSS 契约。"""

    def test_css_adaptive_width_and_numeric_protection_rules(self) -> None:
        css = (ASSETS_DIR / "se-dashboard.css").read_text(encoding="utf-8")
        # .se-chart-tip 与 .pas-chart-tip 自适应宽度与防横向溢出
        self.assertRegex(
            css,
            r"\.se-chart-tip\s*\{[^}]*width:\s*max-content;[^}]*max-width:\s*calc\(100% - 16px\);[^}]*overflow-x:\s*hidden;",
        )
        self.assertRegex(
            css,
            r"\.pas-chart-tip\s*\{[^}]*width:\s*max-content;[^}]*max-width:\s*min\(calc\(100vw - 24px\),\s*680px\);[^}]*overflow-x:\s*hidden;",
        )
        # .tpl-chart-tip 上限宽度与单项防断行
        self.assertRegex(
            css,
            r"\.tpl-chart-tip\s*\{[^}]*max-width:\s*calc\(100% - 20px\);",
        )
        self.assertRegex(
            css,
            r"\.tpl-chart-tip\s+\.tpl-tip-seg\s*\{[^}]*white-space:\s*nowrap;",
        )
        # 分列样式：左名称截断省略、右数值永不截断
        self.assertIn(".se-chart-tip .tip-row", css)
        self.assertIn("text-overflow: ellipsis;", css)
        self.assertRegex(
            css,
            r"\.tip-val[^{]*\{[^}]*flex:\s*0 0 auto;[^}]*white-space:\s*nowrap;[^}]*font-variant-numeric:\s*tabular-nums;",
        )

    def test_js_no_hardcoded_dimensions_and_reset_before_measure(self) -> None:
        pas_kit = (ASSETS_DIR / "pas-kit.js").read_text(encoding="utf-8")
        self.assertNotIn("hostRect.width - 210", pas_kit)
        self.assertNotIn("hostRect.height - 86", pas_kit)
        self.assertIn("function positionFixedTip", pas_kit)
        self.assertIn("function positionLocalTip", pas_kit)
        self.assertGreaterEqual(pas_kit.count("tip.style.left = '0px'"), 2)

        se_dash = (ASSETS_DIR / "se-dashboard.js").read_text(encoding="utf-8")
        self.assertNotIn("tipLeft + 180", se_dash)
        self.assertNotIn("tipLeft - 195", se_dash)
        self.assertIn("tip.style.left = '0px'", se_dash)
        self.assertIn("tip-val", se_dash)

        se_home = (ASSETS_DIR / "se-home.js").read_text(encoding="utf-8")
        self.assertNotIn("hostRect.width - 216", se_home)
        self.assertNotIn("hostRect.height - 92", se_home)
        self.assertIn("tip.style.left = '0px'", se_home)
        self.assertIn("tip-val", se_home)

        lf_app = (ASSETS_DIR / "lf-app.js").read_text(encoding="utf-8")
        self.assertNotIn("left + 180", lf_app)
        self.assertNotIn("left - 195", lf_app)
        self.assertIn("tip.style.left = '0px'", lf_app)
        self.assertIn("tip-val", lf_app)

        ew_app = (ASSETS_DIR / "ew-app.js").read_text(encoding="utf-8")
        self.assertIn("tip.style.left = '0px'", ew_app)
        self.assertIn("tip-name", ew_app)
        self.assertIn("tip-val", ew_app)
        self.assertIn("Math.max(pad, Math.min(vw - tw - pad, tx))", ew_app)

        tpl_app = (ASSETS_DIR / "templates-app.js").read_text(encoding="utf-8")
        self.assertIn("tpl-tip-seg", tpl_app)

    def test_browser_js_syntax_and_dom_layout(self) -> None:
        browser = next((p for p in BROWSER_CANDIDATES if os.path.exists(p)), None)
        if not browser:
            self.skipTest("Chrome/Edge headless browser not available")

        files = [
            "pas-kit.js",
            "se-dashboard.js",
            "se-home.js",
            "lf-app.js",
            "ew-app.js",
            "templates-app.js",
        ]
        payload = {name: (ASSETS_DIR / name).read_text(encoding="utf-8") for name in files}
        css_text = (ASSETS_DIR / "se-dashboard.css").read_text(encoding="utf-8")

        html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>{css_text}</style>
<style>#host{{position:relative;width:240px;height:160px;}}</style>
</head><body>
<div id="host" class="se-chart-host"></div>
<pre id="out"></pre>
<script>
const SRC = {json.dumps(payload, ensure_ascii=False)};
const errs = [];
for (const [name, code] of Object.entries(SRC)) {{
  try {{ new Function(code); }} catch (e) {{ errs.push(name + ': ' + e.message); }}
}}
const host = document.getElementById('host');
const tip = document.createElement('div');
tip.className = 'se-chart-tip';
tip.innerHTML = '<div class="tip-hd">12:00</div><div class="tip-row"><span class="tip-name">超长测点名称测试_' + 'A'.repeat(60) + '</span><strong class="tip-val">9999.99 kW</strong></div>';
host.appendChild(tip);
tip.style.left = '0px';
tip.style.top = '0px';
if (tip.offsetWidth > host.clientWidth - 15) errs.push('tip overflow: ' + tip.offsetWidth);
const val = tip.querySelector('.tip-val');
if (val.scrollWidth > val.clientWidth + 1) errs.push('val truncated');
document.getElementById('out').textContent = JSON.stringify(errs);
</script></body></html>""".encode("utf-8")

        class Handler(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(html)))
                self.end_headers()
                self.wfile.write(html)

            def log_message(self, format, *args):
                pass

        server = socketserver.TCPServer(("127.0.0.1", 0), Handler)
        port = server.server_address[1]
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            proc = subprocess.run(
                [browser, "--headless=new", "--disable-gpu", "--no-sandbox", "--dump-dom", f"http://127.0.0.1:{port}/"],
                capture_output=True,
                text=True,
                encoding="utf-8",
                timeout=30,
                check=False,
            )
        finally:
            server.shutdown()
            server.server_close()

        m = re.search(r'<pre id="out">([\s\S]*?)</pre>', proc.stdout)
        self.assertIsNotNone(m, f"浏览器未产出结果：{proc.stderr[:400]}")
        errs = json.loads(html_mod.unescape(m.group(1)))
        self.assertEqual(errs, [], f"前端语法或布局断言失败：{errs}")


if __name__ == "__main__":
    unittest.main()
