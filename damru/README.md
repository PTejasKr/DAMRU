# Damru (`flagsmith-doctor`)

A standalone command that checks a new contributor's machine, sets up the Flagsmith backend and frontend for local development, and proves the setup works by creating, evaluating, and deleting a real feature flag in the local instance.

## 60-Second Quickstart

```bash
# 1. Build the Rust core binary (from damru/)
cargo build --release

# 2. Run prerequisite checks (F1 + F2) inside your Flagsmith checkout
flagsmith-doctor check

# 3. Preview the full setup plan without executing
flagsmith-doctor setup --dry-run

# 4. Run full local setup + Flagsmith end-to-end verification (or `make doctor`)
flagsmith-doctor setup

# 5. Verify a running stack (F6) using the TypeScript wrapper
cd ts-verify && npm install && npm run build && npm test
```

## Command Surface

- `flagsmith-doctor check` — run parallel prerequisite checks only (F1, F2)
- `flagsmith-doctor setup` — run full setup (F3 to F6)
- `flagsmith-doctor verify` — run F6 only against a running stack
- `flagsmith-doctor report [--json]` — print the last run's report
- `flagsmith-doctor --explain` — describe what each step would do
- `flagsmith-doctor --dry-run` — plan without executing
- `flagsmith-doctor --profile low|default` — override runtime profile selection

## Exit Codes

- `0` — all checks pass
- `1` — warnings only
- `2` — one or more failures
- `3` — usage error
