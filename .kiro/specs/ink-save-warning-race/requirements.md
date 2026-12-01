# Requirements Document: no false "Ink mapping could not be saved" after insert and rapid Undo

Status: cause found and reproduced as a test. The fix is NOT implemented. Commit `1d60ad3` added `ui/test/session-inflight-status.test.ts` only (105 lines, no product code).

## Introduction

Symptom: insert an AI takeaway, then press Undo several times quickly. The text is restored on screen and on disk, but the page keeps showing "Ink mapping could not be saved. Its sidecar is preserved; reload may use strict search." until the user dismisses it. No data is lost. The warning is wrong and sticky.

## Cause (verified in code and by a browser request log)

1. `src/editor/session.ts` `userChanged()` sets status to `settledStatus()`. That is `saved` whenever the document equals `session.base.text`, and `base` changes only when a save returns. Undo during an in-flight save therefore reports `saved` although a save of different text is still running. The disk already holds the inserted text (version V1) and `base` is the old text (V0).
2. `src/editor/EditorPane.tsx` `queueDoc()` (about line 260) trusts the status: when it is `saved` and `base.text` equals the text, it sends a checkpoint for `session.base.version` (V0).
3. That job takes the single `checkpointing` chain. The save's own checkpoint for V1 queues behind it. The stale job gets 409. Its retry guard (`latest.document.noteVersion !== noteVersion`) does not fire because the ink file still names V0. It retries 8 times (about 0.5 s) and throws.
4. The throw reaches `onInkError`, which `App.tsx` passes to `setNotice`. A notice clears only on Dismiss or on opening or closing a tab. A later successful checkpoint does not clear it.

The request log from the browser run showed: the save of the inserted text, a checkpoint for V0 sent before that save returned, eight 409 answers, then the warning.

## Requirements (for the fix)

### Requirement 1: status is honest while a save runs

**User Story:** As someone editing, I want the app not to claim "saved" while a save is still running.

#### Acceptance Criteria
1. WHILE a save is in flight, WHEN the document changes THEN `NoteSession.status` SHALL NOT be `saved`. It SHALL stay `saving`, or `dirty` if the text differs from what is being saved.
2. WHEN the in-flight save returns and the document still differs from `base` THEN the session SHALL save again, as it does today.

### Requirement 2: no checkpoint for a stale version

#### Acceptance Criteria
1. `queueDoc()` SHALL NOT send a checkpoint for `session.base.version` while a save is in flight.
2. The save's own checkpoint for the new version SHALL still be sent when the save returns.

### Requirement 3: the warning does not outlive the problem

#### Acceptance Criteria
1. WHEN a later checkpoint succeeds THEN a notice that came from an earlier ink-save failure SHOULD clear. (Optional; a real failure notice must not clear because of unrelated success. Decide with the owner.)

### Requirement 4: bytes never change

#### Acceptance Criteria
1. The fix SHALL NOT change what is written to disk, line endings, BOM or order of saves. After the fix, Undo during a save still ends with the original text on disk, in the editor and in `base`, with two saves in order `[INSERTED, ORIGINAL]`.
2. Decorations SHALL stay display only; nothing here dispatches a document change.

## What the test file does today

| Test | State |
|---|---|
| control: Undo after the save returned leaves status `dirty`, no checkpoint for the old version | passes |
| the bytes are restored: both saves land, disk, editor and `base` end as the original | passes |
| Undo during an in-flight save must not report `saved` or allow a stale checkpoint | `it.fails`, so it passes while the bug exists and will fail when the bug is fixed, which is the signal to remove `.fails` |

Not covered by any test: the `queueDoc()` retry chain, the 409 loop, and the sticky notice. They were seen in a real browser run only.
