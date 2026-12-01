# Implementation Plan: a "Why?" line for normal-chat errors

- [x] 1. Read the error path: `CHAT_MESSAGES`, `ChatError`, the emit in `runtime.ts`, `errorText` in `chat-model.ts`, the error render in `ChatPanel.tsx`, and which checks read `.chat-error p`.
- [x] 2. Shared table: write `ui/shared/chat-why.ts` (rules, nodes, `cleanDetail`, `safeName`, `whyText`, `makeWhy`).
- [x] 3. Server helpers: write `ui/server/chat/why.ts` (`resultFault`, `usageFault`, `productDetail`, `whyOfError` with a safe fallback).
- [x] 4. Wire it: third argument on `ChatError`; pass the fault at the two `validation` throw sites without touching the conditions; compute `why` once in the catch block and add `ruleId`, `nodeId`, `detail` to the emit; add the three optional fields to `ChatEvent`.
- [x] 5. Page: copy the fields in `applyEvent`; render a collapsed `<details>` after Dismiss; CSS to wrap the row. No new `<p>` inside `.chat-error`.
- [x] 6. Tests: 17 new tests (each validation rule, provider and budget causes, secrets never shown, cap and sanitising, many unknown fields, page fallback). First run: 17 of 17.
- [x] 7. Extend the `chat-ui` check (collapsed, opens, text, message unchanged). Run `chat-ui`, `diagram-chat`, `chat-send`, `chat-stop-guard`: all exit 0.
- [x] 8. Typecheck clean; nine related unit files (137 tests) pass.
- [x] 9. Normalise the new files to CRLF, stage nine explicit paths, commit `4535c7d`, do not push.

## Open items

- [ ] Give pre-stream errors (`busy`, `stale_review`, pre-send budget) a `ruleId` through the HTTP response so the page can show their detail.
- [ ] Map a provider timeout to `provider_failed.timeout` (and the `run-control` node) by reading the failure code, not only `reason.kind`.
