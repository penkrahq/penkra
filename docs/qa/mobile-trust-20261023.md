# Paired-phone trust and credential lifetime — 2026-10-23

Local source implementation of the approved R4 trust and natural-expiry rules.
No Production database was opened or migrated, and no app was rebuilt, installed,
restarted, or published for this work. This does not claim the relay lifecycle,
pairing dialog, or phone's production transport is wired end to end.

## Persistence and authorization

- Migration 214 creates `remote_devices` with a 32-byte public identity, unique
  local session reference, timestamps, and explicit pending-backend state.
- Allow creates the client session and phone trust in one SQLite transaction.
  A replacement revokes its previous credential in that same transaction.
  Notifications and connection interruption happen after commit, never while a
  database transaction can still roll back.
- Remove deletes the trust and revokes its credential atomically. An injected
  failed deletion leaves the original credential and live connection usable.
- Backend acknowledgements are keyed by phone **and session**. A delayed response
  from a previous Allow cannot clear a replacement's pending state.
- A fresh credential-service instance reconstructs the same unexpired token
  from persisted state; no additional phone bearer file or token table is needed.
- Natural expiry renews the existing client session for the existing 30-day
  lifetime. Concurrent callers obtain the same renewed credential. Owner,
  browser-cookie, wrong-subject, unknown, and explicitly revoked sessions cannot
  use paired-client continuation. This is internal-only, not an RPC.
- Verification binds signed claims to the current persisted session. A token
  replaced by renewal remains invalid even if the wall clock moves backwards.
- The scoped KK opener binds the Mac/phone IDs in the Noise prologue, authenticates
  the persisted phone key, and only then restores/renews its loopback credential.
  Pending-backend approvals are refused. Scope termination destroys the channel's
  ciphers. The bearer remains local; only the Noise reply leaves this layer.
- Transition logs contain device/session identifiers, not keys, tokens, message
  contents, or file bytes.

## Verification

Six focused test files cover the new auth/trust/Noise paths, migration replay,
and existing HTTP/WebSocket authentication (61 tests). The tests use disposable
SQLite fixtures, real local Noise handshakes, and virtual time, not live accounts
or Production state.

The new continuation tests first failed because continuation did not exist.
Iteration also caught and corrected a SQL-schema DateTime encoding mismatch.
A separate clock-rollback reproduction showed the pre-renewal token becoming
usable again without a persisted-claims check; the same scenario now rejects it.

Fault injection covers initial Allow, replacement after its trust write, and
Remove after revocation has begun. The checks verify rollback, one active paired
credential, preserved live connections on failure, and interruption on successful
Remove. Persisted public keys are exercised through the KK opener, not only
compared as standalone database values.

This is source-level and local fixture verification. It is not Simulator/device
or packaged-desktop visual QA.
