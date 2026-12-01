# Design Document: accept the CLI's optional costUsd in a normal chat reply

## Where the "failed validation" message comes from (the audit that came first)

`validation` is raised in these places for a normal chat:

| Check | File and line (at the time) |
|---|---|
| a usage value is not a finite number of 0 or more | `ui/server/chat/runtime.ts` 234 |
| claims not an array, a claim without exactly `quote,sourceId`, or a result key outside the allowlist | `runtime.ts` 240 |
| `result_id`, `result_provider`, `answer_type`, `answer_empty`, `answer_length` (100,000), `claims_array`, `claims_count` (32), `model` pattern | `ui/server/product-validation.ts` 50 to 57, reached from `runtime.ts` 248 |
| claim rules (`claim_source`, `claim_quote_*`) | `product-validation.ts` 64 to 68; unreachable in chat because `runtime.ts` passes `claims: []` |

Not triggers: anchoring, citations, malformed claims blocks and the overlap test only set notices (`ui/server/chat/reply.ts` 95 to 110); a stream over 100,000 characters is `provider_failed`; the token budget is `budget_reached`.
The audit judged the allowlist and usage checks to be integrity guards on the provider result (safety properties) and the 100,000 cap to be a size limit. A long answer cannot reach that cap in practice, which pointed away from length and towards the key list.

## The change

One condition at `runtime.ts:240` gained `'costUsd'` in the allowed key list and a second clause:

```
Object.keys(result).some(k => ![ ...,'rawReply','costUsd'].includes(k))
|| (Object.hasOwn(result,'costUsd') && !(typeof result.costUsd === 'number' && Number.isFinite(result.costUsd) && result.costUsd >= 0))
```

Nothing else in `runtime.ts` changed. `Object.hasOwn` makes an explicit `undefined` value count as present and therefore invalid: the check stays strict.

## Why it was safe

- `validateProductResult` receives `{...result, answer, claims: []}`; it ignores unknown keys, so `costUsd` passing the runtime check does not affect it.
- The message built at the end of the run only adds `costUsd` from `facts.costUsd`, which is set only by the session path. A normal reply therefore stores no cost (test asserts it).

## Testing strategy

`ui/test/chat-cost-key.test.ts` (10 tests), written first and shown failing for the stated reason (the event was `{type:'error', code:'validation'}`; a first draft with a `.` in the request id failed for the wrong reason, `invalid_chat`, and was fixed):
three accepted values; six rejected values (negative, `NaN`, `Infinity`, a string, `null`, an object); an extra key alone and next to a valid `costUsd`.
Uses `FakeChatProvider` with its `invoke` wrapped to add fields. Verification afterwards: typecheck clean; the new file plus `chat-backend`, `harness-chat`, `chat-abort-cause`, `conversation-turns` and `chat-budget-gate`: 77 of 77.

## Known limits

- No live Claude call was made, so a real envelope was never seen end to end. The fake reproduces the failure but is not a real CLI result.
- Other result keys the adapter may add in future (for example `diagram`, which the adapter already passes through when present) would be rejected the same way. That is intended: new keys must be allowed on purpose.
