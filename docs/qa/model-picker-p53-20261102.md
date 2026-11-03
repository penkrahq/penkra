# P53 model picker verification (2026-11-02)

The picker displays the latest provider-reported maximum when available; otherwise it uses a provider catalog value. Unknown values have no row. Codex's reported value is labeled as such. Compaction thresholds are not offered as window sizes, and multiple-size choices come only from the provider catalog.

In Penkra Dev 2, an existing Claude Haiku 4.5 thread showed the read-only 200,000 row and its account connection. A new draft showed the Connection section and Session and Weekly usage. An existing anonymous OpenCode Big Pickle thread showed the 200,000 row and Free connection. An existing GPT-6 Luna thread visibly showed “Reported Context Window 258,400” and its account usage. Earlier disposable live turns reported 258,400 for Codex, 262,144 for OpenCode and 1,000,000 for Claude, as detailed in `context-window-research-20261102.md`.

The full retained suite passed (229 server tests, 26 shared/desktop tests and 2 desktop auth-contract tests), as did workspace typecheck, lint and formatting for the changed files. No new P53 tests were added under P36.

**API-key check:** After the authorized local Production update, the existing API-key-backed Phone QA thread opened in Penkra 0.14.8. Its model picker showed Beam Free, Context Window 1048576, the OpenCode Go connection, and “Usage isn’t available for API keys.” This checks the actual connection and thread without sending an additional message. Complete the remaining release checks before publishing.

A fresh local macOS 0.14.8 candidate including Q97 and the picker was built under Node/tsx with the explicit system Python after Bun's native rebuild failed Python discovery. The staged app at `penkra-desktop-mac-stage-YnWLRV/app/dist/mac-arm64/Penkra.app` passed `codesign --verify --deep --strict`; `/tmp/penkra-q97-release` passed the update ZIP, manifest, blockmap and HEAD smoke (`/tmp/penkra-q97-mac-smoke.log`). This is a locally signed, unnotarized candidate, not a published release or proof that same-version updates will be offered.

The Q97 follow-up was included in a fresh signed candidate at `penkra-desktop-mac-stage-KETLIW/app/dist/mac-arm64/Penkra.app`; signature and update-artifact smoke passed (`/tmp/penkra-q97-followup-smoke.log`). The authorized local updater completed successfully: `~/Penkra/.penkra/updates/20261102-231101-ny4uslya/report.md` reports Penkra 0.14.8 ready and migration status OK, with the prior app retained. This was a local update, not a public release.
