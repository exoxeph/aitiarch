# Implementation Plan: accept the CLI's optional costUsd

- [x] 0. Read-only audit: find the code that produces "The reply failed validation", list every rule that can raise it with file and line, say which one a long general answer would break (prompt 34).
- [x] 1. Write a failing test on the non-session path with a fake provider whose result includes `costUsd`; run it and confirm it fails because of `validation` (not because of a setup error).
- [x] 2. Change the allowlist at `runtime.ts:240` additively: allow `costUsd`, require a finite number of 0 or more, keep rejecting every other unknown key.
- [x] 3. Check the session path (`runtime.ts:324`, fixed keys) and `thread-runtime.ts` (no allowlist): no change needed.
- [x] 4. Add the tests: accepted values, rejected values, unknown extra key (alone and with a valid `costUsd`). Assert the saved reply has no `costUsd`.
- [x] 5. Run typecheck and the touched test files only (77 of 77). No full suite.
- [x] 6. Normalise the new test file to CRLF, stage two explicit paths, commit `903b2eb`, do not push.

## Open items

- [ ] Confirm against one real, approved Claude call that a normal reply now arrives (needs the owner's explicit approval for a live call).
