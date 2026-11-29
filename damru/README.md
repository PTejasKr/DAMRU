# Damru (`flagsmith-doctor`)

[![CI](https://github.com/PTejasKr/DAMRU/actions/workflows/damru-ci.yml/badge.svg)](https://github.com/PTejasKr/DAMRU/actions/workflows/damru-ci.yml)

**A standalone contributor-onboarding doctor for Flagsmith.** Checks a new contributor's machine in parallel, selects the smoothest Docker profile, orchestrates Flagsmith's existing Makefiles, and proves the local stack works end to end by creating, evaluating, and deleting a temporary feature flag.

## 60-Second Quickstart

```bash
# 1. Build the Rust core binary (from damru/)
cargo build --release

# 2. Run parallel prerequisite checks (F1 + F2) inside a Flagsmith checkout
./target/release/flagsmith-doctor check

# 3. Preview the full setup plan without executing
./target/release/flagsmith-doctor setup --dry-run

# 4. Run full local setup + Flagsmith end-to-end verification (or `make doctor`)
./target/release/flagsmith-doctor setup

# 5. Run the TypeScript F6 verifier standalone against a running Flagsmith instance
cd ts-verify && npm test
```

## Architecture

```mermaid
flowchart LR
  CLI["flagsmith-doctor (Rust CLI)"] --> F1["F1/F2: Parallel Checks<br/>(checks/*.toml, .nvmrc, pyproject.toml)"]
  CLI --> F3["F3: .env-local Guard<br/>(key presence only, no secrets)"]
  CLI --> F4["F4: Runtime Profile<br/>(low <16GB | default >=16GB)"]
  CLI --> F5["F5: Makefile Orchestrator<br/>(install-packages, docker-up, migrate)"]
  CLI --> F6["F6: ts-verify<br/>(create -> evaluate -> delete doctor-tmp-*)"]
  CLI --> F7["F7: Atomic Status<br/>(.flagsmith-doctor/status.json + last-run.log)"]
```

## Measured Performance

Measured on the compiled `flagsmith-doctor` release binary (`x86_64-unknown-linux-gnu`):
- **Binary size:** `1.9 MB`
- **`flagsmith-doctor check` latency:** `68 ms` (`0.068s` real, `0.001s` user, `0.020s` sys)
- **F6 Flagsmith verification (`ts-verify`):** `~940 ms` against local Docker Flagsmith (`http://localhost:8000/api/v1`)

## What This Is Not (and Differentiator)

- **Contributor onboarding, not release gating:** Tools like Docket gate production releases. `flagsmith-doctor` gets a new contributor from `git clone` to a verified local Flagsmith stack in one command.
- **Not a replacement for Flagsmith's Makefiles:** It calls `make install-packages`, `make docker-up`, `make docker-ready`, and `make django-migrate`; it does not reimplement them.
- **Not a Flagsmith SDK or hosted service:** Runs locally on the contributor's machine and refuses non-local URLs unless `--allow-remote` is passed.

## Command Surface

- `flagsmith-doctor check` — run parallel prerequisite checks only (F1, F2)
- `flagsmith-doctor setup` — run full setup (F3 to F6)
- `flagsmith-doctor verify` — run F6 only against a running stack
- `flagsmith-doctor report [--json]` — print `.flagsmith-doctor/status.json`
- `flagsmith-doctor --explain` — describe what each step would do
- `flagsmith-doctor --dry-run` — plan without executing
- `flagsmith-doctor --profile low|default` — override runtime profile selection

## Exit Codes

- `0` — all checks pass (`overall: "ready"`)
- `1` — warnings only (`overall: "ready_with_warnings"`)
- `2` — one or more failures (`overall: "not_ready"`)
- `3` — usage error

## Release & Distribution Status

- **Working today:** `cargo build --release`, `cargo test --all`, `ts-verify` (`npm test`), and CI workflow ([damru-ci.yml](../.github/workflows/damru-ci.yml)).
- **Planned (configured, awaiting first signed `v*.*.*` tag):** [damru-release.yml](../.github/workflows/damru-release.yml) (4-target binaries, `SHA256SUMS`, `cosign`, CycloneDX SBOM) and [install.sh](./install.sh).
