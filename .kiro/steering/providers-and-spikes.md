---
inclusion: manual
---

# Provider calls and isolation spikes

Use with `#providers-and-spikes` when working on Claude, Codex or Kiro adapters, the Council, or a probe of a CLI. Background: `provider-isolation-spikes` and `conversation-diagrams-and-single-box` specs.

## Live calls

- A real call needs the owner's approval for that call, with a stated maximum number of calls. Count them and stop at the number. The `guard-provider` hook asks before it runs a provider executable.
- Prompts are synthetic. No transcript, reply or log with private content goes into the repo, a fixture, a commit or a doc.
- Free checks first: `--help`, `--version`, `codex debug prompt-input` (lists the tools the model would see, no model call).

## Isolation spike method

1. Read the CLI's help and docs. Choose flags that remove tools and user config.
2. Check the tool list for free.
3. Spend calls on what the free check cannot answer. Plant a canary string in a file the model must not read, and see whether it appears in the answer.
4. Record start-up time, time to first text, input tokens, whether cost is in the events, and the CLI version.
5. Say "inconclusive" where it is. A read-only sandbox alone leaked the canary on Codex 0.167.0; a flag set that removed tools still declared them and failed closed.
6. Keep raw output in the temp folder, not the repo. Keep a metrics-only note.

## Adapters

- The check after the turn is the only hard stop for Claude. For Codex and Kiro any tool attempt is a violation: keep the answer, revoke the approval.
- Pin the CLI version a fence was tested on and surface a mismatch in Settings.
- Allowlists on provider results must accept the optional fields the real CLI adds (`costUsd`) and still reject unknown keys.
- A reply that fails validation must name the rule in plain words. The AI never writes the reason for a failure; the "Why?" text is built from rule ids by code (`ui/shared/chat-why.ts`).

## Kiro CLI

Not installed on the owner's machine when last checked. Documented modes: `kiro-cli acp`, `kiro-cli chat --v3 --no-interactive`, `KIRO_API_KEY`. Installing it and logging in is the owner's call.
