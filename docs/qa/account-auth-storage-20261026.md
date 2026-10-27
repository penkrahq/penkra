# Account startup: pinned storage evidence

Date: 2026-10-26. Scope: the new account-startup P31, not the older media P31.
The source implementation and controlled verification are recorded below.
The change was subsequently deployed and installed locally; the final
verification and remaining limits are recorded below.

## Original causal path

`DesktopOnboardingGate` awaits the desktop `accountAuth.getState` IPC. Its
handler in `apps/desktop/src/accountAuth.ts` makes a fresh
`signInClient.getSession` network request. A returned auth-client error becomes
`status: error`; a thrown network error rejects the IPC. Both paths select the
full-screen `auth-error` state. Retry repeats this same request. A previously
stored cookie does not bypass it.

The original `getAccountId` also queried the auth server rather than reading
local identity. Replacing only the gate's call would leave account-dependent
desktop work dependent on that request.

## Installed dependency, not assumed documentation behavior

Both Better Auth packages are pinned at 1.6.25. The Electron client uses the
existing flavor-and-service-scoped Conf store with encrypted values:

- `penkra-account.cookie`: cookie jar, populated from response cookies.
- `penkra-account.local_cache`: JSON session response, written by a successful
  `/get-session` response.

The `/electron/token` exchange returns a token and user and saves the response
cookie, but it does **not** populate `local_cache`. Therefore a first sign-in
can have a stored credential without a cached account reading. An offline
startup implementation must explicitly cover that state rather than assuming
the two keys are written together.

The inspected client actions expose `getCookie`, not a public cached-session
reader. Its sign-out initialization clears both cache keys before awaiting
the server. Its error hook reports the error but does not erase a good cached
account. A successful `/get-session` with `null` stores `null`, which is
distinct from a failed request.

The [Better Auth Electron documentation](https://better-auth.com/docs/integrations/electron)
describes configurable storage and keeping credentials in the main process.
It is not used as proof of the exact behavior of the older pinned package;
the installed package and executable contract check establish that behavior.

## Executable dependency contract

Run from the repository root:

```sh
bun run --cwd apps/desktop test --config vitest.auth-contract.config.ts
```

Three cases passed on 2026-10-26 against the actual installed Electron client:

1. Token exchange saves a cookie without populating the cached account.
2. Successful session reads save their response, including a null response.
3. A 503 error leaves the last cached account untouched and reports an error.

Only Electron's native encryption and focused-window notification are mocked.
Storage is an in-memory fixture; no real account, credential, Conf file or
Production process is accessed. The cipher mock is not a security/encryption
test. Hook calls establish storage semantics, not a full sign-in round trip.

The first test attempt failed before executing any case because Vitest
externalized the dependency, bypassing the native-module mock. The narrow
integration config transforms only `@better-auth/electron`, permitting the
real package to run with the native boundary substituted. No dependency or
application version was changed to make the test pass.

## Implemented boundary

`AccountSessionCache` reads and writes those same encrypted keys; there is no
second store, user-data migration, plaintext fallback or refresh timer.
`getState` and `getAccountId` read local identity only. Explicit sign-in saves
the normalized account before Penkra broadcasts authenticated, covering a
first login without requiring a second session request.

One background session read runs at app-ready. A network exception or non-401
failure logs its reason without changing the saved account or visible gate.
A 401, or a successful session read that explicitly returns no user, clears
local authentication and broadcasts signed-out to every trusted shell window.
Invalidation does not wait for remote cleanup before showing welcome; it
still invokes and reports the cleanup. Explicit user sign-out preserves the
existing close/join-before-clearing rule.

Cookie-authenticated HTTP requests use the same session observer for the
registry, App account profile/data/identity and RemoteLink registration. It
accepts a 401 as account invalidation only for the configured account-service
origin and a request carrying the current account cookie. Foreign services,
credential-less requests and 403/503 responses do not sign out. A redirected
response from another origin does not count as an account-service rejection.
Socket.IO's message-based errors are not guessed to be HTTP 401s from text.

Request epochs guard both Better Auth's own encrypted response writes and
Penkra's result publication. Sign-in and sign-out retire older requests;
sign-out commit additionally retires reads admitted while cleanup waited.
The onboarding gate likewise ignores an initial IPC snapshot once a newer
account event has arrived. The full-screen auth-error/Retry branch is removed;
the existing welcome/connect-agent components are otherwise unchanged.

An old cookie-only state with no cached account cannot supply a local user ID.
No identity is guessed from that opaque credential. The launch server check
can populate a valid reading when online; a successful new explicit sign-in
always persists its account. Malformed/undecryptable local records are not
silently deleted and are not treated as a network failure.

## Before/after and adjacent checks

The initial controlled reproduction held `getSession` unresolved. Both stored
and absent account reads timed out under the old handler instead of returning
their local state. The same two tests pass after removing the network call.

A second controlled case proved that a read begun during awaited sign-out
cleanup could restore authentication after sign-out committed. Advancing the
epoch at commit makes that same case pass. The real pinned Better Auth client
was also exercised through its request/response pipeline: a delayed session
response containing both user and a Set-Cookie header cannot restore either
encrypted key after sign-out.

Verification on 2026-10-26:

- Desktop startup/lifecycle/IPC/registration files: 32 cases.
- Actual pinned dependency integration: 5 cases, including the three storage
  contracts above and current/late response pipeline controls. The positive
  control verifies that a current response can still persist its cookie.
- Chromium onboarding file: 9 cases, including signed-out/first-signup flows,
  existing signed-in access, and invalidation racing an older local read.
- `bun fmt`, `bun lint`, `bun typecheck`: final workspace gates run separately
  from focused tests; results are recorded in the implementation commit.

The browser run initially exposed an unrelated stale selector: the existing
button is named `Sign in for Claude`, not `Sign in`. The failure screenshot
confirmed the visible button; the test now uses its actual accessible name.
No component styling or button behavior was changed for that failure.

These checks do not prove OS encryption/keychain availability, a real external
OAuth round trip, or the behavior of an installed Production package. They
do not turn a historically incomplete cookie-only record into a full local
session when no server is reachable.

## Backend contract contradiction found during caller audit

At discovery, the desktop's HTTP-401 observer was **not ready to install**
against the inspected backend behavior. In both `penkra-backend` and
`penkra-backend-mobile-client-auth`,
`apps/server/src/lib/auth.ts:resolveAccountPrincipalFromHeaders` caught every
exception from `getAccountAuth().api.getSession` and replaced it with
`unauthorized()`. That produces HTTP 401 / `UNAUTHORIZED`, the same result as
an absent session. The backend's existing error handler preserves this status;
an uncaught operational exception would instead take its HTTP-500 path.

The auth helper's latest file commit in both checkouts was `5897d26`. This is
a pre-existing backend classification problem, not proof of a newly deployed
server regression or the historical cause of a particular Production incident.
The proposed desktop observer would expose it by treating the misleading 401
as proof that the account must be signed out.

A controlled Vitest reproduction against the real backend helper mocked only
its session provider and database boundary. `getSession` rejected with
`Error("Fixture: account database temporarily unavailable")`; the helper
returned a different error with `{status: 401, code: "UNAUTHORIZED"}`.
One case passed, duration 312 ms. No database or external auth service was
contacted. The temporary fixture was below the backend's `.penkra/scratch`
root and was removed from the workspace after recording the result.

This contradicted P31's assumption that server/network failure changes nothing
visible while 401 always proves an invalid session.

## Approved backend correction and rollout boundary

The operator approved including the backend correction on 2026-10-26.
`5412d74` in `penkra-backend` removes the broad catch. Its identical cherry-pick
is `d481938` in the existing `mobile-client-auth` worktree. Both commits are
local. No backend service has been deployed by this work.

The existing invalid-session branch is unchanged. A thrown operational failure
now reaches the existing error handler and produces its sanitized HTTP 500,
with a correlated request ID and an internal error log. There are no added
error-wording classifiers, retries, timers, schemas or credentials.

Two new assertions failed on the old implementation: preserving the original
exception and returning HTTP 500 for an operational failure. All six focused
auth cases passed after the correction, including HTTP 401 for a missing
session, matching response/header request IDs, no internal error text in the
response, successful account resolution and unchanged operation permissions.
Server typecheck passed in both source checkouts. The real HTTP checks used
loopback fixture servers and a mocked session provider, not a real database
failure or an external auth request.

Read-only deployment preflight found the latest successful Deploy workflow at
`7bd87879dc2902abc717af3658c19474d22d6672`:
[workflow run](https://github.com/penkrahq/penkra-backend/actions/runs/40380945266).
The source at that SHA still contains the broad catch. The successful workflow
is evidence of its promoted source, not an independent attestation of the
current container's identity.

The local feature branches are not deployable replacements for that main
revision: they lack newer native-auth changes, including the switch from the
direct Electron plugin to `penkraAccountElectron`. Deploying them wholesale
would discard unrelated fixes. The correction must be promoted in isolation
on the current Production/main lineage; no branch push, workflow dispatch or
desktop installation was performed during this preflight.

## Approved promotion on current main

The operator then approved the isolated backend push/deployment and a local
same-version desktop replacement (0.14.6), not a public desktop release or
mobile deployment. [Backend PR 30](https://github.com/penkrahq/penkra-backend/pull/30)
starts from `7bd87879dc2902abc717af3658c19474d22d6672` and contains only the
auth correction and its tests; it does not promote the older feature branch.

The first PR CI run passed the six auth cases but exposed a route test that
expected missing auth configuration to be rewritten as 401. The corrected
assertion preserves the existing `AUTH_NOT_CONFIGURED` 503 instead. The two
focused files then passed locally (seven cases). An accidentally unfiltered
local run passed those cases but timed out the unrelated large Canvas initial
state case at its existing five-second limit while the signed desktop build
was running. That timeout was not changed or waived; remote CI remains the
deployment gate.

The next CI run (`40435728082`) passed all 259 unit tests (one integration case
intentionally skipped) but failed disposable E2E at `penkra object put` with
HTTP 500. The reported server-log tail contains the schema-guard rejection of
`client.qa_guard_conforming`; that tail alone does not prove the upload's
precise cause. The unchanged main run (`40380916950`, SHA `7bd8787`) has the
same upload failure and identical reported guard error, establishing that
this CI blocker predates the auth correction. It was not bypassed. PR 30 is
unmerged; no backend deployment or desktop swap occurred.

The signed desktop build completed successfully at 20:03 MDT, version 0.14.6,
source `ea8ea5bdf096f31fe0334eed147c650a691a6683`. Its candidate is retained at
`../penkra-desktop-mac-stage-mqoGZ3/app/dist/mac-arm64/Penkra.app` pending the
backend gate; installing the new 401 observer before that prerequisite would
be unsafe. Existing Production was observed via Computer Use with Strategy
running, an empty composer, and its Explorer right panel present. That is a
baseline observation, not QA of the uninstalled candidate.

## CI investigation after scope approval

The operator approved investigating the CI blocker. Matching direct signed
uploads passed against local SeaweedFS under both Node and Bun, using unique
synthetic buckets that were deleted afterward. A full local E2E attempt could
not reach PostgreSQL at its configured loopback port; shared Dev infrastructure
was not reset. No conclusion about CI storage follows from that local failure.

Commit `a9ee111` adds bounded SeaweedFS, disk and Docker-space diagnostics before
CI cleanup, without changing storage behavior. Its CI run `40452763751` passed
all 259 unit cases and full disposable E2E (`objectRoundTrip: true`,
`transientCleanup: true`, `passed: true`). `s3ConditionalWrites: false` remains
an explicit limitation of this test backend, not claimed coverage. The earlier
storage 500 was not reproduced or fixed; the retained failure logging is for
the next occurrence. PR 30 merged normally as
`ec36ba2ed57eb35e10749adc944e39105b8bca70`.

Deployment run `40453134605` selects that exact merged SHA. Dispatch by raw SHA
was rejected by GitHub (no run created); dispatch by `main` then returned the
expected SHA, which was verified before monitoring.

The deployment completed successfully for that SHA. Independent public reads
after completion returned health `ok`, readiness `ok` (database/storage `ok`;
payments `not_configured`), and `/auth/get-session` returned JSON null without
credentials. These checks do not simulate a live database outage or verify a
real signed-in OAuth session.

The canonical updater was launched once at 23:05 MDT, report directory
`~/Penkra/.penkra/updates/20261026-230544-692108/`. Candidate strict/deep signature
verification passed with Developer ID team `Q3DX82J2GK`; app.asar SHA-256 is
`e233a7f65d739b8724b30a8f19b4e95d0ffaa1ab96bd06d02bad7d3f1f449221`.
Informational spctl returned 3 for this unnotarized local, non-quarantined
build; no protection or quarantine setting was changed.

## Installed result

The updater finished `UPDATE OK` and exited 0. Its offline pre-swap database
verification passed (599 threads, 812438 items); startup made and verified its
own exact v214-to-v215 snapshot and applied `215_ScopedRemoteDevices`.
No ad-hoc live database access or database edits were performed.

After the launch helper exited, the updater and an independent check confirmed
app PID 61207, fresh backend PID 61223, runtime start
`2026-10-27T05:08:47.289Z`, and `/status` at loopback port 55309 returning
`{"version":"0.14.6","migration":{"status":"ok"}}`. Installed archive hash
matches the signed candidate above. Old app and exact migration snapshot are
retained by the canonical updater, not in Applications as a QA backup.

Computer Use verified the real installed window opens signed in, Strategy
loads its conversation and empty composer, and the Apps deck opens with its
existing tabs. Screenshots confirmed the visible transcript/sidebar and Apps
content. Long names on unrelated sideloaded App tiles visibly overlap; this
auth change does not claim to fix or fully validate that catalog layout.
No user message was submitted, and no real sign-out, invalidation, network
outage, or fresh OAuth round trip was induced in Production. Those failure
cases are covered by the controlled tests above, not claimed as live UI QA.

After updater exit 0, independent strict/deep signature verification and the
installed archive hash/readiness checks passed again. The clean, pushed backend
promotion worktree was removed with `git worktree remove`. The owned desktop
stage (2.2 GB) and release-artifact scratch (311 MB) were moved to macOS Trash
for recoverable cleanup; Trash was not emptied, so that space is not yet freed.
The canonical rollback app and migration snapshot remain untouched.
