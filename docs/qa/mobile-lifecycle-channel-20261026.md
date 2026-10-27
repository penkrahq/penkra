# Backend-owned remote lifecycle channel

The operator approved reusing the existing private desktop command pipe for
account, access, sleep and network lifecycle events on 2026-10-26. This source
change adds that channel and its account-work owner; it is not installed in
Production and does not yet mount RemoteLink in desktop/server startup.

## Contract and ownership

`remote.lifecycle.subscribe` requires the existing backend admin capability,
not only the ordinary App command token. The command pipe retains its existing
credential and skills operations. A second live lifecycle subscriber is refused.

The initial message is an authoritative snapshot, including after backend
restart. Each frame has a monotonically increasing revision. The host retains
one in-flight frame and one latest snapshot; intermediate pending snapshots are
coalesced. Concurrent desktop transitions share a completion promise, resolved
only when the newest state is acknowledged. There is no event-history replay,
polling timer, guessed deadline or unbounded lifecycle queue.

The backend account owner aborts and joins the old registration/relay/session
work before mounting replacement work. Starting replacement work is distinct
from waiting for network readiness: the latter must not hold the desktop ACK.
Wake/network events for the same owner reach its relay reconnect policy.
Access-off, suspend and sign-out close owned work. Failed cleanup retains its
ownership and cannot admit a new account.

Graceful release is explicit: after joining all work, the backend sends
`released`. Unexpected pipe closure is not that proof and fails an outstanding
transition. The host's `backendExited()` entry is reserved for the supervised
child's confirmed OS-exit handler, never a pipe close, health error or timeout.
That native proof can establish closure when a crashed backend cannot ACK.

The stream reader validates frames and ordering and uses the existing 128 KiB
private credential IPC ceiling per line. Decode failures do not echo input.
Snapshots do not contain cookies, device tokens or private identity keys.

## Reproduced sign-out integration issue

The existing sign-out callback invoked `onBeforeSignOut` without awaiting it.
A controlled test held that hook and observed `signOut()` already called. The
hook is now awaited. Cleanup failure does not claim sign-out success.

A second test exposed a new race during the added wait: an older sign-out could
clear a newer explicit sign-in. The existing authentication generation counter
now fences that continuation after cleanup. Both before/after tests pass without
timers or wording matching. This does not claim exhaustive coverage of unrelated
Better Auth network races.

## Verification

- Real command pipe and real backend reader: held cleanup blocks ACK; ordered
  account replacement; graceful disconnect joins its owner; restart receives
  current state; pending snapshots coalesce to the latest one.
- Abrupt pipe failure joins backend work but is not treated by the host as an
  ACK. An owned fixture backend is terminated and its actual exit is awaited
  before exercising the native-exit proof entry.
- Real local WebSocket relay: account B's connection is absent while account
  A's relay/session cleanup is held, and appears only after cleanup completes.
- Five account-owner unit tests pass, including failed cleanup, cancellation
  during replacement, access-off, sleep, sign-out and reconnect routing. Suspend
  lets the owned close send SLEEP before its transport is cancelled; actual
  power-monitor/SLEEP-frame integration is not claimed by this boundary test.
- Four desktop auth/command-pipe suites pass (25 tests). Ordinary App capability
  cannot subscribe to the lifecycle channel; neighboring operations still pass.
- Root formatting and lint pass (871 warnings, zero errors). All 11 typecheck
  tasks pass; the subsequent narrow desktop follow-up typecheck also passes.
  Targeted changed-file lint reports zero warnings/errors.

The first typecheck rejected `Promise.withResolvers` under desktop's ES2023 type
target. The host now uses a native Promise executor; the compiler target was not
broadened. The native child fixture initially used Bun's source-substituted
`__filename`; its corrected launcher forks the actually running compiled bundle
and races child readiness with real child exit instead of waiting indefinitely.

Reproduce from the repository root using the configured Node/Bun runtime:

```sh
mkdir -p .penkra/scratch/remote-lifecycle
bun build scripts/qa/remote-lifecycle.cjs --target=node --format=cjs --outfile .penkra/scratch/remote-lifecycle/qa.cjs
node .penkra/scratch/remote-lifecycle/qa.cjs
```

No Production process, bundle, database, login, relay deployment or backend
deployment was changed by this work. Full R4 assembly and device acceptance
remain governed by the root TODO; this channel's tests are not mobile end-to-end
acceptance evidence.

## Sleep edge and latest-state coalescing, 2026-10-27

A controlled `RemoteLifecycleHost` socket fixture held acknowledgement of the
initial snapshot, sent `suspend` with `suspended: true`, then `wake` with
`suspended: false`, and released the acknowledgement. The subscriber received
`snapshot` then `wake`; it never received `suspend`. Both transition promises
resolved after the wake acknowledgement. This follows the approved one-in-flight
plus latest-pending snapshot rule and demonstrates that it does not, by itself,
guarantee the separately required SLEEP frame on each suspend. This is a fixture
result, not proof of a historical live incident. No lifecycle behavior was changed.
