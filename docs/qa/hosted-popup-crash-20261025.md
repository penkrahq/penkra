# Hosted popup destruction crash — 2026-10-25

## Direct Production evidence

At 16:53:56.859 MDT, desktop run `2d7731c0b17e` logged an uncaught
`TypeError: Cannot read properties of undefined (reading 'id')` in
`#disposeHostedPage`, called by the popup `WebContents.restore` listener.
Installed bundle code maps directly to `appTabViewHost.ts`: the first cleanup
operation reads `page.view.webContents.id`. No local updater had started since
the successful 11:03 installation. The attachment candidate was not installed.

`#adoptHostedPopup` registers that listener for the popup's `destroyed` event.
It selects the opener, then calls `#disposeHostedPage(record, popup, false)`.
The callback therefore performs its renderer lookup after destruction, before
it can finish restoring the opener. An uncaught exception in desktop main
terminates the entire application, not just that popup.

The exact cleanup code is also present in tag `v0.14.5`; blame in this checkout
attributes it to the 0.14.6 release baseline `4587a81a1`. This establishes that
it predates today's runtime/media commits, not when it was originally authored.
The logs do not establish which website initiated closure or whether closure
was requested by a page, a person, or another native lifecycle event.

## Controlled native reproduction

An isolated, unattached `WebContentsView` was created with the repository's
Electron 44.4.1. It loaded an inline data page, registered `destroyed`, and closed
its contents with `waitForBeforeUnload:false`. The listener inspected the live
view getter and a retained contents reference, catching only the diagnostic
probe's error so the probe could finish normally:

```json
{
  "electron": "44.4.1",
  "rendererId": 1,
  "retainedContentsDestroyed": true,
  "viewContentsType": "undefined",
  "currentCleanupError": "Cannot read properties of undefined (reading 'id')"
}
```

The probe exited zero. It used its own scratch profile, no Production data,
external websites, accounts, or Penkra process. This reproduces the exact native
getter/destruction mechanism, not the full historical popup interaction.

Electron's documented `close()` contract says successfully closed contents are
destroyed and no longer usable:
<https://www.electronjs.org/docs/latest/api/web-contents#contentscloseopts>.

## Adjacent cleanup boundary

The detached-host lookup (`#detachDetachedView`) also obtains its map key from
`view.webContents.id`. It is reached by hosted-page disposal when no shell owns
the tab. Merely guarding the first failing read would leave this second native
lookup exposed. The owning record currently retains the view but not a stable
physical renderer identity or a completed-disposal state.

## Approved implementation and verification

After operator approval, hosted pages retain their WebContents reference and
physical renderer ID at creation. Detached hosts are indexed by their retained
view object. One destruction listener handles roots and popups, removes closed
openers, restores a surviving opener, and disposes each page exactly once.
Disposal diagnostics contain retained tab/page/renderer identities, not content
or URLs. No database or provider behavior changes.

An actual AppTabViewHost native fixture reproduced the original crash before
the change; the same popup-close scenario passed afterward. The durable runner
`scripts/qa/hosted-page-lifecycle.cjs` covers nested popup restoration, closure of
an inactive opener, explicit tab retirement, and root-page closure, each with a
shell and detached. All eight cases passed on Electron 44.4.1; 17 renderers were
disposed exactly once and a peer tab survived. Native close completion is awaited
through destroyed events, not assumed synchronous or delayed by timers.

Reproduce from the repository root with an absolute isolated scratch profile:

```sh
bun build scripts/qa/hosted-page-lifecycle.cjs --target=node --format=cjs --external electron --outfile .penkra/scratch/p32-native/lifecycle.cjs
apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron .penkra/scratch/p32-native/lifecycle.cjs "$PWD/.penkra/scratch/p32-native/profile"
```

The four existing desktop host/activation/idle-close/opened-routing suites passed
(38 tests). Final workspace formatting, lint (warnings, zero errors), and all
11 typecheck tasks passed. Native Electron emitted platform/extension warnings;
these were not assertion failures. Production was reopened unchanged while the
combined package was prepared; Strategy's live UI was observed working.

## Combined local Production installation

The combined 0.14.6 build includes P31 mixed media and P32 hosted-page lifecycle
changes (source `67351b7a6`). Build ran 17:17:14–17:22:09 MDT. Developer ID team
`Q3DX82J2GK` and deep/strict signature verification passed.

- DMG SHA-256: `3b91b48a67aad4d4fa735a1dfb4d644ec972b1520c0fd073ab02e8907e2f1d5e`.
- Installed app.asar SHA-256: `d621132685be6a69cb60c1cc9b915f55e60b43480e328e529aea8bfd68b355f9`.
- Canonical updater `20261025-172255-555880`: UPDATE OK, agent exit 0.
- App/backend PIDs 88859/88869, fresh backend port 64112, started 23:25:17Z.
- Independent post-agent check: both PIDs alive, installed hash matches, `/status`
  reports version 0.14.6 and migration `ok`. No migration or restore occurred.
- Fresh desktop run `5cc8d65ed3ff` loaded required Apps 0.2.10 for four spaces and
  rendered a thread-home log. No fatal exception appeared in this run through
  17:28 MDT. A second pre-update crash at 22:59:32Z had the identical old stack.

Computer Use timed out obtaining the installed window; even its inventory call
timed out and reset its kernel. Therefore post-install visual QA remains open.
This limitation does not negate native before/after reproduction, nor does backend
health prove the installed mixed-media layout. No public release was changed.

Follow-up at approximately 18:17 MDT: Computer Use successfully read and captured
the installed Production window. Main's sidebar threads, new-thread tabs,
account/model controls and empty composer rendered visibly. A later call found
the Mac locked again, before the sent-media example could be opened. The basic
installed window check therefore passes; the mixed-media content check is still
open. No chat message was sent and no draft was modified.
