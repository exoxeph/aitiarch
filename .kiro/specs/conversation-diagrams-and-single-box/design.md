# Design: diagrams in conversations and the single box (reconstructed)

Everything here is taken from commit messages and file lists. `UNVERIFIED` marks inference.

## Diagram route

```
note -> diagramsIn (finds all) -> validate (<=500 KB, <=1600 px, undamaged PNG)
     -> copy to turn folder as d<n>.png (only valid ones)   [diagram-folder.ts]
     -> manifest names each diagram: available or withheld + reason
     -> CLI: --tools Read, Read(./**), dontAsk, dollar cap
     -> watcher checks every tool event                      [diagram-watch.ts]
     -> reads logged: trail rows, ledger (id, hash, bytes, note), saved with the reply
```

Files from the stat: `server/harness/diagram-folder.ts` (new, 54 lines), `diagram-watch.ts` (new, 153), `diagram-fence.ts` (new, 15; shared counterpart 25), `claude-session.ts`, `server/chat/runtime.ts`, `request.ts`, `providers/claude-arguments.ts`, `launcher.ts`, `ledger-store.ts`.

## Decisions (from the messages)

| Decision | Reason given or implied |
|---|---|
| Read a PNG-only folder instead of sending image blocks | Chips, thumbnails, a cap of 2 and token estimates all went away. The model reads pictures the same way for every route, and each read is a logged, checkable event |
| Reuse Investigate's `pathInside` | One path rule, already tested |
| Stop on any other tool, hooks, denials, outside paths, 13 tool events or the cap | Fail closed; a named cause lets the UI say why |
| Withheld diagrams are never copied | A Read of a withheld name cannot return content. A first request is answered; a repeat stops the turn |
| Reads go to the ledger and are saved with the reply | A visual claim has to survive a restart (the owner's ledger rule) |
| A bad saved picture can be replaced | The old `wx` write failed with EEXIST forever on a bad file |
| Diagrams come from the open note the page sends, checked server-side | The page cannot make the server read a note that is not in the project. The editor line must match |
| Grant endpoint is display only | Removing a chip must not change what the server honours |
| One box, shape from `start.profile` | Removes a mode switch the user had to understand. The plan card shows only when the server says more is needed |
| Clear the grant on a cap stop, read history from the record | Reading history through the grant check returned empty after the grant was cleared, which lost earlier turns |

## One chat box flow (`e3129a7`)

- Files or repo attached: plan, then card if `needsApproval`, approve, turn.
- Notes or diagrams only: review returns `needsPlan`, card only then. `plan_required` and `grant_mismatch` from the server reopen it.
- Client state in `conversation-model.ts` (83 lines, with `conversation-model.test.ts` 60 lines), view in `ChatPanel.tsx`, `PlanCard.tsx`, `ChatSessions.tsx`. `InvestigateView.tsx` shrank by about 90 lines.

## Rejected alternatives (UNVERIFIED which were weighed; the messages show what was removed)

- Image blocks with chips: removed.
- A mode switch between Chat and Investigate: removed.
- Trusting the page about which note is open: replaced by a server check.

## Tests named in the stat

`diagram-folder.test.ts`, `diagram-watch.test.ts`, `diagram-refs.test.ts`, `diagram-claims.test.ts`, `diagram-image-store.test.ts`, `harness-diagrams.test.ts`, `conversation-followups.test.ts`, `conversation-chips.test.ts`, `conversation-open-note.test.ts`, `conversation-model.test.ts`, and checks `diagram-chat.mjs`, `conversation-box.mjs`, `conversation-open-note.mjs`. A fake CLI fixture, `test/fixtures/harness-cli.mjs`, was extended in three of the commits; no live provider was used in tests (AGENTS.md rule 1).

## Risks

- The watcher's rules and the CLI flags are the fence. A new CLI version can change tool event names, which is why a version flag exists in Settings.
- The route depends on the fake CLI matching the real one. UNVERIFIED whether a live check was done in this session after the final commit.
