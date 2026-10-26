# Account startup: pinned storage evidence

Date: 2026-10-26. Scope: the new account-startup P31, not the older media P31.
This is dependency-contract evidence, not a completed startup fix.

## Current causal path

`DesktopOnboardingGate` awaits the desktop `accountAuth.getState` IPC. Its
handler in `apps/desktop/src/accountAuth.ts` makes a fresh
`signInClient.getSession` network request. A returned auth-client error becomes
`status: error`; a thrown network error rejects the IPC. Both paths select the
full-screen `auth-error` state. Retry repeats this same request. A previously
stored cookie does not bypass it.

The current `getAccountId` also queries the auth server rather than reading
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
