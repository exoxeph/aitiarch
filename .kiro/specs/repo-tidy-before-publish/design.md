# Design: tidy the repository before publishing

## Mechanism

`git rm --cached <paths>` removes files from the index without touching the working tree. The paths are then added to `.git/info/exclude` so they do not show as untracked noise and cannot be staged by accident with a broad `git add`. Each commit staged explicit paths only, per `AGENTS.md` rule 7.

## Decisions

| Decision | Reason | Alternative rejected |
|---|---|---|
| exclude through `.git/info/exclude`, not `.gitignore` | `.gitignore` is public. Listing `NOTES.private.md` or similar there tells readers the files exist | adding them to `.gitignore` |
| keep `docs/try-it.md` and `docs/media` | README links the guided first run and its images | untracking all of `docs/` and breaking the README |
| README "Read on" keeps one link | the other links would point at files that are no longer published | leaving dead links |
| neutral path in `AGENTS.md` | the file is public and the old line carried the Windows user name | deleting the line |
| add generic patterns to `.gitignore` | dependencies, build output, env files and OS junk should never be committable | per-file ignores |

## Not done on purpose

- No history rewrite. It is destructive and shared (a remote copy exists), so it needs owner approval and a backup first.
- No deletion of the untracked files.
- No edit of `ui/README.md` or comments pointing to untracked docs. They are separate changes.

## Verification used

- `git status --short` before each commit, to check that protected files were not staged.
- Commit stat showed only the intended paths (8 files, then 29 files).
- On-disk presence of each untracked file was confirmed after the commit. UNVERIFIED in this spec: the exact command output.

## Risks

- Anyone who clones the old history can read the removed files.
- Because exclusion is local, a different machine needs the same `.git/info/exclude` entries.
