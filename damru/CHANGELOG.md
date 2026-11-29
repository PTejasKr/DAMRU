# Changelog

All notable changes to Damru (`flagsmith-doctor`) are documented here.

## [0.1.0] - 2026-11-29
### Added
- Parallel environment and prerequisite checks (`uv`, `.pre-commit-config.yaml`, Node 24 `.nvmrc`, npm 11.10+, Docker Compose v2).
- Data-driven `checks/*.toml` schema (`version = 1`).
- Runtime profile selection (`low` vs `default`) and idempotent Makefile orchestration.
- Atomic `.flagsmith-doctor/status.json` schema v1 and `status.previous.json` rotation.
- Security protocols SP-01 through SP-12, including secret redaction and local-only URL enforcement.
- TypeScript F6 end-to-end Flagsmith verification wrapper (`@damru/flagsmith-verify`).
