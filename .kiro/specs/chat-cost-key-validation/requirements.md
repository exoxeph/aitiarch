# Requirements Document: accept the CLI's optional costUsd in a normal chat reply

Status: implemented and verified. Commit `903b2eb` (2026-11-16). Files: `ui/server/chat/runtime.ts` (one line), `ui/test/chat-cost-key.test.ts` (new).

## Introduction

Normal-chat replies were failing with "The reply failed validation. No partial reply was accepted." The cause was found by a read-only audit first (the message is `CHAT_MESSAGES.validation`, `ui/shared/chat.ts:106`).
The runtime checks the keys of a provider result against an allowlist (`runtime.ts`, introduced 2026-11-13). Commit `a208c90` (2026-11-15) later made the Claude provider adapter add an optional `costUsd` to its result whenever the CLI's result envelope has `total_cost_usd`
(`providers/index.ts` lines 187 and 209). The allowlist did not know that key, so every real reply that carried it was rejected. Tests passed because the fake providers never emitted it.

## Requirements

### Requirement 1: a result with a valid costUsd is accepted

**User Story:** As someone chatting normally, I want a reply to be accepted when the CLI reports its cost, so that a field the app itself added does not turn every answer into an error.

#### Acceptance Criteria
1. WHEN a normal-chat provider result contains `costUsd` as a finite number greater than or equal to 0 THEN the system SHALL accept the result (0, 0.0123 and 1.5 were tested).
2. WHEN the reply is accepted THEN the saved message SHALL NOT contain a `costUsd` key (the non-session path stores nothing about cost; only the conversation path does, as before).

### Requirement 2: an invalid costUsd is still rejected

**User Story:** As the owner, I want the check to stay strict, so that the fix is additive and a malformed value cannot get through.

#### Acceptance Criteria
1. IF `costUsd` is negative, `NaN`, `Infinity`, a string, `null` or an object THEN the system SHALL reject the reply with the `validation` code and save nothing.
2. IF the result carries any other key outside `id, provider, model, answer, claims, usage, rawReply, costUsd` THEN the system SHALL reject it, also when `costUsd` is valid next to it.
3. The id, provider, model, usage and claims checks and the 100,000-character answer cap SHALL be unchanged.

### Requirement 3: no other path is widened

#### Acceptance Criteria
1. The conversation (session) path builds its result with fixed keys and records cost through its own field, so it SHALL NOT need the allowlist change; this was checked, not assumed.
2. `ui/server/thread-runtime.ts` has no key allowlist; it SHALL be left alone.
3. The ledger SHALL gain no new field.
