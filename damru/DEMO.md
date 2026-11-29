# Demo Script — Damru (`flagsmith-doctor`)

1. **Deliberate mismatch:** Start in a fresh Flagsmith checkout with a mismatched `uv` version.
2. **Diagnose:** Run `make doctor` (`flagsmith-doctor setup`) and show the terminal report pinpointing the `uv` version mismatch against `.pre-commit-config.yaml`, with the exact fix command.
3. **Fix & Runtime Selection:** Install the matching `uv` version and re-run `make doctor`; highlight the automatic runtime profile selection (`low` vs `default`) based on detected RAM and container runtime.
4. **End-to-End Flagsmith Proof:** Show F6 creating a temporary `doctor-tmp-*` feature flag in the local Flagsmith instance, evaluating it via `/api/v1/identities/`, verifying the value, and deleting it cleanly.
5. **CI & Auditability:** Run `flagsmith-doctor report --json` and inspect `.flagsmith-doctor/last-run.log` (confirming zero secret values are logged).
