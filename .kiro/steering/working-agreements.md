---
inclusion: always
---

# Working agreements from the Kiro session

These add to `build-plan.md` and `AGENTS.md`. They come from the owner's instructions during the work and from what went wrong along the way. The guards in `.kiro/hooks` enforce the ones that can be checked mechanically (see `.kiro/README.md`).

## Reporting

- Reports are 12 to 20 lines. Say what was done, what was run, the counts, and what is unverified.
- Say what you did not verify, in those words. A command that exits without error is not evidence that the request is met; check the actual result against what was asked.
- Claim only work you can show: a commit, a file, a command output. Where earlier context is gone, write "reconstructed" and mark unknowns `UNVERIFIED`. Do not adopt other sessions' plans as your own work.
- Redirect long output to a file in the OS temp folder and read the part you need. Shell output can come back garbled under heavy load; prefer file tools and scripts for anything long.

## Data

- Synthetic data only. Never use the owner's real notes, projects, transcripts or provider replies.
- Never touch the real `notebook.md`, `projects.json`, `pipeline-config.json`, `~/.codex`, `~/.kiro` or credential files.
- `AITIARCH_CONFIG_DIR` must point at an empty temp folder for every test, check, script or server you start. Browser checks import `ui/check/config-isolation.mjs` first; unit tests get it from `ui/test/setup/isolated-config.ts`.

## Git

- Branch `ui-remodel`. Stage explicit paths. Run `git status --short` first and look for protected or never-publish files.
- Never `git add -A`, `git add .`, `git commit -a`, `git stash -u`, `git clean`, `git reset --hard`, or `git restore .`.
- No push without approval. If a guard blocks `git push`, give the owner the command. Do not work around the guard.
- No attribution trailer, "Co-authored-by" or "Generated with" line in commit messages.
- New files in the repo that use CRLF (the owner's test files do) must be normalised to CRLF before commit. Check a neighbouring file first.
- Commit messages: a short subject with a prefix (`fix:`, `test:`, `chore:`, `feat(scope):`), then at most 5 lines of reasoning.

## Scope

- Fix what was asked. Report other findings and do not fix them unprompted (for example the narrow-width overflow failures were reported, not patched, during test hygiene).
- Do not run subagents (see `build-plan.md`).
- A new dependency needs a licence, size and maintenance check reported to the owner first.
- Wording that describes the product's safety (hover cards, settings text) must match the code. Say what is not guaranteed.

## Before you stop

1. Re-read the request and list its concrete success criteria.
2. Confirm each against a real result.
3. State which criteria you could not confirm.
