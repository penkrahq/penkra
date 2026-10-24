# Effect completion-observer investigation — 2026-10-24

Historical pre-upgrade finding (superseded by the validation update below):
the paired-session integration candidate is uncommitted. It must not be installed
or described as verified: its auth revocation tests currently hang. Production,
dependency manifests and lockfile are unchanged.

## Reproductions

Installed version: `effect@4.0.0-beta.25`.

1. A phone completes a KK handshake, registers an authenticated connection lease,
   then receives a viewing update. Removing the phone closes the bridge and clears
   viewing, but the removal call does not complete.
2. The same hang reduces to SessionCredentialService alone: asynchronous startup,
   an authenticated connection, and asynchronous finalization. No Noise, HTTP,
   WebSocket bridge or trust-store removal is required. A control without the
   asynchronous startup completed; that narrower control did not cover the case.
3. `remoteLink/effectObserver.test.ts` reduces the underlying defect to Effect alone:
   a fiber finishes, its first observer removes itself, and a later observer is
   never called. `pollUnsafe()` already reports a completed fiber. The test fails
   by a direct assertion in about 5 ms, without SQLite, timers, sleeps or polling.

The first candidate test briefly used an unavailable `Deferred.succeedUnsafe` API;
that fixture mistake was corrected. Both Deferred-based and Promise-based ready
signals subsequently reproduced the revocation hang. Changing nested scope syntax
to acquire/use/release did not resolve it. These failed attempts were not committed
or installed, and no passing/skip claim is made for the integration candidate.

## Installed-source mechanism

In the installed `effect/src/internal/effect.ts`:

- `FiberImpl.addObserver` returns a remover that splices the live observer array.
- `FiberImpl.evaluate` marks the fiber finished, then walks that same live array
  by increasing index.
- Removing the current observer shifts its successor into the current position;
  incrementing the loop index skips the successor.
- `fiberJoin`/`fiberAwait` register completion callbacks and cancellation cleanup
  using those observer removers. The application's existing authenticated lease
  lifecycle has multiple waiters during revocation.

The isolated test proves the skipped-notification defect. The auth-only and full
candidate tests prove a matching lifecycle hang. This evidence does **not** prove
that any earlier historical Production thread stall had this exact cause.

## Upstream comparison

Npm's current `latest` tag was `4.0.6`. Installed it with scripts disabled into an
isolated `.penkra/scratch/effect-observer/release-*` fixture, without changing the
workspace's dependency graph. The same observer experiment returned:

```json
{ "version": "4.0.6", "finished": true, "laterObserverNotified": true }
```

This proves only the isolated case on that release, not application compatibility.
The released package exports `Context`, not `ServiceMap`, and has no
`./unstable/rpc` export. The current server/contracts/shared tree contains 70 files
mentioning ServiceMap. A coordinated dependency/API migration is required before
adopting that release; substituting package versions alone is not validated.

[Current upstream fiber implementation](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/internal/effect.ts)
separates the completed observer list and refuses removal after completion.
[Effect v4 development history](https://effect.website/blog/effect-v4beta-july-recap)
also confirms development moved from effect-smol to Effect-TS/effect.

## Boundary

No internal dependency patch, retry, timeout workaround or weakening of revocation
was added. Temporary console instrumentation in SessionCredentialService and the
new bridge was removed; the committed auth implementation has no diff. Reproduction
tests and the incomplete session-owner candidate remain uncommitted for review.
The isolated npm installation was removed after verification.

Workspace formatting, lint (zero errors), and typecheck (all 11 tasks) passed for
the candidate sources. This is not a green task: the mandatory behavioral tests
above still fail, so no candidate or failing test has been committed.

The operator approved the coordinated Effect migration on 2026-10-24.

## Upgrade validation

The workspace now resolves the Effect family to 4.0.6 and Vitest to 5.0.5 (required
by `@effect/vitest@4.0.6`). The observer test passes, and both asynchronous
revocation tests pass without changing the authenticated-connection lifecycle.
The focused server matrix passed 255 tests across 32 files, including SQLite
fatal-result preservation, session revocation, Noise ownership, HTTP bridging,
actual WebSocket RPC admission and teardown, gateway input validation and provider
helpers. Workspace typecheck passed all 11 tasks. Contracts passed 44 tests;
shared utilities passed 299 tests (one existing platform skip); scripts passed
136 tests. Browser transport passed 37 tests with no unhandled errors, and the
Chromium tooltip test passed with the aligned Vitest browser packages. This is
source validation, not installed Production or full mobile end-to-end QA.

Compatibility changes use the released APIs directly: `Context`, consolidated
imports without `unstable`, schema `.make`/`TaggedError`, effectful defaults,
Config/CLI constructors, option-valued HTTP addresses/URLs/MIME and file reads,
structured SQL error reasons, and RPC client metadata/serialization codecs.
Strict gateway decoding now supplies `onExcessProperty: "error"` at the actual
decoder boundary; the released decoder no longer honors the old annotation.

Failed intermediate checks caught the obsolete schema APIs, changed SQL cause
nesting, and a provider fault-injection fixture tied to the removed Random UUID
API. The fixture now faults the actual UUID source. Browser state-machine
fixtures no longer leak real background handshakes. Socket startup tests await
the constructor event rather than assuming synchronous Effect scheduling.
Vitest 5's shared transform-cache removal collided across workspace runners;
cache roots are now workspace-specific, with a separate browser cache. A first
browser command named a nonexistent test; it failed with no tests and is not
counted as validation. The subsequent real tooltip test is the browser evidence.

The aligned versions were checked against npm peer metadata and the official
[migration guide](https://github.com/Effect-TS/effect/blob/main/MIGRATION.md).
The published 4.0.6 core includes RPC/HTTP/SQL under `effect/rpc`, `effect/http`
and `effect/sql`; they are not separate package prerequisites.

The prior Windows verbatim-argument patch is rebased onto platform-node-shared
4.0.6 because its spawn-options builder still drops that existing Windows option.
It is unrelated to fiber completion; no observer implementation is patched.
Windows execution still requires Windows QA; local macOS cannot prove it.

Final follow-up checks: provider/startup matrix 139 passed; SQL values-unprepared
and actual gateway-decoder matrix 10 passed. The server CLI bundle built
successfully. Three simultaneous workspace runners (observer/revocation,
contracts, CLI environment parsing) passed without a cache collision. Final
`bun fmt`, `bun lint` (zero errors; existing advisory warnings remain) and
`bun typecheck` (11 tasks) passed. The web fixture uses a standard Promise within
its existing library target rather than raising that target for a test helper.

## Actual released RPC client follow-up

A real `RpcClient.make` client connected through the authenticated loopback WS
route, received its result, but the size observer did not attribute the reply to
its method. This additional reproduction failed before correction. Released
`RpcMessage.RequestEncoded.id` and reply `requestId` are `string | number`; the
observer had accepted only strings, and the client generated numbers. The
observer now keys its map by the declared wire union, preserving numeric `1`
and string `"1"` as distinct ids. No id conversion or compatibility fallback is
involved. The new unit case and real-client case pass. The combined transport
matrix (RPC measurement and lifecycle, paired connection, session owner and relay
codec) passed **34 tests across five files**, with no skipped tests.
