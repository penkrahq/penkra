# Production updater rehearsal — 2026-10-29

Status: the final Q63 fixture rehearsal passed on 2026-10-30 after aligning
the space check with the app's backup factors. The authorized Production
retry succeeded in `~/Penkra/.penkra/updates/20261030-000901-6o21h4qc/`.
The updater reported `UPDATE OK`: installed version 0.14.6, app PID 15676,
backend PID 15692, `/status` migration `ok` after the worker exited, and no
migration backup event. The installed app.asar SHA-256 was
`208a2c7312f548437b990f3e2960a5d932e7129577cbaf720ce39d687cdd1285`,
matching the candidate. The previous app remains in the update directory.
The Production window opened with existing thread names in the sidebar;
this observation does not prove every thread or App operation.

After the update, the live Production desktop log at 2026-10-30 06:14 UTC
recorded `bootstrap required Apps controller ready` for version 0.2.10, then
created the `com.penkra.apps` renderer and reported it ready and mounted for
an Apps tab. This confirms controller and renderer startup; no registry-backed
install or other App operation was exercised by this observation. The window
was left on the user's actively running WorkApp thread.

On 2026-10-30 at 05:37 MDT, opening Apps in the local Dev window caused its
launcher log to record creation and presentation of a `com.penkra.apps` renderer.
The computer-use view did not expose the catalogue contents. This confirms a
Dev renderer was created, not that the catalogue loaded or that a signed App
was installed or opened; the P37 live acceptance remains outstanding.

The Q63 rerun is recorded in `docs/qa/evidence/p44-q63/`. All four branches
returned rollback, integrity `ok`, migration ID 214, and no marker before
relaunch; the three branches with backups matched the event-named backup's dump
hash. Focused checks also reject insufficient space for a pending migration,
reject an older candidate, and detect the app's no-backup warning. The live
read-only preflight measured Production at migration 215 and the candidate's
bundled list at 215; 48,850,214,912 bytes were available at that check.
The app's own guard uses a twofold ordinary-migration space factor and a
fourfold clean-core factor; the helper accounts for those as well as the
database-plus-WAL minimum before allowing a pending migration.
The final rerun is recorded in `docs/qa/evidence/p44-q63-final/`: all four
cases restored a ready old app, had integrity `ok`, migration ID 214 and no
marker before relaunch, and each event-named backup matched the restored dump.

`helper.py --rehearse` ran all four cases on separate copies of the committed
v214 fixture. Its scratch copies normalized the fixture's obsolete `folder`
space icons to `bag` so the current app could start; migration state remained
at 214. Before old-app relaunch, each database passed integrity with migration
ID 214 and no marker. The three cases with a backup event matched that exact
backup's dump SHA-256. Every restored app was reverified after its launch worker
exited with `/status` reporting `migration.status: ok`. The result and individual
fingerprints are in `docs/qa/evidence/p44-formal/`. The completed scratch
folders were moved to Trash under Q62.

The final-helper run is recorded in `docs/qa/evidence/p44-final/`. All four
cases returned `rollback`, with integrity `ok`, migration ID 214 and no marker
before relaunch. Each of the three cases with a migration backup matched its
event-named backup's dump SHA-256. The copied app and pinned runtime generations
were copy-on-write clones; the scratch app reported reusing the cloned runtimes.

The scratch installation and profile were rooted at
`~/penkra-rehearsal/p44-isolated-20261029` (moved to Trash under Q62). The database was cloned from
`~/penkra-rehearsal/p40-20261029/state.sqlite`, the §3.0 snapshot. The copied
old app reached `/status` with `version: 0.14.6` and `migration.status: ok`;
`lsof` showed its backend had opened the scratch database, not Production.

- `update/`: forced candidate startup failure. The old app was restored and
  its exact app/backend processes and readiness were rechecked after the worker
  exited; no migration backup event was observed.
- `update-candidate-start-q61-2/`: repeated the no-backup case with the Q61
  pre-relaunch integrity and migration-ID check; the saved fingerprints are in
  `docs/qa/evidence/p44-exploratory/`.
- `update-post-helper/`: forced the post-worker verification to fail. A separate
  rollback worker restored the old app; its exact processes and readiness were
  rechecked after that worker exited. No migration backup event was observed.
- `update-migration-failure-3/`: a scratch process added a synthetic migration
  to the real migration wrapper's in-memory migration list and threw after the
  wrapper made its backup. The monitor captured the real `backup_ready` event,
  and the candidate bundle's supported restore cleared the marker. The old app
  was restored and rechecked after the worker exited. The first two runs stopped
  before migration because the probe's home isolation check was incorrect; they
  also rolled back and were not counted as migration-failure coverage.
- `update-migration-committed/`: the same wrapper logged a new backup, ran a
  scratch migration that created a table, and cleared its marker. A forced
  failure caused the updater to retain the changed database in `failed-db/`,
  restore the logged backup, and recheck the old app after its worker exited.
  After shutdown, the retained failed database contained the injected row; the
  restored database did not contain the table, had no marker, and had highest
  migration ID 215.

Those exploratory runs did **not** establish P44's exact dump-hash criterion:
regular app startup changed the scratch database. Q61 specifies checks before
the old app relaunches, which the formal fixture run above captured.

Intermediate gates on the work in progress: repository typecheck passed, lint
reported 0 errors (758 warnings), and the retained test command passed 255 tests
across 52 files. These checks do not substitute for the final rehearsal and must
be repeated if later source changes require it.

Q86 rehearsal on 2026-11-01 used the updated verifier and the signed candidate at `../penkra-desktop-mac-stage-ZOUP6p/app/dist/mac-arm64/Penkra.app`. The first run stopped safely before a swap because the scratch fixture setup's Python SQLite connection remained open (`/tmp/penkra-q86-full-rehearsal.log`); explicitly closing that setup connection fixed the harness. The one retry (`/tmp/penkra-q86-full-rehearsal-retry.log`) passed all four forced failures: candidate startup, migration failure, committed migration, and post-helper verification. Each restored and reverified the old app, returned integrity `ok`, migration ID 214, the identical pre-relaunch dump hash `7162eed2c3f0ecb02566672cffbcd554069962a5a575dd6f516c276baf8ff318`, and no recovery marker. The three expected backup events were present. Results are in `~/penkra-rehearsal/p44-q86-20261101-retry/results.json`.

The revised updater checks a four-times database/WAL/SHM stat bound before shutdown and rechecks it after shutdown, then invokes the lifecycle-locked verifier to obtain the latest migration ID and compare it with the candidate. Focused tests cover call order, insufficient space including sidecars, older candidate rejection, missing verifier ID and old-app relaunch after a verification failure. The previous verifier returned only a migration count (`/tmp/penkra-q86-verify-current.log`); the updated verifier returned latest ID 215 on the offline P51 copy (`/tmp/penkra-q86-verify-updated.log`). Workspace typecheck, lint and the retained suite passed. No Production database was opened for these checks.

The exact Production interpreter, `/usr/bin/python3` 3.9.6, also passed the focused checks and all four scratch transaction/rollback cases (`/tmp/penkra-q86-python39-rehearsal.log`, `~/penkra-rehearsal/p44-q86-python39-20261101/results.json`). Each restored a ready old app, integrity `ok`, migration ID 214 and no marker; the expected backup events were present. After the first case had already passed its rollback verification, its isolated old app did not promptly exit during between-case cleanup; its scratch main PID was killed manually. The remaining restored scratch apps exited on their own, including one that took about 53 seconds. This intervention affects the cleanup observation, not the recorded rollback result, and no Production process was signalled.

Production update on 2026-11-01 used the revised committed helper and signed Q86 candidate. The pre-stop filesystem-only bound required 17,675,779,552 bytes and passed; after all Production owners exited, the bound was rechecked and `penkra-database verify` reported migration ID 215. The candidate also contained migration 215, so no migration or backup was needed. The updater retained the previous bundle, installed the candidate with matching `app.asar` SHA-256 `e425f00e1f710de9817c2c3497d11d4de32f6c36bf05a7769811c9ea23c8f79b`, and its detached supervisor returned `UPDATE OK` after verifying app PID 76389, backend PID 76497 and `/status` migration `ok`. Report and detailed logs are in `~/Penkra/.penkra/updates/20261101-042721-a69h2l6k/`. The thread list was visible after launch; running turns were interrupted by the restart. The updater did not open Production SQLite until all owners exited.
