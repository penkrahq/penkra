# Account-owned mobile trust

The operator approved keeping paired phones saved but inactive while another
Penkra account is signed in, restoring the original account's saved pairings on
return. Switching accounts is not removal or revocation.

## Observed boundary

Desktop credentials already use the account-service URL and account ID as their
storage scope. The original `remote_devices` table had only a phone device key;
its store read every row. Registry reconciliation removed completed local
pairings absent from its current registration's remote pairing list.

A controlled isolated SQLite test constructed two stores against one database.
After the first stored a phone, the second returned that same phone instead of
an empty list. This failed before the change. It demonstrates the unscoped store,
not a historical live account-switch incident: the RemoteTrustStore layer is not
yet mounted by the production backend lifecycle.

## Implemented ownership

Every store now requires an explicit immutable owner: account-service URL,
account ID, and registered Mac device ID. JSON encoding of that tuple is the
persisted scope key; it has no delimiter ambiguity, default account, inferred
owner, or fallback. Every read and mutation includes it. The database key is
`(scope_key, device_id)`; session IDs remain globally unique.

Registry reconciliation receives a bound store and cannot read/delete another
owner's trust. Pairing and paired-session entry reject a Mac registration that
differs from the store's owner. Pair/remove diagnostics include the Mac device
ID without tokens or identity key material.

Migration 215 replaces the unused unscoped table only when it is empty. An
unexpected populated table causes a transactional error, preserving its rows;
it never guesses an account or deletes unknown trust. This migration is not
installed in Production. Any package containing it must first verify the actual
target through the canonical update/preflight procedure; no live SQLite access
is permitted. The previous migration 214 remains unchanged.

The mounted lifecycle still needs to join closure of the old relay/session scope
on sign-out or account switch. Saving scoped rows alone is not a claim that this
full lifecycle or the mobile app is complete.

## Verification

Tests cover independent account IDs, account-service URLs, and Mac device IDs;
lookup, removal, replacement and stale session writes stay within the scope.
Returning to the original owner finds the original session, and removing the
other owner's same-ID phone does not revoke it. A real HTTP reconciliation for
another account makes only its GET and leaves the original phone intact.

Migration tests cover the composite non-null key and rollback/preservation of
unexpected unowned rows. Existing Allow/Remove atomicity, Noise pairing, live
session revocation and registry race tests remain enabled. The final six-file
matrix passed all 47 tests (19.57 seconds). Workspace formatting,
lint (871 warnings, zero errors) and all 11 typecheck tasks passed.

No Production bundle, database, credentials, backend deployment or relay
deployment was changed by this source work.
