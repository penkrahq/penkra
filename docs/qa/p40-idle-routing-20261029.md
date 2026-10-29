# P40 idle routing checks, 2026-10-29

Desktop commit `d3d7c2aca` passed typecheck, lint and the retained suite. For an additional controlled check, the pre-P36 ProviderService integration harness from `c1df3d51b^` was run temporarily against the current source: its pending-idle-stop and already-fired-idle-stop cases both passed. These are historical fake-adapter checks, not retained tests and not a live Claude verification.

An attempted Dev check temporarily set the existing `threadSessionIdleMs` option to 15 seconds. The Dev model menu exposed ChatGPT and OpenCode, but no Claude selection was observed, so no Claude request was sent and no live idle-stop or retirement result is claimed. The temporary source override was restored and the Dev watcher rebuilt the normal configuration. The actual routing behavior on a live Claude session remains to be checked.
