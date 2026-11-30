# Contributing to DAMRU

Thank you for contributing to DAMRU.

## Repository Modules

| Module | Stack | Test Command |
|---|---|---|
| `damru/` | Rust (`flagsmith-doctor`) | `cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test --all` |
| `damru/ts-verify/` | TypeScript (`@ptejaskr/flagsmith-verify`) | `npm ci && npm run build && npm test` |
| `plugin-1/` | Node.js (`@ptejaskr/damru-plugin-1`) | `node --test test.js security_test.js` |
| `plugin-3/` | Python (`damru-plugin-3`) | `python -m unittest discover -p "test_*.py"` |
| `plugin-3/vscode-flagsmith-inline/` | Node.js (`@ptejaskr/flagsmith-inline-inspector`) | `node --test test.js` |

## Workflow

1. Fork the repository and create a feature branch from `main`.
2. Use Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `security:`, `style:`).
3. Run the full verification suite (`./test-all.ps1` on Windows or the per-module test commands above).
4. Any PR touching subprocess execution, file writes, HTTP security headers, or `.env` handling requires a second reviewer and must satisfy the checklist in [`.github/PULL_REQUEST_TEMPLATE.md`](./.github/PULL_REQUEST_TEMPLATE.md).
