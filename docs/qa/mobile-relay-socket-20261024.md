# Mac relay socket — 2026-10-24

`RemoteRelaySocket` is a source-only R4 transport. It is not yet mounted to the
desktop's registration, pairing, settings or sleep lifecycle. No backend or
Production deployment is implied.

The socket authenticates with device-token and relay-version headers, rejects
URL credentials/query tokens, requires WSS except for loopback development, uses
the exact `/v1` path, disables redirects and compression, and applies the relay
v1 maximum message size before frame decoding. It accepts only binary frames.
The Node readable stream applies backpressure; frame dispatch is synchronous so
one phone's asynchronous work cannot hold the shared reader. Session owners
perform their own work and use the existing encrypted flow windows.

Writes complete from the Node stream callback, not from an added application
queue. The owner supplies an AbortSignal; abort closes the pending upgrade or
live socket and settles its reader. The socket does not retry, reconnect or add
an application heartbeat timer. The relay already owns heartbeat policy, and
`ws` handles protocol-level ping/pong. Lifecycle code will own reconnection.
Diagnostics include only event, byte count, close reason category and close
code. Callback failures cannot break socket ownership. HTTP upgrade rejection
retains its status without exposing response content or credentials.

Primary API check: [ws documentation](https://github.com/websockets/ws/blob/master/doc/ws.md),
plus the installed `ws/lib/stream.js` for text-versus-binary object-mode behavior
and pause/resume ownership.

## Verification

`bun run --cwd apps/server test src/remoteLink/relaySocket.test.ts
--testTimeout=5000`: **13 passed**, no skipped tests. Real local HTTP/WS peers
cover header auth, binary framing, an immediate incoming frame, normal close,
post-close write refusal, text/oversized/invalid-version rejection, abort while
open, abort during a stalled HTTP upgrade, ignored diagnostic callback failure,
HTTP 401, HTTP 302 without redirect following, and unsafe URL rejection.

The first stalled-upgrade fixture timed out after the client had already closed
all owned resources: event diagnostics showed that the fixture's raw server
socket received FIN but remained half-open. The fixture now ends its half when
the peer ends; no product retry or timeout was added. Temporary diagnostic prints
were removed. Final tests pass with events/promises, no sleeps or polling.

`bun fmt`, focused formatting after fixture correction, `bun lint` (zero errors;
advisory warnings remain), `bun typecheck` (11 tasks) and `git diff --check` passed.
This is not a deployed-relay or native-phone end-to-end test.
