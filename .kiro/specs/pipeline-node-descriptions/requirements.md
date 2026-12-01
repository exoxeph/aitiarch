# Requirements Document: hover-card descriptions that match the code

Status: implemented and verified. Commit `bf8663a` "fix(studio): correct hover-card descriptions to match the code". Files: `ui/shared/pipeline-nodes.ts` (62 lines changed), `ui/test/pipeline-nodes.test.ts` (+47), `ui/test/studio-layout.test.ts` (1 line).

Provenance: the commit and the tests it added were read while writing this spec. The detailed audit table from the read-only audit (prompt 38, "17 problems with evidence") was in compacted context. Its per-problem code evidence is NOT reproduced here and is marked `UNVERIFIED`. What is verified is what the commit changed and what the new tests assert.

## Introduction

The pipeline studio shows a hover card per node with `does`, `receives`, `sendsOn` and `lockedReason`. An audit compared these texts with the code and found places where the card claimed something the code does not do. The owner then asked for the corrections (prompt 39). The change is wording and data only. No behaviour changed.

## Requirements

### Requirement 1: each card says only what the code does

**User Story:** As the owner reading the studio, I want a node's card to be true, so that I can rely on it when judging what leaves my machine.

#### Acceptance Criteria
1. The `redaction` card SHALL say redaction is best effort, that repo files are covered by exclusion lists and not by masking, and that redaction runs again just before text leaves and at send. It SHALL NOT start with "Removes secrets".
2. The `permission_gate` card SHALL say the check happens when you send, after the busy check.
3. The `request-queue` card SHALL say one request per chat at a time, at most two chats at once, refused as busy with nothing waiting in line, 20 reviews, 50 one-off chats, and the order busy check, approval check.
4. The `session-intake` card SHALL mention other projects, that only Claude is covered, and that it is in memory only. It SHALL NOT claim "outside this project is refused".
5. The `chat-history` card SHALL say Claude keeps its own session, that a fresh session starts when the answerer changes, and that earlier questions and answers are carried.
6. The help text of the `chat.sources` field SHALL NOT mention "selection".
7. The `ledger` card SHALL say it records whether a turn finished and which notes were read, and never records what was asked or answered. Its `lockedReason` SHALL say there is no setting and that it takes new events.
8. The `council` card SHALL state one to three providers, that results cannot be verified, that discarded results are discarded, and that history is Council history, not the ledger.
9. The `council-codex` card SHALL state three blocked code attempts, that this is not a no-read guarantee, the tested CLI version `0.167.0`, and that it keeps the answer and revokes the approval. `council-kiro` SHALL state that any tool attempt is a violation, that the tool list must be empty, and the same keep-and-revoke rule. `council-claude` SHALL state the check happens after the turn and is the only hard stop.
10. The `diagram-route` card SHALL state 12 files, the folder boundary, that hooks or denials apply, the changed-folder case, the withheld diagram, and what is passed to Claude.
11. The `fence_flags` card SHALL mention the diagram fence and its `source` SHALL be `server/providers/claude-arguments.ts`, not `tool-less.ts` (that file is the Codex and Kiro adapter).
12. The `run-control` card SHALL state when timers start, provider failure, per-provider deadlines and that Investigate uses its own timer.
13. The `exclusion_lists` card SHALL say names that look like secrets or keys are excluded and that the contents of copied files are not scanned.
14. `provider_contracts`, `hard_prompt_rules` and `chat-store` SHALL be reworded as listed in the test (what the contract does not confine; that prompt rules are asked of the model and not enforced; privately kept chat files under `/chat/` with `.gitignore`).

### Requirement 2: the tripwire is not wired to the ledger

#### Acceptance Criteria
1. The `tripwire` node SHALL have no edges. No edge from `tripwire` to `ledger` SHALL exist, and neither its text nor the ledger's `receives` SHALL mention the other.
2. The `investigate` node SHALL still list `tripwire` and `ledger` among its edges, because the Investigate turn records its own ledger event.
3. The studio layout test SHALL expect 5 routes into the ledger (chat-store, investigate and the three Council providers), down from 6.

### Requirement 3: the claims stay true

#### Acceptance Criteria
1. A test SHALL fail if any of the phrases above is removed from its card, or if the tripwire is wired to the ledger.
2. Edges not listed in Requirement 2 SHALL stay as they were, because the studio's main edge list depends on them.
3. The test file SHALL point `AITIARCH_CONFIG_DIR` at a temp folder and restore it afterwards.

## Open items

- The audit's code evidence per problem is not in this spec (`UNVERIFIED` here). The tests are the durable record.
- The wording tests check phrases, not meaning. A card can still drift if the code changes and the phrase stays.
