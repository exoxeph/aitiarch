---
inclusion: fileMatch
fileMatchPattern: ["ui/check/**", "ui/test/**"]
---

# Tests and browser checks

Learned while fixing the lock, isolation and flaky-check work (`ledger-stale-lock`, `test-isolation-and-flake-triage` specs).

## Isolation

- A browser check that starts the app (`createApp` or `createHost`) imports `./config-isolation.mjs` as its first import. `ui/test/config-isolation.test.ts` fails otherwise.
- Output goes outside the repo: set `BATCH2A_OUTPUT` (or `GROVE_OUTPUT`) to a temp folder.
- Fake providers and scripted event streams only. Extend `ui/test/fixtures/harness-cli.mjs` for a new CLI behaviour. No live call.

## Waits

- Wait for a named state: an element attribute, a saved result, a request that finished. Never a fixed sleep as the only guard.
- An action that needs focus or a selection verifies that it took effect, and retries through `until()`.
- When a page has pending saves, hold them with `page.route` before changing the same data from outside the page, then release them.
- Read a toggle's state from where the user sees it (the palette), not from internal state.

## Flake work

- Do not call a check flaky or fixed from one run. Run it 8 times in a row: `node .kiro/scripts/stress-check.cjs <name> --runs 8`.
- Find the cause first. Do not add retries or raise timeouts to hide a race.
- Record before and after counts. If you changed the code after the last measurement, say it was not re-measured.
- A failure that is the product's (CSS overflow, wrong behaviour) is reported, not patched in a test.

## Concurrency and locking code

- Test the failure paths: a holder that dies, a lock owned by another process, a lock file that cannot be removed (EPERM, EBUSY, EACCES), a slow filesystem.
- Check the tests with mutants: change one rule at a time (a comparison, a timeout, a ownership check) and confirm a test fails. Record killed and equivalent mutants.
- Loop the test file (20 runs) before calling it stable.

## Known-bug tests

- A reproduced bug that is not fixed yet goes in as `it.fails(...)` with a TODO and the proposed fix, plus passing control tests for the bytes and the normal order. Remove `.fails` when it is fixed.

## Safety checks that must stay true

- Markdown bytes are exact: BOM, CRLF, LF. Assert bytes, not strings after normalisation.
- Decorations never dispatch document changes.
- A test of an allowlist must include one case the fake provider could never produce but the real CLI does (the `costUsd` bug passed tests because the fakes never emitted it).
