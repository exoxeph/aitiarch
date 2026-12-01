# Implementation Plan: pipeline node descriptions

- [x] 1. Read-only audit of every hover card against the code (prompt 38). Result: 17 problems reported with evidence (evidence not reproduced here, `UNVERIFIED`).
- [x] 2. Correct the wording for the nodes listed in requirements 1.1 to 1.14.
- [x] 3. Remove the tripwire to ledger edge and fix the text on both nodes.
- [x] 4. Add the phrase tests and the tripwire test; add the temp config folder setup.
- [x] 5. Update the ledger route count in `studio-layout.test.ts` from 6 to 5.
- [x] 6. Run typecheck and the touched tests, then commit `bf8663a`. No push.

## Open items

- [ ] 7. Re-derive the 17-problem table from the old text (`git show bf8663a^:ui/shared/pipeline-nodes.ts`) against the code and add it to this folder, so the evidence is kept.
- [ ] 8. Consider generating numeric facts (caps, deadlines, file counts) from the code constants the cards describe.
