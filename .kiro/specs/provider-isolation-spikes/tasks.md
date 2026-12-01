# Implementation Plan: provider isolation spikes

- [x] 1. Codex: read the CLI help, pick flags (`--ignore-user-config --ignore-rules -s read-only`, features disabled).
- [x] 2. Codex: check tool exposure with `codex debug prompt-input` (free).
- [x] 3. Codex: run the 6 approved live calls with a canary; record timings and tokens.
- [x] 4. Codex: report that read-only sandbox alone leaked the canary and that isolation with the full flag set is inconclusive.
- [x] 5. Kiro: look for `kiro-cli`; not installed; read the docs; make 0 calls.
- [x] 6. Report the verdict to the owner.

## Open items

- [ ] 7. Re-find or recreate the raw scratch results. They were not on disk when this spec was written. Keep a short metrics-only note, with no transcript content.
- [ ] 8. Owner decision: install `kiro-cli` and approve a small number of live calls.
- [ ] 9. Re-test Codex flags whenever the CLI version changes from `0.167.0`.
- [ ] 10. Evaluate an empty working folder or an OS-level sandbox for Council providers.
