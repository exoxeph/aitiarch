# Implementation Plan: tidy before publishing

- [x] 1. Untrack the six owner documents, keep them on disk, add them to `.git/info/exclude`, neutralise the path in `AGENTS.md`, extend `.gitignore` (`b8b10c1`).
- [x] 2. Report to the owner that nothing was pushed, which README is the real one, and what `docs/try-it.md` and `docs/build-plan.md` are.
- [x] 3. Untrack 28 docs, keep `try-it.md` and `docs/media`, fix the README link (`b6390be`).
- [x] 4. Try to push: blocked by the guard hook; give the owner the command to run.

## Open items

- [ ] 5. Grep tracked files for references to untracked docs (`docs/build-plan.md`, `docs/editor-notes.md`, `NOTES.md`, `BRIEF.md`) and decide per hit: reword or drop. Includes `AGENTS.md`, `ui/README.md`, code comments.
- [ ] 6. Decide what to do with `ui/README.md` (stale; the root README is the single README).
- [ ] 7. Owner decision: scrub history (`NOTES.md` says it must be done before publishing). Needs a backup, a plan and explicit approval for the force push.
- [ ] 8. Owner decision: whether `.kiro/` should be tracked, since steering and guard hooks are useful to share.
- [ ] 9. Owner runs `git push` or lifts the guard hook.
