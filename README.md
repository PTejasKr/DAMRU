# DAMRU

[![CI](https://github.com/PTejasKr/DAMRU/actions/workflows/ci.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/ci.yml)

**Primary Project:** [`damru/`](./damru) — a standalone Rust + TypeScript contributor-onboarding CLI and verifier for Flagsmith that checks prerequisites in parallel, selects the smoothest Docker Compose profile, orchestrates Flagsmith's Makefiles, and proves the local stack works end to end by creating, evaluating, and deleting a temporary flag.

## Screenshots

### Homepage & Hero
![Damru Homepage](./docs/screenshots/hero-homepage.png)

### Scroll-Zoom Tunnel Showcase
![Damru Tunnel Showcase](./docs/screenshots/tunnel-showcase.png)

### Workflow Panels (Diagnose / Orchestrate / Verify)
![Damru Workflow Panels](./docs/screenshots/workflow-panels.png)

### Live Experimentation & Real-Time Extractions
![Damru Live Experimentation](./docs/screenshots/live-experimentation.png)

### DAMRU Suite
![Damru Suite](./docs/screenshots/damru-suite.png)

## Repository Layout

- [`damru/`](./damru) — **Core CLI & Verifier**: Rust CLI, data-driven `checks/*.toml`, atomic `status.json`, security protocols SP-01..SP-12, and `ts-verify` (live Flagsmith verifier).
- [`plugin-1/`](./plugin-1) — **Web Showcase & Live Experimentation App**: Interactive web UI with `/api/evaluate`, `/api/track`, `/api/simulate`, `/api/extract`, `/api/stream` (SSE), and `/embed` widget.
- [`track3-oss-flagsmith-plugin/`](./track3-oss-flagsmith-plugin) — **Companion Flagsmith Utilities**: Local Flagsmith `docker-compose.yml`, Python terminal dashboard (`flagsmith_cli_plugin.py`), and VS Code inline inspector (`vscode-flagsmith-inline/`).

## Quickstart

```bash
# Run plugin-1 functional and security tests
node --test plugin-1/test.js plugin-1/security_test.js

# Run Damru verification against local Flagsmith (http://localhost:8000)
cd damru/ts-verify && npm test
```
