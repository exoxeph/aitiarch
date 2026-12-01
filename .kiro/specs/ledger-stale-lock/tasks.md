# Implementation Plan: stale-lock recovery for the ledger lock

All tasks done in commit `9ddbb89` unless noted.

- [x] 1. Design the rules before writing code (no break mutex; rename away, verify, restore; ownership checks).
- [x] 2. Write the tests first and show they fail: hooks in the `node:fs/promises` mock; 27 of 50 failed before the change.
  - [x] 2.1 `judgeLock` table tests (twelve unparseable forms, age boundaries, future start time).
  - [x] 2.2 Dead-pid, old-lock and live-lock behaviour tests.
  - [x] 2.3 Garbage-lock tests (seven forms and a directory).
  - [x] 2.4 Race tests for 2, 3 and 4 stores; swap-before-reread; swap-before-rename; takeover; recorded pid and time.
- [x] 3. Implement `processAlive`, `judgeLock`, `breakIfStale`, `owns`; return the lock text from `lock()`; add the two ownership checks.
- [x] 4. Fix a missing line break in the file left by the first edit, and put back an accidentally mutated `judgeLock` line (found by diffing against the intent).
- [x] 5. Fix the `diagrams` browser check: write `{pid, startedAt, id}` with its own pid, refresh `startedAt` every 5 s (unref'd), clear the timer before the check removes the lock. Run it three times: 3 of 3.
- [x] 6. Mutation checks: twelve mutants, eleven killed, one equivalent (killed when both reads are mutated). Confirm the source hash is back to the clean file after each run.
- [x] 7. Typecheck; full unit suite (2743 passed, 1 skipped, 202 files at the time); browser checks (all passed except `threads` and `invoked` once, then 3 of 3 each in isolation); 20-run loop under load: 0 failures.
- [x] 8. Normalise the three files to CRLF, stage three explicit paths, commit, do not push.

## Open items

- [ ] The `invoked` check failed once right after the full unit suite and passed 3 of 3 afterwards. The later flake work (see `test-isolation-and-flake-triage`) found separate causes in that check; this one was never tied to the lock.
- [ ] Decide whether a lock left empty by a crash (between create and write) should ever be broken. Today it never is, by design (Requirement 2.6).
