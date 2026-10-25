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
