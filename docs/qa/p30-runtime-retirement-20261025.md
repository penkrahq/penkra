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
