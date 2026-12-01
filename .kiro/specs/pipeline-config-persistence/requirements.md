# Requirements Document: persist the pipeline configuration

Status: implemented and verified. Commit `363e2ee`. Files: `ui/server/pipeline-config-store.ts` (new), routes in `ui/server/http.ts` (line ~324), helpers in `ui/shared/pipeline-config.ts` (`applyOverrides`, `liveView`, `withActivePrompt`, `setActivePipelineConfig`), `ui/test/pipeline-config-store.test.ts` (57 tests), `ui/test/pipeline-config.test.ts` (identity checks changed to equality).

Checked against the code while writing this spec: the store file and the route block in `http.ts`.

## Introduction

The pipeline studio showed a configuration (roles, prompts, safety labels) that existed only in memory, so a change was lost on restart. This slice stores sparse user overrides on disk, merges them over the defaults, and exposes them over HTTP. It changes values only. Choosing a different provider for a role is not available (slice "3a-i").

## Requirements

### Requirement 1: overrides survive a restart

**User Story:** As the owner, I want my pipeline edits to still be there after I restart the server.

#### Acceptance Criteria
1. WHEN overrides are saved THEN the system SHALL write `{"version":1,"overrides":{...}}` to `pipeline-config.json` in the config folder, by writing a temp file in the same folder (mode 0600, fsync) and renaming it over the old file.
2. WHEN the server starts or settings change THEN `activate()` SHALL load the file and make the result the active config via `setActivePipelineConfig`.
3. IF the file is missing THEN the system SHALL use the defaults with no warning.
4. IF the file is not a regular file, is over 64 KB, is not valid JSON, has the wrong top-level keys or version, or fails validation THEN the system SHALL use the defaults and return the warning "The saved pipeline settings could not be read, so the defaults are in use. Saving new settings replaces them." Load SHALL NOT throw and SHALL NOT modify the file.
5. A later successful save SHALL replace the unreadable file. This is stated in the warning text and is intended.

### Requirement 2: what can and cannot be overridden

#### Acceptance Criteria
1. IF an override changes `roles` from the defaults THEN the system SHALL reject it with status 422, code `provider_switch`, naming the path `roles`.
2. IF an override changes `safetyLabels` THEN the system SHALL reject it with status 422, code `locked`, naming `safetyLabels`. (The shared validator can also return a `locked` fault with status 403.)
3. Control characters (U+0000 to U+001F and U+007F to U+009F) SHALL be removed from strings under `prompts` before saving. The original value is validated first, so cleaning cannot make an invalid value valid.
4. Errors SHALL name the setting and never echo its value.
5. A saved file larger than 64 KB (`PIPELINE_CONFIG_MAX_BYTES`) SHALL be rejected with 413 `too_large`. Request bodies SHALL be capped at the same size.

### Requirement 3: HTTP surface

All routes sit behind the same origin, session-cookie and JSON header rules as the rest of the server. If the config folder cannot be resolved the route answers 409 `unavailable`.

#### Acceptance Criteria
1. `GET /api/pipeline-config` SHALL return `{effective, defaults, locked, overrides, warning?}`.
2. `PUT /api/pipeline-config` SHALL accept exactly `{"overrides":{...}}` and reject any other body shape with 422.
3. `GET /api/pipeline-config/export` SHALL return the overrides as a downloadable JSON document with format `aitiarch-pipeline-config` and version 1.
4. `PUT /api/pipeline-config/import` SHALL accept only that document shape and run the same validator as a save, before anything is written.
5. `POST /api/pipeline-config/reset` SHALL delete the overrides file (missing file is not an error) and set the active config back to the defaults.
6. `GET /api/pipeline-config/preview?surface=chat|skill-diagram|investigate|council` SHALL return a preview for the effective config. Any other surface SHALL be rejected with 422 `invalid_surface`. A preview that cannot be built SHALL answer 409 `preview_unavailable`.

### Requirement 4: tests never touch the real config

#### Acceptance Criteria
1. Tests SHALL pass `pipelineConfigDir` or use an empty temp `AITIARCH_CONFIG_DIR`. Under tests the real config folder SHALL be refused.
2. The real `pipeline-config.json` and `projects.json` SHALL NOT be read or written. The store never reads the project list.

## Known limits (stated so nobody assumes more than was built)

- Which override values change behaviour and which are only stored: UNVERIFIED here. See task 7.
- The browser page still uses the built-in defaults. It does not fetch the live view.
- The active config is process-wide. It is not per project or per request.
