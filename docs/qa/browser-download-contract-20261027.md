# Browser download contract review

Date: 2026-10-27. The implementation below is in source; no Production update
or public release has been performed for this change.

The desktop's `configureAppBrowserDownloads` currently allocates a destination
and emits `browser.download` at admission and completion, without subscribing
to `DownloadItem.updated`. Each admission allocates another collision-free
path. This agrees with P34's reported missing progress and duplicate files;
it is not an independent recreation of the historical Xcode downloads.

The installed Electron declarations expose `getCurrentBytesPerSecond` and
`createInterruptedDownload`. [Electron's DownloadItem documentation](https://www.electronjs.org/docs/latest/api/download-item)
distinguishes resumable `updated: interrupted` from terminal `done: interrupted`.
It exposes URL chain, ETag, Last-Modified and start-time information for resumed
downloads. Re-requesting a URL alone is not evidence that partial bytes resume.

## Reproduced mismatch in the approved drawer

The planner's `penkra-apps/browser/app.js:applyDownloads` opens the drawer only
when a snapshot contains an unknown ID. A bounded Node VM check evaluated that
actual function unchanged, with only its state and render dependencies replaced:

1. Deliver a new progressing record: drawer opens (positive control).
2. Close the drawer.
3. Deliver the identical record again: drawer remains closed.

Output: `{"newDownloadOpens":true,"duplicateReemitOpens":false}`.

P34 specifies suppressing the duplicate, re-emitting the existing record and
opening the drawer. The current callback receives only a record array, so the
App cannot distinguish that user-requested reveal from an ordinary progress
update for the same download. Opening on every update would violate the user's
ability to close the drawer. An explicit reveal intent in the host event and
planner-owned handler is needed to satisfy both rules without guessing. This
was reported and approved by the operator. The existing drawer layout and copy
do not change for that intent.

The newly listed auth P33 duplicates the completed account-startup work recorded
in `account-auth-storage-20261026.md`; it must not trigger a second implementation.

## Implemented and checked

The Browser's callback accepts an optional `{revealId}` alongside the list;
ordinary progress has no reveal. The host owns records per App/Space browser
session, persists them, suppresses concurrent same-URL downloads, reserves
distinct destination names, and exposes the requested actions behind the
existing browser-session permission. Existing `browser.download` events remain.
An initial list response cannot overwrite a newer change event.

A real Electron 44.4.1 fixture fetched two copies of one URL concurrently:
two native download events yielded one record and one complete 65,536-byte
file, with an explicit reveal for the duplicate. A second fixture interrupted
after 32,768 bytes and resumed with an HTTP Range request. These fixtures used
only synthetic loopback content and isolated temporary profiles.

A two-process normal-quit fixture initially failed: Electron emitted a
cancelled completion, zeroed received bytes and deleted the partial file on
quit. The host now pauses and preserves the partial at shutdown, marks it
failed, and uses Electron's restored interrupted-download API on retry. After
the change the second process observed `failed` and 32,768 bytes, retried with
`Range: bytes=32768-`, and completed the 65,536-byte file. The partial is
retained without overwriting an existing file and the intended final name is
restored at completion. Explicit user cancellation remains a cancellation.

Focused desktop tests cover progress, owner isolation, duplicate reveal,
concurrent names, pause/resume, cleared history during retry, partial retry,
fallback to a fresh request, shutdown preservation, and IPC callback intent.
The Browser model tests cover new-item and explicit-reveal opening, normal
progress leaving a closed drawer closed, and empty history closing it.

The Browser preview was visually inspected with a synthetic host. It does not
prove the integrated Penkra Dev App; the existing Dev window's accessibility
tree did not expose its contents and its running desktop bundle predated this
change. No real Xcode download, Windows/Linux run, live user retry, or packaged
Production validation has been performed. The root formatter check reports an
unrelated pre-existing formatting issue in `ComposerConnectionControl.tsx`;
that file was left untouched.

## Integrated Dev check

After restarting the local account service, the current Browser source was
sideloaded into the Personal Space in Penkra Dev. A 27-byte loopback download
opened the drawer automatically and appeared completed with Open and Show in
Finder; the drawer was visually inspected. A separate throttled 1 MiB loopback
download displayed live progress, Pause and Cancel. A second click on the same
URL while it was active left one active row; the server did receive a second
request, which is expected because suppression occurs on the download event.
Computer Use could not activate Pause while progress updates replaced its
accessibility element. A controlled held transfer and coordinate input then
verified Pause (displayed Paused), Resume, Cancel (displayed Cancelled), and
Try again; after the fixture released the bytes, the retry completed at 1 MiB.
Neither a Production package nor a real large download was tested.

## Local package and isolated runtime check (2026-10-29)

A temporary copy of the current Browser source, excluding `node_modules` and `.DS_Store`, was packaged using the shared `packageAppDirectory` implementation used by the CLI. Validation succeeded for `com.penkra.browser` 0.2.14; the resulting 157,011-byte archive had SHA-256 `55d0de7541dd0897a89e2718ee0ab240a47c11dc760f2790974d864859366203`, passed `unzip -t`, and its `app.js` matched the source SHA-256 `83492f01cfe351c2b24cdca1961fb6bdceb60653b1fa2924f7cf3054c3def78b`. Independently, the same `testAppDirectory` function used by the CLI ran against the temporary source with Dev's Electron and compiled app-test host. Its isolated profile started, installed the App, validated generated help including `tab.open`, opened the tab ready, stopped, and reported the profile removed. This direct function invocation was not a registered CLI call and did not install the archive or exercise downloads in the test host; it is package validation and isolated startup evidence, not packaged Production download verification. No publication occurred.
