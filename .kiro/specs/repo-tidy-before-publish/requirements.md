# Requirements Document: tidy the repository before publishing

Status: two commits done; history scrub NOT done; push blocked. Commits `b8b10c1` and `b6390be` (prompt 41 and the follow-up to untrack the rest).

## Introduction

The owner wanted the repository to publish only what belongs to a public project. Their working documents (brief, notes, archive, journey, UI spec, Claude file) and 28 design docs were tracked. They had to stay on disk but leave the index.

## Requirements

### Requirement 1: owner documents leave the index, stay on disk

#### Acceptance Criteria
1. `BRIEF.md`, `NOTES.md`, `ARCHIVE.md`, `JOURNEY.md`, `CLAUDE.md` and `AITIARCH-UI-SPEC.md` SHALL be untracked by `b8b10c1` (2030 lines removed from the index) and SHALL remain on disk.
2. They SHALL be listed in `.git/info/exclude`, so the exclusion is local and no new tracked file reveals their names.
3. Nothing in the working tree SHALL be edited or deleted. (`AGENTS.md` forbids editing `BRIEF.md` and `AITIARCH-UI-SPEC.md`; untracking does not edit them.)

### Requirement 2: only README images and the guided first run stay under docs

#### Acceptance Criteria
1. `b6390be` SHALL untrack 28 docs: the design notes, phase docs, build plan, chat redesign, and all eight files under `docs/superpowers/plans/`. It keeps `docs/try-it.md` and the 33 files under `docs/media`.
2. The untracked files SHALL stay on disk and in the local exclude list.
3. `README.md` line 211 SHALL link only `docs/try-it.md` under "Read on".

### Requirement 3: no personal path in tracked text

#### Acceptance Criteria
1. `AGENTS.md` line 12 SHALL read `<your Documents folder>\aitiarch-trial`, not a path with the owner's Windows user name.

### Requirement 4: `.gitignore` covers common junk

#### Acceptance Criteria
1. `.gitignore` SHALL ignore `node_modules/`, `dist/`, `*.log`, `.env`, `.env.*`, `.aitiarch/`, `aitiarch-trial/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`.
2. The redundant `bash.exe.stackdump` line SHALL be removed (it is covered elsewhere in the file).

### Requirement 5: protected files and the push

#### Acceptance Criteria
1. Files listed as protected in `AGENTS.md` rule 6 SHALL NOT be staged. Each commit SHALL be preceded by `git status --short`.
2. No push SHALL happen without approval. A guard hook in `.kiro` blocks `git push` even when asked; the owner must run it or lift the hook.

## Known problems that remain

- **History still contains the removed files.** `NOTES.md` says history must be scrubbed before publishing. It has not been done. Untracking only stops new commits. Anything already pushed to GitHub still holds the old content, and someone else pushed `ui-remodel` once (`origin/ui-remodel` was seen at `a328287` and `b6390be`). Any scrub means rewriting history and a force push, which needs explicit approval. Do not run `git filter-repo` or similar without it.
- **Dangling references.** `AGENTS.md`, `ui/README.md` and code comments still mention files that are no longer tracked (for example `docs/editor-notes.md`, `docs/build-plan.md`). UNVERIFIED which exact lines; task 5 finds them.
- **`ui/README.md` is stale.** `README.md` at the root is the single README.
- **`.kiro/` is untracked and excluded locally.** The owner asked to check that it is "tracked and not ignored"; it is the opposite, and it was left alone.
- **Local-only exclusion.** `.git/info/exclude` is not shared. A fresh clone will not hide those files if someone re-adds them.
