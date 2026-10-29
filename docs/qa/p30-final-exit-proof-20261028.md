# P30 final exit-proof reproduction (2026-10-28)

A deterministic, in-process fixture called the existing `teardownProviderProcessTree` with a resolved root-exit promise and a completely captured synthetic descendant. The injected clock advanced only through the fixture's sleep function. The process-tree signal function was a no-op; no actual process was signalled. The injected identity-matched inspection returned that descendant as surviving for the first three inspections and a verified empty survivor list on the fourth, final inspection.

Observed result:

```json
{"error":"ProviderProcessExitUnprovenError","rootExited":true,"remaining":[],"captureComplete":true,"inspections":4}
```

`waitForExitProof` recognizes an empty verified inspection inside its polling loop, but its post-deadline inspection is used only to populate an unsuccessful result. Thus the last verified observation can satisfy the same proof while the caller still throws. This directly reproduces the state described by P30's addendum; it does not establish that every similar Production error had this cause.

The fix must evaluate the final observation as success only when the root-exit watcher has resolved, capture was complete, and identity inspection explicitly verified zero survivors. An incomplete capture, failed/unverified inspection, unresolved root, or live descendant must remain unproven. A regression test should exercise a descendant disappearing on that final inspection and retain the existing negative cases. The fixture alone does not validate an installed build.

The existing `supervisedProcessTeardown.test.ts` and `processTreeKiller.test.ts` suites passed together (13 tests) on the unchanged source, using Node to invoke Vitest directly. Their passing result does not cover the final-inspection transition reproduced above. The normal `bun run test` wrapper could not launch `/usr/local/bin/bash` on this host (`EBADARCH`), so the direct Node invocation was used instead. The existing tests include incomplete-capture and unresolved-root failures; the process-tree inspector returns unverified when it cannot read the process table and checks captured PID/command identity before reporting survivors.

The source correction now applies the same proof gate to the post-deadline observation. Two new deterministic cases cover the final TERM and final KILL inspections: before the fix, the first unnecessarily escalated and the second raised the error above; after it, both pass. The focused teardown and process-tree suites passed all 15 tests. The source change has not been installed or validated against a live provider process.

On 2026-10-29, a Dev GPT-6 Luna Low turn running `sleep 30` was stopped through the composer. The server logged an acknowledged Codex `turn/interrupt` and the session returned from running to ready; a subsequent message started a new turn and returned “resumed”. This verifies the ordinary live stop and restart path only: it did not simulate an unconfirmed stop, exercise the final exit-proof race, or validate an installed build.
