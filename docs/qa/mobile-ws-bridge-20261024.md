# Mac WebSocket bridge evidence — 2026-10-24

The updated TODO §7.5.9 approves ACK on chunk storage, a temporary phone receive
limit of 16 MiB, and observation-only server sizing until the planner selects a
shared enforced limit from Production measurements.

## Implemented source behavior

- One loopback WebSocket per remote stream, using the phone's local session bearer,
  trusted HTTP loopback origin converted to WS, and the existing allowed paths.
  Redirect following and compression are disabled. HTTP and WS reuse the same
  origin validator rather than duplicating that authorization boundary.
- Text messages use the `ws` object-mode readable stream, with one queued message
  before read backpressure. Complete messages are not coalesced into byte chunks.
  String writes remain **text** frames, not Buffer/binary frames.
- Outgoing message chunking measures JSON escaping, UTF-8 scalar width, prefix and
  authentication tag. It does not split surrogate pairs or accept isolated
  surrogate code units. Sequence numbers continue across messages on a stream.
- Incoming request chunks assemble to today's server request limit (2 MiB), not
  a newly invented outgoing reply cap. Stored chunks release credit; final writes
  wait for local socket consumption. A failed/closed stream drains already received
  chunks without leaking their shared-window credit. Close confirmation forgets
  the terminal stream; owner close cancels local sockets and waits for owned tasks.
- Separate stream write queues and response pumps do not block dispatch of other
  streams/ACKs. Metadata callbacks include only stream ID, phase and byte counts.
- `WsTextReceiver` supplies the bounded reassembly behavior used by the bridge and
  by a Node reference test for the approved temporary mobile cap. This does not
  claim the Swift receiver is already wired.

## Verification

`bun fmt`, `bun lint` (zero errors) and `bun typecheck` (11 tasks) passed. Targeted
lint on eight new WS files: zero warnings/errors.

`bun run --cwd apps/server test src/remoteLink/wsBridge.test.ts
src/remoteLink/wsTextChunks.test.ts src/remoteLink/wsTextReceiver.test.ts
src/remoteLink/httpBridge.test.ts src/remoteLink/loopbackHttp.test.ts`:
**23 passed**, five files.

Cases include real disposable HTTP+WS endpoint text/Unicode round trip, multi-packet
reply, bearer header, forbidden path before network access, JSON control-character
escaping, UTF-8 boundaries, empty text, sequence digit growth, typed assembly
overflow, and an actual encrypted message larger than the 4 MiB transit window
completing with ACK-on-storage. Affected HTTP tests were rerun after extracting
the shared origin validator and exposing the existing fixture's HTTP server to WS.

No new enforced outgoing server cap, retry timer, fallback, compatibility route,
Production install/database access, public deployment or Swift UI change. The
bridge is not mounted to a real relay lifecycle yet. Tests do not prove complete
R4/R5, physical-phone operation, process-RSS bounds, or a day of Production data.
