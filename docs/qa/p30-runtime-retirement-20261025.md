# P30: native continuation retirement

## Reproduced defects and boundaries

The three-provider runtime reproduction failed before implementation: a failing
adapter stop left the owner permanently `stopping`. Cancelled-start cleanup had
the same failure. Production logged the corresponding `ThreadRuntime.ensure`
refusal for Claude thread `477ace2d-1347-49be-a074-0d2e03c9c189` at
2026-10-25T15:45:41.228Z. The original cleanup cause was not recovered from that
owner before Production restarted. This record does not attribute that Claude
failure to Codex's unsubscribe protocol.

The earlier controlled Codex routing probe and real pinned-CLI unsubscribe probe
are recorded in `p30-stop-investigation-20261025.md` and
`p30-stop-detachment-20261025.md`. The operator approved fresh native
conversations after unconfirmed termination and local detachment on unsubscribe
acknowledgement, without equating acknowledgement with provider termination.

## Implemented ownership boundary

- Failed native cleanup fences its old lifecycle generation. The local owner no
  longer retains a permanent `stopping` refusal.
- Before a replacement can start, the per-thread lifecycle operation joins
  already-admitted canonical native writes, clears `threads.provider_session_id`
  through the managed persistence callback, removes the process-local binding,
  and invalidates outstanding old dispatch results. It preserves the Penkra
  thread, selected Connection, native storage root and transcript items.
- Retirement has explicit `none`, `pending`, and `committed` states. Failed
  persistence blocks native admission, rather than guessing it succeeded. A
  later admission attempts that pending persistence once; there is no timer or
  automatic retry loop. The original cleanup failure is still returned/logged.
- The existing canonical resolver observes the cleared native session ID and
  requests transcript reconstruction on the next send. It does not resume the
  retired native conversation, even if an earlier selection object retained the
  old session ID.
- Canonical event commits and retirement share per-thread locks. Output fan-out
  occurs outside those locks. Multi-thread delta chunks retain one ordered batch;
  their existing participating thread locks are acquired in sorted order. There
  is no new global lifecycle lock or extra per-delta transaction.
- Clearing a cursor no longer holds the binding-write lock while invoking native
  disposal. This preserves lock order when failed disposal itself must retire
  the binding.

The log `provider.session.native_termination_unconfirmed` carries thread,
provider, actual published generation, stop reason and failure. A repeated
persistence attempt cannot masquerade as a confirmed native stop.

## Provider-specific behavior

Codex no longer owns a `thread/closed` waiter for local stop. It accepts only the
three structured unsubscribe statuses emitted by the pinned protocol. A terminal
notification received while stopping records proof only for its exact native
conversation and turn. Local unsubscribe without proof that the active or
pending turn ended returns an unconfirmed-stop failure, triggering durable
retirement. No timeout is used to guess completion. Queued native turn/review
starts recheck their exact context after waiting, so an old queued operation
cannot execute after stop. The shared account process is not killed.

OpenCode no longer ignores a native abort error. Its event scope and gateway
lease close even when abort fails, the exact local context is removed, and the
failure reaches retirement. Successful and repeated stops remain idempotent.

Claude's existing supervised process-tree exit proof remains authoritative.
Logical retirement does not discard an unproven OS process owner. Its adapter
still proves old process exit before spawning another. An actual unresolved
process-ownership error is not hidden by the new runtime state.

## Verification and corrections during implementation

- All three failed-stop reproductions and cancelled-start cleanup pass after the
  change. A held retirement prevents same-thread replacement while a peer starts.
  Failed persistence cannot admit native work; a subsequent admission can retry.
- A held old canonical event completes before retirement; an old-generation
  event after replacement is rejected. The peer thread remains independent.
- Three unsubscribe-without-unload cases failed before removal of the close
  waiter. Exact, wrong-conversation, wrong-turn and absent terminal proof are
  checked independently. Pending and queued native starts each had a failing
  reproduction before their guards.
- The OpenCode abort-error case failed because the error was swallowed; it now
  fails explicitly while removing local routing. Existing native teardown,
  cross-account, idle, event and resume tests were retained.
- An early implementation split interleaved delta runs by thread. That was
  corrected to preserve the existing transaction batch. The first batching test
  used individual PubSub emissions, which produced individual chunks and did not
  establish a shared-batch result. Its replacement supplies one explicit native
  stream chunk and checks exact event order and one commit callback.
- The unchanged validation decoder's current Effect formatter reports expected
  provider literals and the field path, not the submitted invalid value. A
  standalone decode and the unchanged HEAD decoder establish this distinction.
  The old test's text expectation was corrected to assert that provider path and
  the exact allowed alternatives; input rejection was not relaxed.
- Seven-file provider matrix before the final queued-start/batching follow-ups:
  450 passed, one existing opt-in live Codex test skipped. The added real-SQLite
  admission file passes all 13 cases, including all three provider retirements
  preserving history. Follow-up results are recorded in the commit body.
- Root formatting, lint (zero errors) and all 11 type-check tasks passed; changed
  server/web projects are rechecked after final follow-ups. No live Production
  database was opened, copied or edited by this investigation.

These checks establish the reproduced local mechanisms. They do not prove every
historical stall had this cause, force an unconfirmed provider-side tool to stop,
or demonstrate an active real-CLI interruption race. Local package installation
and readiness are separate evidence, not implied by these source tests.

Final follow-up: the queued-start ownership guard exposed two old manager test
harnesses which mocked session lookup without registering their context. Both
harnesses now register that exact context; the production guard remains intact.
The final manager run passed 145 tests with one existing opt-in skip, the service
file passed 83, admission passed 13, and the four renderer files passed 23.
Changed server/web type checks passed; final lint reported zero errors.

## Local package transaction

The Developer ID signed 0.14.6 candidate built from source `01036954e`, with
required Apps 0.2.10 at the locked commit and digest. Its app.asar SHA-256 is
`849be2c0e9cd9fee368bd2008ac49707815e2f4f669281a2881f4cf5a75039e9`.

The first canonical updater (`20261025-104333-621629`) incorrectly treated its
own migration-log parser error as a candidate failure. The actual logfmt event
has a repeated `message` field containing JSON-quoted JSON. The candidate had
successfully applied migration 214 and subsequently logged `Penkra running`.
The attempted old-app rollback refused schema 214, correctly protecting data.
The updater recovered the exact snapshot created by that candidate launch,
preserved the failed database and bundle, and verified the restored database
(598 threads, 798,294 items). Recovery finished with old app/backend
58894/58903, port 54546 and `/status` migration `ok`, independently rechecked
after the launch helper exited. The first updater then exited. This is not a
successful installation of P30.

The canonical updater instructions now explicitly require preflight against the
real logfmt event, preserving repeated keys and decoding both quoting layers,
persisting rollback identity before verification, and distinguishing observer
failure from app failure.

The second attempt (`20261025-105513-206287`) passed parser preflight but
failed before candidate launch on unsupported system-Python `KQ_FILTER_USER`.
It restored the old bundle, ran no migration, and verified old app/backend
60463/60469 and healthy status after helper exit. The launcher contract now
requires the actual monitor's HTTP wake path to be tested before shutdown,
using a socketpair with `KQ_FILTER_READ` rather than unsupported user filters.

The third canonical attempt (`20261025-105821-397927`) succeeded. It tested the
actual parser and monitor, verified the closed Production database, installed
the exact candidate archive, saved and verified this launch's v213-to-v214
snapshot, and obtained healthy 0.14.6 status from port 58616. App/backend
61934/61959 remained alive and readiness was independently checked after the
launch helper and command session exited. The signed archive hash above was
independently checked again against `/Applications/Penkra.app`.

The slow startup after migration was measured rather than treated as failure:
the SQLite setup runs `VACUUM` after newly applied migrations numbered >=201.
The native sample at 17:02:05Z captured `StatementSync::Run` and database
reads/writes during that interval; readiness followed at 17:02:55Z. No timeout
or forced restart was used for this work. This evidence does not establish
that ordinary no-migration startup has the same cost.

The initial visual check was blocked by the locked Mac. At 17:05 MDT, after
reopening the unchanged installed app following the separately diagnosed popup
crash, Computer Use showed Strategy's transcript, live Working/Thinking output,
tool rows, Stop control, sidebar and Apps. Its backend reported healthy 0.14.6.
This verifies the installed live-thread UI, not an induced failed-stop race in
Production; the failure mechanism is established by the controlled tests above.
