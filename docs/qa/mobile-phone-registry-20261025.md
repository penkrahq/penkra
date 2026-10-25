# Phone registry ownership, 2026-10-25

`makeRemotePhoneRegistry` implements the approved Allow/Remove and reconnect
reconciliation rules over the existing trust store and real device-token HTTP
client. Local trust commits and revocation do not wait for network operations.
Remote writes are ordered per phone. Different phones do not share a network
lock. The previously provider-local keyed lock was moved unchanged to the
server's `keyedLock.ts`; all three provider consumers now use that one utility.

Allow commits the local credential and pending-backend marker first. A failed
POST leaves that marker for the next connection's reconciliation. Remove revokes
and joins local sessions first, then attempts DELETE. Reconciliation reads the
backend pairings to retry failed deletes without an in-memory or durable extra
queue. A completed local pairing absent from the backend is removed, not silently
recreated. Local generations captured before the backend read prevent a stale
response from revoking a newer Allow. Trust-store removal can compare the exact
credential generation inside its mutation boundary.

## Reproduced implementation defect

The initial new owner held the phone lock around local mutation plus POST. With
POST deliberately held by the real local HTTP server, a subsequent Remove could
not revoke an already-running authenticated local session. The controlled test
hit its 10-second runner deadline. This was source-only, never installed.

Only remote writes are now serialized. The same test observes the live session's
finalizer and absent local trust while the POST remains held, then releases POST
and verifies remote POST-before-DELETE order. It passes. A new Allow that overtakes
a pending Remove is protected by checking current trust before DELETE. The
generation check protects local reconciliation deletion from the same race.

## Verification

Six new real-HTTP/in-memory-SQLite checks cover failed POST persistence and retry,
failed DELETE plus owner recreation, backend removal, delayed stale GET versus a
new Allow, old DELETE versus a new Allow, cross-phone independence, and immediate
local revocation during blocked POST. Existing trust and provider lifecycle checks
also passed: 17 tests across three files, no skips. The trust test additionally
verifies stale-generation removal leaves the replacement credential valid.

`bun fmt`, `bun lint` (0 errors; 870 workspace advisory warnings), and
`bun typecheck` (11 tasks successful) passed. No live Production database was
opened, copied, or changed. Test databases are isolated in memory; config fixture
directories are scoped and cleaned by their existing layer.

This is not an installed feature or an end-to-end pairing claim. Desktop account
registration, lifecycle/UI mounting and native phone wiring are not established
by these checks.
