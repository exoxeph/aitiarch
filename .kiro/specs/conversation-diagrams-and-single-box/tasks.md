# Implementation Plan: diagrams in conversations and the single box (reconstructed)

Checked boxes mean a commit with that content exists. Whether each step's tests were run is stated only where the commit message says so.

- [x] 1. Build the PNG-only turn folder, the watcher and the Read fence; remove chips, thumbnails, auto-attach, the cap of 2, token estimates and the picture route (`d84bd07`).
- [x] 2. Log reads to the ledger and save them with the reply; log the CLI version; flag a non-2.1.205 CLI in Settings (`d84bd07`).
- [x] 3. List every diagram of a note, name withheld ones with reasons, let a bad saved picture be replaced, answer a Read of a withheld file once (`7d2a384`).
- [x] 4. Investigate manifest names withheld diagrams; fix history loss after a cap stop; make Delete remove a chat conversation's Investigate turns (`9e9c1bc`).
- [x] 5. One chat box: `@` attach, plan card only when needed, one list, wait line (`e3129a7`).
- [x] 6. Diagrams follow the open note with server-side checks; plan and review agree; grant endpoint; chips and "Could not open" rows survive reload (`9e13214`).
- [x] 7. Fix the ledger lock retry, the plan-stream fetch, and the diagrams check wait (`58e91db`). The ledger lock was reworked again in `9ddbb89` (see `ledger-stale-lock`).

## Open items

- [ ] 8. Read the current code and replace each `UNVERIFIED` in the requirements with a checked statement or a correction.
- [ ] 9. Check the 13-event limit, the 500 KB and 1,600 px caps, and the version `2.1.205` against the code constants.
- [-] 10. CLOSED (not done). The four narrow-width overflow failures: Not reproduced at HEAD 387d4ab: all four checks passed once each. Earlier failures likely came from a stale build; the topbar overflow was fixed by 6c2bacc and c22ab05. Not stress-tested; reopen if it recurs. (See `test-isolation-and-flake-triage`.)
- [ ] 11. A live check of the Read route with one approved real call, after the last commit.
