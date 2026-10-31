# App tab auto-activation QA — 2026-10-31

P49 is in progress. Local checks against the command pipe exercised a background action, a text snapshot without activation, a geometry snapshot with activation, and a folder-not-open error with `dispatched: false`. A separate observer check switched tabs during a wait and observed `TAB_NOT_ACTIVE` with `dispatched: false`, then switched after a scroll was dispatched and observed `dispatched: true` with an unknown outcome. CLI checks confirmed that tab help no longer lists `activate` and invoking it reports an unknown command. Desktop typechecking passed. These checks use local doubles, not a running Penkra App.

Q75 resolves the test-file conflict: these scratch checks are not kept, and their results go in the P49 commit message. Still required: a real Penkra thread interacting with a background App tab, the remaining full validation and the normal Production update.

A separate two-step observer check switched away during the second wait after a scroll had completed: it stopped on step 2, preserved the completed scroll result, and reported `dispatched: false` for the interrupted step. This also used local doubles; the scratch file must be removed with the other P49 checks before its commit.

The command-pipe client previously omitted the interaction fields from the agent-facing error text when activation failed before step 1, even though the pipe response carried them. The working copy now includes those fields whenever `dispatched` is present. A local socket check confirms that a `FOLDER_NOT_OPEN` response reaches the caller with `dispatched: false` and `outcome: not-started`; no live App was involved.
The same failure was then exercised through the actual command-pipe server and client together, using an activation double: the agent-facing error retained both fields and no action was dispatched. The live App check is still required.

The current retained workspace suite passed (`bun run test`, `/tmp/penkra-overhaul-retained-suite.log`): 34 server files / 228 tests, 17 other retained files / 26 tests, and the desktop auth-contract file / 2 tests. It does not replace P49's live App check or the phone device checks.

Live check, isolated Penkra Dev 2, 2026-10-31: a GPT-6 Luna Low QA thread listed the Apps tab as `visible: false`, took a text snapshot and found Explorer at `d1:e7`, then issued one `penkra tabs act --input '{"tabId":"290cf963-609f-4e47-a3dc-11d13af70764","steps":[{"action":"click","ref":"d1:e7"}]}'`. It returned `clicked: true`, `deliveryMethod: "cdp-pointer"`, `trusted: true`; the actual Dev UI showed Explorer selected. No `tabs activate` command was used. This meets the real-thread background click check; final validation and release remain.
