---
inclusion: always
---

# Aitiarch build plan: standing rules

Source: `docs/build-plan.md` section 0. `AGENTS.md` (hard rules) is loaded separately. Editor behaviour and known limits: `docs/editor-notes.md`.

Resume from the HANDOFF note the user pastes; if none, ask for the phase number.

## Working mode

- Run ONE phase per session. Never run two agents on the branch at once.
- Do not draft, do not make mockups, and do not ask the user to choose. Every product decision is in section 2 of `docs/build-plan.md`. If the code contradicts a decision, follow the decision and say so in the report.
- Ask a question only for a real blocker: a missing prerequisite, a decision that would delete user data, or a licence that forbids use.
- Do not start subagents of any kind (no context-gatherer, no general-task-execution, no reviewers, no Explore or verification agents). Do not use "Run all tasks" on a spec. Work in this single session, one task at a time.

## Method

- TDD only: failing test first, then implementation, then commit, for each behaviour.
- Do not use brainstorming or any "present options and wait" step.
- UI work: use the impeccable approach to design each component. Do not copy impeccable's files, or any skill file, into the repo.
- Dark only: no light theme. Use CSS variables only; no hard-coded colours.

## Budget

- Read only files you need. No repo-wide exploration.
- Run targeted tests while working. Run the full suites once at the end of the phase: `tsc`, the unit suite, and browser checks `threads, invoked, thoughts, ink-layout, rich-text --full, ai-human, editor-gates, diagram-ui`, plus any check the phase adds.
- Max 4 screenshots per phase, saved outside the repo in `<your Documents folder>\aitiarch-trial\design-d3\screenshots\<phase>\`.
- No new docs unless the phase says so. Design reasoning goes in commit messages (max 5 lines).

## Branch and git

- Branch: `ui-remodel`. Do not push. Do not publish to npm or any marketplace.
- Stage by explicit file path only. Never `git add -A`, `git add .`, or a whole folder.
- Run `git status` and `git log -3` before each commit.

## Hard rules (repeated from AGENTS.md)

- No live provider calls. Tests use fake CLI executables and scripted event streams.
- Never touch the real `notebook.md`. Use temp or throwaway notebooks.
- Markdown stays byte-exact (BOM, CRLF, untouched bytes unchanged).
- The AI never writes a takeaway, a "why", or a failed reason. Commit-before-reveal stays.
- Transcripts and skill files never enter the repo.
- No destructive commands outside the repo. Do not delete `node_modules`. No worktree junction tricks.

## Report at the end of each phase (12 lines max)

Commits, what changed, test counts, the exact commands run, what is unverified, and anything you deviated from.
