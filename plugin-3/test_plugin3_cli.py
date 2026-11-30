import json
import unittest
import urllib.error
import urllib.request
from typing import Any
from flagsmith_cli_plugin import FlagsmithOSSPlugin, start_local_mock_server


class TestFlagsmithOSSPlugin(unittest.TestCase):
    def setUp(self) -> None:
        self.server, self.port, self.token = start_local_mock_server(0, "test_admin_token_123")
        self.plugin = FlagsmithOSSPlugin(f"http://127.0.0.1:{self.port}", "development", self.token)

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()

    def test_health_and_list_flags(self) -> None:
        health = self.plugin.health()
        self.assertEqual(health["status"], "running")

        flags = self.plugin.list_flags()
        names = {f["feature"]["name"]: f["enabled"] for f in flags}
        self.assertIn("signup_form_variant", names)
        self.assertTrue(names["signup_form_variant"])
        self.assertFalse(names["ai_checkout_assistant"])

    def test_toggle_flag_and_dashboard_render(self) -> None:
        toggled = self.plugin.toggle_flag("ai_checkout_assistant")
        self.assertTrue(toggled["enabled"])

        dashboard = self.plugin.render_dashboard()
        self.assertIn("ai_checkout_assistant", dashboard)
        self.assertIn("ON", dashboard)

    def test_security_unauthorized_toggle_blocked(self) -> None:
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}/api/v1/admin/toggle",
            data=json.dumps({"environment": "development", "flag": "ai_checkout_assistant"}).encode("utf-8"),
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            opener.open(req, timeout=5)
        self.assertEqual(ctx.exception.code, 401)
        ctx.exception.close()

    def test_security_headers_and_scheme_validation(self) -> None:
        with self.assertRaises(ValueError):
            FlagsmithOSSPlugin("file:///etc/passwd", "development")

        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(f"http://127.0.0.1:{self.port}/health", timeout=5) as resp:
            self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(resp.headers.get("X-Frame-Options"), "DENY")
            self.assertEqual(resp.headers.get("Cache-Control"), "no-store")

    def test_toggle_fallback_on_405(self) -> None:
        import http.server
        import threading

        class FallbackHandler(http.server.BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: Any) -> None:
                return

            def do_GET(self) -> None:
                if self.path == "/api/v1/flags/":
                    body = json.dumps([{"feature": {"id": 1, "name": "dark_mode_v2"}, "enabled": True}]).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(body)
                elif "/featurestates/" in self.path:
                    body = json.dumps([{"id": 42, "feature": 1, "enabled": True}]).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(body)

            def do_POST(self) -> None:
                if "/api/v1/admin/toggle" in self.path:
                    self.send_response(405)
                    self.end_headers()

            def do_PATCH(self) -> None:
                if "/featurestates/42/" in self.path:
                    body = json.dumps({"id": 42, "enabled": False, "feature_state_value": "false"}).encode()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.end_headers()
                    self.wfile.write(body)

        fallback_server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FallbackHandler)
        fb_port = fallback_server.server_address[1]
        t = threading.Thread(target=fallback_server.serve_forever, daemon=True)
        t.start()

        try:
            fb_plugin = FlagsmithOSSPlugin(f"http://127.0.0.1:{fb_port}", "test_env", "test_token")
            res = fb_plugin.toggle_flag("dark_mode_v2")
            self.assertFalse(res["enabled"])
            self.assertEqual(res["flag"], "dark_mode_v2")
        finally:
            fallback_server.shutdown()
            fallback_server.server_close()

    def test_cli_flags_and_mock_mode(self) -> None:
        from flagsmith_cli_plugin import main
        import os

        old_url = os.environ.get("FLAGSMITH_API_URL")
        try:
            os.environ.pop("FLAGSMITH_API_URL", None)
            self.assertEqual(main([]), 2)
            self.assertEqual(main(["--mock", "--json"]), 0)
        finally:
            if old_url is not None:
                os.environ["FLAGSMITH_API_URL"] = old_url


if __name__ == "__main__":
    unittest.main()
