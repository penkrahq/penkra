# P29 Explorer oversized-preview check, 2026-10-29

Explorer commits `2557d902`, `f7c2e6a2` and `86faf0e1` return a typed oversized result, retain unsaved drafts when the disk file grows past the limit, and show the file actions. The Apps retained suite passed 15 tests and lint reported zero errors.

A disposable browser preview loaded the current Explorer package with a mocked controller reporting a 67,108,865-byte file. It displayed the exact byte count and the Open and Show in Finder controls. Each button delivered the expected path to its mocked shell handler. The preview and its local server were removed afterward. This does not verify the actual Penkra App bridge, operating-system open or Finder reveal; a live host check is still needed.

A later real-host attempt selected a disposable 67,108,865-byte file through the native folder picker. The Explorer tab eventually displayed the file, but returned the older raw “Preview exceeds Explorer's 64 MB limit” error rather than the new recovery UI. The current Explorer distributable was subsequently rebuilt and contains the new message; it still needs to be sideloaded and checked in the host before this is evidence for the fix.

The rebuilt `explorer/dist` was sideloaded into Dev's `penkra-personal` Space through the supported `penkra app sideload` command, using the existing GPT-6 Luna test thread. The command reported success and the Dev desktop log confirmed the update at 19:22:59 UTC. The real-host oversized preview and Finder action remain to be rechecked against this updated installation; computer-use calls timed out while reopening the Apps panel.

The installed sideload's `app.js`, `explorer-files.mjs`, and `operations.js` were compared byte-for-byte with the rebuilt `dist` files and match. This verifies which code was installed, not that the new UI or Finder action worked. A subsequent Computer Use inventory showed Dev running, but capturing its window failed, so the live check is still open.

The installed controller module was also invoked directly with the disposable 67,108,865-byte file, using a stub only to register its handlers. Its real filesystem read operation returned `{kind: "too-large", bytes: 67108865, limit: 67108864}`. This verifies the installed controller's boundary behavior against the fixture; it does not exercise the desktop bridge, rendered preview, or Finder action.

After the updated sideload, the actual Dev Explorer tab opened the 67,108,865-byte fixture and displayed “Too large to preview (67,108,865 bytes). Open it with another app.” with Open and Show in Finder buttons. Selecting Show in Finder opened the fixture directory and Finder reported `large.txt` selected. This exercises the real controller, bridge, rendered UI, and Finder reveal. The Open action was not invoked on the 64 MiB fixture.
