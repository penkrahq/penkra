# WebSocket flow/reassembly review — 2026-10-24

This is investigative evidence, not a second roadmap or a selected product fix.
The approved HTTP request controller was committed as `d61b8863f` before this review.

## Direct source facts

- `nodeHttpServer.ts` configures the server receiver's `maxPayload` as
  `MAX_WEBSOCKET_MESSAGE_BYTES = 2 * 1024 * 1024`. This limits incoming client
  messages, not the server's outgoing replies.
- `RPC.swift` uses `URLSessionWebSocketTask.receive` and JSONSerialization on the
  complete result. It does not explicitly set `maximumMessageSize`.
- The roadmap limits Noise ciphertext packets to 65,535 bytes and unacknowledged
  bytes to 4 MiB. It says WS messages are reassembled by ID, but does not set a
  complete mobile RPC reply-size limit or a reassembly-storage policy.
- A transit window does not by itself bound storage already acknowledged into an
  application reassembly buffer. It is a different resource boundary.

## Controlled result

The new `tunnelChannel.test.ts` case constructs a valid JSON object preceded by tab
whitespace at exactly the existing 2 MiB WS request limit. Outer JSON escapes the
tabs; packet metadata and Noise tags add further bytes. With real cipher pairs
and the hypothesis of withholding ACKs until the final WS chunk, the sender blocks
at its 4 MiB window **before** the final chunk is delivered. The receiver has an
incomplete message and cannot trigger its proposed whole-message ACK. The test
asserts the blocked reservation and incomplete message, then closes the fixture;
it does not use sleeps, polling, or a timeout as proof.

This is an edge-case proof of the mechanism, not a claim that an existing user's
conversation stalled this way. Normal compact RPC JSON is not claimed to exhibit
the same expansion. The test's cleanup assertion initially expected `closed`;
actual channel close aborts its signal first and correctly yields `cancelled`.
That expectation was corrected without changing product code or the blocking
assertions.

## Research

- [RFC 9113 §5.2](https://www.rfc-editor.org/rfc/rfc9113.html#section-5.2)
  distinguishes connection/stream flow control and requires prompt processing of
  control frames to avoid deadlock. This is supporting design research, not a
  claim that Penkra implements HTTP/2.
- [RFC 6455 §5.4](https://www.rfc-editor.org/rfc/rfc6455.html#section-5.4)
  specifies ordered fragmentation and control-frame handling for a WebSocket.
  Native fragmentation is available for the Mac-to-loopback leg; it does not
  make Swift's complete JSON receive/parsing buffer disappear.
- [Apple maximumMessageSize](https://developer.apple.com/documentation/foundation/urlsessionwebsockettask/maximummessagesize)
  limits cumulative continuation-frame buffering. `receive` returns a complete
  message. No undocumented platform default is asserted here.
- [ws documentation](https://github.com/websockets/ws/blob/master/doc/ws.md)
  and installed `ws/lib/websocket.js`/`stream.js` were inspected for receive limits,
  fragment writes and pull-based read buffering. Their library defaults are not a
  substitute for an approved Penkra reply-size policy.

The plan needs to distinguish chunk-consumption ACKs from the maximum complete RPC
message the mobile JSON parser may assemble. Silently treating the Mac's incoming
2 MiB request limit as an outgoing reply limit could reject replies desktop clients
currently accept. No such reply limit or whole-message ACK rule was installed.
