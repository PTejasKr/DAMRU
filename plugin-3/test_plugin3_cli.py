import json
import unittest
import urllib.error
import urllib.request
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
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req, timeout=5)
        self.assertEqual(ctx.exception.code, 401)
        ctx.exception.close()

    def test_security_headers_and_scheme_validation(self) -> None:
        with self.assertRaises(ValueError):
            FlagsmithOSSPlugin("file:///etc/passwd", "development")

        with urllib.request.urlopen(f"http://127.0.0.1:{self.port}/health", timeout=5) as resp:
            self.assertEqual(resp.headers.get("X-Content-Type-Options"), "nosniff")
            self.assertEqual(resp.headers.get("X-Frame-Options"), "DENY")
            self.assertEqual(resp.headers.get("Cache-Control"), "no-store")


if __name__ == "__main__":
    unittest.main()
