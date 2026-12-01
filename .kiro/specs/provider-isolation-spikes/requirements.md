# Requirements Document: can Codex and Kiro be run with no tools and no file access?

Status: spike, no product commit. Codex: 6 live calls used, findings below. Kiro: not run; `kiro-cli` is not installed, so only the documentation was read. Verdict: Codex is partly fenced, not fully; Kiro unknown.

Provenance: the numbers below come from the session record of the spike. The scratch report files were not found on disk when this spec was written (the scratch folder `%TEMP%\fence-scratch\` returned no files), so nothing below was re-checked against raw output. The product later cited the spike: `tool-less-arguments.ts` says "Pinned from the Codex spike's c2/c3/c5".

## Introduction

The Council can ask other providers for an answer. The owner wants a provider to answer from the text sent to it and nothing else: no shell, no file reads, no tools. The spikes asked whether Codex and Kiro can be launched in that mode, and how to tell.

## Requirements

### Requirement 1: live-call budget and approval

#### Acceptance Criteria
1. The Codex spike SHALL use no more than the approved number of live calls (6 were approved and used).
2. The Kiro spike SHALL make 0 live calls while the CLI is not installed.
3. Prompts SHALL be synthetic. No transcript or provider reply SHALL be stored in the repo (AGENTS.md rule 5).

### Requirement 2: Codex isolation question

#### Acceptance Criteria
1. The spike SHALL record which flags were tried. The combination used was `--ignore-user-config --ignore-rules -s read-only`, with the features listed as disabled, including `code_mode_host`.
2. The spike SHALL test with a canary file or string that the model must not be able to read, and report whether it leaked.
3. The spike SHALL record start-up time, time to first text, input tokens, and whether cost is reported.

### Requirement 3: Kiro

#### Acceptance Criteria
1. The spike SHALL record the documented ways to run Kiro headless: `kiro-cli acp`, `kiro-cli chat --v3 --no-interactive`, and the `KIRO_API_KEY` variable.
2. The spike SHALL NOT claim any Kiro behaviour it did not observe.

## Findings

### Codex (`codex-cli 0.167.0`, ChatGPT login)

| Item | Result |
|---|---|
| tools | still declared to the model, but they fail closed with the flags above |
| read-only sandbox alone | LEAKED the canary. The sandbox is not a no-read fence |
| disabling features | removes some paths (including `code_mode_host`); isolation was still judged inconclusive |
| `thread.started` | 0.9 to 2.2 s |
| first text | 4.2 to 5.2 s |
| input tokens | about 13.5k per call, mostly the fixed prompt |
| cost in events | none |
| `codex debug prompt-input` | prints the tool list at no cost, so tool exposure can be checked without a live call |
| models seen | `gpt-6.1-sol`, `terra` and others |

### Kiro

Documentation only. No call, no output, no timing. Anything about its tools or file access is `UNVERIFIED`.

## Verdict and how it was used

- Codex: partly isolated. The settings reduce the surface but the sandbox alone is not a guarantee. This is why the Council cards (commit `bf8663a`) say Codex is "not a no-read guarantee", record three blocked code attempts, and keep the answer while revoking the approval on a violation.
- The version the flags were tested on is `0.167.0`. A newer CLI may behave differently, so the version is pinned in the card.
