# RemoteLink tunnel boundaries — 2026-10-24

Implements the approved send-window and route boundaries from TODO §7.5. This is
local source work, not an installed or end-to-end mobile tunnel.

`TunnelSendWindow` reserves the exact encrypted chunk size before dispatch. It
waits on consumption acknowledgements when the approved 4 MiB window is full;
it has no timer, retry, or payload queue. Pull-based sources await a reservation
instead of preloading a body. Each chunk stays within Noise's existing 65,535-byte
message limit. The window is not a file-size admission limit.

Reservation, dispatch, and acknowledgement are distinct states. An unsent
reservation can release capacity; a dispatched chunk cannot release capacity
without its acknowledgement. Unknown, premature, or duplicate acknowledgements
fail rather than fabricating capacity. Cancellation removes a waiting producer;
closing the connection rejects waiters and releases all accounting. A stale
reservation cannot change a replacement with the same identifiers. ACK control
messages do not wait behind the data window, and capacity must be reserved before
taking the Noise writer, avoiding a full-window acknowledgement deadlock.

`resolveTunnelPath` reuses current desktop route constants: bootstrap/feature
WebSockets, GET attachments, POST attachment upload/cancel, and POST voice upload.
It returns only a relative path. The bridge retains authority over the actual
loopback origin and bearer. Absolute URLs, alternate hosts, unrelated paths,
wrong methods, control characters, owner-token queries, and extra WebSocket
query capabilities are refused. Existing negotiation and handler-level validation
remain authoritative for their values and request metadata.

Focused checks exercise exact-window saturation, acknowledgement-driven progress,
blocked-producer cancellation, unsent cancellation, stale leases, close with
multiple producers, invalid chunk sizes, and the permitted/forbidden path matrix.
Existing Noise vector/size tests are included because the message-limit constant
is now shared, without changing its value.

No real HTTP upload/download, Swift transport, relay connection, Simulator, or
visual QA is claimed by these utility tests. In particular, this evidence does
not yet prove the full streaming tunnel's memory behavior.
