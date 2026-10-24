# RemoteLink encrypted envelope evidence — 2026-10-24

The operator approved `http.body`, `http.cancel`, and `ack {id,seq}` messages after
the streaming HTTP leg was committed. These source modules implement framing and
ordered encrypted sending; they are not yet mounted in the Mac lifecycle or Swift.

## Wire shapes

Each Noise plaintext is one uint32 network-order JSON byte length followed by that
many UTF-8 bytes. No trailing or concatenated envelopes. Its encrypted length,
including the 16-byte ChaChaPoly tag, must not exceed 65,535 bytes.

```json
{"t":"http","id":7,"method":"POST","path":"/api/attachments/upload?type=file","contentType":"application/octet-stream"}
{"t":"http.body","id":7,"seq":0,"body":"YQ==","more":true}
{"t":"http.body","id":7,"seq":1,"body":""}
{"t":"ack","id":7,"seq":0}
{"t":"http.res","id":7,"status":201,"headers":{"content-type":"application/json"}}
{"t":"http.cancel","id":7}
```

`http.res` sends response metadata once; response bytes use `http.body` in the
reverse direction. Every body has its own sequence starting at zero. An empty
final chunk without `more` signals EOF, including for empty bodies; producers need
no lookahead. ACKs identify consumed chunks, not an entire completed file.

The codec also defines the plan's `ws.open`, `ws.msg` (text chunks with seq/more),
`ws.close`, `viewing`, and request `error` envelopes. Path authorization remains in
the existing path resolver, not the codec. Receiver lifecycle/sequence validation
belongs to the owning request controller; the codec validates individual packets.

Unknown fields, unsafe numeric identities, invalid JSON/UTF-8, noncanonical base64,
wrong lengths and oversized packets are refused. Error messages contain no payload.
File chunk capacity is derived from the serialized empty envelope's exact byte
size and base64's 4:3 expansion, including sequence digit growth. It is not a guessed
payload size. Each source chunk is pulled lazily and split without concatenation.

## Cipher and flow ownership

One `TunnelChannel` owns one cipher pair and one send window. Data capacity is
reserved before entering the serialized cipher writer. Controls do not reserve
data capacity. A reservation is marked sent before dispatch, allowing a fast
receiver's ACK during the transport callback. Cancellation before encryption does
not consume a nonce. A failed encrypted write, bad ciphertext, invalid envelope or
unknown ACK closes both ciphers and the window. A caller must consume each received
body before sending its ACK and close the channel when its relay session closes.

## Verification

- `bun fmt`, `bun lint` (zero errors) and `bun typecheck` (11 tasks): passed.
- Focused tests across codec/channel/HTTP/window/path/Noise: **44 passed**, six files.
- 5 MiB body, real ChaChaPoly encryption in both directions, consumption ACKs and
  exact byte count across more than one window's worth of data.
- Full data window: controls pass; blocked data cancellation does not skip a nonce.
- Concurrent writes decrypt in order; encrypted write failure closes both ciphers;
  replay and unknown ACK close the receiver.
- Binary body round trip, lazy source pulls, empty EOF, maximum safe numeric ID,
  exact size including JSON/base64/prefix/tag, malformed fields and framing.

These tests use deterministic fixture cipher keys, not a fresh handshake. Existing
Noise vector/cross-language evidence covers handshakes separately. No relay socket,
Swift transport, actual phone, process-RSS bound, Production install, deployment,
or user-visible mobile feature is claimed by this verification.
