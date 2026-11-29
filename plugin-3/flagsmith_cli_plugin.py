#!/usr/bin/env python3
"""
Damru — Flagsmith Terminal Dashboard & Toggle Plugin

Connects to a self-hosted Flagsmith instance (or built-in Flagsmith-compatible
local API server for instant offline verification) to inspect, toggle, and
export feature flags across environments.
"""

from __future__ import annotations

import argparse
import hmac
import http.server
import json
import os
import secrets
import sys
import threading
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

MAX_BODY_BYTES = 16 * 1024

DEFAULT_FLAGS = {
    "development": {
        "signup_form_variant": {"enabled": True, "value": "variant_3_field"},
        "dark_mode_v2": {"enabled": True, "value": "true"},
        "ai_checkout_assistant": {"enabled": False, "value": "disabled"},
    },
    "production": {
        "signup_form_variant": {"enabled": True, "value": "control_6_field"},
        "dark_mode_v2": {"enabled": False, "value": "false"},
        "ai_checkout_assistant": {"enabled": False, "value": "disabled"},
    },
}


class LocalFlagsmithStore:
    """In-memory Flagsmith-compatible state store for local/offline mode."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.envs: dict[str, dict[str, dict[str, Any]]] = json.loads(json.dumps(DEFAULT_FLAGS))

    def list_flags(self, env: str) -> list[dict[str, Any]]:
        with self._lock:
            flags = self.envs.get(env, {})
            return [
                {"feature": {"name": name}, "enabled": state["enabled"], "feature_state_value": state["value"]}
                for name, state in flags.items()
            ]

    def toggle_flag(self, env: str, flag_name: str) -> dict[str, Any] | None:
        with self._lock:
            env_flags = self.envs.get(env)
            if not env_flags or flag_name not in env_flags:
                return None
            env_flags[flag_name]["enabled"] = not env_flags[flag_name]["enabled"]
            return {"environment": env, "flag": flag_name, **env_flags[flag_name]}


def start_local_mock_server(port: int = 0, admin_token: str | None = None) -> tuple[http.server.ThreadingHTTPServer, int, str]:
    """Start a lightweight Flagsmith-compatible HTTP API server with admin token auth."""
    store = LocalFlagsmithStore()
    token = admin_token or os.environ.get("FLAGSMITH_ADMIN_TOKEN") or secrets.token_hex(16)

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:
            return

        def _send_json(self, code: int, payload: Any) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            if self.path == "/health":
                return self._send_json(200, {"status": "running", "service": "flagsmith-oss-local-api"})
            if self.path.startswith("/api/v1/flags/"):
                env = self.headers.get("X-Environment-Key", "development")
                return self._send_json(200, store.list_flags(env))
            if self.path.startswith("/api/v1/identities/"):
                env = self.headers.get("X-Environment-Key", "development")
                return self._send_json(200, {"flags": store.list_flags(env)})
            self._send_json(404, {"error": "Not found"})

        def do_POST(self) -> None:
            if not self.path.startswith("/api/v1/admin/toggle"):
                return self._send_json(404, {"error": "Not found"})

            provided = self.headers.get("X-Admin-Token", "")
            if not provided or not hmac.compare_digest(provided, token):
                return self._send_json(401, {"error": "Unauthorized: invalid or missing X-Admin-Token"})

            try:
                length = int(self.headers.get("Content-Length", 0))
            except ValueError:
                return self._send_json(400, {"error": "Invalid Content-Length"})

            if length > MAX_BODY_BYTES:
                return self._send_json(413, {"error": "Payload too large"})

            try:
                data = json.loads(self.rfile.read(length) or b"{}")
            except json.JSONDecodeError:
                return self._send_json(400, {"error": "Invalid JSON payload"})

            updated = store.toggle_flag(str(data.get("environment", "development")), str(data.get("flag", "")))
            if not updated:
                return self._send_json(404, {"error": "Flag or environment not found"})
            return self._send_json(200, updated)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, server.server_address[1], token


class FlagsmithOSSPlugin:
    """Client plugin for querying and toggling flags on Self-Hosted Flagsmith."""

    def __init__(self, base_url: str, env_key: str = "development", admin_token: str = "") -> None:
        cleaned = base_url.rstrip("/")
        if not (cleaned.startswith("http://") or cleaned.startswith("https://")):
            raise ValueError("base_url must use http:// or https://")
        if cleaned.endswith("/api/v1"):
            cleaned = cleaned[:-len("/api/v1")]
        self.base_url = cleaned
        self.env_key = env_key
        self.admin_token = admin_token or os.environ.get("FLAGSMITH_ADMIN_TOKEN", "")

    def _request(self, method: str, path: str, payload: dict[str, Any] | None = None) -> Any:
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        headers = {
            "Content-Type": "application/json",
            "X-Environment-Key": self.env_key,
        }
        if self.admin_token:
            headers["X-Admin-Token"] = self.admin_token
            headers["Authorization"] = f"Token {self.admin_token}"
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            method=method,
            headers=headers,
        )
        host = urllib.parse.urlparse(self.base_url).hostname
        # Bypass HTTP(S)_PROXY for loopback addresses so local Flagsmith calls work reliably.
        opener = (
            urllib.request.build_opener(urllib.request.ProxyHandler({}))
            if host in {"127.0.0.1", "localhost", "::1"}
            else urllib.request.build_opener()
        )
        with opener.open(req, timeout=5) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def health(self) -> dict[str, Any]:
        return self._request("GET", "/health")

    def list_flags(self) -> list[dict[str, Any]]:
        return self._request("GET", "/api/v1/flags/")

    def toggle_flag(self, flag_name: str) -> dict[str, Any]:
        try:
            return self._request("POST", "/api/v1/admin/toggle", {"environment": self.env_key, "flag": flag_name})
        except urllib.error.HTTPError as exc:
            if exc.code not in (404, 405):
                raise
            # Real Flagsmith Admin API fallback
            states = self._request("GET", f"/api/v1/environments/{self.env_key}/featurestates/")
            results = states.get("results", states) if isinstance(states, dict) else states
            flags = self.list_flags()
            target_fid = next((f["feature"]["id"] for f in flags if f.get("feature", {}).get("name") == flag_name), None)
            target_state = next((s for s in results if s.get("feature") == target_fid or s.get("feature_name") == flag_name), None)
            if not target_state:
                raise RuntimeError(f"Flag '{flag_name}' not found in environment '{self.env_key}'") from exc
            updated = self._request(
                "PATCH",
                f"/api/v1/environments/{self.env_key}/featurestates/{target_state['id']}/",
                {"enabled": not bool(target_state.get("enabled", False))},
            )
            return {"environment": self.env_key, "flag": flag_name, "enabled": updated.get("enabled"), "value": updated.get("feature_state_value")}

    def render_dashboard(self) -> str:
        flags = self.list_flags()
        lines = [
            f"=== Damru Flagsmith Dashboard (env: {self.env_key} | {self.base_url}) ===",
            f"{'FLAG NAME':<28} {'STATUS':<10} {'VALUE'}",
            "-" * 60,
        ]
        for f in flags:
            name = f["feature"]["name"]
            status = "ON" if f["enabled"] else "OFF"
            val = f.get("feature_state_value", "")
            lines.append(f"{name:<28} {status:<10} {val}")
        return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Damru: Flagsmith Terminal Dashboard Plugin")
    parser.add_argument("--url", default=os.environ.get("FLAGSMITH_API_URL", ""), help="Self-hosted Flagsmith URL")
    parser.add_argument("--env", default=os.environ.get("FLAGSMITH_ENV_KEY", "development"), help="Environment key/name")
    parser.add_argument("--admin-token", default=os.environ.get("FLAGSMITH_ADMIN_TOKEN", ""), help="Admin token for toggle mutations")
    parser.add_argument("--toggle", default="", help="Flag name to toggle before displaying dashboard")
    parser.add_argument("--json", action="store_true", help="Output JSON instead of table")
    parser.add_argument("--serve", action="store_true", help="Run persistent local Flagsmith-compatible API server")
    parser.add_argument("--port", type=int, default=8000, help="Port for --serve mode (default: 8000)")
    parser.add_argument("--mock", action="store_true", help="Use the built-in mock Flagsmith API (offline demo only)")
    args = parser.parse_args(argv)

    if args.serve:
        server, port, _ = start_local_mock_server(args.port, args.admin_token or None)
        print(f"Damru Flagsmith Local API running at http://127.0.0.1:{port}", flush=True)
        try:
            while True:
                threading.Event().wait(60)
        except KeyboardInterrupt:
            server.shutdown()
        return 0

    mock_server = None
    url = args.url
    admin_token = args.admin_token
    if not url and not args.mock:
        print("error: no Flagsmith URL. Set --url or FLAGSMITH_API_URL, or pass --mock for the offline demo.", file=sys.stderr)
        return 2
    if not url:
        mock_server, port, generated_token = start_local_mock_server(0, admin_token or None)
        url = f"http://127.0.0.1:{port}"
        admin_token = generated_token

    try:
        plugin = FlagsmithOSSPlugin(url, args.env, admin_token)
        if args.toggle:
            plugin.toggle_flag(args.toggle)
        if args.json:
            print(json.dumps(plugin.list_flags(), indent=2))
        else:
            print(plugin.render_dashboard())
        return 0
    finally:
        if mock_server:
            mock_server.shutdown()
            mock_server.server_close()


if __name__ == "__main__":
    sys.exit(main())
