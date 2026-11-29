## Summary
<!-- Describe what this PR changes and why. -->

## Security Review Checklist (Required if touching subprocesses, file writes, or `.env`)
- [ ] All subprocess calls use explicit argument arrays, never shell strings (SP-03)
- [ ] No secrets printed, logged, or stored in `status.json` / `last-run.log` (SP-01)
- [ ] Writes confined to `.flagsmith-doctor/` or gated by explicit confirmation (SP-04)
- [ ] Non-local URLs refused without `--allow-remote` (SP-02)
- [ ] Second reviewer assigned for security-sensitive changes
