# Requirements Document: diagrams in conversations and the single chat box

Status: implemented (commits below, all dated 2026-11-14). RECONSTRUCTED.

Provenance: this work was done in a part of the session that was compacted. This spec is written from the six commit messages and their file lists only. Behaviour not stated in those messages is marked `UNVERIFIED`. No source file was re-read for this spec. Test counts, check results and the exact failing cases from the original runs are not recorded here.

Commits: `d84bd07` (Read-tool diagram route), `7d2a384` (D3: every diagram listed, bad picture replaced), `9e9c1bc` (C1 follow-ups), `e3129a7` (C2: one chat box), `58e91db` (flaky lock, plan-stream and diagrams-check fixes), `9e13214` (diagrams follow the open note; chips survive a reload).

## Introduction

A conversation needs to be able to look at the diagrams of a note, without reading the repo and without leaking files. Before `d84bd07` diagrams went to the model as image blocks with chips and a cap of 2. The six commits replace that with a Read-tool route over a PNG-only folder, list every diagram with its availability, and merge the chat and Investigate views into one box.

## Requirements

### Requirement 1: diagrams reach a conversation through Read in a PNG-only folder (`d84bd07`)

#### Acceptance Criteria
1. The turn folder SHALL hold only validated copies named `d<n>.png`, refreshed each turn. IF anything else is in it THEN the turn SHALL stop.
2. The CLI SHALL be started with `--tools Read`, `Read(./**)`, `dontAsk` and a dollar cap.
3. A watcher (`diagram-watch.ts`) SHALL reuse Investigate's `pathInside` and SHALL allow only a Read of a copy. It SHALL stop the turn with a named cause on: any other tool, hooks, denials, a path outside the folder, 13 tool events, or the cap.
4. Reads SHALL show as trail rows, SHALL go to the ledger (id, hash, bytes, note), and SHALL be saved with the reply, so a visual claim survives a restart.
5. The CLI version SHALL be logged, and Settings SHALL flag a CLI version other than 2.1.205.
6. Chips, thumbnails, auto-attach, the cap of 2, image token estimates and the `GET` picture route SHALL be removed.

### Requirement 2: every diagram is listed, available or withheld with a reason (`7d2a384`)

#### Acceptance Criteria
1. `diagramsIn` SHALL find images with a title, brackets in the name, references and interactive pages. An unnamed diagram SHALL be called "Diagram n under <heading>".
2. A saved PNG over 500 KB or 1,600 px, or damaged, SHALL be reported with the reason, not as "not made yet", and the next valid picture SHALL replace it. (Before, a `wx` EEXIST meant it could never be replaced.)
3. The manifest and the card SHALL name each withheld diagram with its reason. Withheld diagrams SHALL still never be copied.
4. A Read of a withheld `d<n>.png` SHALL be answered with a row and the model's reply instead of killing the turn. Asking again SHALL stop the turn.

### Requirement 3: Investigate follow-ups (`9e9c1bc`)

#### Acceptance Criteria
1. The first line of an Investigate turn's manifest SHALL read `D1 'title' withheld: not available together with repo access.` (the chat manifest's form).
2. A cap stop clears the grant. Saving that turn SHALL read the history from the record itself, not through the grant check, so earlier turns are not lost.
3. Delete SHALL remove the stored Investigate turns of a chat conversation too, not only of old investigations. Tests cover transcripts (current, past, links).

### Requirement 4: one chat box (`e3129a7`)

#### Acceptance Criteria
1. There SHALL be no Chat/Investigate switch. The turn's shape SHALL follow `start.profile`: a chat stream with "Opened" rows, or the Investigate trail with Continue.
2. WHEN `@` attaches files or the repo THEN the flow SHALL be plan, then the card if `needsApproval` (editable cap, refused files, withheld diagrams, carried over), approve, turn. A refused chip SHALL block the send.
3. WHEN `@` attaches notes or diagrams THEN the review SHALL say `needsPlan`, and the card SHALL appear only then. `plan_required` and `grant_mismatch` SHALL reopen it.
4. There SHALL be one list (chat and investigations), named from the first question.
5. A wait line SHALL show from send to first text. The panel SHALL be wider with 72ch turns.

### Requirement 5: diagrams follow the open note (`9e13214`)

#### Acceptance Criteria
1. A turn's diagrams SHALL come from the open note the page sends. The server SHALL check it is a note of the project and that the editor line matches.
2. A diagrams approval SHALL be bound to that note and SHALL NOT cover another note.
3. The plan SHALL list available and withheld diagrams with reasons, as the review card does.
4. `GET /api/conversation/grant` SHALL return what the server would honour, for chips restored after a reload. It is display only. Removing a chip SHALL NOT touch the grant.
5. "Could not open" rows SHALL be saved with the reply.

### Requirement 6: test stability fixes (`58e91db`)

#### Acceptance Criteria
1. The ledger lock SHALL retry briefly on EPERM, EBUSY and EACCES on the lock, the read or the swap, and SHALL no longer leave an unremovable lock that stalls the next append for its whole wait.
2. The plan-stream test SHALL retry loopback fetch on connect, the server SHALL close each connection, and the error SHALL name the cause. The failure was not reproduced in 100+ runs.
3. The diagrams check SHALL count SVGs, measure after layout, and wait for the answer instead of a 15 s sleep.

## Not verified here

- Whether every acceptance item above still holds on the current branch (later commits changed `runtime.ts`, `ChatPanel.tsx` and `styles.css`).
- The CLI version check value (2.1.205) and the 13-event limit are from the commit message and were not re-read.
- The narrow-width overflow failures once listed in the test-isolation spec: Not reproduced at HEAD 387d4ab: all four checks passed once each. Earlier failures likely came from a stale build; the topbar overflow was fixed by 6c2bacc and c22ab05. Not stress-tested; reopen if it recurs. Closed there.
