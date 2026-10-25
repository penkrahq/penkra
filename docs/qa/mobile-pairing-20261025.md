# Encrypted pairing and consent ownership, 2026-10-25

The operator approved returning the phone to the Mac chooser with its existing
error banner when registry completion fails, retaining the pending grant, and
sending an explicit encrypted expiry result at the Mac's no-answer deadline.

`RemotePairingApprovals` owns requests independently of renderers. Each phone has
at most one pending request; replacement cancels the old request and its timer.
The existing single dialog observes requests in arrival order. Only the currently
displayed request ID can be answered; stale answers do nothing. Each request has
the approved 120-second no-answer deadline. Session cancellation or owner close
removes it without falsely reporting denial or expiry. No polling is added.

`runPairingConnection` performs scoped Noise XX key proof before asking for
consent. It installs the final-message receiver before writing handshake message
2, so an immediate phone reply cannot be lost. The displayed code comes from the
completed handshake hash. Only Allow invokes the registry/trust owner. Results
are exactly `paired`, `denied`, `expired` or `failed`, encrypted and containing no
credentials, raw backend errors or application data. A failed registry POST
leaves the local grant pending. A lost success reply does not delete committed
trust; the phone can prove its key with KK on its next connection.

Pairing controls and RPC tunnel envelopes use one shared length-prefixed JSON
framing implementation, but have separate strict schemas: neither can be decoded
as the other. UTF-8, exact length, Noise packet size and unknown-field checks are
preserved. During extraction, an HTTP chunk-size reference to the old private
constants was missed; the existing chunk test and typecheck failed. Chunk sizing
now uses the shared framer's exact remaining budget. The same assertions pass;
tests were not broadened or deleted.

## Verification

Forty tests passed with no skips across pairing approvals, pairing connection,
pairing protocol, tunnel codec/channel, HTTP/WS bridges and paired connection.
They cover all four encrypted results with real local registry HTTP and isolated
in-memory SQLite, invalid XX proof with no prompt or grant, cancellation during
consent and during a held reply callback, timer cleanup, replacement/stale answers,
and lost paired-result delivery followed by authenticated KK continuation.
Expiry uses a controlled clock; synchronization uses actual event/promise gates,
not sleeps. Only fixture registry services were contacted.

`bun fmt`, `bun lint` (0 errors) and `bun typecheck` (11 successful tasks) passed.
An unused test import was subsequently removed; targeted new-code lint has no
warnings. The workspace's remaining advisory warnings predate this step.

This is source-only. Desktop root lifecycle/RPC mounting, the phone's result-to-UI
mapping and Mac/Simulator end-to-end pairing are not proven here. No Production
installation, real account mutation, deployment or product version change occurred.
