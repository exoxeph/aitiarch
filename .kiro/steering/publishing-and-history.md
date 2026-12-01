---
inclusion: manual
---

# Publishing, untracking and history

Use with `#publishing-and-history` before any change that decides what leaves the machine. Background: `repo-tidy-before-publish` spec.

## Untracking a file you want to keep

1. List exactly what will be untracked and show it to the owner.
2. `git rm --cached <explicit paths>`. The files stay on disk.
3. Put the paths in `.git/info/exclude`, not `.gitignore`. `.gitignore` is public and would name the files.
4. Check `git status --short` shows the files as removed from the index and not as new untracked noise.
5. Commit with explicit paths only.

## Public text must not carry personal data

- No Windows user name in a path. Use `<your Documents folder>\aitiarch-trial`.
- Links in the README go only to files that are published (`docs/try-it.md` and `docs/media`).
- After untracking a doc, search tracked files for references to it (`AGENTS.md`, `ui/README.md`, code comments) and decide per hit.

## History

- Untracking stops new commits from carrying a file. It does not remove it from earlier commits or from a remote that already has them.
- `NOTES.md` says history must be scrubbed before publishing. A scrub rewrites history and needs a force push. Do not do it without the owner's explicit approval, a backup, and a plan that lists the commits and files affected. Do not run `git gc` or `git reflog expire` unless told.
- Someone else may have pushed the branch. Check `git rev-list --left-right --count @{upstream}...HEAD` before claiming that nothing is on the remote.

## Push

- The agent does not push. The `guard-git` hook blocks `git push` even when the owner asks. Give the exact command (`git push origin ui-remodel`) and let the owner run it or lift the hook.
- No merge without approval. No npm or marketplace publish.

## What is protected

Never edit, move, delete, stage or commit: `CLEANUP-*.md`, `future plan.md`, `docs/provider-hardening-plan.md`, `prototype/`, `spike/`, the holdout ZIPs under `ui/test/anchoring-holdout/`. Leave `BRIEF.md` and `AITIARCH-UI-SPEC.md` unedited. The list lives in `.kiro/scripts/lib/policy.cjs`.

## Known state

- `.kiro/specs/` is untracked and not ignored. Do not stage it unless the owner decides to publish the specs.
