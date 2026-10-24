# Outgoing RPC size measurement — 2026-10-24

The operator's TODO §7.5.9 approves observing outgoing RPC sizes before choosing
the shared enforced reply limit. This implementation changes neither encoding nor
admission: 16 MiB is an observation threshold only on the Mac server.

## Measurement

Both bootstrap and feature WebSocket RPC layers use the observed JSON serializer.
The existing Effect RPC parser still decodes and encodes the same messages. The
wrapper measures UTF-8 bytes of the actual serialized response, not JavaScript
string length, payload-object estimates, or encrypted/base64 tunnel bytes.

Request IDs map to method names inside each connection's parser. IDs are removed
on Exit and the parser is discarded with the connection. Method names are admitted
from the RPC group's actual request keys; unknown inputs log only `<unknown>`.
High-water marks are shared across connections of the layer and keyed only by
those registered method names (plus `<unknown>` and `<control>`). Every new maximum
and every reply above 16 MiB produces `RPC outgoing message high-water` with
`method`, `bytes`, and `aboveObservationThreshold`. No payload, request ID,
credential, path, thread title or arbitrary client method name is logged.

Observer exceptions cannot change a reply. Normal RPC requests retain exactly the
same serialized bytes. Nothing is rejected, truncated, replayed or retried.

## Contract review: facts, not a complete wire-size bound

- `THREAD_ITEMS_PAGE_SIZE` is 50 (`cleanCore/threadItemsPage.ts`). A page also has
  `finals`, `segments` and `turns`; the 50-row count alone is not its encoded size.
- `THREAD_ITEM_DATA_LIMIT_BYTES` is 65,536 (`cleanCore/threadItemData.ts`). However,
  `capThreadItemData` compares `.length`, slices UTF-16 string units, then builds a
  JSON wrapper. This function does **not** establish a 65,536-byte UTF-8 wire cap.
  This is an observed existing implementation mismatch, not changed by this work.
- `CleanCoreThreadItem.text` and `.data` are nullable strings without a schema-level
  maximum (`packages/contracts/src/cleanCore.ts`). Text adds further page bytes.
- `INLINE_TOOL_RESULT_BYTES` is 10,000 (`packages/shared/src/toolResults.ts`), a
  tool inline budget, not a whole RPC result limit.
- `ProviderCatalogData` has optional arrays of descriptors with no aggregate array
  length bound (`packages/contracts/src/providerCatalog.ts`). It is not safe to
  derive a catalog reply maximum from a transcript page's constants.

These facts do not justify a new whole-message limit yet. They are the static
part of the planner's requested report, not a replacement for real usage evidence.

## Evidence boundaries

Tests verify exact multibyte UTF-8 sizes, stream Chunk/Exit attribution, high-water
sharing across parsers, unchanged replies above 16 MiB, unknown-name redaction,
and observer exceptions. An existing real HTTP/WebSocket + Effect RPC harness is
also wired to this serializer to compare an actual received frame's size/method.

`bun fmt`, `bun lint` (zero errors) and `bun typecheck` (11 tasks) passed.
`bun run --cwd apps/server test src/wsRpc.connectionLifecycle.test.ts
src/rpcMessageSizes.test.ts`: **16 passed**. The first integration-test run used
a nonnumeric fixture request ID; Effect RPC requires a numeric string and the
fixture waited until its runner timeout. It was corrected to `701`; the complete
affected suite then passed. No product code was changed to accommodate that ID.

This source-only change has not been installed in Production. No day of Production
use is claimed. That observation period starts only after an approved local
Production installation; the final enforced `RPC_MAX_MESSAGE_BYTES` remains the
planner's decision from that evidence. No Production app or database was touched.
