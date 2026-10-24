# RemoteLink HTTP request controller — 2026-10-24

`RemoteHttpBridge` connects the approved encrypted HTTP envelopes to the existing
loopback HTTP primitive. It is scoped to one paired phone's local session bearer;
the remote caller never supplies an origin or Authorization header. Each upload
serializes its own writes, while response pumps and unrelated requests run
independently. The relay dispatcher must call in arrival order without awaiting
one request's consumption before dispatching unrelated requests/ACKs.

Response headers are sent once, followed by lazy body chunks under the channel's
existing flow window. GET has no upload stream. POST ends on its final body chunk.
Paths still pass the existing allow-list. Cancellation closes only that request's
HTTP socket; closing the owner closes all local requests and waits for their tasks.

Chunks received before a cancellation are consumed or discarded and ACKed. An
early HTTP response or HTTP failure retains enough request state to drain later
in-flight upload chunks through EOF/cancel. Those discarded bytes are ACKed too:
otherwise failed uploads could accumulate reserved bytes in the shared window.
Nothing is retried. Ordinary HTTP/path failures return a request error, not a
session-wide failure. No payload or credential is logged. The observation callback
reports request ID, phase and byte counts; `response-sent` means EOF dispatched,
not an assertion that the phone has acknowledged it.

## Evidence

Disposable real HTTP endpoints and a pair of real Node Noise ciphers, with
WebSocket-like independent write completion and incoming consumption:

- 5 MiB encrypted upload reaches the endpoint with exact SHA-256/byte count and
  the scoped bearer; its HTTP 201 response streams back and both windows drain.
- Early 413 response: another 5 MiB of in-flight upload chunks drain and are ACKed
  without inventing an additional upload error.
- Abrupt HTTP connection failure: remaining upload chunks drain and are ACKed,
  and a second request succeeds on the same encrypted session.
- Cancellation closes the affected real socket while another request completes.
- Forbidden path causes zero endpoint accesses; a following allowed request works.

Tests: `bun run --cwd apps/server test src/remoteLink/httpBridge.test.ts
src/remoteLink/loopbackHttp.test.ts`: **14 passed**. The HTTP fixture was extracted
and reused instead of copying its socket cleanup.

Formatting and lint passed. Full workspace typecheck initially caught an exact
optional test-fixture field mismatch; the fixture type was corrected and server
typecheck passed. No test failure or skip was suppressed. Targeted lint: zero
warnings/errors. The final workspace typecheck also passed.

This controller is not yet mounted to a real relay socket or Swift transport.
It does not change the existing endpoint's bounded body reader, per-file limits,
or user-visible upload UI. No Production app, live database, deployment, or real
phone was touched. These results do not claim full mobile R4/R5 completion.
