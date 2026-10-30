# P40 idle routing checks, 2026-10-29

Desktop commit `d3d7c2aca` passed typecheck, lint and the retained suite. For an additional controlled check, the pre-P36 ProviderService integration harness from `c1df3d51b^` was run temporarily against the current source: its pending-idle-stop and already-fired-idle-stop cases both passed. These are historical fake-adapter checks, not retained tests and not a live Claude verification.

An attempted Dev check temporarily set the existing `threadSessionIdleMs` option to 15 seconds. The Dev model menu exposed ChatGPT and OpenCode, but no Claude selection was observed, so no Claude request was sent and no live idle-stop or retirement result is claimed. The temporary source override was restored and the Dev watcher rebuilt the normal configuration. The actual routing behavior on a live Claude session remains to be checked.

A subsequent inspection of Dev's Agents settings showed Claude expanded with “Penkra is preparing this agent,” while ChatGPT showed one connection. The settings screen offered no Claude connection action in that state. This confirms the Dev setup cannot yet run the planned live Claude check; it does not establish the status of the Production connection.

The “preparing” state was misleading: Dev startup logged Claude 2.1.307 active, and its installation list placed retired 2.1.308 first. Desktop commit `e751cda88` makes the settings page prefer the active installation. In Dev, Claude then displayed “No connections yet” and offered sign-in and API-key setup. No connection was added, and the live Claude checks remain outstanding.

On 2026-10-29, a read-only inspection of `/Applications/Penkra.app` found version 0.14.6 and SHA-256 `d28c5ab398142e0ec6eb355d66c22b52427c8078758f01110673b9e51da6194b` for its `app.asar`. Extracting the installed server bundle in memory found no literal `provider.binding.removed` marker, which P40 adds. This supports that the installed Production bundle lacks the complete P40 change; it is not a live reproduction of the failure. No Production files were modified.

After the successful P44 Production update on 2026-10-30, the installed
`app.asar` SHA-256 is `208a2c7312f548437b990f3e2960a5d932e7129577cbaf720ce39d687cdd1285`.
A fresh in-memory inspection found `provider.binding.removed` in its packaged
`apps/server/dist/index.mjs`. This supersedes the earlier installed-bundle
observation and confirms the marker is present in the new package, but does not
replace the outstanding live Claude idle-stop and retirement checks.
