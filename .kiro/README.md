# .kiro in this repo

| Kind | File | What it does |
|---|---|---|
| Hook (existing) | `hooks/guard-git.json` | blocks `git push`, `add -A` / `.` / folders, `commit -a`, `clean`, `reset --hard`, `worktree remove` |
| Hook (existing) | `hooks/guard-delete.json` | blocks recursive deletes outside the repo or of `node_modules` |
| Hook (existing) | `hooks/guard-notebook.json` | blocks any access to `notebook.md` (temp copies allowed) |
| Hook (existing) | `hooks/guard-appdata.json` | blocks writes under `%APPDATA%\aitiarch` |
| Hook | `hooks/guard-protected.json` | blocks edits to protected untracked files, staging of never-publish files, `git stash -u`, `git restore .` |
| Hook | `hooks/guard-provider.json` | blocks `claude`, `codex` (except `--version` / `--help`), `kiro-cli`, `gemini` and provider API calls |
| Hook | `hooks/guard-commit.json` | blocks attribution trailers and staged protected files and commits off `ui-remodel` |
| Hook | `hooks/guard-realconfig.json` | blocks the real `pipeline-config.json` / `projects.json`, `~/.codex`, credentials and `~/.kiro` writes |
| Hook | `hooks/session-preflight.json` | prints branch, staged and unpushed counts and the short rules at session start |
| Script | `scripts/guard.cjs` | the four original guards |
| Script | `scripts/guard-more.cjs` | the four new guards (`protected`, `provider`, `commit`, `realconfig`) |
| Script | `scripts/lib/shell.cjs`, `lib/policy.cjs` | shell parsing and the rule data (protected list, never-stage list, provider names) |
| Script | `scripts/guard-selftest.cjs` | 111 sample events plus a check that no guard emits an ask; run it after any guard change |
| Script | `scripts/preflight.cjs` | read-only repo state report (`--brief` for the hook) |
| Script | `scripts/stress-check.cjs` | runs a browser check N times in a row and counts passes |
| Steering | `steering/build-plan.md` | always: phase rules |
| Steering | `steering/working-agreements.md` | always: reporting, data, git, scope |
| Steering | `steering/testing-and-flakes.md` | when `ui/check/**` or `ui/test/**` is in context |
| Steering | `steering/specs-and-provenance.md` | when `.kiro/specs/**` is in context |
| Steering | `steering/providers-and-spikes.md` | manual (`#providers-and-spikes`) |
| Steering | `steering/publishing-and-history.md` | manual (`#publishing-and-history`) |
| Specs | `specs/` | ten specs of the work done in the session; see `specs/README.md` |

## Commands

```powershell
node .kiro/scripts/guard-selftest.cjs                       # check the guards
node .kiro/scripts/preflight.cjs                            # repo state, exit 1 on a problem
node .kiro/scripts/stress-check.cjs invoked --runs 8        # flake measurement (add --build to rebuild ui/dist first)
```

## Notes

- The hooks are guardrails against agent mistakes, not a security boundary; text matching cannot catch paths built from variables. Variable-built paths and some nested shells can still evade text matching.
- `guard-protected` also blocks ("obfuscated or nested command") when a command contains `$(`, a backtick, `iex`, `Invoke-Expression`, `Start-Process`, `-EncodedCommand` or `-enc`. A plain `git commit -m "$(cat ...)"` is therefore blocked too. `~`, `$HOME`, `$env:USERPROFILE` and `%USERPROFILE%` are expanded before the credential and `~/.codex` checks.
- Guards fail open on an internal error (exit 1), so a bug never wedges a session. Kiro has no "ask" for hooks, so a risky command is blocked and never prompted. The block message ends "If intended, run it yourself in a terminal.", and the owner runs it by hand.
- New hooks load at the next session start.
- To change the protected list, edit `scripts/lib/policy.cjs` and re-run the self-test.
- The guards read hook events as JSON on stdin with `tool_name`, `tool_input` and `cwd`. If Kiro changes that shape, the self-test still passes but the guards stop matching. UNVERIFIED against a live event: the self-test uses events shaped like those `guard.cjs` already expects.
