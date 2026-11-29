# DAMRU — `flagsmith-doctor`

[![CI](https://github.com/PTejasKr/DAMRU/actions/workflows/ci.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/ci.yml)

**Primary Project:** [`damru/`](./damru) (`flagsmith-doctor`) — a standalone Rust + TypeScript contributor-onboarding doctor for Flagsmith that checks prerequisites in parallel, selects the smoothest Docker Compose profile, orchestrates Flagsmith's Makefiles, and proves the local stack works end to end by creating, evaluating, and deleting a temporary `doctor-tmp-*` flag.

## Repository Layout

- [`damru/`](./damru) — **Core Submission (`flagsmith-doctor`)**: Rust CLI, data-driven `checks/*.toml`, atomic `.flagsmith-doctor/status.json`, security protocols SP-01..SP-12, and `ts-verify` (F6 live Flagsmith verifier).
- [`plugin-1/`](./plugin-1) — **Documentation & Live Showcase Web App** (hosted on Fly.io): Interactive web documentation for `flagsmith-doctor` with live `/api/doctor/status`, `/api/doctor/verify`, and Flagsmith experimentation telemetry.
- [`plugin-3/`](./plugin-3) — **Companion Flagsmith Utilities**: Local Flagsmith `docker-compose.yml`, Python terminal dashboard (`flagsmith_cli_plugin.py`), and VS Code inline inspector (`vscode-flagsmith-inline/`).

## Quickstart

```bash
# Run all test suites (plugin-1, damru/ts-verify, plugin-3)
powershell -ExecutionPolicy Bypass -File .\test-all.ps1

# Run Damru F6 verification against local Flagsmith (http://localhost:8000)
cd damru/ts-verify && npm test
```
