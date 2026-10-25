# Desktop registration and explicit renewal, 2026-10-25

The operator approved renewing an already registered Mac's device token after a
successful explicit sign-in, using its existing identity key. Ordinary account
reads, initial relay opens and background relay rejection do not renew it.

`RemoteLinkRegistrationOwner` runs in desktop main. It sends the account cookie
directly to the configured account API's `POST /v1/devices`; neither that cookie
nor a caller-supplied device token is accepted over the backend pipe. The pipe's
register operation now takes only the expected account ID and returns the
validated credential snapshot after desktop has registered it. Existing pipe
cancellation is passed through to the HTTP request.

The owner serializes registration, cancels active/queued operations on account
invalidation, checks account identity before applying responses, and stores only
validated registration results in the existing OS-encrypted vault. Redirects are
not followed. Replies are bounded by the existing credential-response limit.
Failures expose static error codes and HTTP status, never raw bodies or secrets.
Private-key temporary buffers are cleared after deriving the public identity.

The explicit-authentication callback invokes renewal. Session reads do not.
Sign-in with no previously registered identity does not create a registration or
enable phone access. A callback received before desktop runtime initialization is
held until the owner exists; sign-out clears it and invalidates current work.
Shutdown cancels the owner. Sign-out invalidates pending authentication callbacks
so their late completion cannot trigger renewal.

## Evidence

- Nine real local HTTP registration tests: initial registration, ordinary reuse,
  explicit rotation with stable identity, unused-identity sign-in, 401/403/302/503
  with no retry or redirect and preserved prior credentials, account switch during
  response, cancellation of active and queued work, malformed response rejection.
- Public key derivation matches the Alice X25519 vector in
  [RFC 7748 §6.1](https://www.rfc-editor.org/rfc/rfc7748#section-6.1), using the
  private-key encoding specified by [RFC 8410 §7](https://www.rfc-editor.org/rfc/rfc8410#section-7).
- Existing vault tests verify encrypted persistence, identity guards and account
  isolation. Authentication lifecycle checks verify successful/failed callbacks,
  session reads, shell-only sign-out and ignored late completion.
- The late sign-out test initially failed because one auth callback timeout
  remained after sign-out. Callback timer ownership now clears it on sign-out,
  replacement and completion; the same exact zero-timer assertion passes.
- Real command-pipe checks verify backend-only authority and that a caller
  disconnect aborts an in-flight registration handler. Backend client checks
  verify the wire request carries the expected account ID, not a cookie or a
  device token supplied by the backend.

Desktop focused suite: 26 tests passed, no skips. Backend credential-client suite:
4 tests passed, no skips. Desktop native-helper/bundle build and controller-bundle
verification passed. Desktop tests use controlled events, not sleeps; their
promise gates use ES2023 constructors rather than changing the desktop target.

Final workspace verification passed: `bun fmt`, `bun lint` (0 errors; 870 existing
workspace advisory warnings) and `bun typecheck` (11 successful tasks).

This is source-only. No Production install/restart, real account registration,
backend deployment, version bump or push occurred. Full RemoteLink lifecycle,
Settings mounting and native-phone end-to-end QA are not proven by these checks.
