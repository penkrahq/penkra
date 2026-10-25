# Relay reconnect verification, 2026-10-25

The operator's TODO 7.5.10 supplies the policy. The remote relay cannot emit a
local backend-ready event while disconnected, so it does not reuse P18's local
backend reopen mechanism.

`remoteLink/reconnect.ts` owns one connection attempt at a time. Only a confirmed
transport failure schedules full-jitter backoff: 0–5 seconds initially, doubling
to a 30-second ceiling. Wake, network-path, sign-in and access-enabled events
cancel the current attempt or delay, reset backoff, and reconnect after the old
attempt releases its resources. Consecutive events during teardown coalesce.
Authentication/protocol rejections wait for a lifecycle event without a timer.
Closing the owner cancels its current attempt or wait and awaits cleanup.

There is no idle timer, ping-based stall inference, agent interruption or button.
The attempt callback must finish resource cleanup even when aborted. Unexpected
callback errors escape through `finished`, rather than being silently classified
as a network outage and retried. Diagnostic callbacks do not own the lifetime.

Eight controlled-clock tests pass without real sleeps. They cover the complete
backoff sequence and cap, a live connection remaining untouched over simulated
time, all four reset events, both terminal rejection types, timer cancellation,
ordered teardown, simultaneous events and no restart after close. These are
new-feature acceptance checks, not evidence of a historical Production fix.

Verification: `bun run --cwd apps/server test src/remoteLink/reconnect.test.ts`
(8 pass, no skips); `bun fmt`; `bun lint` (0 errors, 869 existing advisory
warnings); `bun typecheck` (11 tasks successful). This owner is source-only and
not mounted in the desktop lifecycle yet. No Production installation, network
deployment, native phone reconnect implementation or end-to-end pairing is
claimed by these results.

## Real transport binding

`RemoteRelayConnection` binds that owner to the real `ws` transport and waits for
session cleanup before replacement. HTTP 401/403 are authentication rejection;
426, invalid configuration and structured protocol failures are protocol
rejection. WebSocket protocol/data/policy/extension close codes also stop retries.
Unknown callback defects escape through `finished`, not the network retry loop.
Parent cancellation removes its listener and joins teardown.

A real oversized-frame test exposed a classification defect in the uninstalled
transport: `ws` rejected the frame before our decoder, but its error handler
called it a connection failure. The new owner therefore scheduled a retry. The
test failed with `waiting` instead of `rejected`. The socket now preserves the
library's documented structured receiver-error codes as protocol failures; no
message matching or prefix guessing. The same test passes. Existing oversized
transport expectations were changed to assert the corrected exact category,
not broadened to accept either category.

Primary reference: [ws error codes](https://github.com/websockets/ws/blob/master/doc/ws.md#error-codes),
also checked against the installed 8.21.0 receiver source.

Combined real socket, connection-owner and controlled-clock suite: 28 passed,
no skips. This includes real HTTP rejection, text/oversized frames, a held
cleanup that prevents replacement, parent cancellation and an already-cancelled
owner making no connection. It does not claim the complete desktop lifecycle
or native transport is mounted.

Real-binding verification also passed `bun fmt`, `bun lint` (0 errors; 869 existing
advisory warnings) and `bun typecheck` (11 successful tasks).
