"""Simulates the real Flagsmith management API: POST /api/v1/admin/toggle is rejected
with 405, so the plugin must toggle through featurestates PATCH instead."""

import http.server
import json
import threading
import unittest

from flagsmith_cli_plugin import FlagsmithOSSPlugin

ENV_KEY = "ser.test-env-key"
ADMIN_TOKEN = "real_admin_token"


def make_real_like_server():
    state = {"enabled": False}

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            return

        def _send(self, code, payload):
            body = json.dumps(payload).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _authed(self):
            return self.headers.get("Authorization") == f"Token {ADMIN_TOKEN}"

        def do_POST(self):
            if self.path.startswith("/api/v1/admin/toggle"):
                return self._send(405, {"detail": 'Method "POST" not allowed.'})
            self._send(404, {})

        def do_GET(self):
            if self.path.startswith("/api/v1/flags/"):
                if self.headers.get("X-Environment-Key") != ENV_KEY:
                    return self._send(403, {"detail": "bad env key"})
                return self._send(200, [{"feature": {"id": 1, "name": "new_checkout"},
                                         "enabled": state["enabled"], "feature_state_value": ""}])
            if self.path == f"/api/v1/environments/{ENV_KEY}/featurestates/":
                if not self._authed():
                    return self._send(401, {"detail": "auth required"})
                return self._send(200, {"count": 1, "next": None, "previous": None,
                                        "results": [{"id": 11, "feature": 1, "enabled": state["enabled"]}]})
            self._send(404, {})

        def do_PATCH(self):
            if self.path != f"/api/v1/environments/{ENV_KEY}/featurestates/11/":
                return self._send(404, {})
            if not self._authed():
                return self._send(401, {"detail": "auth required"})
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            state["enabled"] = bool(body.get("enabled"))
            self._send(200, {"id": 11, "feature": 1, "enabled": state["enabled"]})

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class TestRealApiFallback(unittest.TestCase):
    def setUp(self):
        self.server = make_real_like_server()
        url = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.plugin = FlagsmithOSSPlugin(url, ENV_KEY, ADMIN_TOKEN)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()

    def test_toggle_falls_back_on_405_and_flips_state(self):
        result = self.plugin.toggle_flag("new_checkout")
        self.assertTrue(result["enabled"])
        self.assertEqual(result["flag"], "new_checkout")
        # toggling again flips it back
        self.assertFalse(self.plugin.toggle_flag("new_checkout")["enabled"])

    def test_unknown_flag_raises_clear_error(self):
        with self.assertRaises(RuntimeError):
            self.plugin.toggle_flag("does_not_exist")


if __name__ == "__main__":
    unittest.main()
