# Contributing to Damru (`flagsmith-doctor`)

Thank you for contributing to Damru.

## Workflow
1. Fork and create a feature branch from `main`.
2. Use Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `ci:`, `security:`).
3. Run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test --all`.
4. For `ts-verify/`, run `npm ci`, `npx tsc --noEmit`, and `npm test`.
5. Any PR touching subprocess execution, file writes, or `.env` handling requires a second reviewer.
