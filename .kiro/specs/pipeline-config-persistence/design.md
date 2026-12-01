# Design: pipeline configuration persistence

## Overview

Defaults live in `ui/shared/pipeline-config.ts` (`DEFAULT_PIPELINE_CONFIG`). `PipelineConfigStore` (`ui/server/pipeline-config-store.ts`) reads and writes a sparse overrides file. `applyOverrides` validates and merges. `setActivePipelineConfig` publishes the result to the process, and `activePipelineConfig()` is what other code (for example `http.ts` for `transport.planHourlyCap` and `normalAnswerer`) reads.

## Components

| Piece | Where | Job |
|---|---|---|
| Store | `pipeline-config-store.ts` | `load`, `activate`, `save`, `reset`, `export`, `import` |
| Validator | `validateOverrides` (store) over `applyOverrides` (shared) | shape, value rules, role and label checks, control-character cleaning |
| Active config | `setActivePipelineConfig(null)` resets to defaults | process-wide |
| View | `pipelineView(state)` | what GET returns, including `locked` descriptive text |
| Routes | `http.ts` ~324 | six routes, 64 KB body cap, `PipelineConfigError` to JSON |

## Decisions

- **Atomic write.** Temp file named `pipeline-config.json.<uuid>.tmp`, opened with `wx` and mode 0600, written, fsynced, renamed. A `finally` unlinks the temp file, so a failed write or rename leaves the old file and no stray temp.
- **Validate before write.** `save` validates first, so nothing is written on failure. `import` reuses `save`.
- **Unreadable means defaults plus a warning, and load never repairs.** Load does not touch the file. Only an explicit save replaces it, and the warning tells the user so. Considered: refusing to save over an unreadable file. Rejected because it would leave the user unable to fix settings from the UI.
- **Sparse overrides.** Only changes are stored, so new defaults in a later version still reach users.
- **Roles and safety labels are fixed.** Safety labels describe what the code enforces. A settings file must never loosen one. `roles` is held back because provider switching is a later slice.
- **Strict file shape.** Keys must be exactly `overrides` and `version`, and version 1. A future version is treated as unreadable rather than guessed at.
- **Equality in tests.** `applyOverrides` returns a new object, so tests asserting `===` against the default now use deep equality.
- **Process-wide active config.** Fine for one local server. Per-project config has no requirement yet.

## Rejected alternatives

- Store settings inside `notebook.md`: breaks the byte-exact rule.
- Mutating the default object: makes reset and tests order dependent.
- Silently dropping forbidden keys: hides the error from the client.

## Error table

| Case | Result |
|---|---|
| file missing | defaults, no warning |
| file unreadable, oversized, bad JSON, bad shape, invalid values | defaults plus warning, file untouched |
| save with changed roles | 422 `provider_switch` |
| save with changed safety labels | 422 `locked` (or 403 from the shared validator) |
| over 64 KB | 413 `too_large` |
| config folder unavailable | 409 `unavailable` |
| write or rename fails | error thrown, old file kept, temp file removed |

## Testing

57 tests in `pipeline-config-store.test.ts` against empty temp folders. `ui/test/setup/isolated-config.ts` (added later in `ab82a54`) now isolates every unit test.
