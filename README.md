# DAMRU

[![damru Rust CI](https://github.com/PTejasKr/DAMRU/actions/workflows/damru-ci.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/damru-ci.yml)
[![Live Flagsmith E2E](https://github.com/PTejasKr/DAMRU/actions/workflows/live-flagsmith-e2e.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/live-flagsmith-e2e.yml)
[![Publish Standalone Packages](https://github.com/PTejasKr/DAMRU/actions/workflows/packages.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/packages.yml)
[![Fly.io Deployment](https://img.shields.io/badge/Fly.io-damru.fly.dev-brightgreen)](https://damru.fly.dev/)
[![License](https://img.shields.io/badge/License-BSD--3--Clause-blue.svg)](./LICENSE)

**Primary Submission:** [`damru/`](./damru) — a standalone Rust + TypeScript contributor-onboarding CLI and verifier (`flagsmith-doctor`) for Flagsmith that checks prerequisites in parallel, selects the smoothest Docker Compose profile, orchestrates Flagsmith's Makefiles, and proves the local stack works end to end by creating, evaluating, and deleting a temporary flag.

**Companion Suite Plugins:** [`plugin-1/`](./plugin-1) (live experimentation & verification workbench), [`plugin-3/`](./plugin-3) (Python Flagsmith terminal dashboard & self-hosted `docker-compose.yml`), and [`plugin-3/vscode-flagsmith-inline/`](./plugin-3/vscode-flagsmith-inline) (unit-tested VS Code inline flag inspector).

## Live Deployment & Backend Endpoints

| Service | URL / Endpoint | Status |
|---|---|---|
| **Web App & UI** | [https://damru.fly.dev/](https://damru.fly.dev/) | Fly.io (`sin`) · HTTPS enforced |
| **Health Check** | [https://damru.fly.dev/health](https://damru.fly.dev/health) | Returns runtime mode (`local-experiment-engine` / `flagsmith-api`) |
| **Embed Widget** | [https://damru.fly.dev/embed](https://damru.fly.dev/embed) | Live embedded experimentation widget |
| **Container Registry** | `ghcr.io/ptejaskr/damru-plugin-1:latest` | Published via GitHub Packages |

### Backend API Endpoints (`plugin-1`)

- `GET /health` — Service health, active flag name, and engine mode
- `GET /api/evaluate?userId=<id>` — Deterministic bucketing evaluation
- `POST /api/track` — Conversion event tracking
- `POST /api/simulate` — Multi-visit traffic simulation & Bayesian win probability
- `GET /api/results` — Current experiment variant metrics & lift
- `POST /api/doctor/verify` — End-to-end `doctor-tmp-*` verification smoke check
- `GET /api/stream` — Real-time Server-Sent Events (SSE) updates

## Packages & Repository Layout

| Directory | Package / Artifact | Description |
|---|---|---|
| [`damru/`](./damru) | `flagsmith-doctor` (`Cargo.toml`) | Rust CLI, data-driven `checks/*.toml`, atomic `status.json`, security protocols SP-01..SP-12 |
| [`damru/ts-verify/`](./damru/ts-verify) | `@ptejaskr/flagsmith-verify` | TypeScript F6 end-to-end Flagsmith verifier |
| [`plugin-1/`](./plugin-1) | `@ptejaskr/damru-plugin-1` | Production Node.js showcase & live experimentation server deployed at `damru.fly.dev` |
| [`plugin-3/`](./plugin-3) | `damru-plugin-3` | Python terminal dashboard CLI & local Flagsmith `docker-compose.yml` |
| [`plugin-3/vscode-flagsmith-inline/`](./plugin-3/vscode-flagsmith-inline) | `@ptejaskr/flagsmith-inline-inspector` | VS Code inline Flagsmith flag value inspector |
| [`docs/screenshots/`](./docs/screenshots) | Documentation assets | UI & workflow screenshots |
| [`.github/`](./.github) | Workflows & governance | CI/CD (`damru-ci.yml`, `damru-release.yml`, `packages.yml`), Dependabot, CODEOWNERS, PR/Issue templates |

- **Releases & Packages:** [GitHub Releases](https://github.com/PTejasKr/DAMRU/releases) · [GitHub Packages](https://github.com/PTejasKr?tab=packages)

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

## Quickstart

```bash
# Run all JS, TypeScript, Python, and VS Code extension test suites (Windows)
powershell.exe -ExecutionPolicy Bypass -File ./test-all.ps1

# Run plugin-1 functional and security tests
node --test plugin-1/test.js plugin-1/security_test.js

# Run Damru verification against local Flagsmith (http://localhost:8000)
cd damru/ts-verify && npm test

# Run full live E2E against a real self-hosted Flagsmith (Docker Compose)
docker compose -f plugin-3/docker-compose.yml up -d
node scripts/verify-live-flagsmith.mjs
```

## Governance & Security

- [Security Policy](./SECURITY.md)
- [Contributing Guide](./CONTRIBUTING.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [License (BSD-3-Clause)](./LICENSE)
