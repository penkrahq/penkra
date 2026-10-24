# RemoteLink loopback HTTP evidence — 2026-10-24

`openLoopbackHttp` is the local HTTP leg of the approved mobile tunnel. It is not yet
a relay-connected mobile feature. It opens one loopback request per transfer using
the paired phone's local credential; callers own and close the transfer with the
Noise session. No Production state or running application was touched.

Request writes are serial and acknowledged after Node accepts each write. Response
bytes are pulled from the HTTP readable, not concatenated. Normal HTTP EOF leaves
the cancellation signal live so the tunnel can still transmit/acknowledge its final
packet. Failure, external abort, early iterator exit, or explicit close cancels the
transfer and its pending write. Redirects are not followed; cookies and connection
headers are not forwarded. Only existing approved paths can be requested.

## Verification

Disposable real HTTP servers on OS-assigned loopback ports, closed in test cleanup:

- 25 MiB upload, incrementally hashed on the endpoint; first bytes observed before
  request EOF; exact byte count/hash and auth/query metadata checked.
- 25 MiB download integrated with the existing 4 MiB send window. Acknowledgements
  withheld until the window blocks; byte accounting never exceeds the bound; ACKs
  resume the producer and the resulting hash matches. Test accounting includes the
  Noise tag, but this test does **not** encrypt packets or implement wire framing.
- Explicit cancellation releases a blocked window reservation and HTTP iterator.
- Cancelling one transfer does not cancel another request.
- Truncated response fails and cancels its transfer.
- Early 413 response arrives without waiting for upload EOF and remains readable.
- Concurrent writes, duplicate EOF and writes after EOF are refused.
- Redirect response is returned without a second request; private cookies excluded.
- Non-loopback/non-root/credential-bearing origins refused before network use.

Commands:

- `bun run --cwd apps/server test src/remoteLink/loopbackHttp.test.ts src/remoteLink/sendWindow.test.ts src/remoteLink/tunnelPaths.test.ts src/remoteLink/noise.test.ts`: **36 passed**, four files.
- `bun fmt`: passed. Later test additions formatted with targeted `bunx oxfmt`.
- `bun lint`: passed, zero errors (869 workspace warnings).
- `bun typecheck`: passed, all 11 tasks. Server typecheck rerun after test additions: passed.

No timers, sleeps, Production database, files, app restart, public deployment, or
phone UI setup used by these tests. No process-RSS bound was measured: the send
window's tracked bytes and pull suspension were tested, not total OS/socket memory.
The existing bounded server upload endpoint still reads its request body into
memory; this helper does not change that endpoint or duplicate its whole body.

## Source basis

The implementation uses Node's documented low-level HTTP request and async-readable
interfaces, with a one-use agent and explicit lifecycle ownership:

- [Node HTTP](https://nodejs.org/api/http.html)
- [Node readable async iteration](https://nodejs.org/download/release/v24.20.0/docs/api/stream.html#readablesymbolasynciterator)

This evidence covers the local HTTP primitive and its send-window integration,
not the tunnel controller, real encrypted envelope sizing, relay lifecycle, Swift
transport, or an end-to-end phone transfer.
