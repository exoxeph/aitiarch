# Implementation Plan: pipeline configuration persistence

- [x] 1. Write failing store tests first: missing file, corrupt file, wrong shape, locked keys, size cap, atomic write, reset.
- [x] 2. Implement `pipeline-config-store.ts` (load, activate, save, reset, export, import).
- [x] 3. Add `applyOverrides`, `liveView`, `withActivePrompt`, `setActivePipelineConfig` to `ui/shared/pipeline-config.ts`.
- [x] 4. Add the six routes to `ui/server/http.ts` with body validation before disk access.
- [x] 5. Change identity assertions in `pipeline-config.test.ts` to equality.
- [x] 6. Run typecheck and the touched tests with an empty temp config folder. Commit `363e2ee`. No push.

## Open items

- [ ] 7. List which override values are read by behaviour and which are only stored. Grep the callers of `withActivePrompt`, `liveView` and `activePipelineConfig()`, then write the table into `design.md`.
- [ ] 8. Make the browser page fetch the live view instead of using the built-in defaults.
- [ ] 9. Decide whether config should be per project. Needs an owner decision.
- [ ] 10. Decide whether load should keep a `.bad` copy of an unreadable file before a later save replaces it. Not in scope so far.
