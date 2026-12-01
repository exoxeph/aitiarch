# Design: how the spikes were run

## Method

1. Read the CLI's own help and docs first, and form a hypothesis about which flags remove tools and config.
2. Check tool exposure without paying for a call: `codex debug prompt-input` lists what the model would be told.
3. Spend live calls only on questions the free check cannot answer: does a planted canary leak, how fast is a turn, what does the event stream carry.
4. Keep scratch scripts and raw output outside the repo, in the temp folder. Store no transcript in the repo.
5. Report counts and timings, and say which conclusions are inconclusive.

## Why a canary

An answer "I cannot read files" proves nothing, because a model can refuse politely and still have the tool. A planted string that appears in the answer proves a read happened. A run where the string does not appear shows only that this run did not read it.

## Why the result is "partly"

- With the read-only sandbox alone, the canary was read. So the sandbox is not enough.
- With the stricter flag set, tools were still declared but failed closed. That blocks use but does not hide the tool from the model, and a model can spend a turn on blocked attempts.
- Six calls are a small sample. A pass is not proof.

So the adapter treats any tool attempt as a violation, counts blocked attempts, and relies on a check after the turn, as the cards say.

## Kiro

Not run because the binary is missing. Installing it and logging in would be an action on the owner's machine and account, which needs approval. The docs list ACP mode (`kiro-cli acp`) and a non-interactive chat mode, and an API key variable. Which one fits a tool-less turn is open.

## Alternatives not tried

- A container or OS-level sandbox that really denies file reads. Stronger than flags, bigger to build.
- Running the provider in an empty temp folder with no project files. Cheap, reduces what a leaked read can reach; not shown by the spike to be in use.

## Limits

- One CLI version, one account type, 6 calls.
- No raw output kept, so numbers cannot be re-checked.
