# Demo Script — Damru (`flagsmith-doctor`, < 3 minutes)

1. **The Problem (15s):** Show a fresh Flagsmith checkout where setup steps are split across `CONTRIBUTING.md`, `api/Makefile`, `.pre-commit-config.yaml`, `.nvmrc`, and two Compose files.
2. **Failing Run (`not_ready`):** Run `flagsmith-doctor check` with a mismatched `uv` version or missing prerequisite. Show `.flagsmith-doctor/status.json` reporting `overall: "not_ready"` and the exact fix command.
3. **Fix & Rerun (`ready`):** Fix the prerequisite and re-run; show `flagsmith-doctor` selecting the `low` or `default` runtime profile for the machine's RAM and writing `status.json` atomically (`status.previous.json` preserved).
4. **Live Flagsmith Proof (F6 + Config Check):** Run `ts-verify` against `http://localhost:8000/api/v1` — show `doctor-tmp-*` created, evaluated via `/api/v1/identities/`, live `/api/v1/flags/` checked, and `doctor-tmp-*` deleted (`cleanup_confirmed: true`).
5. **Failure Handling & Secret Redaction:** Run `ts-verify` against a non-local URL or with a canary token (`FLAGSMITH_API_TOKEN=canary_secret_token_999`) — show the clear SP-02 error, zero leftover flags, and zero leaked secrets in stdout/stderr.
6. **CI Output:** Run `flagsmith-doctor report --json` and show `.flagsmith-doctor/last-run.log`.
