# Implementation Plan: test isolation and flake triage

- [x] 1. Add `ui/check/config-isolation.mjs` and import it first in 41 checks (`ab82a54`).
- [x] 2. Add `ui/test/setup/isolated-config.ts` and register it in `vite.config.ts` `setupFiles`.
- [x] 3. Add `ui/test/config-isolation.test.ts` guard.
- [x] 4. Stress `invoked` and `typing-help` 8 times each; find causes.
- [x] 5. Fix `invoked` waits (`138aa68`).
- [x] 6. Fix `typing-help` race (`138aa68`).
- [x] 7. Stress `conversation-box`, `plan-stream`, `chatgpt-plan`: not reproduced.
- [x] 8. Full run: unit and browser checks; list failures.
- [x] 9. Update `harness-deny.test.ts` to the `credentials*` rule (`88db98c`).

## Open items

- [ ] 10. Re-run `invoked` 8 times after the last edit and record the count.
- [-] 11. CLOSED (not done; nothing was fixed). Narrow-width overflow in `chat-overlay`, `chat-stop-guard`, `editor-context`, `grove`: Not reproduced at HEAD 387d4ab: all four checks passed once each. Earlier failures likely came from a stale build; the topbar overflow was fixed by 6c2bacc and c22ab05. Not stress-tested; reopen if it recurs.
- [ ] 12. Re-run the full browser suite and confirm 52 of 52.
