# Specs written from the work done in this Kiro session

Each folder holds `requirements.md`, `design.md` and `tasks.md` for one slice of work. They describe what was built, why, how it was checked, and what is still open.
They were written afterwards, from the commits and the session record, so they survive the chat history being compacted.

How reliable each one is:

- **Verified** means every statement was checked against the code or a commit while the work was done (file, line, test result, or command output).
- **Reconstructed** means the work happened in an earlier part of the session that was compacted. Those specs rest on the commit messages, the commit file lists and the session summary only. Anything not in those sources is marked `UNVERIFIED`.

| Spec | Commits | Status | Your prompt # |
|---|---|---|---|
| `conversation-diagrams-and-single-box` | `d84bd07` `7d2a384` `9e9c1bc` `e3129a7` `58e91db` `9e13214` | Reconstructed | 18, 19, 21, 22, 23 |
| `ledger-stale-lock` | `9ddbb89` | Verified | 20 |
| `provider-isolation-spikes` | none (scratch reports) | Verified (Codex), docs-only (Kiro) | 24, 25 |
| `chat-cost-key-validation` | `903b2eb` | Verified | 35 (and 34, the read-only audit before it) |
| `chat-failure-explainer` | `4535c7d` | Verified | 36 |
| `pipeline-config-persistence` | `363e2ee` | Verified | 37 |
| `pipeline-node-descriptions` | `bf8663a` | Verified | 38, 39 |
| `test-isolation-and-flake-triage` | `ab82a54` `138aa68` `88db98c` | Verified | 40 |
| `repo-tidy-before-publish` | `b8b10c1` `b6390be` | Verified | 41 |
| `ink-save-warning-race` | `1d60ad3` | Verified (cause), fix not done | 42 |

Standing constraints that applied to all of them (from `AGENTS.md` and the steering file): no live provider calls without approval, never touch the real notebook,
projects.json or pipeline-config.json, stage explicit paths only, no push without approval, no attribution trailer, protected untracked files stay untouched.

Not covered here, because nothing in the visible record backs it: prompts 1 to 17 and 26 to 33 of your list (setup and hooks, the chat redesign stages, the skill-diagram work).
