# P57 shared Computer Use — Dev 2 live checks (2026-11-12)

Setup: Penkra Dev 2 from the current checkout, launcher and runtime both signed with the pinned
Apple Development certificate (`8SUBGT95Q5`, `3d162b5e5`). Settings → General → Computer Use showed
Device Control and Data Access and Screen Recording both Allowed. Each thread was told to use only
the `penkra-computer` tools to open TextEdit, make a new document, type a line and read it back.

| Provider | Model | Result |
| --- | --- | --- |
| Codex | GPT-6.1 Sol, low | Pass: read back `P57 check Codex`; confirmed in TextEdit |
| Claude | Sonnet 5.5, low | Pass: read back `P57 check Claude` |
| OpenCode | Beam Free | Pass: read back `P57 check OpenCode` (3m 51s) |

One thread at a time: Claude's first attempt came right after Codex's turn and every call was answered
"Computer Use is in use by another thread". The refusal works, but the 90 s idle lease outlived
Codex's finished turn. Fixed in `c3ba05613`: a turn ending releases its thread's lease. Rerun:
Claude took the lease and the lease file was gone as soon as its turn ended.

Guard and driver run under Dev 2's Electron (`ELECTRON_RUN_AS_NODE`), so the grants are Penkra's.

Not yet checked: Stop in the middle of an action, and the off switch removing the tools from new
turns. OpenCode's shared config carries no thread id, so its lease ends on the 90 s idle timer
rather than at turn end.
