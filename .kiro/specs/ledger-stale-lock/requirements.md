# Requirements Document: stale-lock recovery for the ledger lock

Status: implemented and verified. Commit `9ddbb89` (2026-11-14). Files: `ui/server/ledger-store.ts`, `ui/test/ledger-lock.test.ts`, `ui/check/diagrams.mjs`.

## Introduction

Every append to `ledger.json` takes a lock file, `ledger.json.lock`, created with an exclusive open. A holder that crashes, or is killed, leaves that file behind. Before this work, every later append
waited the full five seconds and then failed, for as long as the file stayed. The lock now says who holds it, and a waiter may break it only when the holder is provably gone or the lock is old.
The rule that matters most is the negative one: a lock that might still belong to someone is never broken.

Background: the lock already tolerated Windows' brief EPERM, EBUSY and EACCES failures (commit `58e91db`). That behaviour stays.

## Requirements

### Requirement 1: the lock records its holder

**User Story:** As the ledger, I want each lock to say who took it and when, so that a waiter can tell a live holder from a leftover.

#### Acceptance Criteria
1. WHEN an append takes the lock THEN the system SHALL write `{pid, startedAt, id}` into the lock file right after the exclusive open succeeds, with `pid = process.pid`, `startedAt = Date.now()` and a random `id`.
2. WHEN the write has finished THEN the system SHALL close the file handle before doing anything else, so that no handle is open on the lock while the ledger is read and rewritten.
3. IF writing the lock text fails THEN the system SHALL remove the lock file it just created and raise the original error, because an empty lock would be unreadable and nobody would ever break it.

### Requirement 2: when a lock may be broken

**User Story:** As a waiting append, I want to break a lock only when its holder is gone, so that a dead process cannot block the ledger forever and a live one is never robbed.

#### Acceptance Criteria
1. WHEN a lock names a pid that is not running THEN the system SHALL treat the lock as stale and break it.
2. WHEN a lock's `startedAt` is more than 60,000 ms before now THEN the system SHALL treat the lock as stale and break it, even if the pid is running (the pid may belong to another program by now).
3. WHEN a lock is exactly 60,000 ms old and its pid is running THEN the system SHALL keep waiting.
4. WHEN a lock's `startedAt` lies in the future THEN the system SHALL NOT apply the age rule.
5. WHEN a lock names a running pid and is younger than 60 s THEN the system SHALL keep waiting until it is released or the five-second wait ends, as before.
6. IF the lock text cannot be parsed, is not a JSON object, has a `pid` that is not a safe positive integer, or has a `startedAt` that is not a finite number THEN the system SHALL judge it unreadable, SHALL NOT break it, and SHALL wait as before. This holds whatever the file's modification time says.
7. IF the lock cannot be read at all (a directory in its place, a permission error) THEN the system SHALL NOT break it.
8. WHEN the platform is Windows THEN the liveness check SHALL be `process.kill(pid, 0)`, where `ESRCH` means not running and `EPERM` means running. It sends no signal.

### Requirement 3: breaking is race-safe

**User Story:** As two waiters that find the same dead lock, I want only one of us to enter, so that two appends never write at once.

#### Acceptance Criteria
1. WHEN a waiter has judged a lock stale THEN the system SHALL read the lock a second time and SHALL give up the break if the text changed.
2. WHEN the second read matches THEN the system SHALL move the lock to `ledger.json.lock.broken.<uuid>` with an atomic rename. Only one waiter's rename can succeed.
3. WHEN the rename has succeeded THEN the system SHALL read the moved file. IF it equals what was judged stale THEN the system SHALL delete it and retry the exclusive open. IF it differs (another holder's fresh lock was swapped in between) THEN the system SHALL put it back with a hard link, which never overwrites, ignore `EEXIST`, delete the moved copy, and keep waiting.
4. The exclusive open (`wx`) SHALL remain the only way to take the lock.

### Requirement 4: a holder checks it still owns the lock

**User Story:** As an append that ran longer than 60 s, I want to find out that my lock was taken over, so that I never overwrite the new holder's work or delete their lock.

#### Acceptance Criteria
1. WHEN an append is about to rename its temp file over `ledger.json` THEN the system SHALL re-read the lock. IF it is not the text this append wrote THEN the system SHALL throw `The ledger lock was taken over; nothing was written.` and write nothing.
2. WHEN an append releases the lock THEN the system SHALL delete it only if it still holds this append's text.

### Requirement 5: nothing else changes

**User Story:** As the owner, I want the existing guarantees kept, so that this fix cannot weaken the ledger.

#### Acceptance Criteria
1. The five-second wait, the 15 to 40 ms pause between tries, and the EPERM, EBUSY and EACCES retries SHALL stay as they were.
2. Duplicate events SHALL still be dropped by the same keys, and a failed append SHALL still not stop the appends queued behind it.
3. The `diagrams` browser check, which simulates a blocked ledger, SHALL hold its lock with a live pid and a fresh timestamp, so that the new rules respect it.
4. A lock left empty by a crash between creating it and writing it SHALL be waited for, not broken (this follows from 2.6 and was chosen on purpose).
