# Draft GitHub Support request: purge old Penkra repository history

Repository: `penkrahq/penkra` (public).

We rewrote and force-updated every public branch and tag on 2026-11-01 to remove private development and QA files. The current default branch is `b19275ad6996e4dfc5eace9c406d14229e4f736b`. Repository tag protection has been restored.

GitHub still advertises 65 `refs/pull/*/head` references to the old history. Of 56 that we could check locally, all contain commit `e163aa75e1ad8b79d7455696d4cd404f2b0fbb18`, which includes a historical development authentication file and signing-key file. Please advise how to remove the old sensitive objects and their cached views, including the affected pull-request refs, and perform the purge if available. Do not repoint the pull-request refs to the old history. We understand that existing forks, clones and independent caches cannot be recalled by this request.

No credential values are included in this request. The old development signing key was verified to differ from the current production key. The historical authentication file's validity is unknown.
