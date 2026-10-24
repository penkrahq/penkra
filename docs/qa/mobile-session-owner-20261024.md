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

## Backpressured relay writes

A later cancellation review held a relay write's completion after encryption,
then cancelled its HTTP request. `TunnelChannel.send` awaited the write directly,
so cancellation could not settle until the network write did. The reproduction
failed at the test runner deadline (one failed, six existing channel tests passed).
That wait would also hold an HTTP pump during phone-session cleanup. This is a
new mobile-path finding, not proof about historical Production stalls.

The relay now retains ownership of the irreversible write and the ordered cipher
gate; the request owns only its cancelable wait. Cancellation does not remove
already-written bytes or release their flow credit early. A later callback still
completes in order and the peer's ACK releases credit. A later write failure still
destroys the cipher pair. The actual failing writer preserves its original error
when channel shutdown cancels sibling waiters. An intermediate change relabeled
that original error as cancellation; the existing regression caught it, and it
was corrected without weakening the assertion.

The previously failing cancellation case now passes, including an ordered
subsequent cancellation frame and zero remaining flow credit after ACK. Additional
tests prove session close while a real HTTP response pump's relay write is held,
and fail-closed cipher destruction on a write failure arriving after cancellation.
The combined channel/session/paired-connection/HTTP/WS/relay socket matrix passed
**36 tests across six files**, none skipped. Final formatting, lint (zero errors),
workspace typecheck (11 tasks), and diff check passed. Test cleanup releases the
controlled write even on failure; no sleeps, polling or product timeout was added.
