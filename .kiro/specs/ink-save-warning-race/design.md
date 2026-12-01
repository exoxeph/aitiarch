# Design: fix for the sticky ink-mapping warning

Nothing here is implemented. It is the proposal recorded in the TODO of `session-inflight-status.test.ts`.

## Option A (proposed): two small guards

1. `session.ts`: in `userChanged()` and `settledStatus()`, keep `saving` while `inflight` is set. `saved` then means the document equals `base` and nothing is running.
2. `EditorPane.tsx` `queueDoc()`: also require that no save is in flight before sending a checkpoint for `session.base.version`.

Why both: the status guard fixes the cause in the session. The second guard protects `queueDoc()` from any other path that leaves the status stale, since it acts on a condition (`status === "saved" && base.text === text`) that is only safe if the status is true.

Risk: other code may read `status === "saved"` to enable UI. UNVERIFIED which callers do; grep `status` users before changing.

## Option B: clear the notice on later success

In `App.tsx`, tie the ink-error notice to a source tag and clear it on the next successful checkpoint. This hides the symptom and leaves the 8 stale retries. Use only together with Option A, and only for notices from the same source.

## Option C: skip the retry when the version in the job is older than the session's

Make the stale job detect that `base.version` is no longer the disk version and drop out. This adds a new comparison in a chain that already has one retry guard. Rejected as first choice: it handles the effect after the wrong job is already queued.

## Choice

A, then add B only if the owner wants a self-clearing notice.

## Test plan

1. Remove `.fails` from the third test. It must pass after the fix.
2. Keep the two controls unchanged. They assert the bytes and the normal order, so they catch a fix that changes saving.
3. Run the browser checks `ink-mapping` and `editor-gates` with an empty temp config folder.
4. Add a browser check for insert plus three rapid Undo presses if the owner approves: assert no notice appears. Not written yet.

## Data safety

The failed job wrote nothing. The disk, editor and base converge in every observed run. The change must keep that property; the test pins it.
