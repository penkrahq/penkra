# P53 model picker verification (2026-11-02)

The picker displays the latest provider-reported maximum when available; otherwise it uses a provider catalog value. Unknown values have no row. Codex's reported value is labeled as such. Compaction thresholds are not offered as window sizes, and multiple-size choices come only from the provider catalog.

In Penkra Dev 2, an existing Claude Haiku 4.5 thread showed the read-only 200,000 row and its account connection. A new draft showed the Connection section and Session and Weekly usage. An existing anonymous OpenCode Big Pickle thread showed the 200,000 row and Free connection. An existing GPT-6 Luna thread visibly showed “Reported Context Window 258,400” and its account usage. Earlier disposable live turns reported 258,400 for Codex, 262,144 for OpenCode and 1,000,000 for Claude, as detailed in `context-window-research-20261102.md`.

The full retained suite passed (229 server tests, 26 shared/desktop tests and 2 desktop auth-contract tests), as did workspace typecheck, lint and formatting for the changed files. No new P53 tests were added under P36.

**Still open:** live verification of this picker with an API-key connection. Dev 2's connection inventory contained no API-key connection. Production has API-key connection records, but this Dev build has not been tested against those credentials; the presence of records alone is not a successful API-key thread check. Complete the remaining release checks before publishing.
