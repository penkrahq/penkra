# Mobile relay / Noise verification — 2026-10-23

Source-only implementation after published 0.14.6. No version change, provider
runtime update, public deployment, real account mutation or Production restart.

## Implementations

- Mac: `apps/server/src/remoteLink/noise.ts`, limited to XX and KK with X25519,
  ChaChaPoly and SHA256, using pinned Noble curves/ciphers/hashes 2.4.0.
- Phone: `penkra-app/PenkraMobile/Noise.swift`, using CryptoKit. XcodeGen adds
  that source to the iOS app; its UI and current transport are unchanged here.
- Relay: `penkra-backend-mobile-client-auth/apps/relay`. Backend documentation
  `docs/mobile-relay.md` defines the frame contract and verification details.

Both crypto implementations follow Noise revision 34, refuse invalid state and
authentication failures, preserve monotonically increasing transport nonces,
enforce the Noise message limit, and rekey after 2^20 transport messages. Rekey
does not reset the nonce. A failed cipher cannot resume accepting messages.
Repeated `finish()` calls return the existing transport, never fresh nonce-zero
ciphers. The pairing code uses HKDF-SHA256 with the handshake hash as input,
empty salt, `penkra-sas` info and 32-byte output, taking the first big-endian u32
modulo one million and padding to six digits.

## Evidence

- Seven Node tests passed, including published XX/KK vector comparisons for every
  ciphertext and final handshake hash, wrong prologue/static key, replay,
  invalid state, truncated/low-order keys, size limits and explicit rekey.
- The same two published vectors and all 12 ciphertexts matched in Swift.
  Fixture provenance and public-domain license are recorded beside the fixture.
- Cross-language command (from the desktop root):

  ```sh
  bun scripts/verify-mobile-noise.ts /absolute/path/to/penkra-app /absolute/path/to/penkra-backend-mobile-client-auth
  ```

  This compiles the actual phone crypto source into a local test peer, creates
  disposable PostgreSQL and the actual relay container, and tests Swift as the
  phone initiator against Node as the Mac responder for both XX and KK. Hashes,
  peer identities and pairing codes match. Encrypted payloads pass in both
  directions; explicit rekey and Swift replay rejection pass. Relay logs contain
  neither fixture plaintext nor device bearer values. The Node adapter carries
  the Swift peer's bytes over WebSockets; this does not claim that the phone's
  application transport or pairing UI is connected yet.

- The iOS Simulator target builds successfully with signing disabled. Existing
  `Store.swift` capture warnings are unrelated to the added crypto source.
- Workspace format/lint/type checks pass after correcting the QA script's
  workspace dependency/file-list declarations. Lint has 0 errors and the same
  869 existing warnings. No checks were weakened to pass.

The explicit rekey operation is covered; a million-message automatic-rekey load
test and independent cryptographic audit were not performed. This is not a claim
of a completed mobile app or externally audited security.

The runners remove their own database/container/network/image and generated
cross-language binary. No QA app backup was created.
