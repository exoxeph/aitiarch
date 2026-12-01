# Implementation Plan: ink-mapping save warning race

- [x] 1. Reproduce in a real browser run; record the request log (save, checkpoint for V0, eight 409s, warning).
- [x] 2. Trace the chain through `session.ts`, `EditorPane.tsx` and `App.tsx`.
- [x] 3. Write the headless reproduction with two passing controls and one `it.fails` case. Commit `1d60ad3`. No product code changed.

## Open items (the fix; not started)

- [ ] 4. Owner approves touching `ui/src/editor/session.ts` and `EditorPane.tsx`.
- [ ] 5. Grep every reader of `session.status` and list which depend on `saved`.
- [ ] 6. Keep `saving` while `inflight` in `userChanged()` and `settledStatus()`.
- [ ] 7. In `queueDoc()`, require no save in flight before a checkpoint for `base.version`.
- [ ] 8. Remove `.fails` from the third test and confirm all three pass.
- [ ] 9. Run `tsc`, the unit suite, and browser checks `ink-mapping` and `editor-gates`.
- [ ] 10. Decide whether the notice clears on a later successful checkpoint (Option B).
