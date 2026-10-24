# Mobile authenticated session ownership — 2026-10-24

Source-only R4 primitives. No relay lifecycle is mounted in the desktop yet, and
no Production package, account service or relay deployment was changed.

## Ownership

`runPairedConnection` reads the phone's persisted trust record, completes KK key
proof, restores the loopback-only client credential, and runs the bridge inside
the existing authenticated-connection lease. Its scope owns both Noise ciphers.
Revoking the client interrupts the same lease used by other authenticated clients;
there is no mobile-specific bypass or separate revocation path.

`RemoteSessionBridge` owns that session's HTTP transfers, WebSocket streams,
encrypted flow window and viewing state. Incoming packets dispatch synchronously
in arrival order; background request work does not hold up control ACK reception.
Closing is idempotent, aborts the cipher channel immediately, closes all local
transports and clears viewing once. Protocol failure is confined to that session.
Diagnostics carry phone/session/request ids, transport, event and byte counts,
not bearer tokens, payloads, URLs, thread titles or contents.

## Startup race reproduced before correction

The initial uninstalled candidate called its bridge-registration callback only
after awaiting the handshake reply write and a database timestamp update. A peer
can receive that reply and immediately send encrypted DATA before either await
returns. A controlled reply callback completed the real phone KK handshake and
sent a viewing frame immediately: the receiver was still absent, and the test
failed (one failed, three existing paired-connection tests passed).

The callback is now named `onBridge` and registers the authenticated receiver
**before** writing the reply. Key proof and the client lease have already been
established at that point. Last-connected persistence remains after a successful
reply write. A failed reply still closes the registered bridge and releases its
lease. No input buffer, delayed retry, readiness guess or new UI is involved.
The same immediate-DATA test now passes.

## Wire format

`relayProtocol.ts` implements relay v1's 34-byte header, explicit OPEN mode byte
and Noise-sized payload ceiling. Fixed-byte tests cover both OPEN modes and all
other frame types, zero ids, exact maximum length, invalid mode/version/id and
oversized payloads. There is no import from the backend repository in shipped
code. A local cross-codec experiment imported both source codecs and compared
bytes and decoded records for all six types, both OPEN modes and payload sizes
0, 3 and 65,535: **21 cases passed** against the backend mobile branch's actual
`apps/relay/src/protocol.ts`.

## Verification

`bun run --cwd apps/server test src/remoteLink/pairedConnection.test.ts
src/remoteLink/sessionBridge.test.ts src/remoteLink/relayProtocol.test.ts
--testTimeout=5000`: **16 passed**, no skipped tests.

This includes asynchronous auth finalization, revocation after KK and a viewing
update, failed handshake writes, immediate peer DATA, real loopback HTTP and WS
closure, idempotent close, independently surviving sessions, forbidden envelope
direction and failed ciphertext authentication. Synchronization uses completion
events/promises, not sleeps or polling. The 5-second value is only the test
runner's failure deadline, not a product timer.

The Effect observer prerequisite is recorded in
`effect-observer-blocker-20261024.md` and commit `1966cf826`. These checks do not
claim historical Production stalls had that cause, nor claim full phone/relay/UI
end-to-end validation.

Final workspace `bun fmt`, `bun lint` (zero errors; advisory warnings remain),
`bun typecheck` (11 tasks) and `git diff --check` passed. The combined RPC/session
transport regression run passed 34 tests across five files with no skipped tests.
