# TODO ledger pruning — 2026-10-22

This is a completion/evidence record, not an additional work plan. Open work and
acceptance checks remain solely in root `TODO.md`. No product or data change was
made by this documentation cleanup.

## Release boundary

0.14.5 release/install evidence: `production-0145-local-20261022.md`.
Connection-native usage implementation and verification:
`connection-native-usage-20261022.md`. P28's outstanding end-to-end validation
remains in TODO; implementation instructions and superseded credential-reader
root-cause details were removed from the active ledger. In particular the native
contract established that credits use `account/rateLimits/read`, not
`account/usage/read`.

## Earlier completed steps and standing contracts

### Landed 2026-10-17/18: P0–P8 (pruned 2026-10-18; full text in this file's history and the commits)

Production updated through 5.A on 2026-10-17 20:38, 21:09 and 2026-10-18 09:03 local (UPDATE OK).

| Item | What it established                                                                                                                                                                                                                                                                                                         | Commits                                            |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| P0   | Bounded head+tail tool output in `data.payload.data.rawOutput`; search indexes only final user/assistant text; one transaction per batch of waiting deltas                                                                                                                                                                  | `8327fa1bc`, `0e7669b86`, `882c1ee78`, `b2ab38cbe` |
| P1   | Open-question state derived from items (no stored counter); a turn's end cancels its open questions                                                                                                                                                                                                                         | `73a21ec3c`                                        |
| P2   | One transcript lifecycle: the server marker after listening, single-flight latest-wins reads                                                                                                                                                                                                                                | `f80f4eac5` (corrected by P8)                      |
| P3   | Window visibility never detaches App views; agents act whenever some window shows the tab's folder, including minimized or covered windows (`canUseAppTabWindow`, `appTabOpenedRouting.ts:44`); cursor animates only while drawn; document-coordinate hit tests; shared scroll-into-view; honest undrawn-screenshot refusal | `f3f33dffc`, `029860a6b`, `1c8ebdb6d`, `3a8cde01c` |
| P4   | Outline/detail paging; one turn row before each turn's provider work; consecutive `seq` renumbering; one list row per visible thing; newest-step summary ids; anchored older-page loads                                                                                                                                     | `4064660bd`, `a54c6b796`, `136e52583`              |
| P5   | Keep-awake driven by the server's working-thread set (running, no open question). **Its stream dies after 5 quiet minutes and does not reconnect: P18**                                                                                                                                                                     | `39c91e38b`                                        |
| P6   | Open `question` rows drive the answer card                                                                                                                                                                                                                                                                                  | in `a54c6b796`                                     |
| P7   | Fixed shortcut table in code; `keybindings.json` retired                                                                                                                                                                                                                                                                    | `15a522edd`, `8d4a858b3`                           |
| P8   | Transcript read independent of subscription; row read uses its own result; per-root coalesced workspace changes; failure messages logged. **The actual cause of "didn't load" was found afterwards: server-side expensive-read rejections (P16)**                                                                           | `fd37a52da`, `d6c68e3a7`, `cae387fa0`              |

Open acceptance checks are tracked in TODO, not in this evidence record.

## Completed mobile setup

**Done:**

| #   | What                                                                                                                                         | Evidence                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| M0  | Own repo, history extracted, `archive/mobile-v1` tag                                                                                         | penkra-app `b50c01b`, `4e9252d`                                     |
| M2  | Queue, question-answer and Stop on the iPhone 13 (LAN test server)                                                                           | penkra-app `3dc98f0`                                                |
| M3  | Sign-in through the existing website (`ASWebAuthenticationSession`, client id `penkra-mobile`, callback `com.penkra.mobile://auth/callback`) | penkra-app `b24fa14`; backend `ac0b25d`, website `4fd3f51` deployed |

## Scope of this pruning

No completion is inferred from a release alone. P9–P27 specifications and their
acceptance criteria were retained where this pass did not establish full closure.
The runtime inventory is not fully reconciled and the owner-based disk cleanup is
not certified complete. Unrelated planner edits and mobile design work were preserved.
