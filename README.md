# DAMRU

Cross-platform Flagsmith developer tooling, live experimentation workbench, and OSS flag management suite.

## Repository Structure

- [`damru/`](./damru) — **`flagsmith-doctor` (Rust CLI + TypeScript F6 verifier)**: Checks prerequisites in parallel (`checks/*.toml`), selects the optimal Docker Compose profile (`low` vs `default`), orchestrates Flagsmith's Makefiles, and proves the local stack works end-to-end by creating, evaluating, and deleting a temporary `doctor-tmp-*` feature flag.
- [`track1-experiment-plugin/`](./track1-experiment-plugin) — **Live Experimentation & Web Frontend**: Zero-dependency Node.js HTTP + SSE server with deterministic Flagsmith bucketing, Bayesian win-probability analytics, embeddable `/embed` widget, and interactive web UI.
- [`track3-oss-flagsmith-plugin/`](./track3-oss-flagsmith-plugin) — **OSS Flagsmith Terminal Dashboard & VS Code Inline Inspector**: Python CLI dashboard (`flagsmith_cli_plugin.py`), self-hosted `docker-compose.yml`, and VS Code extension (`vscode-flagsmith-inline/`) for inspecting live feature flags inline.

## Quickstart

### 1. `damru` (`flagsmith-doctor`)
```bash
cd damru
cargo build --release
flagsmith-doctor check
flagsmith-doctor setup --dry-run
```

### 2. `track1-experiment-plugin` (Web Frontend & Experimentation Server)
```bash
cd track1-experiment-plugin
node server.js
# Open http://localhost:3001
```

### 3. `track3-oss-flagsmith-plugin` (OSS Terminal Dashboard)
```bash
cd track3-oss-flagsmith-plugin
python flagsmith_cli_plugin.py
```
