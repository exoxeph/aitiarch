# Design Document: stale-lock recovery for the ledger lock

## Overview

All of the change is in `ui/server/ledger-store.ts` (about 55 lines net). It adds two exported pure helpers, two private methods, a new return value for `lock()`, and two ownership checks in `append()`.

```
append()
  mine = lock(lockPath)                 // open wx, write {pid,startedAt,id}, close; returns the text written
    on EEXIST -> breakIfStale(lockPath) // true: try open again at once; false: pause and loop
  ... read ledger, dedupe, push, write temp, fsync
  owns(lockPath, mine)?  no -> throw "taken over"    // before the commit rename
  rename(temp -> ledger.json)
finally: remove temp; if owns(lockPath, mine) unlink lock
```

## Components and interfaces

- `processAlive(pid): boolean`. `process.kill(pid, 0)`; no throw or `EPERM` means alive.
- `judgeLock(raw, now, alive = processAlive): 'held' | 'stale' | 'unreadable'`. Parse the JSON; it must be an object with a safe positive integer `pid` and a finite numeric `startedAt`, else `unreadable`.
  Then `now - startedAt > 60_000` gives `stale`, then `alive(pid) ? 'held' : 'stale'`. Exported so the rules can be unit-tested without touching a disk.
- `LedgerStore.lock(lockPath): Promise<string>`. The loop is unchanged in shape. On `EEXIST` it calls `breakIfStale` and, if that returns true, retries immediately.
- `LedgerStore.breakIfStale(lockPath): Promise<boolean>`. Read, judge, read again, compare, rename away, read the moved file, delete it if equal, otherwise restore it with `link()` and delete the moved copy.
- `LedgerStore.owns(lockPath, mine): Promise<boolean>`. A read through the existing `retried()` helper; any failure means "not owned".

## Data model

Lock file text: `{"pid":<int>,"startedAt":<ms>,"id":"<uuid>"}`. The same string is kept in memory as the proof of ownership. The constant `LOCK_STALE_MS = 60_000`. `LOCK_WAIT_MS = 5_000` is unchanged.

## Decisions and rejected alternatives

| Decision | Why | Rejected |
|---|---|---|
| Rename the lock away, verify, restore if swapped | `rename` is atomic, so exactly one breaker wins; the verify step catches a fresh lock that replaced the stale one | A separate `.break` mutex file: it has its own stale-lock problem. A blind `unlink`: two breakers could delete each other's fresh lock |
| Age rule even for a live pid | A pid can be reused by another program, so liveness alone can hold a lock forever | Pid check only |
| Unreadable is never broken | The text may be a lock mid-write by a live holder | Break after a long mtime |
| Ownership check before commit and on release | After an age break, the old holder must not write over the new holder's ledger or delete its lock | No check (lost updates) |
| Keep per-store `tail`, no shared in-process queue | A shared queue was tried earlier and multiplied failure latency; it broke the `diagrams` check | Shared queue |
| Hard link to restore | `link` fails with `EEXIST` instead of overwriting | `rename` back (would overwrite a lock created in the gap) |

## Error handling

- Read errors, rename errors and parse errors during a break all mean "do not break": the waiter pauses and loops as before.
- If the restore link fails because another lock already exists, the moved lock is deleted and the other lock stays. The ownership checks in Requirement 4 cover the residual window: a holder whose lock was lost sees a different text (or none) and writes nothing.
- A crash between the rename-away and its delete leaves a `.broken.<uuid>` file. It is harmless and not waited on.

## Testing strategy

`ui/test/ledger-lock.test.ts` went from 11 to 50 tests (27 of them failed before the change). The mock of `node:fs/promises` gained hooks: run something before the nth lock read, before a lock rename, and when the temp file opens, plus counters.
A dead pid comes from spawning `node -e 0` and waiting for it to exit.

Covered: `judgeLock` over every shape of text and each age boundary; a dead-pid lock broken at once; a 61 s lock with a live pid broken; live locks aged 0, 1,000, 30,000 and 59,000 ms respected until released;
seven kinds of garbage and a directory in the lock's place respected; 2, 3 and 4 stores racing over one dead lock (12 appends, none lost, never more than one inside the critical section);
a live lock swapped in before the second read (no rename happens) and before the rename (restored whole, respected); a taken-over holder writing nothing and not deleting the new lock; the pid and start time recorded during an append.

Mutation checks, one mutant per rule: dead-pid rule removed, age rule removed, threshold 60 s to 10 s, liveness ignored, unparseable treated as stale, bad pid or time treated as stale, unreadable file broken, second-read compare removed, post-rename verify removed, restore removed, release ownership check removed, pre-commit ownership check removed.
11 were killed at once. The twelfth ("unreadable file is broken") survived as written because the second read also fails and stops the break, so that mutant is equivalent. Mutating both reads kills it.

Results at the time: typecheck clean; 20 of 20 runs under load of `ledger-lock`, `investigate-usage` and `plan-stream` (170 tests per run) with no failures; `diagrams` browser check 3 of 3.

## Known limits

- The residual window between the ownership check and the unlink on release. A takeover there is only caught by the next ownership check.
- Windows hard-link support is assumed for the restore. Later work added tests that cover a platform without it; they are not part of this slice.
- A mutation script run twice at the same time once left `ledger-store.ts` half-mutated. It was restored from the saved bytes and re-run; the final file hash matched the clean one.
