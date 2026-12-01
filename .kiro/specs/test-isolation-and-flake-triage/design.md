# Design: test isolation and flake triage

## Isolation

- **Browser checks.** `config-isolation.mjs` is a side-effect import placed first, so it runs before any module that reads the config folder. A one-line import was chosen over editing each check's setup because it is hard to forget and easy to test.
- **Unit tests.** A vitest `setupFiles` entry creates a temp folder per test file and sets `AITIARCH_CONFIG_DIR`. Per file, not per process, so parallel files cannot share state.
- **Guard test.** `config-isolation.test.ts` reads the checks and fails if one starts a server without the import. Without this, the next new check would silently use the real folder.

## Flake causes found

| Check | Cause | Fix |
|---|---|---|
| `invoked` | text was selected before the floating thought panel had settled and taken focus; a 700 ms sleep stood in for the save | wait for `data-floating="true"`, verify focus and selection in `select()`, wait for the saved result, wait for the toolbar |
| `typing-help` | the check cleared the personal list from inside the page while earlier saves were still pending, so a late PUT could restore it | hold page PUTs with `page.route`, clear through `page.request` outside the page, then release; read toggle state from the palette |

Rule applied: a wait must name the state it waits for. A sleep is only acceptable as an upper bound.

## Stress method

A scratch script ran each suspect check 8 times and counted passes. It lives in `%TEMP%\fence-scratch\` (outside the repo). Eight runs show a flake rate roughly, not precisely, so results are written as counts. After the last `invoked` edit no new 8-run was done, so 7 of 8 describes the state before that edit.

## The four narrow-width overflow failures (closed)

They were reported, not patched, because they looked like product CSS and not test hygiene. Later, at HEAD 387d4ab, `chat-overlay`, `chat-stop-guard`, `editor-context` and `grove` passed once each. Not reproduced at HEAD 387d4ab: all four checks passed once each. Earlier failures likely came from a stale build; the topbar overflow was fixed by 6c2bacc and c22ab05. Not stress-tested; reopen if it recurs.

## Alternatives rejected

- Retrying flaky checks automatically: hides real races.
- Raising timeouts: makes failures slower, not rarer.
- Mocking the config module in unit tests: leaves browser checks exposed and tests less like production.

## Risks

- Checks that start a server without importing the module would use the real folder. The guard test covers imports of the module, not every way to start a server.
