# Design Document: a "Why?" line for normal-chat errors

## Overview

```
throw site (runtime.ts)                        emit (runtime.ts catch block)                 page
 usage check      -> ChatError('validation', , usageFault(usage))    whyOfError(code, e, {cause, budget})   applyEvent -> turn.error{ruleId,nodeId,detail}
 key allowlist    -> ChatError('validation', , resultFault(result))      -> {ruleId,nodeId,detail?}           ChatPanel -> <details class="chat-why"> Why? </details>
 ProductValidationError / ProviderError / budget ChatError              emit({type:'error', code, ruleId, nodeId, detail?, ...as before})
```

## Components

- `ui/shared/chat-why.ts` (shared by server and page). `ChatWhy {ruleId,nodeId,detail?}`; the tables `CODE_RULES`, `VALIDATION`, `PROVIDER`, `BUDGET`; `whyRule(ruleId, code)`; `WHY_RULE_IDS`; `cleanDetail`; `safeName`; `whyText`; `makeWhy`.
  Rule ids look like `validation.answer_length`, `provider_failed.timeout`, `budget_reached.gate`, or a bare code such as `busy`. The node id always comes from the table, never from the caller. An unknown id falls back to the code's rule, then to `internal`.
- `ui/server/chat/why.ts`. `resultFault(result)` names the first thing wrong, in the order the runtime checks it (claims list, claim keys, unknown keys, `costUsd`). `usageFault(usage)` names the bad usage fields. `productDetail(rule, counts)` builds the detail from the lengths and counts the validator already keeps.
  `whyOfError(code, e, ctx)` picks the rule for a thrown error: an attached `why`, a budget error (gate if the cause is `budget_gate`, otherwise preflight or cap), a `ProductValidationError`, a `ProviderError` (fence, or kind, exit code and flag), else the code's default. The whole body is wrapped in `try/catch` and falls back to the default rule.
- `ChatError` gained an optional third constructor argument `why`. The two `validation` throw sites pass `usageFault(...)` and `resultFault(...)`; the condition that decides whether to throw is untouched.
- `ChatEvent` (error variant) gained optional `ruleId`, `nodeId`, `detail`. The existing optional `rule` field stays.
- Page: `chat-model.ts` copies the three fields into the turn's error (re-cleaning the detail); `ChatPanel.tsx` renders `<details className="chat-why"><summary>Why?</summary><div className="chat-why-text">…</div></details>` after the Dismiss button; `styles.css` lets `.chat-error` wrap and puts the details on its own row.

## Decisions

- Reporting looks at the same result afterwards and names the first failing part. It does not re-implement the checks, so the two cannot disagree about what is accepted. The cost is that the reporter must follow the same order; a test per rule keeps them in step.
- `<details>` instead of a popover: collapsed by default, keyboard-operable, no script.
- Detail wording is built from fixed sentences and numbers. Field names are the only text that comes from the data, and only after the name check.

## Testing strategy

`ui/test/chat-why.test.ts` (17 tests): ten validation rules through the real runtime with a fake provider (result keys, claims list, claim keys, usage, cost, result id, provider, empty answer, over-long answer, model name), each asserting its own `ruleId`, the node, a detail pattern, and that the message text is unchanged;
every product rule has its own id and a node; `provider_failed` shows kind, exit code and provider code but not the CLI's text; `budget_reached` mid-reply shows the gate and counts only; a secret in five different failing replies never reaches the shown text;
the cap and sanitising; more than five unknown fields are summarised and a path-like name is not repeated; the page reads the event and falls back to the code.
The `chat-ui` browser check was extended: the "Why?" is collapsed, opens to "Blocked by: The Claude run did not complete…", the message is the only paragraph, and the existing text assertions still hold.
Also run: `chat-send`, `chat-stop-guard`, `diagram-chat` browser checks; typecheck; nine related unit files (137 tests).

## Known limits (stated at the time or found later)

- Errors thrown before streaming starts (the pre-send token-budget check, `stale_review`, `busy`) reach the page through `http.ts` without a `ruleId`. The page labels them from the code alone and shows no detail.
- `answer_type` and the claim rules cannot fire in chat today, because the runtime passes `claims: []` to the validator. They are named in the table and tested through the validator.
- A later audit noticed that a provider timeout has no `reason.kind` at the point `whyOfError` runs, so it reports `provider_failed.other` under `provider-run` instead of `run-control`. This was not changed.
