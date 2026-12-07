"""PAS 统一工作区文件导出 API 与全页注入单元测试。"""
from __future__ import annotations

import base64
from contextlib import closing
import http.client
import json
from pathlib import Path
import tempfile
import threading
from types import SimpleNamespace
import unittest

from pas.db import Repository
from pas.web import serve


def request(server, path, *, method="GET", body=None):
    with closing(http.client.HTTPConnection(*server.server_address, timeout=10)) as conn:
        payload = json.dumps(body) if body is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        conn.request(method, path, payload, headers)
        resp = conn.getresponse()
        raw = resp.read()
        ctype = resp.getheader("Content-Type", "")
        if ctype.startswith("application/json"):
            return resp.status, json.loads(raw.decode("utf-8"))
        return resp.status, raw.decode("utf-8", errors="replace")


class PasWebExportTests(unittest.TestCase):
    def test_dirs_mkdir_save_overwrite_html_inject_and_security(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            db_path = root / "pas_test.db"
            repo = Repository(db_path)
            cfg = SimpleNamespace(
                workspace_directory=str(root),
                workspace_root=str(root),
                root=str(root),
                kernel_root=str(root),
                db_path=str(db_path),
            )
            static_root = Path(__file__).resolve().parents[1] / "web"
            server = serve(cfg, repo, None, static_root, host="127.0.0.1", port=0, start_daemon=False)
            worker = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
            worker.start()
            try:
                # 1. 静态资源及 HTML 自动注入
                for asset in ("/assets/file-export.js", "/assets/file-export.css"):
                    st, text = request(server, asset)
                    self.assertEqual(st, 200, asset)
                    self.assertTrue(len(text) > 100)

                st, html = request(server, "/manual.html")
                self.assertEqual(st, 200)
                self.assertIn("/assets/file-export.js", html)
                self.assertIn("/assets/file-export.css", html)

                # 2. 列出根目录 & 新建目录
                st, listing = request(server, "/api/export/dirs")
                self.assertEqual(st, 200, listing)
                self.assertEqual(listing["dir"], "")

                st, mk = request(server, "/api/export/mkdir", method="POST", body={"dir": "", "name": "exports"})
                self.assertEqual(st, 201, mk)
                self.assertEqual(mk["dir"], "exports")

                # 3. 保存文本 & 409 覆盖保护
                st, saved = request(
                    server,
                    "/api/export/save",
                    method="POST",
                    body={"dir": "exports/pas", "filename": "se.csv", "content": "a,b\n1,2\n"},
                )
                self.assertEqual(st, 200, saved)
                target = root / "exports" / "pas" / "se.csv"
                self.assertEqual(target.read_text(encoding="utf-8"), "a,b\n1,2\n")

                st, conflict = request(
                    server,
                    "/api/export/save",
                    method="POST",
                    body={"dir": "exports/pas", "filename": "se.csv", "content": "v2"},
                )
                self.assertEqual(st, 409, conflict)
                self.assertEqual(conflict["error"]["code"], "file_exists")

                st, overwritten = request(
                    server,
                    "/api/export/save",
                    method="POST",
                    body={"dir": "exports/pas", "filename": "se.csv", "content": "v2", "overwrite": True},
                )
                self.assertEqual(st, 200, overwritten)
                self.assertEqual(target.read_text(encoding="utf-8"), "v2")

                # 4. 二进制保存
                raw_pdf = b"%PDF-1.4\n\x00\x01pas"
                st, bin_saved = request(
                    server,
                    "/api/export/save",
                    method="POST",
                    body={
                        "dir": "exports",
                        "filename": "manual.pdf",
                        "content": base64.b64encode(raw_pdf).decode("ascii"),
                        "encoding": "base64",
                    },
                )
                self.assertEqual(st, 200, bin_saved)
                self.assertEqual((root / "exports" / "manual.pdf").read_bytes(), raw_pdf)

                # 5. 安全校验
                for bad_body in (
                    {"dir": "../outside", "filename": "a.csv", "content": "x"},
                    {"dir": "C:/temp", "filename": "a.csv", "content": "x"},
                    {"dir": ".git", "filename": "a.csv", "content": "x"},
                    {"dir": "exports", "filename": "pas.db", "content": "x"},
                ):
                    st, err = request(server, "/api/export/save", method="POST", body=bad_body)
                    self.assertEqual(st, 400, msg=f"应拦截非法请求 {bad_body}，实际 {st} {err}")
            finally:
                server.shutdown()
                worker.join(timeout=5)
                server.server_close()


if __name__ == "__main__":
    unittest.main()
