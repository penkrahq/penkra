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

The combined local package and installed verification are recorded separately
when complete; passing the source fixture does not mean it is installed.
