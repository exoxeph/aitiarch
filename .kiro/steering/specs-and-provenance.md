---
inclusion: fileMatch
fileMatchPattern: ".kiro/specs/**"
---

# Writing specs in this repo

Layout: `.kiro/specs/<name>/requirements.md`, `design.md`, `tasks.md`, and an index at `.kiro/specs/README.md`.

## Content

- `requirements.md`: status line with commits and files, an introduction, requirements with a user story and EARS acceptance criteria (WHEN ... THEN the system SHALL ...), and a list of known limits.
- `design.md`: the mechanism, decisions with the reason, rejected alternatives, error table, and how it was tested.
- `tasks.md`: checked steps with commit hashes, then open items that are not done.

## Provenance

- **Verified**: every statement was checked against code, a commit, or command output.
- **Reconstructed**: written from commit messages and file lists because the original context is gone. Mark everything else `UNVERIFIED`. Add a task to check them.
- Do not write a spec as if you did work you cannot show. Do not copy other sessions' plans and call them yours.
- When writing a spec from memory, read the code first. A first draft of the pipeline-config spec was wrong in several details until it was checked against the store file.

## Hygiene

- Specs are documentation: no transcripts, no private content, no real paths of the owner's notebooks.
- Dates: use the commit date, not today's.
- Do not stage the specs unless asked; `.kiro/specs/` is untracked.
