# DAMRU

[![CI](https://github.com/PTejasKr/DAMRU/actions/workflows/damru-ci.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/damru-ci.yml)
[![Fly.io Deployment](https://img.shields.io/badge/Fly.io-damru.fly.dev-brightgreen)](https://damru.fly.dev/)

**Primary Project:** [`damru/`](./damru) — a standalone Rust + TypeScript contributor-onboarding CLI and verifier for Flagsmith that checks prerequisites in parallel, selects the smoothest Docker Compose profile, orchestrates Flagsmith's Makefiles, and proves the local stack works end to end by creating, evaluating, and deleting a temporary flag.

## Deployment Status

- **Live App:** [https://damru.fly.dev/](https://damru.fly.dev/) (Fly.io · `sin`)
- **Health Endpoint:** [https://damru.fly.dev/health](https://damru.fly.dev/health)
- **Live Embed Widget:** [https://damru.fly.dev/embed](https://damru.fly.dev/embed)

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

## Packages & Repository Layout

- [`damru/`](./damru) — **Core CLI & Verifier (`flagsmith-doctor` & `@ptejaskr/flagsmith-verify`)**: Rust CLI ([`Cargo.toml`](./damru/Cargo.toml)), data-driven `checks/*.toml`, atomic `status.json`, security protocols SP-01..SP-12, and `ts-verify` ([`package.json`](./damru/ts-verify/package.json)).
- [`plugin-1/`](./plugin-1) — **Web Showcase & Live Experimentation App (`@ptejaskr/damru-plugin-1`)**: Interactive web UI ([`package.json`](./plugin-1/package.json)) deployed at [https://damru.fly.dev/](https://damru.fly.dev/) with `/api/evaluate`, `/api/track`, `/api/simulate`, `/api/extract`, `/api/stream` (SSE), `/embed`, and container image `ghcr.io/ptejaskr/damru-plugin-1:latest`.
- [`plugin-3/`](./plugin-3) — **Companion Flagsmith Utilities (`damru-plugin-3` & `@ptejaskr/flagsmith-inline-inspector`)**: Standalone Python package ([`pyproject.toml`](./plugin-3/pyproject.toml)), local Flagsmith `docker-compose.yml`, and VS Code inline inspector ([`package.json`](./plugin-3/vscode-flagsmith-inline/package.json)).
- **Releases & Packages:** [GitHub Releases](https://github.com/PTejasKr/DAMRU/releases) · [GitHub Packages](https://github.com/PTejasKr?tab=packages) · [Packages Workflow](./.github/workflows/packages.yml)

## Quickstart

```bash
# Run plugin-1 functional and security tests
node --test plugin-1/test.js plugin-1/security_test.js

# Run Damru verification against local Flagsmith (http://localhost:8000)
cd damru/ts-verify && npm test
```
