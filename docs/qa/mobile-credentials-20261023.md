# RemoteLink desktop credential boundary — 2026-10-23

Implemented locally under the operator-approved OS-encrypted-storage direction.
No release, installation, backend deployment, or Production restart is included.

Desktop main owns `RemoteLinkCredentialVault`. It uses the existing Electron
`safeStorage` encryption callbacks and existing startup refusal when OS encryption
is unavailable. It does not use the raw-file `ServerSecretStore`. On macOS,
Electron's encryption key is protected by Keychain:
<https://www.electronjs.org/docs/latest/api/safe-storage/>.

The encrypted record contains the static private key and optional registry device
ID/token. Its path is scoped by the configured account-service URL and account ID.
Concurrent mutations serialize; writes sync the temporary file before rename and
sync the directory entry. Removal syncs the directory. An existing record that
cannot decrypt or validate is an error, never an implicit new identity. Register
and remove require the same identity, so a delayed operation cannot change a
replacement identity. Credential creation alone does not enable phone access.

The four `remote.credentials.*` methods are on the existing private command pipe,
require its backend-only capability, and use the account resolved in desktop main.
They are not renderer RPCs or agent commands. The Node client validates correlated
responses, bounds input with the existing credential-response ceiling, supports
cancellation, and does not propagate credential-bearing schema diagnostics.
Managed Codex, Claude, and OpenCode child environments exclude pipe credentials.

## Local verification

- Desktop focused tests: vault, runtime composition, and command-pipe tests passed
  (14 tests). Covered encrypted persistence/reopen, concurrent creation, account
  and service isolation, token persistence, stale-identity rejection, removal,
  corrupt-storage refusal, and rejection without backend authority.
- Server focused tests: desktop credential client, existing Noise vectors,
  provider credential broker, provider child environment, and session credential
  service passed (35 tests). The socket fixtures use disposable scratch roots;
  no account session, provider, or live database is involved.
- Existing default session expiration is reproduced with a virtual clock: a
  phone-labeled client session expires after 30 days. No production behavior was
  changed by this reproduction. The pairing plan must specify how natural expiry
  differs from explicit revocation before automatic renewal is implemented.
- `bun fmt`, `bun lint`, and `bun typecheck` passed (869 pre-existing lint
  warnings, zero errors; all 11 typecheck/build tasks succeeded). The first
  typecheck exposed a missing account-service argument in the isolated App test
  host; the host now supplies its own test-only service scope.

These are boundary and source checks, not end-to-end phone-access QA. Registry
registration from desktop, relay lifecycle, trust/session transactions, tunnel,
and the planner's UI wiring are not claimed complete by this evidence.
