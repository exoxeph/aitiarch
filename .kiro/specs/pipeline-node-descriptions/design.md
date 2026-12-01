# Design: correcting hover-card descriptions

## Approach

Treat the card text as a claim about the code, and check each claim against the code. Where a claim was false or unsafe, change the text. Where the text was true but the data was wrong (the tripwire to ledger edge), change the data. Then pin the corrected claims with tests so they cannot drift silently.

## Scope boundary

- Wording and data in `ui/shared/pipeline-nodes.ts` only. No product behaviour.
- Edges: only the `tripwire` to `ledger` edge was removed. All other edges stay, because `MAIN_EDGES` in the UI is built from them and moving them would change the drawing.
- Not touched: layout code, other nodes not named in the commit, any server file.

## Why phrase-pinned tests

A test that compares the full text would fail on every harmless edit. A test that checks for the facts that were wrong (numbers, limits, who guarantees what) fails only when a fact is lost. Cards were also made to say what is not guaranteed (for example "not a no-read guarantee" for Codex), because the earlier text overstated safety, and an overstated safety claim is worse than a missing one.

The test builds the text of a node from `does`, `receives`, `sendsOn` and `lockedReason` with a helper, and builds each regex from the needle string with escaping, so a plain phrase cannot become an accidental pattern.

## The tripwire edge

`tripwire` reports to the chat. It does not write to the ledger. The Investigate turn records its own ledger event, so `investigate` keeps both edges. The test asserts both facts: tripwire has no edges and no ledger text, and investigate still has both. `studio-layout.test.ts` counts ledger routes: 6 became 5.

## Alternatives rejected

- Generate card text from code constants. Would have caught drift automatically but is a larger change than wording, and several facts (deadlines, caps) come from several modules. Left as a possible later step.
- Rewrite all cards for style. Out of scope; only claims found wrong were changed.

## Testing

`pipeline-nodes.test.ts` gained two tests and a temp-config-folder setup. `studio-layout.test.ts` changed one expectation. The commit message says: "A test fails if the tripwire is wired to the ledger."

UNVERIFIED in this spec: the exact list of the 17 audited problems and their line-level evidence.
