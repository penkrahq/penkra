# P30: Codex local stop cleanup and unsubscribe evidence

## Implemented boundary

A controlled settlement error originally left the failed Codex context in both
the manager's session map and the shared transport's thread set. The new test
failed on that retained map entry before the change.

Stop now releases that context's gateway lease immediately. If native stop fails,
it removes the local context and its pending input records and clears its
temporary resources, while returning the original failure. It does not emit the
successful `session/closed` lifecycle event. Successful close uses the same local
detachment operation.

Detachment removes pending RPC requests only when that exact context still owns
the manager's thread entry. The replacement control installs another context and
request during failed settlement: cleanup leaves both alone. An unrelated peer
on the same transport is also retained; the account process is not stopped.

This is only local adapter cleanup. The runtime's permanent stopping state and
durable continuation retirement are not fixed by this commit. In particular,
there is still no new replacement admission after an uncertain stop.

## Pinned CLI distinguishes unsubscribe from unload

The committed provider manifest pins Codex 0.163.0. The generated
`ThreadUnsubscribeResponse` contains a status, with literals `unsubscribed`,
`notSubscribed`, and `notLoaded`.

A separate probe launched that exact installed 0.163.0 binary with an empty,
throwaway `CODEX_HOME` under `.penkra/scratch/p30-unsubscribe`. It initialized
app-server, created an ephemeral thread, unsubscribed, then requested
`thread/loaded/list`. It sent no turn, used no account credentials, accessed no
live Penkra database, and did not restart a desktop or its provider process.

Observed result:

```json
{
  "version": "0.163.0",
  "unsubscribe": { "status": "unsubscribed" },
  "stillLoadedAfterResponse": true,
  "notifications": [
    { "method": "remoteControl/status/changed", "atMs": 442 },
    { "method": "thread/started", "atMs": 759 }
  ]
}
```

The probe awaited an actual subsequent RPC response, not a guessed sleep. This
proves successful unsubscribe is distinct from immediate unload in the pinned
CLI; it does not establish when that CLI eventually unloads or how an active
turn settles. The scratch child exited and its isolated home and script were
removed.

[Official app-server documentation](https://learn.chatgpt.com/docs/app-server#unsubscribe-from-a-loaded-thread)
describes unsubscribe as removing the connection's subscription. It describes
`thread/closed` as a later unload after a no-subscriber inactivity grace period
(currently documented as 30 minutes). This is current documentation, not a
measurement of that grace period in the pinned version.

Penkra's `stopSession` currently awaits both unsubscribe work and `thread/closed`.
That conflates acknowledged detachment with provider memory unloading. No change
to that wait, new deadline, native identity reuse, or turn-completion semantics
was made in this commit. This finding must be reconciled with P30 before the
complete stop/replacement change is implemented.

## Verification

- New failed-stop reproduction: failed before the fix, passed after it.
- Both new controls (with/without an attached replacement): passed, no new skips.
- Codex manager and runtime files: 148 passed, one pre-existing opt-in live Codex
  test skipped because `CODEX_BINARY_PATH` was unset.
- After adding the exact native-ID/close-waiter assertion: both new cases passed.
- `bun fmt`: passed; final test-file-only formatting also passed.
- `bun lint`: zero errors, 870 existing advisory warnings.
- `bun typecheck`: all 11 tasks passed.
- Production, public release, provider versions and deployment state unchanged.
