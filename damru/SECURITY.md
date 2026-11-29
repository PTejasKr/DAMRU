# Security Policy

## Security Protocols (SP-01 to SP-12)

`flagsmith-doctor` (Damru) enforces the following security controls:

- **SP-01 (Redaction Filter):** Secret values from `.env`, tokens, and bearer credentials are redacted from stdout, stderr, `.flagsmith-doctor/last-run.log`, and `.flagsmith-doctor/status.json`.
- **SP-02 (Local-Only URL Guard):** Refuses any Flagsmith base URL other than `localhost`, `127.0.0.1`, or `::1` unless `--allow-remote` is explicitly passed.
- **SP-03 (No Shell Strings):** All subprocess invocations use explicit argument arrays (`Command::new` + `.args(...)`), preventing shell injection.
- **SP-04 (Confined Writes):** Writes are confined to `.flagsmith-doctor/` unless the user explicitly confirms creating `.env` from `.env-local`.
- **SP-05 (Trusted Check Loading):** `checks/*.toml` files are loaded only from the tool's trusted checks directory or an explicit `--checks` path, with `version = 1` schema validation.
- **SP-06 (Guaranteed Flag Cleanup):** Temporary flags use the `doctor-tmp-` prefix and are deleted in a `finally`-style block, with `404` confirmation.
- **SP-07 / SP-08 (Release Integrity & SBOM):** Releases publish `SHA256SUMS`, keyless `cosign` signatures, and a CycloneDX SBOM.
- **SP-09 / SP-10 (CI Audits & Secret Scanning):** `cargo audit`, `cargo deny`, `npm audit`, and `gitleaks` run on every PR.
- **SP-11 (Private Disclosure):** Report vulnerabilities privately via GitHub Security Advisories, never in public issues.
- **SP-12 (Security Tests):** Automated tests verify redaction (SP-01), URL gating (SP-02), and cleanup (SP-06).

## Vulnerability Disclosure

- **Channel:** GitHub Security Advisories (private).
- **SLA:** Acknowledgement within **3 working days**; initial assessment within **10 working days**.
- **Release:** Fixes ship as patch releases; advisories are published after the fix is available.
