# Requirements Document: a "Why?" line for normal-chat errors

Status: implemented and verified. Commit `4535c7d` (2026-11-16). New: `ui/shared/chat-why.ts`, `ui/server/chat/why.ts`, `ui/test/chat-why.test.ts`. Changed: `ui/server/chat/runtime.ts`, `ui/shared/chat.ts`, `ui/src/chat/chat-model.ts`, `ui/src/chat/ChatPanel.tsx`, `ui/src/styles.css`, `ui/check/chat-ui.mjs`.

## Introduction

A blocked or failed reply showed one generic sentence ("The reply failed validation"), and finding the cause took a code dive. This slice adds reporting only: each error event carries a stable rule id, the pipeline node that owns the rule, and an optional short detail. The page shows them in a collapsed "Why?".
It must not change what is accepted or rejected, the gate, the fence, the ledger or any enforcement.

## Requirements

### Requirement 1: every normal-chat error names its rule and node

**User Story:** As someone whose reply was blocked, I want to see which rule blocked it, so that I do not need the code to understand the failure.

#### Acceptance Criteria
1. WHEN the chat runtime emits an error event THEN the system SHALL include `ruleId` and `nodeId`, plus `detail` where there is one.
2. The rules SHALL cover every check that can produce the `validation` code: the usage check, the claims shape, the unknown result keys, an invalid `costUsd`, and each product-validation rule (`result_id`, `result_provider`, `answer_type`, `answer_empty`, `answer_length`, `claims_array`, `claims_count`, `model`, `claim_source`, `claim_quote_type`, `claim_quote_empty`, `claim_quote_length`, `claim_quote_exact`, `response_schema`, `product_processing`, `ink_persist`).
3. The rules SHALL also cover `provider_failed` (one id per failure kind, plus the fence), `budget_reached` (gate, preflight, cap), and a default id for every other error code.
4. Node ids SHALL be the locked-rule ids of `pipeline-config.ts` where one exists (`permission_gate`, `redaction`, `protocol_limits`, `provider_contracts`) and short new ids elsewhere (`reply-integrity`, `token-budget`, `provider-run`, `request-intake`, `request-queue`, `run-control`, `chat-store`, `session-intake`, `internal`). `answer_length`, `claims_count` and `claim_quote_length` SHALL map to `protocol_limits`.

### Requirement 2: the detail is content-free

**User Story:** As the owner, I want the explanation to carry limits, counts and field names only, so that the error line can never leak a reply, a note, a path or a secret.

#### Acceptance Criteria
1. A detail SHALL be at most 200 characters, with control characters replaced by spaces, runs of white space collapsed and the ends trimmed.
2. WHEN a detail quotes a field name THEN the name SHALL match `^[A-Za-z][\w.-]{0,39}$`, otherwise it SHALL be shown as "(unusual name)". At most five names SHALL be listed, then "and N more".
3. The text of a reply, a claim, a note, a path or a CLI message SHALL never be copied into a detail. For `provider_failed` the detail SHALL hold only the provider's fixed error code, an exit code and a plain `--flag-name`; the reason's own free text SHALL be left out.
4. A synthetic secret placed in a reply SHALL never appear in `ruleId`, `nodeId`, `detail` or the text the page shows (tested for five failing rules).

### Requirement 3: the page shows it, collapsed

#### Acceptance Criteria
1. Under the existing error message the page SHALL show a collapsed "Why?" that reads `Blocked by: <label> (<detail>)`. The existing message and the Dismiss button SHALL stay as they were.
2. Everything shown SHALL be escaped (rendered as React text).
3. WHEN an error event has no `ruleId` (errors raised before streaming, which travel through `http.ts`) THEN the page SHALL fall back to the label of the error code.
4. The "Why?" markup SHALL NOT add a `<p>` inside `.chat-error`, because `check/diagram-chat.mjs` reads `.chat-error p` as the one message.

### Requirement 4: reporting must never change behaviour

#### Acceptance Criteria
1. No check SHALL accept or reject differently; the existing tests SHALL pass unchanged.
2. IF building the explanation throws THEN the system SHALL fall back to the code's default rule and still emit the original error.
3. The ledger SHALL gain no field.
