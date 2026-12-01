# Requirements Document: test isolation and flake triage

Status: implemented; the stress result for `invoked` is partly unmeasured; the narrow-width overflow item is closed as not reproduced (see the last section). Commits: `ab82a54`, `138aa68`, `88db98c` (prompt 40).

## Introduction

Tests and browser checks could read or write the owner's real settings folder, and several browser checks failed intermittently. The work had three parts: make every test use an empty temp config folder, replace timing guesses in two flaky checks with waits on real state, and update one unit test that was out of date with a stronger snapshot rule.

## Requirements

### Requirement 1: no test or check touches the real config folder

**User Story:** As the owner, I want a test run to be unable to change my pipeline settings or project list.

#### Acceptance Criteria
1. `ui/check/config-isolation.mjs` SHALL be imported first by each browser check that starts the app, and SHALL point `AITIARCH_CONFIG_DIR` at a fresh empty temp folder (41 checks import it).
2. `ui/test/setup/isolated-config.ts`, listed in `vite.config.ts` `setupFiles`, SHALL give every unit test file its own temp `AITIARCH_CONFIG_DIR`.
3. `ui/test/config-isolation.test.ts` SHALL fail if a check starts a server without importing the isolation module.
4. Under tests the real config folder SHALL be refused by the server (see the `pipelineConfigDir` option in `http.ts`).

### Requirement 2: the `invoked` check waits on state, not on time

#### Acceptance Criteria
1. The check SHALL wait for `section.thought-chat[data-floating="true"]` before selecting text.
2. `select()` SHALL verify that focus and the selection landed, and SHALL retry through `until()`.
3. The fixed 700 ms sleep after saving SHALL be replaced by a wait for the saved result.
4. The toolbar SHALL be awaited with `waitFor`.

### Requirement 3: the `typing-help` check does not race its own saves

#### Acceptance Criteria
1. The personal list SHALL be cleared outside the page, while the page's pending PUTs are held with `page.route` and issued through `page.request`.
2. The check SHALL assert the rejected value did not persist (`rejectedPersisted`).
3. Toggles SHALL be read from the palette through `shows(label)`.

### Requirement 4: stale unit test follows the rule

#### Acceptance Criteria
1. `harness-deny.test.ts` SHALL expect that names starting with `credentials` are always excluded from snapshots (rule from `0bbb8c5`) and that `secrets.*` source code still passes.

### Requirement 5: measurement

#### Acceptance Criteria
1. Flake claims SHALL come from repeated runs (8 runs per check in the stress script), not from one pass.
2. Anything not re-measured after a fix SHALL be reported as unmeasured.

## Results recorded

| Check | Before | After |
|---|---|---|
| `invoked` | 4 to 6 of 8 | 7 of 8; the last fix after that run was NOT re-measured |
| `typing-help` | 4 to 5 of 8 | 8 of 8 |
| `conversation-box`, `plan-stream`, `chatgpt-plan` | reported flaky earlier | not reproduced in stress runs |

Full run after the changes: unit 3065 passed, 1 failed (the credentials test, then fixed in `88db98c`), 1 skipped. Browser checks 48 of 52 passed.

## Closed: narrow-width overflow (not a fix)

`chat-overlay`, `chat-stop-guard`, `editor-context`, `grove`: Not reproduced at HEAD 387d4ab: all four checks passed once each. Earlier failures likely came from a stale build; the topbar overflow was fixed by 6c2bacc and c22ab05. Not stress-tested; reopen if it recurs.
