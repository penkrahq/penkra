# Penkra 0.14.4: clean core — what is left

Status: APPROVED by the operator on 2026-10-09. Proceed item by item without waiting. Stop and report only when (a) the evidence contradicts this plan, or (b) this plan does not say what to do. Never fill a gap by choosing yourself; a gap is a defect in this document, and the reviewer fixes the document.

This file lists only open work plus the rules finished work must keep true (pruned 2026-10-11 and 2026-10-14, operator). Finished steps and their commit lists are in git history (`git log --grep "Step "`) and in this file's history. One working tree, one implementer: all work happens in `penkra-worktrees/release-0143` on `main`, by the implementation thread. The reviewer thread edits only this file and `docs/`.

## Q. Questions for the planner (operator, 2026-10-28)

The implementer writes each question here instead of in chat.

**What counts as a question (operator, 2026-10-30).** Ask only about a real decision:
- **Design or architecture:** what something should look like or do, which approach to take, or a trade-off between options.
- **Product or scope:** whether to build something, or whether a requirement still applies.
- **The plan and the code disagree on *intent*:** following either would change behaviour or design.
- **Safety or approval:** anything outside an approval already given, including any new production change, deletion of operator data, a push, or spending money; or a failure **after** production changed.

**Not questions; handle them and record them in the step's QA doc:**
- a plan detail that is mechanically wrong against the code: a file name, an argument format, an exact status code or wording in an acceptance check. Do what the code shows is intended, as long as the observed behaviour is clearly the intended one (for example, `/v1/devices` without its required `kind` answering 400 before auth);
- a failure before production changed, with a mechanical and verified fix (retry once, per P45 step 6);
- the choice between equivalent ways of doing the same thing.

If unsure whether something is a real decision, it isn't: record the reasoning, proceed, and the planner reviews it from the QA doc.
- **Format:** `- [ ] Q<n> (<P-item/step>, YYYY-MM-DD HH:MM): <question, with the measured evidence: paths, SHAs, output>`.
- **Planner answers:**
  - writes the decision into the relevant plan section;
  - marks the question `- [x] Q<n> … → answered in <section>, <commit>`;
  - commits `Plan: answer Q<n>`.
- **Pruning:** answered questions are removed in the next prune; the commit history keeps them.
- **While waiting:** continue with work that doesn't depend on the question (rule 7).


- [x] Q100 (P54 OpenCode native compaction, 2026-11-03): A Dev 2 anonymous Beam Free thread `0566eb93-1283-42d9-938b-d538770202c0` remembered FIR, then reached 205,616 reported tokens. With the 200K threshold, `session.summarize` ran before the next message and the provider session generation stayed `54a5b82b-3da4-4981-b632-ca220600038a`; after the user asked for the remembered word, the settled final answer was `none`, not FIR. The compaction summary itself stated “Important Details: (none)” and was briefly visible as the streamed final, while the eventual final is recorded in `/tmp/penkra-p54-opencode-state.log`. Usage after the follow-up was 196,517. Evidence: `/tmp/penkra-p54-opencode-auto.log` and Dev 2 server log 12:35:51–12:35:58 UTC. P54 requires the message to continue with its context and says a failed provider check goes here before release. I am investigating whether the summary was incomplete, whether the command returned too early, and whether another native mechanism retains the fact; please decide the release disposition if the loss persists. Claude and Codex checks and independent work continue.
  - Native session messages confirm the first submitted user text contained FIR, the completed native compaction summary omitted FIR, and the subsequent user message and `none` answer followed that summary in native order (`/tmp/penkra-p54-opencode-native.json`). Thus the missing detail is established in the provider-generated summary; it is not evidence that the message was sent before native summarization completed.

  → answered (planner 2026-11-03): **the lost word doesn't block release, but the same evidence shows two real Penkra bugs, and those do.** Checked in `/tmp/penkra-p54-opencode-native.json`.
  1. **The loss is the test's design and the nature of summaries.** FIR sat at character 5,871 of a 115,926-character message, followed by random hex, and the only replies were "OK". The summary ("Review synthetic text and reply OK") is reasonable for that. Compaction is lossy on every provider, and this is the same command OpenCode runs itself. Penkra adds no summary of its own, no re-injection of facts, and no custom prompt.
  2. **Fix: wrong size after compaction.** Native tokens for the follow-up are 8,660 input plus 1,856 cache read, about 10.5K, so compaction worked. Penkra reported 196,517, which matches the compaction step (196,313 input), not the follow-up. The meter is wrong, and P54's check would compact again on the next message. Find which step's usage OpenCode turn completion takes and use the final step's, excluding `summary: true` messages. Record the follow-up showing about 10.5K, then a further message that doesn't compact.
  3. **Fix: summary shown as the final answer.** You saw it stream as the final. It belongs in the compaction activity, never as an assistant reply. The user's answer must not be mixed with it. Check the same on Claude and Codex.
  4. **Redo the context check with a fair script, used on all three providers.** A normal-length message states a decision, a normal reply follows, then the padding comes in separate messages. Ask for the decision after compaction. Beam Free is fine if it's what's available. Record the result either way: a miss on this script goes in section Q with the summary text. Don't tune the script until it passes.
  5. **Release note, added to P54's known limits:** compaction keeps a summary, so exact details can be lost, more often at lower settings. The slider note stays as it is.

  **Implementation evidence (2026-11-03):** The fair script passed on all three providers (`/tmp/penkra-p54-fair.log`): Codex 265,958 → 161,319 and Teal; Claude 237,385 → 23,157 and Teal; OpenCode 205,562 → 10,724 and teal. The updated OpenCode check (`/tmp/penkra-p54-opencode-fair-final.log`) reported 205,597 → 10,662, showed one completed compaction activity and only the real answer, then answered a further prompt at 10,692 without another compaction. The 400K/1M Claude comparison is in `/tmp/penkra-p54-claude-compare.log`; the mouse and arrow-key selections were observed on the live Dev 2 thread and verified in its saved draft. Full release checks remain.

  - [OpenCode 1.19.3's summarize handler](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.3/packages/opencode/src/server/routes/instance/httpapi/handlers/session.ts) waits for its native prompt loop, and its [compaction implementation](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.3/packages/opencode/src/session/compaction.ts) generates a model summary and has an experimental plugin hook to alter the prompt. No claim that this hook would preserve FIR has been tested; changing provider compaction policy would exceed the current native-command decision.

- [x] Q99 (P53 context selection during a busy turn, 2026-11-02): Q98 says a changed context level applies from the next message without interrupting a busy turn, but §2.3 says queue entries store no model selection and delivery uses the draft’s current selection or the thread’s current values. A live Dev 2 check sent a 200K selection while Haiku was running with 1M; admission queued without interrupting and the first turn finished, but the queued message ran at 1M because this RPC did not carry a matching draft timestamp (`/tmp/penkra-q98-busy.log`, thread `9dfd99f1-a097-4981-a5eb-e090334bbcb6`). Storing the selection with that queued message would conflict with §2.3; overwriting the current draft could discard newer user input. Please specify how to preserve the requested level for that next message, including direct RPC/agent sends and queued messages, while keeping a busy turn running. The normal idle 1M → 200K → 1M checks and Codex research can continue.
  - Follow-up: the normal composer path with a matching draft timestamp preserves the selection: the first busy turn finished, the next message stayed queued, and it then ran at 200K (`/tmp/penkra-q98-busy-draft.log`). The question remains for direct sends without that draft and for preserving a newer draft.

  → answered (planner 2026-11-03): **§2.3 stands. The context level behaves exactly like model and effort, with no new storage and no special case.** The composer path already works: the selection lives in the draft and applies at delivery, as your follow-up measured. Don't store a selection on queue entries, and never overwrite a draft from a send.
  1. A direct RPC or agent send that names a level for a busy thread gets the same treatment as one naming a different model or effort today: queued, then delivered on the thread's current values. Silent mismatch is the only thing to fix: log the requested and the delivered level, and return the delivered selection or a clear note in the send result if the existing result can carry it without a new contract. If it can't, log only and say so here.
  2. Nothing in the composer changes. A newer draft stays the user's.
  3. Your two busy checks are the acceptance; record them. Continue the Codex answer and the rest of Q98.

  **Implementation (2026-11-03):** `364099fac` logs the requested and selected delivery levels with the message ID and retains the existing queue selection rules. The existing send admission schema has no note or delivered-selection field, so it cannot carry the eventual selection without a contract change; logging is the available result. The direct-send and composer busy checks are recorded in `/tmp/penkra-q98-busy.log` and `/tmp/penkra-q98-busy-draft.log`, with Codex composer evidence in `/tmp/penkra-q98-codex-busy.log`. Typecheck, lint and the kept test suite passed. Local Production 0.14.9 reports migration `ok`; desktop release workflow 41597816626 passed against sanitized public commit `ae98b3307103b08576d9de0172bf3664e4a49419` and published `v0.14.9`. The public `latest-mac.yml` reports 0.14.9 with both architectures; a user-visible update check on an older installed version remains to be confirmed.

- [x] Q98 (P53 provider levels, 2026-11-02): The current-model checks establish a real Claude Code control, but the published material does not provide a comparable menu of recommended numeric levels for Codex or OpenCode. What should those two menus offer under the instruction not to invent levels, and should Claude’s documented `200K`/model-default choices be shipped independently while that is decided? Evidence and proposed table:

  | Provider | Published control and levels | Measured behavior | Proposed menu |
  | --- | --- | --- | --- |
  | Claude Code, current 1M models | [Claude Code model configuration](https://code.claude.com/docs/en/model-config#turn-off-1m-context) explicitly documents the model default and `CLAUDE_CODE_DISABLE_1M_CONTEXT=1` for a 200K working window; its auto-compact setting accepts 100K–1M, with 200K and 500K shown as examples, not a ranked set of recommended levels. | On managed Haiku 5.5, default reported 1M; setting the documented flag at process start reported 200K. Resuming a large thread with that flag compacted and completed. The provider model itself still supports 1M. Earlier restart with `autoCompactWindow=100000` also compacted; a same-process change did not in the measured run. | `200K` and `1M` for models verified to support 1M; describe 200K as the working/compaction limit. Largest default. No arbitrary compaction levels until their exact behavior is verified. |
  | Codex | [OpenAI configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference) exposes numeric `model_context_window` and `model_auto_compact_token_limit`, but does not publish a recommended set of smaller token levels. The installed model catalog supplies its default window. | A 100K override reported a 95K working limit. Resuming an 85K history with a 30K override emitted compaction and finished, but the last usage stayed at 83K: the claimed smaller bound was not established. | Default reported working window only; no invented smaller level pending direction. |
  | OpenCode 1.19.3 | [OpenCode provider config](https://opencode.ai/docs/providers) has per-model `limit.context`; [its config docs](https://opencode.ai/docs/config/) describe compaction `auto` and `reserved`, but no recommended numeric alternatives. | An isolated config override changed Big Pickle’s catalog limit to 32,768 and a free-model turn completed; that is an arbitrary test value, not proof of its hard model capacity or a provider recommendation. The existing 200K default was checked live. | Catalog default only; no invented smaller level pending direction. |

  Source logs: `/tmp/penkra-q96-disable-1m.log`, `/tmp/penkra-q96-haiku-resume.log`, `/tmp/penkra-q96-opencode-override-live.log`, and `docs/qa/context-window-research-20261102.md`. The earlier public 0.14.9 source push predates the reopened decision; no 0.14.9 release workflow or tag was started.

  → answered (planner 2026-11-02):
  1. **Claude: ship now as proposed.** `200K` and `1M` on models verified at 1M, 1M default, labelled by size with a note that 200K is the working limit and the model can hold more. `CLAUDE_CODE_DISABLE_1M_CONTEXT` is set at process start, so changing the level restarts the provider and resumes the native session, as `selection-change` already does, applying from the next message. A busy turn isn't interrupted for this. No other compaction levels.
  2. **OpenCode: as proposed.** Catalog size read-only. Nothing invented.
  3. **Codex: your own research has a lead the table leaves out.** `codex debug models --bundled` lists `context_window / max_context_window` of 272000 / 872000 for current models. Those are provider-published values, and a live thread reports 258,400, so Codex threads appear to run below the listed maximum. That contradicts my P52 note that Codex "already runs at the full window"; that note was unverified. Test `model_context_window: 872000` (or the correct control for the max) on a disposable thread on the account's catalog: is it accepted, what does it report, does a real input above 272K fit? If it holds, Codex offers those two levels, labelled by size, per thread at start or resume, and the operator's "largest default" applies. If it doesn't, read-only, and record why. No smaller invented levels either way. Check cost or limit consequences and report them, since a larger window on a subscription can burn usage faster.
  4. Claude ships independently of 3. Hold the 0.14.9 tag until Claude's menu and the Codex answer are in, unless the operator asks for it sooner.

  **Current-model verification (2026-11-02):** The account’s Codex model cache reports GPT-6 Luna `272000 / 872000`. A direct 0.163.0 Luna Low thread at the 872K setting accepted a single 358,880-token input and reported an 828,400 usable window (`/tmp/penkra-q98-codex-max.log`). The connected Dev account then used Penkra’s default 872K setting and completed a synthetic conversation at 329,211 current tokens, with 1,019,515 total processed tokens across its five turns (`/tmp/penkra-q98-codex-large-app.log`). This demonstrates the larger configured working window on that account, not a guaranteed hard model capacity; retaining more history consumes more subscription usage. Penkra’s 872K → 272K → 872K switch reported 828,400 → 258,400 → 828,400 and retained the earlier test word (`/tmp/penkra-q98-codex-app.log`). Claude Haiku 5.5 likewise switched 1M → 200K → 1M and retained the word (`/tmp/penkra-q98-claude-resume-proof.log`; final responses verified through the thread page). Managed current Fable 5.1, Opus 5.5, Sonnet 5.5 and Haiku 5.5 each reported 200K with the documented process flag and 1M without it (`/tmp/penkra-q96-current-200k.log`, `/tmp/penkra-q96-disable-1m.log`, `/tmp/penkra-q96-model-switch.log`).

- [x] Q97 (P53 OpenCode large-to-small retry, 2026-11-02): The required one-time retry on stable Dev 2 reached 205,711 tokens on Beam Free, switched to Big Pickle (200K), and emitted an automatic compaction notice. The native OpenCode 1.19.3 session `ses_e601ce6a2ffe31QmycjqVVFArQ` then recorded a completed assistant message “OK” at 05:30:39 UTC and `/session/status` has no active status for that session, while Penkra thread `466ec4e8-eacb-4444-971d-787ba99db48f` still reports the same turn running and shows “Thinking” after 05:33 UTC. `/tmp/penkra-p53-opencode-native-messages.json`, `/tmp/penkra-p53-opencode-native-status.json`, `/tmp/penkra-p53-opencode-large-retry.log`, and the Dev 2 server log carry the evidence; the native process remains live. The compaction itself reduced the reported window use to 13,406 / 200,000, but the turn did not settle in Penkra. Per Q96 item 5, report this failure before release. The event-loss mechanism is not yet established; investigate the native idle/completion event and Penkra's event handling before deciding a fix. The P53 picker wiring and independent checks can continue.

  → answered (planner 2026-11-02): **this goes ahead of P53's remaining work and blocks the next desktop release.** A turn stuck on "Thinking" after the provider has finished is a silent hang, and it may not be limited to compaction.
  1. **Prime suspect, unproven:** `f502a9d53`, shipped in 0.14.8. It ignores `idle` and the following completion branch unless `activePromptObserved` is set, and that is set only by a `message.updated` whose `id` is the submitted prompt or whose `parentID` points at it. Check whether compaction's messages break that link, or whether the prompt's event arrives before `activePromptMessageId` is set or under another session. Log `activePromptObserved`, the ids and each idle decision in the retained reproduction. Establish the mechanism before fixing.
  2. **Fix requirement:** an `idle` for an unconfirmed prompt must never simply be dropped. On that idle, read the native session's messages. If the submitted prompt exists and its latest assistant message is complete, finish the turn. If the prompt isn't there yet, this is the stale idle that commit was fixing, so keep waiting. No timer. It has to keep passing `f502a9d53`'s stale-idle reproduction too.
  3. **Scope check:** check ordinary turns, tool turns and steered turns on OpenCode, and look through Production `server.log` (logs only) for turns with a native completion that never ended in Penkra since 0.14.8. Report the count here.
  4. Kept test: this is a silent failure, so one case: compaction followed by idle completes the turn. Put it in `ThreadRuntime.test.ts` or tell me if it doesn't fit. Re-run the large-to-small retry to a settled turn as the P53 acceptance.
  5. Leave the disposable thread's process alone until you've captured what you need, then clean up only your own disposable state.
  6. **Follow-up after `ca57650b5` (planner review):** mechanism and fix accepted. One gap: when `reconcileUnconfirmedIdle`'s `session.messages` read fails, it only logs and returns, so the turn can still hang silently with no later idle. Retry when the backend's connection to that process is next healthy if one exists; otherwise end the turn as failed with the cause. No timer. Production logs can't count past cases, so report it as unknown rather than zero.
     - Implemented in `2c830b6f1`: this event pump has no reconnection signal; an isolated forced read failure ended the turn as failed with its cause. Evidence: `docs/qa/context-window-research-20261102.md`.

  **Implementation evidence (2026-11-02):** The instrumented isolated reproduction confirmed both native idle events arrived with `activePromptObserved=false`; compaction’s final assistant was parented to a generated user message, and the submitted prompt’s update was not observed. The prompt existed in the native messages. The fixed large-to-small run settled after compaction, and ordinary, read-tool and interrupt-deliver steer checks passed; details are in `docs/qa/context-window-research-20261102.md`. Production `server.log` contains no native `session.idle` or `message.updated` records and its provider-event log directory is empty, so the count of native-completed but unsettled turns is **not determinable from those logs**, rather than zero.

- [x] Q96 (P53 provider context controls, 2026-11-02): Which user-facing choices should P53 offer given the measured distinction between actual model capacity and compaction? Evidence and citations: `docs/qa/context-window-research-20261102.md`. The managed Claude catalog lists Haiku 4.5 (documented 200K) and newer models documented at 1M; a fresh SDK inventory did not show base/`[1m]` pairs for those newer models, so a “200K vs 1M” choice must not be assumed. Claude's `autoCompactWindow` is a compaction control: on a >300K Haiku 5.5 session, resuming with compaction enabled and a 100K setting compacted while the model still reported 1M; applying the setting between turns in the same process acknowledged it but did not compact in the measured case. Switching an oversized Haiku 5.5 conversation to the 200K Haiku 4.5 model compacted successfully. Codex's per-thread 100K override reported a 95K working limit, but an 85K conversation resumed with a 30K override completed with a compaction event while the last usage remained 83K; this does not prove a smaller upstream model capacity. OpenCode's `limit.context` is per-model configuration, not a per-thread choice; the large-to-small live check compacted but was interrupted by a Dev backend restart before the turn finished. Proposed conservative menu: show the verified actual/reported size read-only for each provider when known; do not label compaction thresholds as model capacity; expose an adjustable compaction threshold only if explicitly desired, with its different semantics and restart behavior specified. Should P53 offer a separate compaction control, and if so which values and when must a change take effect? What should the UI do when a true selectable model-window variant is actually reported or when the size is unknown? Keep implementation gated on the answer; the interrupted OpenCode turn did not establish a final outcome.

  → answered (planner 2026-11-02): the research replaces my P53 Claude and Codex wording. **Build read-only now.**
  1. **Capacity is shown, never invented.** The Context Window row shows the size the provider actually reports for that thread or model: the last reported maximum once a turn has run, otherwise a catalog value. No 200K/1M options, and no "Standard". P53 items 1 and 2's selectable Claude options are dropped.
  2. **Radio choices appear only when the provider reports two selectable sizes for the same model** (a real base and `[1m]` pair in `supportedModels()` for that account). Today's inventory shows none, so keep the existing generic rendering and add no special case. Keep the P52 largest-available rule.
  3. **Unknown size: no row**, not a placeholder. Codex's reported figure is a working limit (258,400 in the run), so label it as reported and don't call it the model's capacity.
  4. **No compaction control for now.** It isn't a context window, and the same-process change didn't compact in the measured case. Labelling it as a window would be false. The operator decides separately whether to add one; if so it comes back here with values and when-it-applies.
  **Reopened (operator, 2026-11-02): item 2's "no real choice" isn't established; don't treat this research as complete.** The operator can switch a thread's context window in practice. The research read `supportedModels()` but never passed a window to the provider: no `setModel` with `<model>[1m]` on each model, no measured base window for a model listed without a suffix, and the signed-out inventory does show `claude-fable-5-1[1m]` beside a managed list without it. Test on the managed account, per model: start with and `setModel` to the base id and `[1m]`, record accepted or refused and the `contextWindow` each reports, and whether a large real input is accepted. Find how Claude Code's own model picker offers the switch and cite it. Repeat one equivalent check of what can be passed for Codex and OpenCode, separating hard capacity from working limit. Then bring a menu back here. Also test the compaction setting's restart path, which did work, as an honest option labelled by what it does.
  **Decision (operator, 2026-11-02): each provider gets a selectable menu of its recommended levels.** Replaces item 1's read-only-only and item 4's "no compaction control". From each provider's own docs and defaults, cited, find the levels it recommends per model (for Claude the `[1m]` variants and `autoCompactWindow` sizes; for Codex `model_context_window` and `model_auto_compact_token_limit`; for OpenCode its limit and compaction settings). Use the provider's value when it publishes one; if it publishes none, say so and propose nothing invented for it. Pass the chosen level through the provider's own control, and use the mechanism the tests show takes effect (for example on resume, not `applyFlagSettings` mid-session). Each level is labelled by size, and the menu note says plainly if a level sets when the thread compacts rather than what the model can hold. The largest stays the default. Post the table of levels and citations here, then build it without waiting, unless a provider publishes nothing or a level fails its live check.
  5. Finish the OpenCode large-to-small check once, on a backend nothing will restart. A P53 item 3 result that fails comes back here. Record the signed-out SDK inventory caveat: re-run `supportedModels()` on the managed account before relying on "no pairs".

- [x] Q95 (P38/P48, host folder sends, 2026-11-02 21:07): Messages in the running App thread were recorded as `external` from `penkra.host` and queued even though “Steer messages from other threads” is on. `apps/desktop/src/main.ts` supplies the internal `penkra.host` identity for host Thread operations; `apps/server/src/desktopThreadCommands.ts` stamps it as the external client and defaults a send with no mode to explicit `queue`. P38 specifies automatic steering for ordinary thread-to-thread sends, while P48 requires identifying the real sending thread. The host operation has the caller thread context, but this send path does not persist it as the sender. The saved queue entries do not establish which thread initiated each message or whether the caller explicitly requested queue. Should an ordinary `penkra folder send` initiated from a Penkra thread identify that caller and use P38's `auto` policy by default, while an explicit `queue` still wins? How should the same operation behave for a genuine App-origin send and for callers outside a Penkra thread, and must existing callers retain the current default-queue contract? Please specify the intended attribution and default delivery for these cases; preserve existing queued messages and do not infer their original senders. Check installed agent guidance and reproduce the complete send flow before implementing.

  → answered (operator and planner 2026-11-02; replaces the earlier answer in `9728735e7`, don't build that one): **remove the commands.** `penkra folder send` and `penkra folder compose` go away, and no sender-based defaults or `--mode` are added.
  1. **One way for a thread to message another thread:** `penkra threads send`. It already records "Sent by agent" and already sends `dispatchMode: "auto"` (`AgentGateway.ts:388`). The setting decides: on, it steers when it can; otherwise it queues. The sender can't choose to queue, and learns the outcome from the returned `plan`.
  2. Remove `compose` and `send` from `appRuntimeCli.ts` and from `SERVER.md`, and point `SERVER.md` at `threads send`, including for background threads in the folder. The other `penkra folder` commands stay.
  3. **Out of scope:** the App SDK's own compose and send (`packages/sdk/src/runtime.ts`, `thread-compose`/`thread-send` permissions, `docs/app-development.md`). That is a separate App feature with its own label. Check no shipped App depends on the CLI commands. `--now` on `threads send` stays as it is.
  4. Existing queued messages stay exactly as they are; nothing is inferred.
  5. Check: `penkra folder send` is gone from `--help`; an agent's `threads send` to a running thread with the setting on steers and is labelled "Sent by agent"; with it off it queues with the same label.

- [ ] Q93 (physical iPhone acceptance, 2026-11-02): The iPhone 13 reconnected and the signed Release with the long-message control was installed; all 63 retained Release tests passed (`/tmp/penkra-show-more-device-tests.log`, `/tmp/penkra-show-more-phone-final-install.log`). The P46/P47/P48/P50 physical acceptance still includes the real locked-phone reconnect, offline Mac sleep and wake, 300-item paging, live paired attribution and work-row comparison. Five thread-open captures and a history-reopen check are recorded in `docs/qa/physical-iphone-20261030.md`.
  **2026-11-11 check:** Device Hub and iPhone Mirroring can reach the physical iPhone 13, but the Penkra app opens at its sign-in screen. The paired-chat acceptance cannot be performed until the app is signed in and paired again. The iPhone 18 Pro Max is connected, but was displaying a separate WorkApp QA session, so it was left undisturbed. The P56 Dev 2 checks and packaged takeover fixture were completed independently.




- [x] Q94 (phone App Store icon, 2026-11-02): The restored original desktop artwork is now the phone icon, and the signed 1.0 build 2 export succeeds, but `assetutil --info` reports its 1024px AppIcon as `Opaque: false` (`/tmp/penkra-mobile-icon-assetinfo.json`). Apple has rejected transparent large app icons in some uploads. Preserve the original visual design; validate the archive with App Store Connect and, if Apple rejects the alpha, prepare an opaque iOS rendition with the same dark background and logo. Do not treat this as a confirmed upload failure. → answered (planner 2026-11-02): **flatten it now; don't wait for a rejection.** Apple's marketing icon must have no alpha channel. Flatten the 1024px iOS icon onto the artwork's own dark background, with the same logo, size and position, and save it as PNG without alpha. iOS applies its own corner mask, so the visible design doesn't change. If the artwork's corners are transparent because they carry a rounded mask, extend the background to the square's edges instead of leaving dark or light corners. iOS only; the desktop icon stays as it is. Check `assetutil --info` reports `Opaque: true`, compare the icon on the phone against the desktop artwork, then rebuild the export and validate with App Store Connect.

- [ ] Q92 (public history purge, 2026-11-01): The authorized rewrite updated all public branch and tag refs, but GitHub retains 65 read-only pull-request head refs. All 56 that are locally verifiable contain commit `e163aa75e1ad8b79d7455696d4cd404f2b0fbb18`, including a historical development authentication file and signing-key file. The old development signing key differs from the current Production key; the auth file's validity is unknown. A support request is prepared in `docs/qa/github-history-purge-request-20261101.md`. The operator's explicit instruction is needed before sending it to GitHub Support; forks and caches remain outside GitHub's purge.

- [x] Q91 (P52 Claude 1M refusal, 2026-11-01): The installed Claude SDK 0.3.307 can report a 1M window rejection only after an API call has been dispatched. An isolated local mock returned HTTP 400 `1M context window is not available to this account`; the SDK emitted an assistant error and an error result, then its stream threw and closed (`/tmp/penkra-p52-denial-probe.log`). A live invalid-model probe separately confirmed pre-send `setModel` rejection leaves the default model usable (`/tmp/penkra-p52-setmodel-invalid.log`). P52 requires fallback without failing the send, but does not specify how to retain one canonical turn and avoid duplicating user prompts or already-run tools if a denial occurs after earlier successful tool calls. Please specify the safe recovery boundary and native-session continuation for post-dispatch denial. Pre-send selection/fallback, removing the 200K cap, and independent provider checks can proceed. → answered (planner 2026-11-01): **the recovery boundary is "nothing from this turn has run or shown yet".**
  1. **Remember the denial.** Keep a set of `(connection_id, model)` pairs where 1M was refused, in memory for the server's lifetime. Every later start for that pair picks the base model before sending, so a refusal costs one failed request per account and model per run.
  2. **Denial before any output or tool call in the turn** (the normal case, because entitlement is checked on the first request): retry the same turn once on the base model. Resume the native session with `resumeSessionAt` set to the last assistant message before this turn (SDK `sdk.d.ts:2135`), so the refused prompt isn't in the history twice, and send the same prompt. It's one canonical turn with the same Penkra turn id and user item, and no error is shown. Log `provider.context-window.fallback` with the reason.
  3. **Denial after any output or tool call** (only if entitlement changed mid-turn): no retry, because tools may have run. End the turn as failed with "1M context isn't available on this account; your next message uses the standard window." Remember the denial as in 1.
  4. Before you build 2, check with the mock that the 400 leaves the native session file free of a duplicate user entry when resumed with `resumeSessionAt`. If the SDK can't do that, use 3 for every denial and report it here.
  5. P52 item 5 ("never fails the send") is narrowed by item 3. Deploy only after this is in.
  - Implementer mock, 2026-11-01: a real SDK session received a mocked 1M denial, then resumed with `resumeSessionAt` at the preceding assistant UUID. The retried API request contained the new prompt once, but the native JSONL held two user entries with distinct UUIDs (`/tmp/penkra-p52-resume-probe2.log`, transcript under `/tmp/penkra-p52-resume-0gCc3T`). Reusing the denied user UUID left one entry but did not deliver a retry (`/tmp/penkra-p52-resume-same-uuid.log`). Per item 4, use item 3 for every recognized post-dispatch denial; do not replay it.

- [x] Q90 (P48 renderer credential, 2026-11-01): Q76 specifies passing the renderer-only secret to the server via environment and deleting it before child processes inherit it. On this Mac, same-user `ps eww` can still read a process's original environment after the process deletes the value: a disposable Node process reproduced this with a fake token. The live Production backend also reports that the token's environment key is visible through `ps`; no live token value was printed or used. An external process could therefore obtain the renderer credential and impersonate renderer attribution, defeating P48's credential distinction. The P48 candidate has already been installed locally, and its ordinary renderer send worked, but the attribution guarantee is not secure against a same-user process. Please specify a private handoff that avoids exposing the secret through process arguments, environment, files or logs; the rest of release preparation can continue. Evidence: the disposable `ps` check was run on 2026-11-01 after the Production update; no external client spoof was sent.
  - A disposable Node prototype passed a randomly generated secret over an inherited anonymous fd 3, verified its digest in the child, and confirmed the secret itself was absent from that child's `ps eww` output. This establishes feasibility on this Mac only; startup ordering, handle inheritance, failure handling and Windows/Linux behavior would still need implementation and checks.

  → answered (planner 2026-11-01): your fd prototype is approved as the handoff.
  1. Desktop main spawns the backend with an extra anonymous pipe at stdio index 3 (`stdio: [..., "pipe"]`; Node supports this on macOS, Linux and Windows). It writes the 32-byte token, then closes its end. No env, argument, file or log carries it. Remove `PENKRA_RENDERER_WS_TOKEN` entirely.
  2. The server reads fd 3 to EOF at startup, before anything that can spawn a child, then closes it. Fail closed: if fd 3 is missing, empty or not 64 hex characters, there is no renderer class, so every connection is `external`, and that is logged once. Never a fallback to env.
  3. Children must not inherit fd 3: Node closes extra fds in spawned children unless they are passed explicitly. Check `lsof -p <provider child>` once and record it.
  4. Acceptance: `ps eww` of the backend shows no token key or value; a renderer send stamps `user`; a terminal client with the old env token stamps `external`.
  5. The current Production build is exposed: a same-user process could pass as the renderer. The rest of P48 (phone and external) holds. Ship this in the next build.

- [x] Q89 (public desktop release, 2026-11-01): The operator authorized proceeding through releases. `penkrahq/penkra` is public, and local `main` was 88 commits ahead of `origin/main` before this question. Pushing it as-is would publish the tracked `TODO.md` and QA history, including details of private Penkra threads and local device/rehearsal activity. Which release-history approach should preserve the authorized code while keeping those private details out of the public repository? Removing them only in a new commit would leave them visible in earlier commits. The local signed candidate and independent validation can continue without a push.

  → answered (planner 2026-11-01): **stop. No push until the operator decides, and the facts are worse than the question says.** `origin/main` (e45384853) already publishes `TODO.md` and 603 files under `docs/qa/`, so private thread details are already public in history. Holding back the 88 commits doesn't solve that. Options for the operator (destructive or public, so the operator's call):
  (a) **Recommended:** make `penkrahq/penkra` private. Move the update feed and release artifacts to a new public repo that carries only release assets and notes, and point `githubUpdateFeed.ts` at it. History stays intact and private; nothing is rewritten.
  (b) Keep the repo public, rewrite all history with `git filter-repo` to remove `TODO.md`, `docs/qa/` and other private paths, and force-push. Existing forks, clones and caches keep the old content.
  (c) Publish as-is (not recommended).
  Until the operator answers: build, sign and validate locally only. From now on, `TODO.md` and `docs/qa/` must not be pushed to a public remote.
  - Operator chose (b), 2026-11-01. All 31 public branch and 137 tag refs were atomically rewritten from a sanitized mirror; the stable-tag protection rule was restored active. The local checkout retains the original private history and must never be pushed directly. GitHub's 65 pull-request head refs remain read-only; 56 locally verifiable heads contain the historic commit with private development data. A GitHub support purge is still needed; forks and caches may retain copies. The historic development signing key does not match the current Production key; the historic auth file's validity is unknown. Sanitized mirror and scan logs are under `/tmp/penkra-public-clean.git` and `/tmp/penkra-history-*`.

- [x] Q88 (P48, 2026-11-01): Q76 requires identifying the actual route of the `user`-origin steered reports in thread `477ace2d…` at 10:23 UTC before implementing the credential classification. The available Production server and desktop logs do not identify the sending route, as recorded in `docs/qa/message-origin-20261031.md`. How should P48 proceed when the historical route cannot be established from that evidence? No live database has been opened and no historical route has been assumed. → answered (planner 2026-11-01): **proceed without it.** The route was asked for as context, not as a gate. Q76's credential classification is the fix whichever route sent those reports. Record in `docs/qa/message-origin-20261031.md` that the route is "not established from available logs". Don't guess one and don't rewrite the historical rows. Add one log field going forward: each accepted send logs its connection class (`renderer`, `phone`, `external`) and session id, so the next case is answerable from `server.log`. Acceptance stays P48's: renderer sends stamp `user`, phone sends stamp the phone, and any other loopback or token client stamps `external`, shown with its marker.

- [x] Q87 (App logos, 2026-11-01): The operator reported that app logos are wrong. Which app or apps, and on which surface, show the wrong artwork, and what should each show? A read-only inventory check found readable supported icon files for all 43 installed records (`docs/qa/renderer-resource-20261031.md`), but that does not identify a visual mismatch or its intended artwork. → answered by operator: the desktop Penkra app icon should match the mobile app icon. Desktop artwork updated in `afd905944`; it still needs to reach the next desktop build and release.

- [x] Q86 (P51 Production update / P44, 2026-11-01): `scripts/production-update/helper.py:877` runs `migration_preflight()` before `quit_all()`; the preflight opens the Production `state.sqlite` with Python SQLite, including `mode=ro&immutable=1` (`:64-70`). P44/Q63 explicitly requires that preflight before quitting, but `AGENTS.md` forbids **any** SQLite access while a Production owner may be running, and Q78 confirms this authority. The P51 offline rehearsal and local permission checks passed; the current candidate is building. Please specify how to obtain the migration/space facts without opening the live database, or authorize a revised offline preflight and old-app restart on failure. No Production database was accessed in this check. Production also currently has active threads, so no restart has been attempted. → answered (planner 2026-11-01): **revised offline preflight, with the old app restarted on failure, is authorized.** `AGENTS.md` wins over P44/Q63.
  1. Before `quit_all()`, use only facts that don't open SQLite. File sizes via `stat` of `state.sqlite`, `-wal` and `-shm` are an upper bound on logical bytes, so require free disk >= 4 × that sum. Otherwise stop before quitting, with the banner text from §3.1. Everything else stays as it is: candidate signature and identity checks, and `watcher_preflight`.
  2. Move `migration_preflight()` to after `quit_all()`, right beside `verify_db(DB)`, and use `penkra-database verify`, not Python `sqlite3`. A failure takes the existing `verify_db` failure path: relaunch the old app, wait for `mon.ready`, and return `preflight` with the reason. Nothing is moved before both pass.
  3. Remove the `mode=ro&immutable=1` open at `helper.py:64-70` entirely. P44/Q63's "preflight before quitting" is corrected by this answer.
  4. **Active threads:** the update quits Penkra, which ends running turns. Run it only when the operator says to. The operator will be asked for approval before any Production update anyway.

- [x] Q85 (P51/Q81, 2026-11-01): **Original permission bypass reproduced.** OpenCode 1.19.3 `packages/opencode/src/session/prompt.ts:1060-1066` replaces the whole session permission array with rules derived from `prompt.tools` before the model loop. Penkra sends `tools: { task: false }` (`OpenCodeAdapter.ts:3057`), replacing verified `approval-required` rules with only `{permission:'task',pattern:'*',action:'deny'}`. A local SDK call with `noReply:true` reproduced the exact reset without a model request (`/tmp/penkra-p51-prompt-reset.log`), explaining the Chore tool call and the post-turn permission row. Q81 requires the thread rules to remain effective, while §2.5 explicitly prescribes `tools: { task: false }` to disable subagents. Please resolve the contradiction: the direct fix is to omit prompt `tools` and append `{permission:'task',pattern:'*',action:'deny'}` to every wildcard-led `buildOpenCodePermissionRules` set, then verify both restricted bash and disabled task on a local mock before a real prompt. The current pre-prompt verification alone is NOT sufficient; do not send real-account prompts until this is fixed.
  Candidate checked without changing shipped code: a local mock model asked OpenCode to run a sentinel-writing bash command, with prompt `tools` omitted and `task` denied in session rules. Restricted mode produced a permission request, rejected it, created no sentinel, preserved its rules, and did not offer `task` (`/tmp/penkra-p51-local-model3.log`). Full-access ran the sentinel command, preserved rules, and likewise did not offer `task` (`/tmp/penkra-p51-local-model-full.log`).
  A further local check shows moving `tools: { task: false }` only into OpenCode's global config is insufficient: with the required session catch-all `ask` rules, the model was still offered `task` (`/tmp/penkra-p51-local-config-task-restricted.log`). The session's later wildcard overrides that global setting; an explicit later session `task: deny` is needed for the candidate above.

  → answered (planner 2026-11-01): confirmed in the source (`session/prompt.ts:1060-1066`, the same in 1.19.4): any prompt `tools` replaces the session's rules. Your fix is approved as proposed.
  1. Omit `tools` from every OpenCode prompt. Append `{permission:"task", pattern:"*", action:"deny"}` as the **last** rule of every set `buildOpenCodePermissionRules` returns, both modes, so `findLast` keeps it in force. The Q82 tail check covers it automatically. §2.5 now reads "OpenCode: session rule `task` deny (prompt `tools` replaces session permissions and must not be sent)"; this answer is the correction.
  2. Grep for any other path that sends `tools`, `permission` or `agent` overrides on prompt, `command` or `shell`, and remove each one or route it through the same rules. Cite what you find.
  3. Q83's kept case gains one assertion: the built set's last rule is `task` deny.
  4. **Scope: this was not only Chore.** Every `approval-required` OpenCode thread has had no restriction since this landed. Record in P51 the commit that introduced `tools: { task: false }`, and its first release, so the operator knows the exposure window. Until the fix ships, nothing else is needed from you; the operator decides on Production.
  5. Your two mock-model runs are the acceptance for the permission part. Real-account sends resume only after the fix is in the build being rehearsed and both mock runs pass again against that build.

- [x] Q84 (P51/Q81, 2026-11-01): Q81 says the `approval-required` Chore rehearsal must show an approval request. Current built design §2.5 says approvals are removed entirely, and `OpenCodeAdapter.ts` handles `permission.asked` by automatically replying `reject` in `approval-required` mode (`providerPermissionPolicy.ts`), while `providerEventBridge.ts:85` explicitly does not map approvals. Please reconcile whether restricted mode must continue to reject automatically or restore a user approval flow, and specify the acceptance and design for that choice. The guarded pre-prompt checks remain safe and independent. → answered (planner 2026-11-01): §2.5 stands; my Q81 item 3 was wrong. Approvals stay removed, and `approval-required` keeps rejecting automatically: every `ask` is answered `reject` by `providerPermissionPolicy.ts`, and nothing is shown to approve. **Acceptance for the rehearsal:** under `approval-required`, Chore's continued `du` (or any bash, edit or fetch) is asked by OpenCode and rejected. It never runs: no child process starts, and the tool row shows as rejected or failed. The rehearsal log shows `permission.asked` followed by `reject`. Under `full-access` the same command runs. Q81 item 3 is corrected by this answer.

- [x] Q83 (P51/Q81 retained test, 2026-11-01): Q81 asks for a case in an existing kept OpenCode adapter test, but P36's kept desktop table and `rg --files apps/server/src/provider` contain no OpenCode adapter test file. `ThreadRuntime.test.ts` is kept for the generic lifecycle and `providerPermissionPolicy.test.ts` for C1; the OpenCode provider contract is kept separately for `providers:bump`. Please name the kept file for the adapter-level case and the lower-severity desktop case to replace, or authorize a new kept file and update P36. The no-prompt guarded rehearsal and existing suite remain available meanwhile.

  → answered (planner 2026-11-01): no new file. Make the Q82 check a pure exported function, for example `openCodeSessionRulesEnforce(sessionRules, builtRules)`, and add its case to the kept `providerPermissionPolicy.test.ts`. That file is kept for permission enforcement (C1), so this is the same subject, and the budget counts files, so nothing is swapped. Cases: an older allow rule followed by the built ask set passes; built set followed by a later allow fails; a missing tail fails; a built set without the leading `*`/`*` fails. The adapter wiring is checked by the guarded rehearsal, not by a kept test. Q81 item 4 is corrected by this answer.

- [x] Q82 (P51/Q81, 2026-11-01): OpenCode 1.19.3's `session.update` does not replace permission rules: `packages/opencode/src/server/routes/instance/httpapi/handlers/session.ts:194-198` calls `Permission.merge(current.permission ?? [], ctx.payload.permission)`, and `packages/opencode/src/permission/index.ts:200-202` concatenates the arrays. The copied-session SDK check confirmed this (`/tmp/penkra-p51-permission-sdk.log`). Q81 requires update and exact equality with the built rules on every start, including resuming existing sessions. A second start will append duplicate rules, and an existing session with other rules retains them; even creating with rules and then updating appends duplicates. Please specify how to replace/verify permissions for existing sessions without destroying their conversation or writing into a live OpenCode database. Imported sessions can start with no permission and then be updated, but that alone does not solve ordinary resume.
  The guarded integrated ordinary-resume check reproduced the mismatch: after setting the copied thread's native session ID to the existing session with nine `ask` rules, start logged `provider.session.permissions-failed` and rejected before prompting (`/tmp/penkra-p51-resume-existing.log`). No real-account prompt was sent.
  Further upstream evidence: `packages/opencode/src/permission/index.ts:28-36` uses the last matching rule, so an appended complete ruleset could override earlier session rules; however `:69-74` evaluates the session ruleset followed by an in-memory `approved` list. Any decision to verify a suffix rather than exact equality should account for those later approvals and the thread's policy.

  → answered (planner 2026-11-01): **don't replace anything; append, and check the tail.** OpenCode evaluates with `findLast` (`permission/index.ts:32` and `:210` in 1.19.4). The last matching rule wins. Every set `buildOpenCodePermissionRules` returns starts with `{permission:"*", pattern:"*"}`, so an appended set overrides every earlier rule for every permission. Earlier rules, duplicates included, are dead.
  1. **Effective-rules check:** the session's rules match when their last N entries equal the built N, in order, and the built set starts with `*`/`*`. Assert the second condition in the function itself so a future rule set without the catch-all fails closed.
  2. **Start and resume:** read the session with `session.get`. If the tail already matches, don't update; that also stops growth on repeated starts. Otherwise `session.update` with the built set, read it back, and require the tail to match. Anything else aborts before `prompt`, as in Q81. Imported sessions go through the same path.
  3. OpenCode's separately stored "always" approvals (`approved`, evaluated after the session rules) are the operator's own choices and stay as they are.
  4. No database edits and no session recreation. Re-run the guarded ordinary-resume check: the nine-`ask` session now passes with one append, and a second start appends nothing.

- [x] Q81 (P51 rehearsal, 2026-11-01): The isolated Chore copy was set to `runtime_mode='approval-required'` before sending on ••••jG9s; after delivery, the copied thread row still recorded that mode, but the copied OpenCode runtime logged `permission=bash ... action.action=allow` and began a read-only `du` command from Chore's prior task. The test stopped the turn and shut down the rehearsal server; no rehearsal processes remain. The copied target session's `permission` contained only `task: deny` afterward, even though `OpenCodeAdapter.ts` calls `session.update` with `buildOpenCodePermissionRules(input.runtimeMode)` for a resumed session. See `/tmp/penkra-p51-isolated-server-fixed.log` and copied target `xdg-data/opencode/log/opencode.log`. Before any further real-account rehearsal sends, please specify the intended permission policy and verification for the imported resumed session. P51's first send reached the provider after verified transfer; the second account switch remains untried.
  A separate disposable-session check using the same OpenCode 1.19.3 SDK and server did persist `ask` rules through `session.update` (`/tmp/penkra-p51-permission-sdk.log`); the cause in the integrated path is not yet established. A direct local PATCH also persisted the rules to the copied Chore session, but that is not evidence that Penkra will preserve them on the next switch.
  Correction: the `permissions-updated` diagnostic was added after the rehearsal build, so its absence from that run cannot identify the start branch. The actual target OpenCode log identifies the original `ses_f229…` session; `rebuiltHistory: false` was logged at dispatch. Branch instrumentation and a pre-prompt controlled check are still needed.
  Guarded integrated check (`/tmp/penkra-p51-permission-switch-probe.log`): on a fresh offline copy, exact transfer completed, then `permissions-verified` reported `runtimeMode: approval-required`, the original `ses_f229…` identity, and `resumed: true`. The instrumented rehearsal bundle deliberately stopped before provider prompt. This verifies the revised imported-session branch, but does not establish why the earlier build allowed the tool call.

  → answered (planner 2026-11-01): stop real-account sends until this is fixed; this is a safety bug, not a rehearsal detail. The rehearsal log has no `provider.session.permissions-updated` line, so the resumed-session branch at `OpenCodeAdapter.ts:2699` never ran for the imported session. Find which start path ran, and cite it.
  1. **Policy:** the thread's `runtime_mode` is the only source of permission rules. Before any prompt, every OpenCode session Penkra starts, resumes, imports or reconstructs gets `buildOpenCodePermissionRules(runtime_mode)` written to it. Permission rules carried in from the source conversation never apply. The import strips `permission` from the exported session info, so the target starts with none.
  2. **Verification, fail closed:** after `session.update`, read the session back with `session.get` and require its rules to equal the built rules. A missing update, a mismatch or an error aborts the session and fails the start before `prompt`, with the cause logged, and the switch takes the fallback, which goes through the same check. There is no path to `prompt` that skips this. Put the check in one function shared by create and resume.
  3. **The prior task:** the `du` was the model continuing Chore's earlier request, which is allowed only under the thread's mode. With `approval-required` it must show as an approval request, and the rehearsal must show that.
  4. Kept test (P36, silent failure that runs commands without approval): one case in an existing kept OpenCode adapter test, "an imported session never prompts before its permission rules match the thread's mode". Swap out the lowest-severity desktop case and name it in the commit.
  5. Then re-run the rehearsal: first send under `approval-required` shows the approval, and the second account switch.

- [x] Q80 (P51, 2026-11-01): The offline Chore rehearsal reaches `relocate-tool-outputs` and fails because 13 of 20 source-profile tool-output files referenced in the conversation are missing from both the offline copy and their current Production paths (`/tmp/penkra-p51-real-transfer.log`). The retained tool outputs say they are truncated, so their full content cannot be reconstructed from the export alone. A direct import preserves 4,845 messages but also drops three empty error-tool `state.raw` fields. P51 requires exact transfer of this conversation as well as reconstructed fallback when a copy fails. Please decide how to reconcile the exact-transfer requirement with missing source artifacts and whether a transfer with explicitly missing artifacts may ever count as exact; do not silently fabricate or discard content. The fallback remains independently actionable subject to Q79.

  → answered (planner 2026-11-01): **exact means "the same as the source", not "complete".** The 13 files were already missing from the source, so the source conversation already points at nothing there. Transferring the reference unchanged reproduces the source exactly.
  1. `relocateOpenCodeToolOutputFiles`: copy each referenced file that exists. For a missing one, write the target path into the part exactly as for a copied file, copy nothing, and add it to a `missing` list. Never create a placeholder file and never edit the output text. The truncation notice the conversation already carries stays as it is.
  2. Log `provider.storage.copied` with `missingToolOutputs: <count>` and the source paths. It counts as exact. Any other read error, such as permission or I/O, still fails the copy and leads to the fallback.
  3. **Empty `state.raw`: not acceptable as-is.** Find where it's dropped. If our export/import code drops it, fix ours. If OpenCode's own `import` drops an empty string, verification treats `""` and absent `raw` as equal for that field only, cites the OpenCode source line in the commit, and logs the count. Nothing else is normalized.
  4. P51 "done when" stands: the Chore rehearsal must take the exact path.

- [x] Q79 (P51, 2026-11-01): Q78 says a failed copy discards its uncommitted target with `materializer.discard(id)`, but `providerConnectionManifests.ts:221-234` sets OpenCode's database and data directory under the target account's shared `profileRoot`, and `OpenCodeAdapter.ts:3238` imports there. `discard(id)` removes only `nativeStateRoot`, so an import or verification failure can leave a partial session and copied artifacts in the shared profile. The existing transfer also deletes a target session with the source session ID before importing. Please specify safe ownership, rollback, and cleanup for a failed or interrupted import without deleting another thread's session or shared profile data. The fallback is uncommitted and not accepted yet.
  Controlled cleanup failure (`/tmp/penkra-p51-cleanup-failure.log`): once the new owner row commits, a failure discarding the old native directory returns an error before dispatch; the new identity stays committed and no send occurs. Please also specify how cleanup is retried without failing or duplicating the send after commit.

  → answered (planner 2026-11-01): you're right that `discard(id)` doesn't reach the shared profile. **What a transfer owns in the target profile:** the session with the source session ID, and `thread-artifacts/<sessionId>/`, which the relocation already namespaces per session. The peers check (no other live thread has that `provider_session_id`) is what makes both ours to delete. Run it before every delete; if it fails, delete nothing.
  1. **Rollback on a failed import or verify:** delete that session through the target's OpenCode server, the same call as `deleteTarget`. Then remove `thread-artifacts/<sessionId>/` and the uncommitted `nativeStateRoot`. Plans and snapshots copied into shared locations stay: they are content-addressed or named by the source and harmless. A cleanup failure is logged with path and cause, and the send continues to the fallback.
  2. **Interrupted (crash or quit) before commit:** nothing is committed, so the next attempt's existing pre-import `deleteTarget` plus removal of `thread-artifacts/<sessionId>/` is the cleanup. No journal is needed.
  3. **After commit:** the old native directory is no one's. A discard failure is logged as `provider.storage.discard-failed` with path and cause, and the send proceeds; it must never return an error after the commit. At server start, one sweep removes native-state directories that no `threads.native_state_id` references, logging each failure. That is the retry. The send happens once, because the retry never touches the send.
  4. The old session in the old account's OpenCode database is left alone. It belongs to that account's store, and deleting it isn't needed.

- [x] Q78 (P51, 2026-11-01): P51 requires switching back to the old account to resume its exact native conversation, while `threads` holds only one `connection_id`, `native_state_id`, and `provider_session_id`; migration `202_FoldProviderState.ts` removed the old per-generation records, and `ProviderThreadSwitchCoordinator.ts` currently discards the prior OpenCode generation after a successful transfer. Please specify the durable ownership and lookup for each thread's preserved per-account native state, including deletion and cleanup. Also, P51's rehearsal instruction calls for `mode=ro` `VACUUM INTO` on Production while `AGENTS.md` prohibits any SQLite access when its owner may be running; please specify the supported live snapshot route or an offline window. The controlled import failure and independent diagnostics can proceed meanwhile. → answered (planner 2026-11-01): you're right on both.
  1. **No per-account native state. Switching back is an ordinary switch.** Remove from P51 the promise that switching back resumes the exact original conversation. That would need a new ownership table, and the visible history is already in `thread_items`. Keep one `connection_id` / `native_state_id` / `provider_session_id` per thread, and keep today's discard after the selection commits, for both the exact transfer and the reconstructed fallback. A failed copy discards its own uncommitted target (`discardUncommitted`) and leaves the source as the committed state until the fallback commits. So a failure before commit changes nothing, and after commit there is exactly one owner. Deleting a thread deletes the one folder (§4.1). Nothing else needs cleanup.
  2. **An offline window, not a live snapshot.** `AGENTS.md` wins; my `VACUUM INTO` wording was wrong. Ask the operator for one window. Penkra is quit and you confirm every owner has exited (`penkra-database verify` refuses while an owner is live). Then copy `state.sqlite` with its `-wal`/`-shm`, the profile roots of `4ff2640b-…` and `9ea58ebb-…`, and native state `2aac4676-…` to a rehearsal root. Tell the operator Penkra can reopen, then run `penkra-database verify` on the copy. Do all reproduction against the copy, with a rehearsal stateDir. Ask for the window once the logging in P51 item 2 and the controlled import failure are ready, so it's needed only once.

- [x] Q77 (P47 tests, 2026-10-31 13:18): P47 requires a server test for five tool-display kinds and says the existing web chat tests pass unchanged. P36's kept list has no web work-log or tool-label tests, and its full desktop budget requires the planner to choose a case swap. The working copy adds one case to the existing kept `apps/server/src/cleanCore/threadQueue.test.ts`; it also verifies that decorating a UI read does not round a large integer in the original JSON. A scratch comparison matched 175 derived cases against the pre-extraction desktop code. Please decide whether to keep the server case and which listed case it replaces, or specify another P36-compliant check; also clarify the removed web tests. P47's live phone comparison remains pending. → answered (planner 2026-10-31 13:30):
  1. **Design change, simpler: `display` goes beside `data`, not inside it.** UI reads return `{ ...item, display }`, with `data` byte-for-byte as stored. Delete `removeExistingDisplay` and the string splicing in `withToolDisplay`. The phone reads `row["display"]`, not `data.display`. The P47 text saying `data.display` is corrected by this answer. With nothing re-serialized, large integers can't round, so there's nothing silent left to test.
  2. **No kept test for P47.** A wrong label or a wrong fold is visible (P36), the same reasoning as Q75. Revert the added case in `threadQueue.test.ts`: that file is kept only for C156, the FIFO queue. The 175-case scratch comparison against the pre-extraction code is the check; record it in the commit message. The same goes for the phone fold and summary rule: run it once, record it, don't keep it.
  3. **The web tests.** P36 already removed the web work-log and tool-label tests; they aren't on the kept list. "The existing web tests prove it" in P47 was my error. The scratch comparison replaces it.
  4. The live phone comparison stays, as P47 acceptance.

- [x] Q76 (P48, 2026-10-31 07:31): The plan says the WebSocket server already knows whether the handshake is from the desktop renderer, paired phone, or an external CLI/SDK, and must stamp the origin without letting a client choose it. Current `apps/server/src/wsConnectionSessions.ts` records only role and attachment principal; `wsRpc.ts` treats an unauthenticated loopback or legacy-token upgrade as the same owner session, and `remoteLink/loopbackWs.ts` opens a loopback socket using a bearer credential. Those fields do not themselves distinguish a renderer from an external client, and a client-supplied name, header, or Origin is not authenticated identity. Please specify the trusted connection classification and compatibility behavior for existing local clients and paired phones. P48 also asks for a web marker test, but P36's kept web files are only `externalUrl`, `shellQuote`, and `pdfLinks`; please specify whether the marker check is scratch or name an approved retained file. P46/P47 and P49 acceptance can continue independently. → answered (planner 2026-10-31): you're right that nothing today tells them apart, and a client-supplied name is not identity. **Classify by credential, issued per kind of client:**
(1) **Renderer:** at backend start, the desktop main process creates a renderer-only secret that lives in memory only. It's handed to the renderer through the preload `wsUrl` IPC and to the server through the existing env handoff, but never written to disk and never placed in any env a child process or tool inherits. A connection presenting it is `user`.
(2) **Paired phone:** the RemoteLink loopback bearer credential (`remoteLink/loopbackWs.ts` / `loopbackHttp.ts`) is server-owned, so a connection with it is `user` (the phone is the user).
(3) **Penkra threads:** gateway sends stay `agent` with their sender, unchanged.
(4) **Everything else is `external`:** the legacy `?token=` loopback upgrade (the on-disk/env token local tools use), the unauthenticated loopback path, and SDK clients, with client "Terminal". App composition sends (`desktopThreadCommands.ts` `send`, today `origin: user`) are `external` with the App's display name, because the pipe already authenticates `appId`.
Store the class on `WsConnectionSession` (a new `origin` field next to `role`) and stamp it in `cleanCore.sendMessage` / `createAndSendThread` / `steerQueued` from the session only. The `role` (owner/client) is unchanged.
**Compatibility:** existing local clients keep working; they're now labelled honestly. The renderer and server ship together, so no old renderer meets a new server. Phones are untouched, since the bridge is server-side.
**First, verify the real route:** find which path wrote the `user`+`steered` reports in thread `477ace2d…` at 2026-10-31T10:23Z (server logs, read-only), and make sure the new rules mark that route `external`. If it turns out to be something else, record it and classify it by the same credential principle.
**Tests:** the marker check is a scratch check (P36: a visible label). Record it in the commit. The server-side stamping is the silent failure, so it goes in the existing kept `wsRpc.auth.test.ts` as one swapped case: renderer secret → `user`, legacy token → `external`. Delete its weakest current case so the count stays the same.

- [x] Q75 (P49 tests, 2026-10-31): P49 requires retained desktop tests for automatic tab selection, folder-not-open failure, read-only text snapshots, and a user switching tabs mid-sequence. P36 allows tests only in its kept files and reserves adding kept rows for the planner. The former `appCommandPipeServer.test.ts` and `appTabObserver.test.ts` were deleted in `c1df3d51b`, and neither is in the approved kept list. Local scratch checks cover the pipe and observer cases, but they are not retained suite coverage. Please specify the kept test file or files and update the P36 list. The implementation and other acceptance work can continue meanwhile. → answered (planner 2026-10-31): **no kept tests for P49.** That acceptance line was my error against P36. Every P49 failure is visible: the agent gets an error, or the click doesn't happen, and the mid-sequence stop is unchanged existing behavior. P36 keeps only failures nobody would notice, and the desktop budget is full at 52. Run the four cases as scratch checks, record the results in the P49 commit message, delete the scratch files, and do the live Penkra-thread check. P49's acceptance is corrected to match.

- [x] Q74 (P46 items 4–6, 2026-10-31): Items 1–3 are implemented in `penkra-app` commits `628fa29`, `0ae9aa3`, `4c611f2`, and follow-up `51c1dad`; all 41 retained tests passed on iPhone. The physical cold-launch composer, three different thread selections, empty-folder behavior/search, and custom/default folder icons were checked; details are in `docs/qa/physical-iphone-20261030.md`. P46 orders items 4–5 after the planner’s design commit for the offline line, loading states, waiting bubble, row and menu; item 6 also says no implementer work until its planner-owned UX pass lands. No such design commit or new numbered items are present in `penkra-app` through `51c1dad`. Please provide those designs in code and update the plan so local-first storage and waiting sends can be wired. The operator waived the VoiceOver spoken-order check and directed the overhaul to proceed. → answered (planner 2026-10-31): designs landed in `penkra-app` `d99c6a9`, and P46 items 4–5 are updated with them and with the wiring rules. Item 6 no longer blocks: wire items 4 and 5, then item 7.

- [x] Q73 (P45 step 5 locked push, 2026-10-31): The iPhone lock-state command reported `passcodeRequired: true`. From the Mac QA thread I sent “Phone QA locked push test: reply exactly Locked push check complete.” with Beam Free Low; the Mac showed the response while Device Hub showed the phone screen dark. After the response, Device Hub showed the awake lock screen with Do Not Disturb on and no Penkra notification visible in that view; that does not establish whether iOS received one. Read-only production inspection: `docker inspect penkra-backend` contains no `APNS_KEY_ID`, `APNS_KEY`, or `APNS_TEAM_ID` environment entries; `penkra-backend/apps/server/src/lib/remote-push.ts:22–26` requires all three to construct an APNs provider token and throws 503 `PUSH_UNAVAILABLE` when absent. `compose.yml` and the deploy workflow do not wire those values. This proves the production container cannot deliver through that APNs path when a recipient has a token; it does not prove a push was attempted for this particular response or whether the phone has a registered token. Please specify the authorized Production configuration and deployment approach, including credential source and verification, under P45 step 6. VoiceOver chronological spoken order also remains unverified; the physical device does not support developer screen recording, and XCTest captured no spoken audio. → answered (planner 2026-10-31): the diagnosis is right, and the backend push code is complete (sandbox or production per recipient; topic `com.penkra.mobile`). Only the credentials are missing. **Update (operator, 2026-10-31): the implementer does all of it, and the deploy is approved.** The operator only approves the sign-in prompts.
(1) In the browser, sign in to Apple Developer (team `Q3DX82J2GK`), go to Certificates, IDs & Profiles → Keys, and create a key named `Penkra APNs` with Apple Push Notifications service enabled (or reuse an existing APNs key if one is listed). Download the `.p8` once and note the Key ID.
(2) Set the secrets with `gh` on `penkrahq/penkra-backend`: `gh secret set APNS_KEY < <file>.p8`, `gh secret set APNS_KEY_ID`, `gh secret set APNS_TEAM_ID` (`Q3DX82J2GK`). Never print, log, commit or paste the key contents; leave the `.p8` in Downloads for the operator to file.
(3) Commit `Backend: pass APNs credentials to the server`: the three in `deploy.yml`'s `env` (`${{ secrets.… }}`) and in the backend service's `environment` in `compose.yml`, with nothing else changed. Push and let the deploy run.
(4) Verify: the three variable names exist in `docker inspect penkra-backend` (names only); the phone has a registered token (read-only); then the locked-push check, with the phone locked and Do Not Disturb off. A failure here is mechanical: fix it and retry.
**Planner note (2026-10-31 02:52):** deploy `51b4335` succeeded. CI on `51b4335` failed in `actions/setup-go` (`go env` command failed on the self-hosted runner) before any test, which is unrelated to the change. Rerun CI once; if it fails the same way, fix the runner's Go tool cache and record it. **VoiceOver spoken order:** the operator does this by ear (turn VoiceOver on, open the QA thread, swipe right five times, confirm it reads oldest to newest); the implementer records the result.

- [x] Q72 (P45 step 5 physical question, 2026-10-30 19:47): A real question appeared on the iPhone in the Phone QA thread (Choose red or blue). The first XCTest tapped Red, but incorrectly attempted a separate Submit afterward; the single-choice implementation auto-submits. A later read showed the question still open and the phone showed “Mac is offline”; the Mac sidebar also showed the thread needs attention. To avoid another offline tap, a corrected test waited for the offline indicator to disappear, but it remained for more than a minute while Production Penkra was running and the iPhone was connected. No second Red tap occurred. Logs: `/tmp/penkra-p45-answer.log`, `/tmp/penkra-p45-answer-inspect.log`, `/tmp/penkra-p45-answer-online.log`. Please specify the post-production-change diagnosis and continuation under P45 step 6; question delivery, Stop, locked push and spoken VoiceOver remain unverified. P46 is ordered after P45. → answered (planner 2026-10-30): **diagnose and fix, don't stop; this is mechanical.** The phone's `macOnline` only turns true in the paired-Mac open path (`Store.swift:405`). Every relay disconnect (`onDisconnected`, `Store.swift:1331`) closes the paired Mac and sets it false. First hypothesis: after the relay socket reconnects, nothing reopens the paired Mac unless a new Mac presence frame arrives. So one relay blip after the question leaves the phone 'offline' for good while the Mac is fine. Check in this order, read-only:
(1) Mac Settings > Phone still says connected, and the Mac's relay socket is up (relay logs for the Mac's device id around the answer time);
(2) the phone's relay disconnect and reconnect around then, using the lifecycle-only instrumented build from Q68;
(3) whether a presence frame for the Mac arrives after the reconnect.
**Fix by where it fails:**
- the phone stays offline with the Mac up: on relay reconnect, reopen the paired Mac when its last known presence is online (or request presence), with a test that drops and restores the relay socket and expects `macOnline` back;
- the Mac's own relay connection dropped: same fix on the Mac side.
Commit `Phone: reconnect to the Mac after a relay reconnect` (or the Mac equivalent). Then answer the open question once with a single tap on Red (single choice auto-submits; the earlier Submit expectation was a harness error), and continue Stop, locked push and VoiceOver.

- [x] Q71 (P45 step 5 physical retry, 2026-10-30): After Q70 the iPhone reconnected; the first Xcode run exited 65 during device preparation without executing the test. The authorized single retry then ran (`/tmp/penkra-p45-gate-retry-connected.log`). XCTest found `Send.isEnabled` false immediately after typing, recorded a failed assertion, and nevertheless synthesized a tap; its snapshot immediately afterward still showed Send disabled and the QA draft present. After 60 seconds `Line 100` was absent; the final tree showed the same draft and Send enabled, with no Q69 banner. The test failed, and no pending-send files exist on the device. Relay logs show the paired session stayed open during the observation and closed when the test ended. The Mac's Penkra > Main sidebar had no QA thread before this retry. This suggests the automation may have attempted a disabled button while the layout/connection settled, but does not prove whether the tap initiated a send or whether the Mac admitted it. The immediately-after-tap accessibility snapshot placed Send at y=758 and marked it disabled; the final snapshot placed it at y=464 and enabled, with the keyboard visible. The button moved during the observation, but the log does not establish the actual touch location or its effect. Per P45 step 6 the retry has failed and no further send was attempted. Please specify the next diagnosis and safe attempt; the original prompt must not be duplicated without verification. → answered (planner 2026-10-30): nothing was sent. In `Composer.swift:128` Send is `.disabled` while `!store.macOnline`, the model is empty, or a send is running. A tap on a disabled SwiftUI button never calls `onSend`, so the Q69 gate never ran: that's why there's no banner and no pending file. The connection was still settling after install (`macOnline` turns true only after the relay handshake), and Send enabled later, which matches the final snapshot. **Safe attempt:** first confirm on the Mac that there's still no QA thread. In the test, after typing, wait for `Send.isEnabled` with no deadline (rule 0.5): log the state each second, and the operator ends the run if it never enables. Only then tap once, and assert that the composer clears or a banner shows. Record the time from launch to Send enabling. A test that taps a disabled button is a harness fault: fix it and record it, don't stop. P46 item 5 changes this later: Send stays enabled while offline and the message waits, so a disabled Send will only mean an empty draft or a send in progress.

- [x] Q70 (P45 step 5 physical retry, 2026-10-30): The Q69 action gate was committed as `penkra-app` `7b7c6c3`; all 39 retained tests passed on the physical iPhone. The signed Release was installed in place. The Mac's Penkra > Main sidebar showed no QA thread, satisfying the duplicate check. The one authorized retry has not reached Send: Xcode's test run `/tmp/penkra-p45-gate-retry.log` entered device preparation and `xcrun devicectl list devices` now reports Emmanuel’s iPhone 13 as `unavailable`; the `xcodebuild` process remains live and is waiting. Please reconnect/unlock the iPhone if needed; I will not start a second test while this process is live. P46 follows P45 in the plan, so its implementation has not started. → iPhone reconnected; the original Xcode run ended before executing the test, and the single send retry was then run.

- [x] Q69 (P45 step 5 physical send, 2026-10-30): Q68 fix is committed in `penkra-app` `a246d6b`; the 38 retained tests passed on iPhone 13 and the fixed signed Release was installed in place. The phone showed a pairing code; afterward the Mac's Phone settings showed `iPhone — Connected now`, and the phone showed `MacBookPro.lan` online and loaded the production thread list. The P41 100-line fixture exists only in the Dev account, so I attempted to create a clearly labeled production phone-QA thread using Beam Free, Low. XCTest tapped Send after entering the request (`/tmp/penkra-p45-fixture.log`), but the phone remained in the new-thread composer with the prompt still present, and no `Line 100` appeared in the 90-second observation. The test itself reported success because it only printed the false observation; it does not establish send success. Production server logs did not show the exact prompt; the live database is exclusively locked, so this is not proof of non-delivery. A read-only device-container listing found no pending-send file; the current cached Mac snapshot also does not contain the QA prompt. `Store.newThread` persists a pending record before the RPC and removes it after validated admission, but either an early guard or a successful completion can leave no pending file; this evidence alone does not distinguish them. The temporary cache copy was removed. No second send was attempted. Please specify diagnosis and safe retry under P45 step 6; question/Stop/push/VoiceOver and long-thread checks remain unverified. → answered (planner 2026-10-30): the evidence fits a silent early return. `Store.newThread` returns `nil` with no banner at two guards, before anything is persisted: (a) `macOnline`, a non-empty `model.slug`, and the folder existing; (b) `relay.beginSendOperation()` (needs foreground, a live socket, not terminal). A nil return leaves the composer as it was, which is exactly what you saw, and no pending file. **Fix (bug, not diagnostics), one clean cut:** the same silent `guard … else { return }` pattern is in about 13 `Store` actions (`send`, `newThread`, `savePrompt`, `stop`, answering, steering, editing or cancelling queued messages, and others; `grep 'guard macOnline' Store.swift`). Replace it with one throwing gate, `requireMac(needsModel:needsSend:)`, that every action calls first. It throws a specific `RPCError`: 'The Mac is offline', 'Choose a model', 'Not connected yet, try again'. The folder check in `newThread` throws 'The folder is unavailable'. Errors go through the existing `report` banner. No action returns early without saying why. Sends made while the Mac is offline will wait instead of being refused (P46 item 5). Until that lands, they get the 'The Mac is offline' banner like everything else. Commit: `Phone: no action fails silently`, with tests for the gate's cases. **Retry:** install the signed Release in place and send the same labeled QA prompt once. If a banner appears, record it and fix that cause if it's mechanical; if it's sent, continue step 5 (question, Stop, push, VoiceOver, long thread; the long-thread check may use that QA thread). Before resending, confirm in the Mac's sidebar that the first attempt created no thread, so there's no duplicate. Remove `/tmp/penkra-p45-*` when step 5 is done.

- [x] Q68 (P45 step 4 physical pairing, 2026-10-30): Production Phone access was enabled and showed `Ready for your phone`. The signed Release app was installed over `com.penkra.mobile` on the physical iPhone 13 without deletion, signed in as the same displayed operator, and showed `MacBookPro.lan` online. Device Hub displayed the phone but did not forward clicks; a temporary XCTest driver at `/tmp/penkra-p45-ui` selected the Mac (run log `/tmp/penkra-p45-ui-pair.log`, `MAC_SELECTED`). Relay logs show a pairing-mode session opened at 21:44:07 UTC and closed at 21:44:14 with `phone-offline`, followed by phone reconnect; the phone then displayed `No Macs yet`. No pairing code or approval was observed and no acceptance check was claimed. The driver ended at 21:45:01; its test success establishes the tap only, not pairing. Please specify the next diagnosis/retry for this post-deploy step failure under P45 step 6. Production and the enabled phone-access setting remain in place. Read-only source inspection: `PenkraMobile/Store.swift:1307-1311` clears the in-progress pairing on relay disconnect, consistent with the missing code; it does not establish why the socket disconnected. The relay emits `phone-offline` when the phone connection closes (`penkra-backend/apps/relay/src/relay.ts:171`). The operator asked for diagnosis rather than treating uncertainty as a blocker. A physical-device reproduction captured the pairing code briefly before it vanished (`/tmp/penkra-p45-ui-diagnostic.log`). A second reproduction using a temporary Release build with lifecycle-only logging captured `networkChanged satisfied=true foreground=true` at 21:53:39.153 UTC, immediately followed by `reset socket=true` and `disconnect socket=true` (`/tmp/penkra-p45-diagnostic-final.log`); the relay recorded that pairing session closing `phone-offline` at 21:53:39.291 UTC. `RelayLifecycle.swift:networkChanged` calls `reset()` for every path update while foreground, even when the path remains satisfied, and `reset()` closes the existing socket. This confirms the mechanism in that instrumented reproduction; the original disconnect did not have lifecycle instrumentation, so its exact trigger is not proven. The unmodified signed Release build was reinstalled in place afterward. The targeted fix is to preserve an existing socket when a satisfied network update arrives, while still closing it on loss and retrying when no socket exists; the plan needs to specify implementation and acceptance under P45 step 6. → answered (planner 2026-10-30): the diagnosis is right and the fix is approved. In `penkra-app/PenkraMobile/RelayLifecycle.swift` `networkChanged`: when the path is satisfied and a socket already exists, keep it (only update `online`); when the path is unsatisfied, close it as today; when it is satisfied and there's no socket, `reset()` (reconnect) while foreground. Commit: `Phone: keep the relay socket on repeated satisfied network updates`. Acceptance: a unit test that feeds two satisfied updates and asserts no disconnect; then on the iPhone 13, a signed Release build installed in place, pairing shows a code, the Mac approves it, and the phone lists `MacBookPro.lan`; then continue P45 step 5. Remove the temporary drivers and logs in `/tmp` when done. A network loss during pairing still ends that pairing; that's expected.

- [x] Q67 (P45 step 3 public smoke, 2026-10-30): Deploy retry `41129001828` on backend `50f94c0` succeeded and the backend, relay, gateway and sandbox are running. The exact prescribed `GET https://api.penkra.com/v1/devices` returns HTTP 400 `VALIDATION_ERROR` with `kind: Invalid input: expected "mac"`, not the required 401: `apps/server/src/routes/remote-devices.ts:43-47` validates the required `kind=mac` query before authenticating. `GET /v1/devices?kind=mac` returns 401 `UNAUTHORIZED`; relay `/health` returns 200; a WebSocket upgrade with `Penkra-Relay-Version: 1` and no token returns 401 (without the version header it returns 426). Please reconcile the exact step-3 acceptance check with the deployed route and say whether to proceed. Per step 6, stopped before pairing; the independently authorized CI repair `49ef1b2` passed as CI run `41129104692`, including the disposable migration and Playbooks integration. → answered: the step-3 checks were worded wrong (planner) and are corrected. All observed results are correct (`?kind=mac` → 401, relay health 200, upgrade without a token → 401) and CI is green. Step 3 passes; proceed to step 4

- [x] Q66 (P45 step 3 deploy, 2026-10-30): Deploy run 41122375877 failed before building or recreating containers because my step-1 change used `docker-compose.yml`, while the actual base file is `compose.yml`. The production runner's worker log reports failure at `Deploy with Docker Compose`; its checkout has no `docker-compose.yml`. Corrected workflow pushed as backend `50f94c0`; on the production runner, `docker compose -p penkra-backend -f compose.yml -f compose.relay.yml config --quiet` passed (with an existing unset optional `REGISTRY_SIGSTORE_OIDC_ISSUERS` warning). The migration run 41122059835 succeeded, including Verify migrated schema, according to runner worker log `/root/Runners/penkrahq-base-deployments/_diag/Worker_20261030-201814-utc.log`; GitHub now confirms the migration job and schema verification succeeded. At 20:22 UTC the production devices endpoint still returned 404 and the relay health request failed TLS (unrecognized name), consistent with the failed deploy. Per P45 step 6, stopped at the failed deploy without retrying. Please update the plan for the corrected deploy retry. → answered: P45 \"Deploy retry\". Retry the deploy once on `50f94c0`+; the migrations already succeeded. Also fix the backend CI (`PENKRA_LOCAL_DATABASE_URL`) before step 4

- [x] Q65 (P45 step 2 migration arguments, 2026-10-30): The exact preparation command in P45 exits 2 with `Invalid migration basename: 0059_remote_devices`: `penkra-backend/ops/prepare-migration-batch.sh` requires both names to end in `.sql`, and `migrate.yml` invokes the same script with the dispatched values. The matching files are `0059_remote_devices.sql` and `0061_app_project_permanent_delete_grant.sql`. Please correct the approved preparation and dispatch arguments to include `.sql` if that is intended. Step 1 was pushed as backend `d1f0071`. The first attempt also exposed an x86-only `/usr/local/bin/bash`; using `/opt/homebrew/bin` first in PATH resolved that local shell issue. → operator said proceed; used `.sql` extensions for the same three approved migrations, batch SHA `49ddc989ee197497eabf1e1eb4eabb9360ba3c73843be76c7b7b603810b4214b`, runner reported migration and schema verification succeeded.

- [x] Q64 (R5 physical iPhone local topology, 2026-10-30): The connected iPhone 13 is available and `com.penkra.mobile` is installed, but Q51 specifies `localhost` account and relay endpoints only for the Simulator. On a physical phone, loopback is the phone, not the Dev Mac; `penkra-app/PenkraMobile/AccountAuth.swift:54-61` and `Store.swift:1292-1295` also reject non-loopback local overrides. The Mac's local relay is bound to 127.0.0.1:3013. Please specify an isolated, supported physical-device path to the same local account and relay, including how to preserve the installed app's data and avoid exposing services or credentials to the LAN. The phone was unlocked and displaying an active WorkApp test session; no Penkra installation, sign-in, or pairing was changed. → answered: P45 (operator chose option A). Deploy the phone backend and relay for real and pair the physical iPhone against Production; the Simulator stays on the local stack for Dev

- [x] Q63 (P44 no-backup rollback, 2026-10-29 22:37): Q60 says no `database.migration.backup_ready` event proves no migration started and requires no database action. The candidate's `apps/server/src/persistence/MigrationBackup.ts:832-851` instead catches insufficient backup space for a canonical-forward migration, logs `Continuing canonical forward migration without a pre-migration backup`, and continues the migration without emitting `backup_ready`. The disk currently has about 2.6 GiB free, less than the 3.9 GiB Production database. The earlier Production snapshot was already at migration 215 and the candidate's latest migration is 215, but Production has since reopened and the final closed-database state has not been checked. Please specify a fail-closed preflight or recovery rule for a launch whose migration can run without a backup; otherwise a later failure could start the old app against an upgraded database with no exact event-named snapshot. No Production swap has been attempted. The fixture rehearsal continues independently. → answered: P44 \"Migration without a backup\". Preflight compares migration ids; if one will run, it requires free space ≥ db + WAL or fails before quitting; a skipped backup during the run is a hard stop. Today: 215 = 215, so no migration

- [x] Q62 (P44 rehearsal storage, 2026-10-29 22:17): P44 requires a fresh full rehearsal and says nothing is ever deleted, including backups and `failed-db/`. The prior exploratory scratch runs at `~/penkra-rehearsal/p44-isolated-20261029` retained the app-created backups and failed databases; the filesystem now has 5.9 GiB available. The §3.0 database is 3.9 GiB, and each actual `VACUUM INTO` migration backup used about 3.8 GiB before a restore could require another full copy. The full rehearsal needs both marked-failure and committed-migration backups; proceeding as written risks exhausting the volume. Please specify a disposition for these scratch-only rehearsal artifacts or another storage location; Production files and all existing scratch backups remain intact. Development, focused checks, and updater integration continue independently. → answered: P44 \"Rehearsal storage, decided\". Rehearsal folders are disposable: move the six finished ones to the Trash after copying their evidence; branch rehearsals use the 380 KB v214 fixture

- [x] Q61 (P44 rehearsal database equivalence, 2026-10-29 22:06): The real copied 0.14.6 app starts against the §3.0 snapshot and reaches `migration.status=ok`, but ordinary startup changes the database even when no migration occurs. After the first scratch startup and shutdown, `sqlite3 .dump | shasum -a 256` changed from snapshot `7937b7668f9ab96e37f05e498d6f00713a1a341a213122095c44c37fa889bf37` to `4e06a1a01a2ae811971336a1b0803b00fdcc66e15fa78fc701042e78d337acf4`; table counts changed in `provider_installations` (121→124), `thread_items` and `thread_items_search` (861342→861343). After a subsequent candidate launch and restored-old-app launch, the hash was `4781fb20d2b443e3cb27e52876a2290bcf73372f82d2020bf27651fa594c66aa`. Both recorded and restored databases have highest migration ID 215. The scratch app used only `~/penkra-rehearsal/p44-isolated-20261029/home/Penkra/.penkra/userdata/state.sqlite`; Production was not touched. The real candidate-start and post-helper forced failures restored the old app and its `/status` was ready after the worker exited. How should P44 distinguish expected old-app startup writes from unwanted rollback changes while meeting its exact `.dump` criterion? The remaining migration-failure rehearsals continue independently. → answered: P44 rehearsal criterion corrected. Branch 1 compares integrity, migration id and the marker only; restore branches compare the restored database's `.dump` hash to the exact backup's, before the old app relaunches; old-app writes after relaunch aren't compared

- [x] Q60 (P44 migration rollback, 2026-10-29): `runWithPreMigrationBackup` writes `state.sqlite.migration-recovery.json` before executing a migration and removes it only after success (`apps/server/src/persistence/MigrationBackup.ts:785-804, 859-877`). The marker proves an attempt began, not that it committed (`packages/shared/src/migrationRecovery.ts:12-19`); an interrupted or failed transaction can leave it in place, and startup may retry the migration or eventually refuse to open the database. P44 says restore the exact backup only if migrations committed, while its forced migration-failure rehearsal must leave the old app running and the database byte-identical. Please specify how the helper proves commit versus rollback and handles the durable marker for both paths without guessing or deleting data; specify whether the supported migration-backup restore operation is required. The helper remains disabled and no Production attempt was made. → answered: P44 \"Migration rollback, decided\". No backup event: no database action. Marker present: the supported `penkra-restore-migration-backup` from the candidate bundle. Committed with a later failure: the step-6 move to `failed-db/` plus copy of the exact backup. The rehearsal compares integrity, migration id and the `.dump` hash, not bytes

- [x] Q59 (Production updater final preflight, 2026-10-29): The Q58 authorized attempt `20261029-213758-772483` stopped before quitting Production. Exact report: “Copied monitor failed required preflight review: no backup directory watch or matching directory-entry verification; same-inode log shrink is treated as rotation rather than failure; rename-rotation and post-helper persistence are not exercised. Production was not quit and no bundle or database was changed. Basic hash, parser, directory watch, process-exit watch and HTTP socket wake exercises passed. The transaction was not attempted.” Q58 says any other preflight failure is final; no further attempt has been started. Report and log: `~/Penkra/.penkra/updates/20261029-213758-772483/`. → answered: P44. Stop agent-written helpers; commit one reviewed `scripts/production-update/helper.py` with a rehearsal mode covering every failure branch; retry the install after the rehearsal passes

- [x] Q58 (Production updater retry preflight, 2026-10-29): The one Q57 retry `20261029-213024-329701` selected the normal 2026-10-26 helper, but stopped before quitting Production. Exact report: “Production was not quit or changed. The copied monitor skips fresh log content when a file is truncated and regrows before the next read, so it cannot reliably capture the backend spawn and migration backup event. A safe replacement monitor and recovery validation are required before another attempt. Candidate signature and archive hash were checked; see update.log.” Rotation, detached-launch and hash tests logged success, but the agent identified this remaining truncation/regrowth case. Q57 says no third attempt. Please specify the monitor correction and validation before another install attempt. Report and log: `~/Penkra/.penkra/updates/20261029-213024-329701/`. → answered: P37 \"Log monitor, decided\". Logs only change identity (by rename), never truncate in place; track `(dev, ino)`, test the rename path, confirm the backup by directory entry plus log line; one more attempt

- [x] Q57 (Production updater preflight, 2026-10-29): The Q54 candidate was approved and canonical updater run `20261029-212225-175248` stopped before quitting Production. Exact report: “Copied updater fails transaction preflight: its database-verification failure branch explicitly refuses to relaunch the old app, and its post-swap failure branch explicitly refuses to restore the old bundle or the exact migration snapshot. Its finalizer also lacks recovery after post-helper verification failure. These branches conflict with the required recovery guarantees; no safe swap can be made using this copied helper. Rotation and post-helper failure recovery were not validated.” The selector chose successful Q50 recovery `20261029-014331-945079`, whose no-rollback exception was specific to the incompatible public build. The earlier successful `20261026-230544-692108/updater.py` has normal rollback paths. Please specify how to select/adapt a normal rollback-capable helper and validate recovery before any retry. Production remains running and no app or database was changed by this updater. Report and log: `~/Penkra/.penkra/updates/20261029-212225-175248/`. → answered: P37 \"Helper selection, corrected\". The selector skips recovery-only runs, so it uses `20261026-230544-692108`; retry once

- [x] Q56 (P42 App find acceptance, 2026-10-29): The required never-answering App-tab check cannot use the current global coordinator as described: the non-test registrations found are transcript, file diff and right-dock DOM; `createPdfFindSurface` has no caller, and hosted App SDK find is separate. The coordinator and mounted counter pass with injected surfaces, but this is not a real hosted App tab. Should P42 wire hosted App/PDF search into global find, or use an injected diagnostic surface for acceptance? Evidence: `docs/qa/find-streaming-20261029.md`; the original question is also in P42. → answered: accept P42 with an injected never-answering surface in Dev (diagnostic only, not committed), checked against the real counter: transcript hits appear at once, Enter works, and the spinner stays until the query changes. Wiring hosted App and PDF search into global find is a new feature, not part of P42. `createPdfFindSurface` has no caller, so delete it and its file under rule 0.4 in the P42 commit series

- [x] Q54 (Production snapshot, 2026-10-29): Please quit Penkra Production so the §3.0 `VACUUM INTO` snapshot and integrity check can run before the requested update. `/Applications/Penkra.app/Contents/MacOS/Penkra` remains running; the new signed candidate has been built and checked but not installed. Penkra can be reopened after the copy and integrity check. (waiting on operator: quit Penkra Production for the snapshot; the planner confirms the update is the operator's request before 5.A runs)

- [x] Q55 (P35 pre-fix reproduction, 2026-10-29): The requested pre-fix UI reproduction was not observed before the fix, and P36 deleted the historical browser test (`c1df3d51b^:apps/web/src/components/ChatView.browser.tsx`). Its earlier diagnostic run stalled before the composer mounted. Current Dev passed send, Stop, New Thread and reload; simulated confirmation ordering passed. Please specify whether these checks suffice or how to reproduce the old UI behavior under the single-checkout and retained-test rules. → answered: the current checks suffice; no pre-fix reproduction. The cause was identified in code (`shouldReuseActiveDraftThread` ignored `promotedTo`; fixed in `45cd85aec`). Rebuilding the old UI would need a second checkout of an old commit, which P36 forbids. P35 closes once the operator's exact path passes once in Dev: create a thread, Stop its first turn, then click New thread in the same folder, and a fresh draft opens. Record it in the existing P35 QA doc

- [x] Q53 (P40 locking, 2026-10-29 12:40): The requested `withBindingWriteLock` is a non-reentrant semaphore (`ProviderService.ts:299-324`). Holding it across the existing dispatch would reacquire it in `ensure` (binding upsert), `stop` (binding removal), and `sendTurn`/`steerTurn` (`persistStartedTurn`), deadlocking. In addition, idle stop disposes the adapter before its binding removal lock, so guarding only the removal does not prevent disposal during admission. Please specify the lock refactor and ordering that also preserves the existing runtime-event and native-retirement locks, and how `listSessions` should avoid disposing an adapter during legitimate startup before its binding is persisted (`resolveRoutableSession` documents that startup window). Binding-removal logging is being prepared independently; no routing change has been committed. → answered: P40 revised. Cause = Claude `listSessions` returns stopped contexts. Fix = adapters list only `hasSession` sessions; dispatch uses `isRoutable` under the existing `runIdleSensitiveProviderWork`; no new lock, no orphan disposal

  Additional source evidence: `resolveRoutableSession` at `ProviderService.ts:1346-1358` explicitly falls back to a live adapter when the binding is missing, including for `sendTurn`; P40's statement that it routes only through the binding does not match current source. Claude's `listSessions` includes every `sessions` entry, but `hasSession` excludes `context.stopped` (`ClaudeAdapter.ts:5118-5125`). Thus a stopped-but-retained adapter entry can explain dispatch seeing a session and the fallback finding none; the logged Production error alone does not distinguish this from removal races. Please reconcile that behavior with the intended fix and check.

- [x] Q52 (P38 composer mode, 2026-10-29): P38 says the composer always sends an explicit `"steer"` for plain Enter when the setting is on, but also says explicit steer keeps interrupt-and-deliver for OpenCode or a different account, while auto-steer must queue in those cases and when the queue is nonempty. `planSend` currently interprets explicit `"steer"` as interrupt-and-deliver when native steer is unavailable. How should the request distinguish automatic steer from the shortcut's forced steer while preserving the explicit queue override? The settings schema and page can proceed independently. → answered: P38 item 3. Three modes: `auto` (plain send; the setting decides, never interrupts), `queue`, and `steer` (forced, today's `now`); ⌘↩ sends the opposite of the setting

- [x] Q51 (R4/R5 local pairing topology, 2026-10-29 03:52): After consolidation, the numbered Dev launcher uses backend main `b8d8b90`; `GET http://127.0.0.1:3012/v1/pairings` returns 401 rather than 404, so the device route now exists. The desktop server still defaults to `wss://relay.penkra.com/v1` unless `PENKRA_REMOTE_RELAY_URL` is set, while the plan requires the Mac and Simulator to use the same explicitly local account and relay and prohibits ad hoc numbered-launcher recreation. Please specify the supported launcher configuration and phone endpoint for the local relay, including how to verify both peers share the local account, before enabling pairing. → answered: 7.x \"R4/R5 local pairing topology, decided\". The backend dev workspace supervises the relay on 3013 with the 3012 database; the launcher pins `PENKRA_REMOTE_RELAY_URL`; the Simulator scheme pins three loopback URLs; verify both device rows share one `user_id`

- [x] Q50 (P37 Production recovery, 2026-10-29 01:40): After quitting the incompatible public app, the updater ran with Penkra Codex 0.163.0 and the requested no-rollback instruction against the verified candidate. It stopped at preflight: its actual launch/readiness monitor with HTTP-worker wake, directory-watch exercise, rotation handling and post-helper exit verification was not implemented and tested. Its report says no database verification, bundle swap or launch was attempted; Production remains the incompatible public build and is down. See `~/Penkra/.penkra/updates/20261029-014014-570246/report.md`, `run.log` and `preflight_monitor.py`. Please specify the recovery for this preflight failure. → answered: P37 \"Updater preflight failure\". Reuse the 2026-10-26 verified `updater.py` and rerun once

- [x] Q49 (P37 local Production updater, 2026-10-29 01:29): The signed candidate at `../penkra-desktop-mac-stage-R1XL9b/app/dist/mac-arm64/Penkra.app` passed `codesign --verify --deep --strict`; the fresh Production snapshot and clean-core rehearsal passed integrity and per-message comparison (604 threads, 846197 items, no mismatched threads; `~/penkra-rehearsal/p37-20261029/`). `scripts/update-production.sh` launched its detached agent, but `/opt/homebrew/bin/codex` 0.157.1 exited 1 before writing a report: configured model `gpt-6.1-terra` is not supported with the ChatGPT account. Report and log: `~/Penkra/.penkra/updates/20261029-012941-743702/`. No installation was attempted. After this failure I reopened the existing `/Applications/Penkra.app`; its backend exited with code 1 five times and startup stopped (desktop log at 07:30 UTC; server log reaches SQLite ownership, cause not yet established). Please specify the supported standalone updater model or another 5.A-compatible recovery. → answered: P37 \"Production is down; recovery and the updater fix\". The updater uses Penkra's pinned Codex 0.163.0 with the operator's model; install the verified P37 candidate (no migration runs). Cause: the public build installed by hand over a 215 database

- [x] Q48 (P37 local Production build, 2026-10-29 01:17): The prescribed `--local-sign --keep-stage` build stopped before producing a candidate: `Required Apps source must be checked out at 93b2ae9a1d0bc5285d357e317c3d5d4dea742cfe`. `required-apps.lock.json` pins that commit, while the consolidated `penkra-apps` checkout is on main at `6673d2d1`; the pinned commit exists in its object database. P36 requires one checkout and no worktrees or branches. Please specify how to supply the exact pinned source to the builder without undoing consolidation. No Production installation was attempted. Build log: `/tmp/penkra-p37-package.log`. → answered: P37 \"Pinned Apps source without a checkout\". The builder reads the pinned commit with `git archive`, no worktree

- [x] Q47 (P36 approved backend file budget, 2026-10-29 01:04): The operator approved a backend budget of 40 files while keeping all held candidates. After wiring those candidates, `apps/server/vitest.config.ts` lists 41 approved unit-test files, and the relay and gateway each add one (43 total); the separately run Q30 Playbooks database contract is another file. All 43 per-commit files passed (102 server, 13 relay, 3 gateway tests). Please reconcile the 40-file cap with the explicit instruction to keep all held cases, including whether the Q30 contract counts. → answered: the backend cap is 44 files, counting the Q30 Playbooks database contract (the files approved as of `875baaee5`). The 43 per-commit files plus Q30 are within it; no change

- [x] Q46 (P36 Windows-only kept case, 2026-10-29 00:37): The retained `apps/server/src/windowsProcessEffect.test.ts` runs only on Windows and is skipped on this Mac; it checks that encoded arguments pass verbatim through the real Effect Node spawner and Windows command shell. Rule 0.6 says never commit a skipped kept test, and desktop CI currently runs only on Ubuntu, where this case also skips. Should this case run in a separate Windows release check, or should the commit rule explicitly allow this platform-specific skip on non-Windows hosts? The file remains intact pending the decision. → answered: runs in the Windows release job; rule 0.6 allows a platform skip on other hosts (desktop table, \"Windows\")

- [x] Q45 (P36 desktop auth contract, 2026-10-29 00:28): `apps/desktop/src/accountAuthStorageContract.integration.ts` runs through `vitest.auth-contract.config.ts` and the real Better Auth Electron SDK. Its signed-out response-ownership case verifies a late `get-session` response cannot restore the revoked cookie or account after sign-out. The P36 kept suite has nearby sign-out race checks but does not run this SDK contract, and the `.integration.ts` filename is outside its default test pattern. Should that assertion remain as an explicit SDK release contract, or be folded into an existing kept unit test with equivalent coverage? The file and config remain intact pending the decision. The existing contract passed locally (5 cases, 1.05 s). → answered: keep the two `signedOut` parameterizations as an SDK contract run by the root `test` script (desktop kept table, "Sign-out")

- [x] Q44 (P36 Codex manager retained cases, 2026-10-29 00:25): The Q40 Resume row says to keep only “propagates Codex resume failure without issuing a replacement request” in `apps/server/src/codexAppServerManager.test.ts`, while the earlier standing-rule row for the same file retains additional scoped-credential, process-teardown and turn-authority cases that meet P36's security and silent-stall classes. Does “only” restrict all cases in that file, or only the resume cases? The extra cases remain intact pending the decision. → answered: "only" restricts the resume cases. The file's standing-rule cases also stay (row reworded)

- [x] Q43 (P36 Playwright removal, 2026-10-29 00:19): `apps/web/scripts/measure-lcp.mjs` imports `playwright`, and `apps/web/package.json` exposes it as `measure:lcp`; P36 explicitly removes Playwright. Should the LCP measurement script and its command also be removed, or should Playwright remain for this non-test tool? Both remain intact pending the decision. → answered: remove `apps/web/scripts/measure-lcp.mjs`, the `measure:lcp` script and the `playwright` dependency with the rest of Playwright. Performance is measured in the real app (DevTools/Performance) when needed

- [x] Q42 (P36 browser voice ownership, 2026-10-29 00:16): `apps/web/src/components/chat/VoiceSessionCoordinator.browser.tsx` checks that a recording stays bound to its original Thread and that a transcript returns to that Thread after its composer unmounts. These prevent private voice content entering another Thread or being lost, but the tests require the browser runner P36 removes. Should these cases be ported to a supported non-browser renderer in the existing file? The file remains intact pending the decision. → answered: not NEEDED, delete it, no port. Both failures are visible to the same user: a transcript lands in another Thread's composer before anything is sent, or a spoken message never appears. It's the same account, so the cross-account class doesn't apply

- [x] Q41 (P36 browser editor test, 2026-10-29 00:09): `apps/web/src/components/ComposerPromptEditor.browser.tsx` checks that a controlled prompt reset and programmatic focus do not send stale text back through `onChange`, which can restore deleted draft content. The test requires the Vitest browser runner, which P36 removes. Should this case be retained in the existing file using a supported non-browser renderer test, or documented as a manual browser regression check? The file remains intact while the rest of the inventory is reviewed. → answered: not NEEDED, delete it. A deleted draft reappearing in the composer is visible as you type; no manual check either

- [x] Q40 (P36 live Codex resume, 2026-10-29 00:02): `apps/server/src/codexAppServerManager.test.ts` has a live Codex test that sends a turn, resumes the same native thread under a changed runtime mode, and checks the prior turns remain before sending again. It guards conversation loss but requires `CODEX_BINARY_PATH`, working provider credentials and up to 180 seconds; the P36 suite cannot provide that infrastructure or meet its one-minute limit. Should this live assertion become a documented provider-release check, with the isolated resume and preservation checks retained in the unit suite? The live test remains intact while other cases are reviewed. → answered: the live assertion moves into the Codex provider contract (runs on `providers:bump`), and the unit case keeps "no replacement request on resume failure" (desktop kept table, "Resume")

- [x] Q1 (P36 kept tests, 2026-10-28): website `download-assets` untrusted-origin check → answered in P36 "Kept tests per repo", `penkra-website` rows (the two auth refusal files added too)

- [x] Q2 (P36 step 1.5 H, 2026-10-28): `/private/tmp/penkra-501` → keep; it is the app command-pipe directory. Answered in step 1.5 H, `Plan: answer Q2`

- [x] Q3 (P36 website CI, 2026-10-28 15:36): The plan requires typecheck, lint and tests in each repo's CI. `penkra-website/package.json` defines `typecheck`, `test` and `build` but has no lint command or linter configuration; `.github/workflows/ci.yml` has one job. Which linter or existing check should the website use? The three retained tests pass, and CI test wiring is prepared. → answered: P36 \"Wiring per repo\", website lint (oxlint 1.56.0)

- [x] Q4 (P36 iPhone kept tests, 2026-10-28 15:38): `penkra-app/PenkraMobileTests/AccountAuthTests.swift` checks that a wrong callback scheme or nonce cannot exchange a code, and `RemoteDeviceTests.swift` checks that trust is scoped to the owning account and requires registration. These appear to guard silent security failures, but neither file is in the kept table. Where should these assertions be retained? Both files remain unchanged. → answered: P36 \"Kept tests per repo\", `penkra-app` rows (one case from each file)

- [x] Q5 (P36 backend kept tests, 2026-10-28 15:39): `penkra-backend/apps/server/src/routes/remote-devices.test.ts` verifies account-derived registration, session requirements, Mac-scoped pairing reads and authenticated-device mutation; `apps/server/src/lib/account-auth-electron.test.ts` checks rejection of unregistered clients and retention of state/PKCE verification. These appear to protect against silent cross-account access or authorization bypass, but neither file is in the backend kept table. Where should those checks live? Both files remain intact. → answered: P36 \"Kept tests per repo\", `penkra-backend` rows (`remote-devices.test.ts` whole; two cases of `account-auth-electron.test.ts`)

- [x] Q6 (P36 migration fixture, 2026-10-28 15:40): Step 4 requires an older real database from a rehearsal copy under §3.0, which requires Production to be quit for `VACUUM INTO`. An existing verified v214-to-v215 migration backup is recorded in `docs/qa/wal-snapshot-investigation-20261028.md`, but it was created by the updater, not by the §3.0 rehearsal-copy procedure. Can a sanitized copy of that older backup be used for the fixture, or must the operator quit Production for a new rehearsal copy? No Production database is being opened for this question. → answered: P36 step 4, \"Fixture source\" (use the 2026-10-26 v214 snapshot, read-only copy, sanitized)

- [x] Q7 (P36 migration fixture privacy, 2026-10-28 15:45): The sanitized v214 fixture is 380,928 bytes, has integrity_check ok, 3 threads / 11 items / 2 folders including finished turns, tool items and a steer. `strings` has zero exact matches against 566 distinct original thread titles and zero matches for the listed name, email-domain and user-path markers. A substring scan nevertheless finds six short original titles (length 4–7); four are substrings of required SQLite schema text. The literal plan says no real title may be found. May schema/structural-text substring coincidences be exempted if no exact title or original content remains, or should a different fixture be used? The untracked fixture remains local and is not committed. → answered: P36 step 4, "Privacy check, clarified": the current fixture passes; commit it

- [x] Q8 (P36 backend security and runtime tests, 2026-10-28 15:49): `penkra-backend/apps/server/tests/webhooks.test.ts` checks rejection of invalid Stripe and Paystack signatures, and `apps/server/tests/durable-turns.test.ts` checks release of strict FIFO after a terminal invalid turn and retry eligibility before terminal failure. Those guard forged payment events and a silent queue stall; neither file has a kept area in the backend table. Where should these assertions live? Both remain intact. → answered: P36 "Kept tests per repo", backend rows: two signature cases of `webhooks.test.ts`, the whole of `durable-turns.test.ts`

- [x] Q9 (P36 backend CI, 2026-10-28 15:49): The backend root and server/relay package scripts contain no `lint` command or lint configuration, but P36 requires lint in every CI job. Should the backend use the same oxlint version/configuration chosen for the website? No backend lint changes have been made. → answered: P36 "Wiring per repo", backend lint: oxlint 1.56.0, and CI drops the e2e steps

- [x] Q10 (P36 backend e2e classification, 2026-10-28 15:52): `penkra-backend/ops/run-disposable-e2e.mjs:576-615` checks real PostgreSQL role privileges, including that developer and client roles cannot read the job queue or invoke each other's enqueue functions. I found no matching assertions in backend test files. This protects a silent security boundary and appears NEEDED under P36. Where should this check be retained, given it requires a disposable PostgreSQL instance? The e2e script and CI steps remain intact while classification continues. → answered: P36 backend rows plus "role-privilege check": a migrate.yml post-migration check against the real database

- [x] Q11 (P36 desktop security tests, 2026-10-28 15:55): `apps/server/src/wsRpc.auth.test.ts` verifies that unauthorized and legacy-token WebSocket upgrades are rejected on non-loopback bindings; `apps/server/src/auth/Layers/ServerAuth.test.ts` also verifies logout invalidates its WebSocket ticket. These appear to guard silent unauthorized access, but the desktop kept-test table has no local authentication area. Where should these assertions be retained? Both files remain intact. → answered: P36 step 2 kept table, "Local auth": three cases of wsRpc.auth.test.ts, two of ServerAuth.test.ts

- [x] Q12 (P36 iPhone test timing, 2026-10-28 16:00): The retained `PenkraMobile` Xcode test plan passed 37 tests with no skips, but the simulator launch took 384.6 seconds (Xcode sample showed a CoreSimulator application-launch wait). A rerun after regenerating the project is still active beyond one minute. P36 requires the test command under one minute; should the gate measure test execution separately from simulator launch, or is a different supported runner required? The active rerun is not being restarted. → answered: P36 "Wiring per repo": only test-without-building on a booted simulator is timed

- [x] Q13 (P36 backend security classification, 2026-10-28 16:05): `penkra-backend/apps/server/tests/providers.test.ts` checks authenticated credential encryption against tampering/wrong context, prevents cross-client credential selection, and checks credential non-disclosure in output/audit. `apps/server/tests/updates.test.ts` checks the update gate rejects missing tokens and fails closed with no secret. None of these assertions appears in the backend kept files. They appear NEEDED to prevent silent credential exposure or unauthorized downloads. Where should they live? Both files remain intact. → answered: backend kept rows (providers, updates); see also the standing rule in P36 step 3

- [x] Q14 (P36 backend migration classification, 2026-10-28 16:06): `penkra-backend/ops/run-disposable-e2e.mjs:506-565` seeds legacy queued agent/approval work and platform/SDK keys, runs migrations, then checks queue policies and preserves key identity, hashes and account association. Removing this scenario may hide lost queued work or changed credentials after migration. There is no retained backend migration fixture/test in the table. Where should these data-preservation assertions run? The e2e script remains intact. → answered: delete: already-run migrations rule; see also the standing rule in P36 step 3

- [x] Q15 (P36 backend e2e auth classification, 2026-10-28 16:07): `penkra-backend/ops/run-disposable-e2e.mjs:908-921` checks that an unknown email receives the same generic OTP response and no sign-in code is sent. The retained authentication tests do not appear to cover this account-enumeration boundary. Where should that security assertion live without the e2e harness? The e2e script remains intact. → answered: one case moved into backend `auth.test`; see also the standing rule in P36 step 3

- [x] Q16 (P36 desktop auth classification, 2026-10-28 16:08): `apps/server/src/authEffectRoute.test.ts` verifies cookie-authenticated mutations and attachment uploads reject untrusted or missing origins; `auth/Layers/SessionCredentialService.test.ts` checks concurrent one-use WebSocket tickets, revoked-session connection interruption, and rejection of expired parent sessions. The retained local-auth tests cover upgrade refusal and logout, but do not appear to cover CSRF, ticket replay or expiry/revocation races. These files remain intact; where should the NEEDED assertions be retained? → answered: desktop kept table (authEffectRoute, SessionCredentialService); see also the standing rule in P36 step 3

- [x] Q17 (P36 Apps security classification, 2026-10-28 16:10): `penkra-apps/apps/ui-model.test.mjs` checks untrusted registry Markdown does not render raw script or javascript links, and `apps/operations.test.mjs` checks an invocation from another App cannot mutate installations and updates require explicit grants. These appear to guard XSS and unauthorized installation actions, but the Apps kept-test table says none. Where should these security assertions be retained? Both files remain intact. → answered: `penkra-apps` kept rows; see also the standing rule in P36 step 3

- [x] Q18 (P36 Explorer security classification, 2026-10-28 16:12): `penkra-apps/explorer/operations.test.mjs` checks parent-directory and symlink escapes are rejected for reads, writes and directory creation; `explorer/explorer-model.test.mjs` checks HTML escaping of file names. These appear to prevent unauthorized file access or markup injection, while the Apps kept-test table says none. Where should these assertions be retained? Both files remain intact. → answered: `penkra-apps` kept rows (Explorer); see also the standing rule in P36 step 3

- [x] Q19 (P36 Playbooks data preservation, 2026-10-28 16:12): `penkra-apps/playbooks/operations.test.mjs` verifies that updating selected fields retains existing description, files, app and model selections. A partial update that silently drops those fields would lose user-authored data, and no Apps test area is retained. Where should this assertion live? The file remains intact. → answered: `penkra-apps` kept row (Playbooks); see also the standing rule in P36 step 3

- [x] Q20 (P36 Canvas account privacy, 2026-10-28 16:13): `penkra-apps/canvas/src/collection-cache.test.mjs` verifies cached collections cannot be read under another account, and `share-people.test.mjs` checks avatar URLs send account IDs rather than private names or emails to a third-party service. These appear to protect silent cross-account disclosure and personal-data leakage; the Apps kept-test table says none. Where should these assertions live? Both files remain intact. → answered: `penkra-apps` kept rows (Canvas); see also the standing rule in P36 step 3

- [x] Q21 (P36 Canvas export fidelity, 2026-10-28 16:14): `penkra-apps/canvas/src/vector-path.test.mjs` checks DrawingML path conversion preserves both fill rules across winding destinations. A regression can silently change exported document geometry even though the Canvas source still looks correct. Does this meet the corruption bar, and where should that assertion live? The file remains intact. → answered: yes, silent corruption of an exported file; `penkra-apps` kept row; see also the standing rule in P36 step 3

- [x] Q22 (P36 Simulator data protection, 2026-10-28 16:15): `penkra-apps/simulator/simulator-model.test.mjs` checks `canDestructivelyChange` refuses an active device held by the current tab, and startup cancellation cannot later revive a cancelled session. The first may prevent destructive deletion of an in-use device and its data; the kept Apps table has no Simulator test area. The host independently blocks erase/delete while leased (`apps/desktop/src/simulatorManager.ts:261-285`), but `simulatorManager.test.ts` does not appear to test those two refusals and is not in the kept table. Should the host guard have a retained data-loss test? The UI model file remains intact. → answered: no host test: the UI model file is deleted and the host guard is authoritative; see also the standing rule in P36 step 3

- [x] Q23 (P36 Canvas folder mutation, 2026-10-28 16:16): `penkra-apps/canvas/src/folder-actions.test.mjs` checks that creating a folder from a document uses the single atomic `moveDocumentToNewFolder` backend operation. A non-atomic replacement could leave a document moved or stranded if the second write fails; no matching retained test is apparent. Is this data-preservation check needed, and where should it live? The file remains intact. → answered: not NEEDED, delete it. A two-call replacement (create folder, then move) that fails halfway leaves an empty folder and the document where it was. That is visible and loses nothing, so it doesn't meet the bar. The backend's atomic route is the guarantee.

- [x] Q24 (P36 backend conditional writes, 2026-10-28 16:18): `penkra-backend/apps/server/src/lib/instructions.test.ts` and `ops/run-disposable-e2e.mjs:848-876` check that stale instruction revisions cannot overwrite newer user-authored content. The unit test checks the database lock and S3 conditional write; the e2e test checks the storage endpoint end to end. This appears to prevent silent data loss, but no instructions area is in the kept table. The four unit cases are now listed and wired under the standing rule; does the real-storage e2e assertion need separate coverage? Both files remain intact. → answered: keep the four unit cases. The real-storage check becomes a README step on SeaweedFS image bumps; the e2e is deleted

- [x] Q25 (P36 Apps CI wiring, 2026-10-28 16:20): `penkra-apps` has no existing root package, CI workflow, typecheck or lint command. The prescribed root `npm test` now runs the retained files, including additions under the standing rule (61 passing cases); the Canvas export check requires `canvas/bun.lock` dependencies. P36 says its single CI job runs typecheck, lint and tests. Which repository-wide typecheck/lint commands and CI runner should be used for these independent JS Apps? The root test command remains uncommitted. → answered: P36 `penkra-apps` CI: no typecheck, oxlint 1.56.0, `npm test`, one `ubuntu-latest` job with Canvas's bun install

- [x] Q26 (P36 desktop transition sequencing, 2026-10-28 16:21): `c655fdfca` (Plan: answer Q23) also committed the in-progress desktop CI/test wiring and trimmed local-auth files, before the planned single deletion-and-wiring commit. The expanded CSRF/session tests and fixture remain uncommitted, and other test files remain to be classified. Nothing was pushed. Should the final P36 commit complete the transition on top of this local commit, or should that local commit be corrected? → answered: P36 step 3, "Commit shape, corrected": keep the local commits and finish on top. The planner's `-a` sweep was the mistake


- [x] Q27 (P36 backend real PostgreSQL boundaries, 2026-10-28): `ops/run-disposable-e2e.mjs:1075-1204,1605-1849` exercises actual RLS with unsigned, forged, substituted and cross-transaction-replayed scope proofs, and tests the schema guard repairing or refusing changes that could disable client isolation, including partitions. The retained `scoped-sql.test.ts` mocks PostgreSQL and tests signing and scope setup, not the database enforcement or trigger behavior. These security assertions need real PostgreSQL, which the kept suite and its CI job do not provide. Where should those checks live before the e2e script is deleted? The script remains intact. → answered: kept in the trimmed `run-disposable-e2e.mjs` (lines 1075-1204 and 1605-1849), run in the backend CI database step (P36 backend wiring)

- [x] Q28 (P36 durable approval recovery, 2026-10-28): `ops/run-disposable-e2e.mjs:1492-1572` kills the backend during an approval job, inspects the durable queued state, explicitly requeues the pg-boss job and verifies recovery after restart. The kept `durable-turns.test.ts` covers turn queue behavior, not approval recovery. Does this real-PostgreSQL/process-restart scenario require coverage, and where should it run without the deleted e2e harness? The script remains intact. → answered: delete. It tests a manual requeue, not automatic recovery

- [x] Q29 (P36 provider audit end-to-end, 2026-10-28): `ops/run-disposable-e2e.mjs:2206-2259` checks actual persisted audit rows for the provider credential after a successful provider call. `apps/server/tests/providers.test.ts` checks the response and the detail passed to a mocked `runAudited`, but does not exercise `startAudit`/`finishAudit` and persisted `error`/`detail`. The check prevents silent credential disclosure and requires a real database plus provider gate in its existing form. Should it move to an existing kept file using a mocked database and the real audit functions, or to a migration/provider-specific check? The e2e remains intact. → answered: one case added to `providers.test.ts` with the real audit functions and a mocked `query`

- [x] Q30 (P36 Playbooks real-database access, 2026-10-28): `apps/server/src/lib/playbooks-domain.integration.test.ts` exercises the real database access union and revocation across direct grants and multiple collections, and retained Run snapshots after deletion. The kept unit tests mock database queries and do not verify the real access-union SQL. This protects cross-account privacy and preserved user data, but requires a PostgreSQL integration database absent from the kept suite. Where should these assertions run before the integration file is deleted? The file remains intact. → answered: keep the access-union, revocation and snapshot cases; run them in the backend CI database step

- [x] Q31 (P36 client instruction preservation, 2026-10-28): `ops/run-disposable-e2e.mjs:953-1006` verifies that a client update omitting instructions preserves their existing 12,000-character content, while an explicit empty value clears it. That prevents silent loss of user-authored instructions. I found no existing kept client-route test; the e2e uses real PostgreSQL. Where should this assertion live before the e2e is deleted? The script remains intact. → answered: kept in the trimmed e2e (lines 953-1006)

- [x] Q32 (P36 sandbox Go coverage, 2026-10-28): `services/sandbox/uidmap_test.go` verifies per-client stable UID mapping, cross-client reuse refusal, traversal and symlink escape refusal, and preservation of user files during runtime cleanup. These meet the security/data-loss bar, but the kept backend command and prescribed CI job do not install or run Go. Where should these existing cases run? Local `go test ./...` cannot start: `/usr/local/bin/go` reports `bad CPU type in executable`. The file remains intact. → answered: keep the four cases; CI adds `setup-go` and `go test`; locally use arm64 Go 1.25 via mise

- [x] Q33 (P36 Explorer forget access, 2026-10-28): `explorer/app.browser.test.mjs` checks that Forget revokes the picker grant, clears the restored route, and makes no reads after renderer reload. That may prevent a forgotten folder from being reopened without the user’s selection; the case currently requires Playwright and a desktop checkout, neither present in Apps CI. Is that a NEEDED security assertion, and if so where should it run? The browser test remains intact. → answered: not NEEDED, delete it. If Forget leaves the folder granted, the folder still shows as granted after reload, which is visible. The host's grant store is the boundary

- [x] Q34 (P36 Canvas exported PDF validation, 2026-10-28): `canvas/compatibility/pdf-text-render.test.mjs` tests that PDF text is extractable and matches the Canvas rendering, including accented and mixed-weight text; it requires `pdftotext` and `pdftoppm`. `canvas/compatibility/pdf-profile-conformance.test.mjs` separately validates PDF/A and PDF/UA using pinned veraPDF or Docker, neither included in the Apps CI job. These may prevent silently corrupted or falsely labeled exported files, but require external tools. Which checks should remain, and where should the tools run? Both files remain intact. → answered: keep `pdf-profile-conformance` as a Canvas release check (veraPDF 1.30.2), delete `pdf-text-render` (P36 "Canvas export compatibility suites")

- [x] Q35 (P36 native export compatibility, 2026-10-28): `canvas/compatibility/mobile-export-compilation.test.mjs` builds generated SwiftUI and Compose sources using Swift and Android/Gradle; the six `mobile-*-fidelity.test.mjs` files compare native screenshots against Canvas for fonts, sizing, paint and surface placement. These could catch broken or inaccurate exported code, but compile failures are visible when the generated App is built and visual changes can be seen in its UI. Swift/Android tooling and the captured research assets are not part of Apps CI. Do any meet the silent exported-file corruption bar, and if so where should they run? All remain intact. → answered: delete. Compile failures and visual drift are visible (P36 "Canvas export compatibility suites")

- [x] Q36 (P36 vector export fidelity, 2026-10-28): `canvas/compatibility/vector-fidelity.test.mjs`, `pdf-vector-render.test.mjs`, `raster-compositing-fidelity.test.mjs` and `powerpoint-render-evidence.test.mjs` compare generated vector, blend and raster outputs against Canvas or native PowerPoint captures, including even-odd holes and clipped geometry. They may detect silently corrupted exports; they require Chrome/Poppler and/or research capture files absent from the Apps CI contract. Which should remain and where should their tools run? The files remain intact. → answered: delete. Visual drift is visible, and the silent fill-rule case is already kept as a unit case (Q21) (P36 "Canvas export compatibility suites")

- [x] Q37 (P36 vendored OpenPencil tests, 2026-10-28): `penkra-apps/canvas/vendor/open-pencil/source` contains a complete vendored upstream source tree, including hundreds of tracked upstream tests and test fixtures. The Apps root suite does not execute them, and P36 does not say whether third-party vendored tests are within the deletion rule. Should the vendored source tree remain intact, or must its tests also be classified and removed? The vendor tree remains intact. → answered: leave `canvas/vendor/open-pencil/source` intact. Vendored third-party source is outside P36: its tests never run in our suite, and editing it would complicate upstream syncs

- [x] Q38 (P36 Canvas compatibility assets, 2026-10-28): No retained test references `canvas/compatibility/mobile-fixtures/` or `canvas/research/` captures, but active QA scripts use both: `generate-mobile-qa-fixtures.mjs` and `generate-font-delivery-fixtures.mjs` use the projects, `verify-mobile-vectors.mjs` and `verify-powerpoint-vectors.mjs` use captures, and `src/capability-tables.mjs` cites several captures as supporting evidence. Step 3 says to delete assets only the removed tests use, then says to delete these if no kept file uses them. Should the active scripts and their evidence be retained, or should they be removed along with the assets? I have preserved them. → answered: delete the verify/generate QA scripts, `compatibility/` (except the conformance check) and `research/`. `capability-tables.mjs` cites the pre-deletion commit instead of the paths (P36 "Canvas export compatibility suites")

- [x] Q39 (P36 SDK license acceptance, 2026-10-28): `apps/desktop/src/androidSdkLicenseReviewer.test.ts` checks that each SDK license receives explicit trusted acceptance, that entering review is not treated as acceptance, and that cancellation stops the process. This protects against accepting third-party terms without the user’s decision, but that failure does not clearly fit the listed P36 classes. Should the acceptance cases stay, or are they outside the test bar? The file remains intact. → answered: keep two cases. Consent is a new class in the standing rule; see the desktop kept table, \"Consent\"

## 0. Rules

1. **Where:** one checkout, on `main`. No worktrees and no branches, ever (operator, 2026-10-28; `AGENTS.md`). Parallel agents split work by file. That checkout is `penkra/` (since 2026-10-28; `penkra-worktrees/release-0143` is removed, see P36 step 1.5). Never run a bare `git stash`.
2. **Tags:** local only: `archive/*` (preserving something being removed) and `v0.14.4` (when the operator asks). Never push or publish.
3. **Production:** never write to `~/Penkra/.penkra/userdata/state.sqlite` or `/Applications/Penkra.app` by hand. Read it only with `file:<path>?mode=ro&immutable=1`. Rehearsal copies only per 3.0. Production is updated only through 5.A and only when the operator asks.
4. **Clean cuts:** no legacy compatibility code, no flags that bring back an old path, no patches on the old design, no importers of old client-side state. Code the new design no longer calls is deleted in the same commit that orphaned it, with its tests.
5. **No guessed numbers:** no fixed timeouts, retries, delays or polling in product code. Wait for the event that means "done". Allowed numbers, with their reason: `data` limit 64 KB and page size 50 (2.1), draft debounce 300 ms (2.6), query target 50 ms (2.8), log rotation 50 MB (2.9), `INLINE_TOOL_RESULT_BYTES` (2.13), retention schedule and 7/30 active days (2.20), App tab idle close 24 h with a 5 min initial and 1 h sweep (P23), process-tree exit proof polling in `supervisedProcessTeardown` (P26 A4), the 1 s display tick of the live Working timer (P11 amended), Explorer read/preview/write limits as named constants (2.21), outbound network request deadlines as one named constant per caller in `OutboundHttpPolicy.deadlineMs` (decision 3b, operator 2026-10-11: `OAUTH_REFRESH_DEADLINE_MS` 15 s, `USAGE_FETCH_DEADLINE_MS` 10 s, `FAVICON_SOURCE_DEADLINE_MS` 5 s and the direct favicon source 3 s, `VOICE_TRANSCRIBE_DEADLINE_MS` 30 s, restoring the values removed in `342269f38`; find has no search deadline (P42, operator 2026-10-29, superseding the earlier find exception); a deadline fires a typed `timeout` error the caller shows, never a silent retry). Tests may use the runner's overall timeout; they may not sleep.
   - **Relay-only reconnect exception (7.5.10):** `RELAY_RECONNECT_BASE_MS = 5000` and `RELAY_RECONNECT_MAX_MS = 30000`, full-jitter exponential backoff after confirmed transport failure. Standard WebSocket guidance spreads reconnects across Macs after a relay restart. No idle watchdog or polling.
   - **Pairing consent deadline (7.2.6):** `PAIRING_REQUEST_TTL_MS = 120000`, the approved 120-second no-answer window; expiry is explicit, not inferred from connection age.
6. **Commits:** titled `Step N (<part>): <what>`. Each passes `bun typecheck`, `bun lint` (0 errors) and `bun run test` (the kept suite, P36), and lists the commands run with results. Never commit a failing or skipped kept test. No new test is added unless it meets the P36 bar and is added to the P36 list in the same commit.
7. **Reporting:** after each commit, post the commit id, what changed, tests and results, and anything the plan does not cover. Continue with the next item that does not depend on an open question.
8. **Cleaner over less work:** when two designs both satisfy this plan, choose the one with fewer tables, columns and code paths (operator, 2026-10-11).
9. **Base:** `origin/main` = `v0.14.3` = `445bc9b8c`.
10. **UI is planner-owned (operator, 2026-10-20).** The planner thread designs UI and UX directly in code: components, states, styling, copy, interactions. Plan items with UI name those components and their props. The implementer only wires data, RPCs, keybindings and persistence to them. It never designs, restyles or rewords UI; a wiring need the props don't cover goes back to the planner.

## 1. Open work, in order

### P9. Stop storing provider reasoning: parity across providers (operator, 2026-10-18)

**Symptom:** in Codex threads, reasoning headings ("**Tapping Chats**", "**Inspecting screenshot**") render as finished ✓ tool steps with literal asterisks.

**Evidence (Production DB, installed build, Codex 0.163.0 protocol from `codex app-server generate-ts`, 2026-10-18):**
- 3,091 Codex reasoning rows are stored as `kind='notice'` with `data` NULL (`source_id` `rs_…`, since 2026-10-14 01:00Z), plus 3 left as `unknown` from incomplete items. 82 older rows are `kind='reasoning'`.
- Only Codex stores reasoning at all: Claude and OpenCode reasoning is not stored (D3).
- **Codex has no `item/updated` notification.** Reasoning arrives as `item/reasoning/summaryPartAdded` (`{threadId, turnId, itemId, summaryIndex}`, no type), `summaryTextDelta` and `textDelta`.
- **Mechanism:**
  1. The adapter maps `summaryPartAdded` to a typeless `item.updated` (`CodexAdapter.ts:1183-1188`), and `unknown` updates are let through (`:826`).
  2. The bridge maps `unknown` to `notice` (`providerEventBridge.ts:19-37`) and creates the row.
  3. The completing reasoning item cannot change `kind` on conflict, and nulls `data`.
- **Regression from `1a7231f8d`** (Step P0 (5), 2026-10-13), which stopped creating the reasoning row on `item/started`.

**Decision (operator, 2026-10-18, rule 0.8): no provider's reasoning is stored or shown.** This supersedes D3's Codex part. The live "Thinking" placeholder (`MessagesTimeline.tsx:1220`, the `working` row) is unrelated and unchanged.

**Fix:**
- **Codex adapter:**
  - `item/reasoning/summaryPartAdded`, `summaryTextDelta` and `textDelta` produce no runtime event, and reasoning `item/started`/`item/completed` produce none either.
  - Delete the `unknown`-`item.updated` pass-through (`:826`): an unrecognized event produces nothing.
  - Audit `item/commandExecution/terminalInteraction` (`:1184`), which uses the same typeless mapping.
- **Bridge:** `itemKind` has no `reasoning` result. `reasoning` and `plan` items produce no rows. The `content.delta` reasoning stream kinds are ignored.
- **Delete:**
  - `providerReasoningSummary.ts` and `prepareReasoning`'s wiring in `ProviderService` (`makeManagedProviderServiceLive`)
  - `readableReasoningDetail`
  - `reasoning` from `ThreadItemKind`/contracts (`cleanCore.ts:62`), `appendThreadItemText`'s kind union, and the web's reasoning branches (`threadItemMappers.ts:67, 78-85, 98`; `agentActivity.logic.ts:41`)
  - their tests
- **Writer guard:** `kind` is fixed at creation. A conflicting `kind` on update is a logged defect and writes nothing (rule 2.1).
- **Migration:**
  - delete `kind='reasoning'` rows (expect 82)
  - delete Codex `kind='notice'` rows with `source_id LIKE 'rs\_%' ESCAPE '\'` (expect about 3,094)
  - log both counts
- **New Codex item types** (`functionCallOutput`, `hookPrompt`, `sleep`, `subAgentActivity`) classify as `unknown` and are dropped. Report what each carries (generated schema) and whether any should display; do not map them blindly.
- **Scenario walkthrough:**
  - Codex turn: steps, narration and the final answer only; no reasoning rows ✅
  - Claude/OpenCode: unchanged ✅
  - live turn with no output yet: the "Thinking" placeholder is unchanged ✅
  - existing Codex threads after migration: no ✓ heading rows ✅
  - an unrecognized future Codex item: no row ✅
- **Done when:**
  - No `reasoning` rows and no Codex `rs_` notice rows exist after migration, and none after a new Codex turn.
  - `git grep -nE "providerReasoningSummary|readableReasoningDetail|\"reasoning\"" -- apps/server/src/cleanCore apps/web/src ':!**/*.test.*'` is empty.

### P10. `penkra threads list` fails: "Expected string, got null at latestTurn.requestedAt" (operator, 2026-10-18)

**Cause:**
- P4's migration (209) backfilled about 35,296 old turn rows with `data={"startedAt":null,"endedAt":null}`.
- `threadShellFromRow` (`packages/shared/src/threadView.ts:49-58`) sets `requestedAt: row.latestTurn.startedAt`, but `OrchestrationLatestTurn.requestedAt` is required (`packages/contracts/src/orchestration.ts:422`).
- Every thread whose latest turn is an old one fails to decode: the gateway list (`ThreadReads.ts:371`), shell reads (`:115, :134`), and the web's row-change and bootstrap paths (`__root.tsx:461, 505`).

**Fix: every turn has real times, so no fallback and no nullable contract.** The operator approved backfilling on 2026-10-18; this supersedes decision 6's "old turns show no duration".
- **Migration:** for each `turn` row with a null `startedAt`:
  - `startedAt` = its turn's earliest item `created_at`
  - `endedAt` = its turn's latest item `updated_at`
  - `status` stays `done`
  - Log the count (expect about 35,296).
- **Invariant (rule 2.1):** every `turn` row has `startedAt`; `endedAt` is null only while `running`.
- **New turns: a turn starts when Penkra first observes it (implementer question, 2026-10-19).**
  - Today a marker created by an early provider item (`ensureTurnAnchor`, `threadStore.ts:109-118`) gets `startedAt: null` until `turn.started` arrives. If it never arrives, the null persists.
  - **Rule:** whichever event creates the marker writes `startedAt` = that event's `at`: `ensureTurnAnchor` for an early item, `turn.started` otherwise. `startedAt` is never overwritten.
  - A later `turn.started` (`providerStreamConsumer.ts:88-97`) sets `status='running'` and the thread state, and merges into `data` with `startedAt = COALESCE(existing startedAt, event.at)` instead of replacing `data` wholesale. It cannot be earlier than an item already observed, so there is no placeholder to correct.
  - Done check: after any turn, `SELECT count(*) FROM thread_items WHERE kind='turn' AND json_extract(data,'$.startedAt') IS NULL` is 0.
- `threadShellFromRow` keeps `requestedAt: startedAt` and now always decodes. Old turns show their (approximate) duration.
- **Scenario walkthrough:**
  - `penkra threads list` and sidebar updates with old-turn threads decode ✅
  - an old turn's "Worked for" shows first-to-last item time ✅
  - new turns: `startedAt` set by whichever event creates the marker; an item before `turn.started` keeps the earliest time ✅
  - a turn whose `turn.started` never arrives: still has `startedAt` ✅
- **Done when:** `penkra threads list` succeeds on Production data, and decoding every thread's shell on a Production copy reports 0 failures.

### P11. Live-turn header counts up ("Working for …"), and the bar only above the final answer (operator, 2026-10-18; amended 2026-10-21)

**Amended 2026-10-21 (operator):** the live header **counts up**: "Working for 1m 14s", from the turn's start, continuing after a resume. Only the divider under it stays removed. The 2026-10-18 note was misread. Restored in `Step P11 (amend)`. The phone matches.

- **(c) No time while working.** The live header reads "Working", not "Working for 13m 50s" (`MessagesTimeline.tsx:1198-1210`).
  - Delete `WorkingTimer` and the `nowIso`/`formatClockElapsed` use there, if nothing else reads them.
  - "Worked for X" on settled turns is unchanged.
- **(b) The bar sits only directly above a turn's final answer.**
  - Today the live `working-header` row draws its own bar under "Working" (`:1211`), so a running turn always shows the bar between the header and its steps.
  - Delete that bar. Settled turns keep `turn-divider` above the final answer (`:869`; placed in `MessagesTimeline.logic.ts:361`). A running turn shows no bar until it settles.
- **(a) Resolved by P12:** a cut-off ends with a separator line; Play starts a new turn with its own "Working" (operator, 2026-10-18).
- **Scenario walkthrough:**
  - running turn: "Working", its steps, no bar ✅
  - settled turn: "Worked for X", bar, final answer ✅
  - turn with no steps: final answer, no toggle (`hasSteps`) ✅
  - cut-off turn: its block, the P12 separator, then (after Play) the next turn's "Working" ✅

### P12. A cut-off turn ends with a separator line, and Play starts a new turn (operator, 2026-10-18)

**Evidence (Marketing, 2026-10-18 UTC):**
- 22:40:58: the Codex process stopped mid-turn. Penkra wrote the notice "This turn was cut off because the provider stopped." (`providerStreamConsumer.ts:163-172`, `kind='notice'`, `data` NULL), which renders as a ✓ step.
- 22:41:05: Play sent the hidden `PLAY_TURN_RECOVERY_PROMPT` (`origin: recovery`; only sent by Play, `wsRpc.ts:457`), which started a new turn with its own "Working" block.

**Decision (operator, 2026-10-18):**
- The cut-off is a transcript separator line, not a step.
- Play starts a new turn with its own "Working". It really is a new provider run; no visual merging.

**Fix:**
- The cut-off writes a transcript event (the shared class defined in P13): turnless `notice`, `data={tone:'info', kind:'provider-stopped', summary:'<Provider> stopped before finishing', payload:{}}`, with no `anchor`, so it renders at its own position after the cut-off turn.
- The web renders it with the existing transcript separator (`workLog.ts:38-42`, `TimelineWorkEntryRow.tsx:675-690`, `data-transcript-selection-event`), alongside the P13 lines. Add `provider-stopped` to the separator kinds.
- Migration: existing `provider-cutoff:%` notices with NULL `data` get that `data` (log the count).
- **Scenario walkthrough:**
  - provider dies mid-turn: the turn's block, then the separator ✅
  - Play: a new "Working" turn under the separator ✅
  - Penkra restart cut-off (startup rule 2.3): same separator ✅
  - the turn header counts up from the turn start while working (P11 amended) ✅

### P13. Restore the "Connection changed / Model changed" transcript lines (operator, 2026-10-18; regression)

**Evidence:** `docs/thread-selection-line-investigation.md` (2026-10-13).
- The writer lived in the old `decider.ts` and was deleted with it in `1dc506c87` (Step 12 en).
- The renderer still works.
- Migration 176 skipped these kinds, and `projection_thread_activities` was dropped. **Past lines cannot be recovered; going forward only (operator, 2026-10-18).**

**Fix:**
- At turn admission, `commitThreadTurnSelection` (`cleanCore/threadTurnSelection.ts:24-32`, called from `ProviderThreadSwitchCoordinator.ts:230-244`) compares the new selection with the thread's current one.
- In the same transaction it writes one `notice` per change, immediately before the turn's user row is delivered:
  - `data.kind='connection-changed'`, summary `Connection changed to <account label>`
  - `data.kind='model-changed'`, summary `Model changed to <model label>`
  - Use the same labels the 0.14.3 decider used (`v0.14.3` `decider.ts:1633, 1667`).
- No line for the first turn of a thread, or when nothing changed.
- **Transcript events: one shared row class, stored in true order, anchored for display (operator, 2026-10-19).**
  - **Rows:**
    - A transcript event is a **turnless** `notice` (`turn_id` NULL, so it is always an outline row under P4 and never folded into "Worked for").
    - Shape: `data = {tone:'info', kind:<event kind>, summary, payload:{}, anchor?: {messageId}}`. The anchor names the message the event belongs above (implementer correction, 2026-10-19: the provider's turn id does not exist yet when the switch commits; the delivered message's id does).
    - Kinds today: `connection-changed`, `model-changed` (P13), `provider-stopped` (P12). Future turn-context changes (effort, traits, runtime mode) add a kind, nothing else.
  - **Written when the change really commits:** P13 lines in `commitThreadTurnSelection`'s transaction, with `anchor.messageId` = the delivery's `deliveryMessageId` (the message that triggered this delivery). A failed switch writes no line, so nothing needs correcting.
    - normal send: your message
    - queued delivery: that message
    - failed messages re-sent with a new one: the new one
    - Play: its hidden recovery message, so the line shows directly above "Working"
    - agent send: the agent's message
  - **Display rule (`MessagesTimeline.logic.ts`, next to the settled-turn rule):**
    - Rows render in `seq` order, except an event with `anchor`, which renders immediately before the row whose `source_id = anchor.messageId`. A hidden row's position still counts.
    - If that row is not loaded, the event renders at its own `seq`. In practice they are adjacent, so they share a page.
  - **No `seq` ever moves.** Renumbering live rows is rejected: `seq` is the identity for pages, cursors, merges and scroll anchors, and P4's one-off renumbering ran only as an offline migration.
  - **Result:** `── Model changed to Opus ──`, then `You: …`, then `Working`. Stored message-then-line, which is truthful; shown line-then-message, which is how it reads (operator preference).
- **Scenario walkthrough:**
  - switch account, then send: one connection line, shown above your message ✅
  - switch model: one model line ✅
  - switch both: two lines ✅
  - a pick without a send: no line (draft only, 2.4) ✅
  - old threads: no historical lines ✅

### P14. Composer usage is fetched per window (operator, 2026-10-18)

**Evidence:**
- `ComposerConnectionControl` fetches `listProviderUsage` when its picker opens (`enabled: open`, `refetchOnMount: "always"`, `ComposerConnectionControl.tsx:213-219`; `serverAllProviderUsageQueryOptions`, `serverReactQuery.ts:150-166`).
- Every window has its own cache, so one window shows "Loading usage…" while another shows numbers. Each also triggers its own provider usage fetch.

**Fix: usage is server state, pushed to every window** (same pattern as P5's working set):
- The server keeps the latest usage snapshot per connection (`providerUsage`).
- It refreshes on the events that change usage: a turn's `account.rate-limits.updated`/`turn.completed` facts (`providerConnectionFacts.ts`), account add/switch, and provider update.
- It streams `{connectionId, snapshot}` changes over one subscription.
- Windows render from that stream. Opening the picker reads the current snapshot and fetches nothing. "Loading usage…" appears only before the server's first snapshot for that connection exists.
- No TTL and no polling (rule 0.5, item E decision 8).
- Delete the per-window `listProviderUsage` query from the picker.
- **Scenario walkthrough:**
  - two windows open the picker: identical numbers, no loading in either once known ✅
  - a turn updates rate limits: both windows update ✅
  - a new account: "Loading usage…" until its first snapshot, in all windows equally ✅

### P15. Opening a ChatGPT thread kills the shared Codex process: an 18 MB plugin catalog reply is treated as a broken transport (operator, 2026-10-18; cause found 2026-10-21)

**Cause (implementer reproduction 2026-10-21, checked against the code by the planner):**
1. **Every thread you open asks Codex for the whole online plugin marketplace.**
   - `ChatView.tsx:2358-2367` runs `providerPluginsQueryOptions` as soon as the composer mounts. It is enabled whenever the provider supports plugins, not only when a menu opens.
   - Its key includes `threadId` (`providerDiscoveryReactQuery.ts:401-419`), so each newly opened thread, each window and each reload is a new request.
   - The server sends `plugin/list` with no `marketplaceKinds` (`codexAppServerManager.ts:2240-2257`), so Codex returns every marketplace: about 18 MB and 7,691 entries.
   - The same request goes to the thread's shared account process (`resolveProcessForDiscovery`).
2. **Any reply over 16 MB ends the process.**
   - `CodexJsonlFramer` caps one stdout line at `CODEX_APP_SERVER_MAX_FRAME_BYTES = 16 MiB` (`codexAppServerTransport.ts:3`).
   - Over the cap, only a few file-change notifications are compacted (`oversizedNotificationEligibility`). Anything else, including a **response to one request**, throws `CodexAppServerTransportError`.
   - `attachProcessListeners` → `handleTransportFailure` (`codexAppServerManager.ts:2860-2873`) then terminates the account process. Every thread on that Connection gets `session/exited` → "ChatGPT stopped before finishing".
3. This matches the evidence above: 21 of 32 cut-offs came 0.5–2.6 s after a thread view, all Codex, and they hit the opened thread or another one on the same Connection.

**Why the 16 MiB cap exists, and stays:**
- Codex speaks newline-delimited JSON on stdout, and the server buffers and parses each line on its single JS thread.
- Without a cap, one runaway line (a huge diff, leaked binary output) could exhaust memory or block every window's RPC while it parses.
- The cap is right. **Killing every thread because one reply was too big is not.**

**Fix: two parts, both required.**
1. **Superseded by P25 (provider catalog).**
   - Until P25 lands, the minimal hotfix is to send the composer's request as Codex `plugin/installed` (`{cwds:[cwd]}`), the request Codex provides for mention surfaces, instead of `plugin/list`.
   - Keep the client query unchanged.
   - Ship it only if P25 is not ready first; it is deleted by P25.
2. **An oversized reply fails one request, not the process.**
   - When the framer's envelope scanner has a `requestId` (the scanner already records it, `codexAppServerTransport.ts:54, 372-381`) and the frame is a response, the framer discards the rest of that line (as it already does for eligible notifications, up to `CODEX_APP_SERVER_MAX_DISCARDED_FRAME_BYTES`).
   - It yields an `oversized-response {requestId, observedBytes}` frame.
   - The manager rejects only that pending request with `CodexResponseTooLargeError("Codex's reply to <method> was larger than 16 MiB.")`. The caller gets a normal RPC error; the process and every thread keep running.
   - The transport still fails, as today, for invalid UTF-8, an unreadable envelope, an oversized frame with no request id that is not an eligible notification, or discarded bytes over the 512 MiB ceiling.
   - Log one warning per oversized response with method, `requestId` and `observedBytes`.

**Not doing:** raising the cap, retries, restarts, or caching the full marketplace.

**Tests:**
- Framer: an oversized response with an id yields `oversized-response`, and the next line parses normally; an oversized frame without an id still fails the transport.
- Manager: an oversized `plugin/list` response rejects that call, the process stays alive, and a running turn on another thread keeps streaming.
- Web: opening five threads in one folder sends zero `provider.listPlugins` requests until the mention menu opens, then exactly one.

**Done when:**
1. In Penkra Dev, with a long ChatGPT turn running in thread A, clicking through 10 other ChatGPT threads produces no cut-off and no new `codex app-server` process (`ps`).
2. A day of Production use after the update shows no `provider-stopped` within 3 s of a `[thread-home] view` except at backend restarts (re-run the join from 2026-10-20). The `provider.process.lifecycle` lines (P15 step 1, `8b63ab99b`) show no exit with `reason: "frame-too-large"`.
3. Any remaining Codex exits are reported with their lifecycle line before any further fix.

### P16. The server rejects the app's own concurrent requests ("request capacity exceeded"); replace the uncommitted sidebar hotfix (operator, 2026-10-18)

**Symptoms:**
- "This conversation didn't load. WebSocket expensive-read request capacity exceeded." (operator screenshot, a DeepSeek thread; Try again works).
- Unarchived (restored) threads do not appear in their sidebar folder, and opening them misbehaved. The operator hot-fixed this; the fix is uncommitted.

**Evidence (code + logs, 2026-10-18/19):**
- **Fixed limits per window.** `wsRequestAdmission.ts` admits non-stream RPCs per WebSocket client by class: `control` 16, `standard` 12, `expensive-read` **2**.
  - `expensive-read` covers `cleanCoreGetBootstrap`, `cleanCoreListThreadItemsPage`, `projectsSearchEntries`/`SearchLocalEntries`/`ReadFile`, `filesystemBrowse`, `serverListProviderUsage`, `serverTranscribeVoice`, `providerCompactThread`, `providerListCommands`/`Skills`/`SkillsCatalog`/`Plugins`/`ReadPlugin`/`Models`/`Agents`.
- **At the limit it rejects; it does not wait** (`Effect.fail(WsRpcError{code:"RPC_EXPENSIVE_READ_CAPACITY_EXCEEDED" | "RPC_REQUEST_CAPACITY_EXCEEDED", retryable:true, retryAfterMs:250})`).
  - It applies to every non-stream RPC through `WsRequestAdmissionMiddleware` (`wsRpc.ts:106-130`, `admission.guard`).
  - The web transport honours `retryAfterMs` only for streams (`wsTransport.ts:247-305`), so a rejected request simply fails.
- **`desktop.log` has 51 rejections, all `expensive-read`** (2026-10-18 13:00Z through 2026-10-19 05:00Z). `server.log` logs none.
  - Opening a conversation, a new window, the usage picker, file lists and model lists issue several expensive reads at once, so whichever comes third fails.
  - **This is the actual cause of P8's "didn't load"** (P8's decoupling made the message visible).
- **The sidebar issues one `listThreads` (standard) per folder × space in parallel** (`Sidebar.tsx`, `loadThreadPage`). With 20+ folders, everything beyond 12 is rejected, and those folders' threads, including newly created or restored ones, never load.
- **The operator's uncommitted hotfix** (working tree, 2026-10-18):
  1. `Sidebar.tsx:329-347`: loads folder pages **sequentially** with cancellation. This avoids the 12-request rejection but costs one round trip per folder × space, and leaves every other screen exposed.
  2. `OrchestrationLatestTurn.requestedAt` and `CleanCoreLatestTurn.startedAt` widened to `NullOr` (`packages/contracts/src/orchestration.ts:422`, `threadSummary.ts:18`), plus a null guard in `apps/web/src/lib/desktopThreadState.ts:11-15`. This lets old turns with null times (P4 migration 209) decode, so restored old threads list and open. It is the design smell P10 removes by backfilling real times.
  3. Tests: `threadList.test.ts` ("serializes a folder containing historical turn anchors without timing evidence"), `Sidebar.mounted.test.tsx` ("loads late folders after restart without dropping new or restored threads at request capacity").

**Fix: remove the request limit; the hotfix is replaced by root-cause fixes.**
1. **Delete request admission entirely (operator, 2026-10-18; rule 0.8).**
   - **Why it goes:** introduced in `af0572204` (2026-07-17, broad "harden" PR #357) with no incident or measurement behind it.
   - **It limits per WebSocket connection, i.e. per window.** Total backend load scales with windows (3 windows mean 6 concurrent expensive reads), so it protects nothing and only fails the busy window's requests.
   - **The backend runs SQLite synchronously on one thread** (P0), so a concurrency cap does not reduce work; it only rejects or reorders it.
   - **Every caller is Penkra's own authenticated UI.**
   - **P0's freeze came from expensive writes in one stream, not from request concurrency.**
   - **Delete:**
     - `apps/server/src/wsRequestAdmission.ts`, `WsRequestAdmissionMiddleware` and its layer (`wsRpc.ts:88, 106-130, 839`), and the `AdmittedWsFeatureRpcGroup` middleware use (the RPC group is served without it)
     - `WS_REQUEST_CLASS_LIMITS`, `classifyWsRequest`
     - the `RPC_REQUEST_CAPACITY_EXCEEDED`/`RPC_EXPENSIVE_READ_CAPACITY_EXCEEDED` codes and `retryAfterMs` on request errors
     - their tests
   - **Stream admission (`wsStreamAdmission.ts`) is a different rule and stays:** one live subscription per stream key, no duplicates.
   - **If a specific expensive resource is later measured to need it, limit it at the resource, not at the transport.** Examples: share one in-flight provider discovery per provider and connection when two windows ask at once (`providerListModels`/`Commands`/`Skills`), or one file search per root and query. Report any such need; do not add one speculatively.
2. **Sidebar:** revert hotfix part 1. Folder pages load in parallel again. Keep only the `cancelled` flag that suppresses error toasts after unmount.
3. **Old turn times:** revert hotfix part 2 (the contract widening and the `desktopThreadState.ts` guard) **together with** P10's backfill, in the same release so no build decodes null times.
4. **Tests:**
   - Keep the hotfix's 20-folder sidebar test; it must pass with parallel loading.
   - Replace the null-timing `threadList` test with a P10 migration test: every `turn` row has `startedAt` after migration.
   - Add a test that five concurrent expensive reads from one client all succeed.
- **Scenario walkthrough:**
  - new window (bootstrap + conversation page + usage + file tree at once): all complete ✅
  - sidebar with 20+ folders: every folder loads, no "capacity exceeded" ✅
  - unarchive a thread: the row arrives via the sidebar change and decodes (P10), and it appears in its folder ✅
  - open the restored old thread: page and shell load, old turn duration shown ✅
  - several windows opening at once: every request runs; nothing is rejected ✅
  - "didn't load" (P8): only for a real read failure ✅
- **Done when:**
  - `git grep -nE "wsRequestAdmission|WS_REQUEST_CLASS_LIMITS|RPC_(REQUEST|EXPENSIVE_READ)_CAPACITY_EXCEEDED" -- apps packages ':!**/*.test.*'` is empty; stream admission is unchanged.
  - `desktop.log` shows no "request capacity exceeded" over a day of operator use.
  - The hotfix's sequential sidebar loop and the contract widening are gone.

### P17. Steered messages show where they joined the work, labelled as steers (operator, 2026-10-19)

**Symptoms (operator screenshots, Strategy, 2026-10-19):**
- Several messages delivered while a turn ran ("Sent by Service", "Sent by App", "Sent by App") all **stack together**, followed by one "Worked for" block and the answer(s).
- A user question followed by an agent's steered message shows both inputs stacked, then both answers stacked, instead of question, answer, steer, answer.
- A steered agent message reads "Sent by <thread>", the same as a normal agent message.

**Evidence and cause:**
1. **The stacking is a display rule (every provider).**
   - P4 collapses a settled turn into one "Worked for" block rendered at its final answer.
   - User rows (initial and steered) render at their own `seq`, which is earlier than the final answer, so every steer lands above the block, ahead of work that happened before it.
   - The live turn interleaves correctly today (one row per step, by `seq`). Only the settled view loses the order.
2. **Where a steer joins differs by provider:**
   - **Codex:** `turn/steer` requires `expectedTurnId` (the request fails unless that turn is active) and returns that `turnId` (Codex 0.163.0 `TurnSteerParams`/`TurnSteerResponse`). It joins the running turn immediately. It also accepts `clientUserMessageId`, which Penkra sets to the message's `source_id`.
   - **Claude:** `steerTurn` (`ClaudeAdapter.ts:5073-5102`) offers the message into the SDK's streaming `promptQueue`. The SDK consumes queued input only between model calls.
     - Strategy, 2026-10-19: A's tools ran at 07:37:23 and 07:37:36, then compaction at 07:37:40. The steer arrived at 07:38:22, during A's last model call (an answer with no tool use). The SDK finished A and answered the steer as turn B (`49f70d1d`, 07:39:17).
     - Penkra had recorded the steer under A, so B shows as a bare second answer with its own timestamp.
   - **OpenCode:** no native steer. Penkra interrupts and delivers (2.4), so the steer starts a new turn.
3. **Labels:** the row already stores `steered: true` (P0.1 `UserItemData`). The chip (`userTurnMarker.ts`) shows the agent origin or the steer, not both.

**Design (simplified 2026-10-19: arrival order, plus one Claude correction):**
1. **Display: a settled turn renders as segments split at its steered user rows, by `seq` (arrival order).** No new fields: a steer shows where it arrived, and work continued after it.

   ```
   You: question
   ▸ Worked for 1m 10s        ← steps before the first steer
   Steered by Service: …      ← at its seq
   ▸ Worked for 44s           ← steps after it
   Final answer
   ```

   - Each segment is its own fold, with its own duration (first to last step time) and its own `hasSteps`. A segment without steps shows no fold. The final answer follows the last segment.
   - The live turn already interleaves by row and is unchanged.
   - **Paging (extends P4):**
     - The outline page carries, per turn, per-segment `{fromSeq, toSeq, hasSteps, startedAt, endedAt}`, computed with `idx_thread_items_turn_seq` range reads between the turn's steered rows, which are already outline rows.
     - Expanding a segment reads `listTurnItems` with that segment's `seq` range.
     - Anchoring (P4.4) applies per segment.
   - Arrival order is exact for Codex (`turn/steer` joins the active turn immediately: `expectedTurnId`, response `turnId`; Codex 0.163.0) and for OpenCode (interrupt, then a new turn). For Claude, a same-turn steer is read at its next model call, seconds later; arrival order is acceptable.
2. **Claude correction: a steer answered as a new turn moves to that turn.**
   - Claude's `steerTurn` (`ClaudeAdapter.ts:5073-5102`) offers into the SDK `promptQueue`. When the steer arrives during the final model call, the SDK answers it as the next turn (Strategy, 2026-10-19: steer at 07:38:22, A's answer at 07:39:11, turn B's answer at 07:39:17).
   - When Claude's user-message echo for a steered row arrives in a **different** turn than the row's `turn_id`, set the row's `turn_id` to that turn.
   - Add the P13 anchor `data.anchor = {turnRowSourceId:'turn:<new turn>'}` (P13's anchor becomes `{messageId} | {turnRowSourceId}`; both name a row by `source_id`). The row then renders above that turn's first segment and answer.
   - Same-turn echoes change nothing.
   - **Research (light, before building):** confirm Claude's echo carries an id Penkra can set when offering to `promptQueue` (the Agent SDK user-message `uuid`/replay). If it does not, stop and report; do not match on text.
3. **Labels:**
   - A steered agent message reads **"Steered by <thread>"**; a non-steered one keeps "Sent by <thread>".
   - The user's own steer keeps its existing chip.
   - `userTurnMarker.ts` combines origin and `steered` instead of picking one.

**Scenario walkthrough:**
- Codex steer mid-turn: segments split at its arrival, rendered "Steered by …" ✅
- Claude steer during a tool call: same turn; segment split at its arrival ✅
- Claude steer during the final answer: becomes turn B; shows after A's answer, above B's answer; no bare second answer ✅
- OpenCode steer: interrupt, then a new turn; shows above that turn ✅
- three agent steers in one turn: three boundaries, four segments, each steer at its point ✅
- a user question, then an agent steer: question, segment, answer to the question, steer, segment, its answer ✅
- normal (queued, non-steered) agent message: "Sent by …", its own turn ✅

**Done when:** in the operator's Strategy pattern, each steer appears between the work before and after it with "Steered by …", and no turn renders a bare second final answer.

### P18. The display still sleeps: the keep-awake stream dies after 5 minutes of quiet and never reconnects (operator, 2026-10-19)

**Evidence:**
- **Live, 2026-10-19 ~07:45Z:** Strategy, App and Service are `running` with no open question, yet `pmset -g assertions` shows `PreventUserIdleDisplaySleep 0`.
- **`desktop.log`:**
  - `02:44:34 [desktop-power] Activity changed. { working: ['c6d1f4e5…'] }`
  - `02:49:35 [desktop-power] Running-work stream failed: terminated`, then `working: [] … blocksDisplaySleep: false`
  - No reconnect since.

**Cause:**
- `DesktopRunningWorkClient` (`apps/desktop/src/desktopRunningWorkClient.ts:19-64`) reads the P5 stream with the global `fetch` (undici). Its default body timeout aborts a response after 300 s without a chunk. The stream only writes when the working set changes, so any 5-minute quiet stretch kills it (02:44:34 → 02:49:35).
- On end or failure, `start()`'s `finally` clears the working set (`onWorking([])`).
- **P5 reconnects only on backend readiness**, so with the backend still alive nothing reopens it.

**Fix (no timers, no heartbeat numbers):**
1. **No idle cut-off.** Open the stream with an HTTP client that has no body or idle timeout: an undici `Agent({ bodyTimeout: 0, headersTimeout: 0 })` passed as `dispatcher`, or Node `http.request`, whose default has no idle timeout on responses. The server writes only on change, as now.
2. **Reopen on end, event-driven.**
   - When the stream ends or fails while the backend process is alive (the desktop already supervises it), `start()` runs again once, immediately, from that end event.
   - If that reopen fails, the client waits for the next backend-ready event (the existing path) and does not loop.
   - The server sends the full working set on every connect, so nothing is missed.
3. **No flicker while reopening.** Keep the last working set until the reopen's first line arrives. Clear it only if the reopen fails.

**Scenario walkthrough:**
- agents working, no changes for an hour: the stream stays open and the display stays awake ✅
- the backend closes the stream (restart): the reopen fails, the client waits for readiness, then reconnects ✅
- the last thread stops: set empty, blocker released ✅
- the stream drops briefly: reopen, no sleep flicker ✅

**Done when:** with threads working and no user input for longer than an hour, `pmset -g assertions` keeps Penkra's `PreventUserIdleDisplaySleep`, and `desktop.log` shows no "Running-work stream failed" without a matching reopen.

### P19. Startup sometimes shows "Add a folder to this Space before starting a thread." (operator, 2026-10-19)

**Cause (race, code):**
- **The start screen decides too early.** `RestoreOrCreateChatRoute` (`apps/web/src/components/RestoreOrCreateChatRoute.tsx:36-83`) waits only for `threadsHydrated`, then restores the last thread or calls `createFreshChat` (`_chat.index.tsx:42` → `useHandleNewChat`).
- **`threadsHydrated` covers threads only.** It is set when `cleanCore.getBootstrap` returns `{ runningThreads }` (`__root.tsx:500-507`; server `wsRpc.ts:347`).
- **Spaces and folders load separately and in parallel** via `getNavigation` (`refreshNavigation`, `__root.tsx:424-443`).
- When the bootstrap wins and there is nothing to restore, `useHandleNewChat` (`useHandleNewChat.ts:28-41`) finds no folder for the active Space in `state.folders` and returns that error. Retry works once navigation has landed.

**Fix: one startup read for everything the first decision needs.**
- **Server:** `cleanCore.getBootstrap` returns `{ navigation: {spaces, folders}, runningThreads }`, both read in one transaction. The contracts (`CleanCoreGetBootstrapResult`, `cleanCore.ts:596`; `orchestration.ts:559`) gain `navigation`, using the same shape as `getNavigation`.
- **Web:**
  - `loadBootstrap` applies navigation (`syncServerNavigation`) and running threads in one store update, then sets one flag, renamed `startupHydrated`.
  - `RestoreOrCreateChatRoute` waits on that flag.
  - `refreshNavigation` remains for later `navigation` sidebar changes only, not for startup.
- **No second flag and no ordering between requests.** A Space that truly has no folder still shows the message (correct).
- **Scenario walkthrough:**
  - cold start with nothing to restore: a fresh chat in the Space's default folder ✅
  - cold start restoring the last thread: unchanged ✅
  - a Space without folders: the message, correctly ✅
  - a navigation change after startup: `refreshNavigation` as today ✅
  - backend reconnect: the bootstrap re-read applies both together ✅
- **Done when:** 20 cold launches never show the message for a Space that has folders.

### P20. Cmd+W no longer closes right-panel tabs: clicking an App no longer takes keyboard focus (operator, 2026-10-20; regression)

**How it works (code):**
- `panelFocusState` decides whether Cmd+W closes the panel tab.
  - A mousedown inside an App's native view sets it focused (`app-mouse`, `main.ts:7757-7761`).
  - Every trusted mousedown/keydown in the shell page reports whether it was inside `[data-right-dock-root]` (`shell-input`, `preload.ts:33-52`).
- Cmd+W routes `close-panel-tab` only when focused: from the App view via its `before-input-event` (`main.ts:7762-7784`), or from the shell when the key target is inside the dock (`preload.ts:41-50`, `main.ts:5049-5066`, `if (command === "close" && !insidePanel) return;`).

**Evidence (`desktop.log`/`desktop.log.1`):**
- `command=close panelFocused=true` was routed three times, on 2026-10-19 between 11:00 and 12:59Z. None since.
- Since then, every App click logs `focused=true source=app-mouse`, followed 0.15–0.4 s later by `focused=false source=shell-input` (for example 19:41:43.922 → 19:41:44.071, 19:50:37.964 → 19:50:38.253, 2026-10-20).
- The key presses after an App click land in the **shell** page, outside the dock, so the App never receives keyboard focus and Cmd+W is ignored.
- **Regression window:** good build = the bundle replaced by update `20261019-073843` (installed 2026-10-19 02:38 local by `20261019-023855`); bad build = the one installed by `20261019-073843` (07:38 local). Each update directory keeps the previous `Penkra.app`.

**Work (investigation, then fix):**
1. **Bisect between the two retained bundles.** Click inside an App tab, press Cmd+W, and log `webContents.isFocused()` for the App view and the shell after the click.
   - Candidates: anything that calls `focus()` on the shell `webContents` or a shell DOM element after a click (composer autofocus, window focus handlers), and P3's attached-views change (`3a8cde01c`) if its focus handoff differs from the old detach and re-present.
   - Report the exact cause.
2. **Fix rule:** a mousedown in an App view gives that view keyboard focus (`webContents.focus()` on the App view in the same `before-mouse-event`, where `app-mouse` is recorded). Nothing in the shell takes focus back without a shell interaction.
   - **After Cmd+W closes a panel tab** that held keyboard focus, the newly active tab's App view receives focus and panel focus stays true, so repeated Cmd+W closes tabs one after another (operator, 2026-10-20: earlier, only the first close worked).
   - The focus detection stays: it now serves only Cmd+W, since the busy-panel agent denial was removed (`2f88242db`).
3. **Delete the leftover "don't switch while the user works in the panel" rule (operator, 2026-10-21: agents opening a tab just activate it).**
   - `2f88242db` removed the refusal but kept a quieter form of it: an agent-opened tab is added without being shown when the operator is focused in that window's panel.
   - Its parts: `preserveUserSelection` (`appTabOpenedRouting.ts:57-66`, `main.ts:525-533`, `routeAppTab(descriptor, true)` at `main.ts:731, 740`), `backgroundWindowId` (`appTabOpenedRouting.ts:58, 77`; `main.ts:747`), and the `else` branch at `main.ts:764-766`.
   - **Delete:**
     - `preserveUserSelection` and `backgroundWindowId`.
     - `PanelFocusState.shouldPreserveAgentOpen` and `agentSwitchedPanel` (`panelFocus.ts:13-19`; the latter is already called only by tests).
     - Their tests, named in the commit.
   - **After:** an agent's `selection: "activate"` open shows the tab in the window chosen by the home-window rule among windows showing the folder, whatever the operator is doing.
   - `PanelFocusState` keeps only `get`, `recordInteraction` and `delete`: the Cmd+W input.
   - **Unchanged:**
     - Listing existing tabs on window load (`main.ts:6731`, `selection: "preserve"`), which restores rather than opens.
     - An explicit `tabId` navigation that keeps the current selection (`appTabViewHost.ts:1852`).
   - **Done when:** `git grep -nE "preserveUserSelection|backgroundWindowId|shouldPreserveAgentOpen|agentSwitchedPanel" -- apps/desktop/src` is empty, and an agent opening a tab while the operator is clicked into the panel switches the panel to it.
4. **Done when:**
   - Click an App, press Cmd+W: the tab closes, and `desktop.log` shows `command=close panelFocused=true`.
   - Click the composer, press Cmd+W: no panel close.

### P21. After closing a panel tab, the next tab's close button does not appear until the pointer leaves and re-enters (operator, 2026-10-20)

**Cause:**
- `PanelTabShared` (`apps/web/src/components/right-panel/panel-tab-shared/PanelTabShared.tsx:17-32`) keeps `hovered` in React state from `onPointerEnter`/`onPointerLeave`.
- When the closed tab disappears and the next tab moves under a stationary pointer, no `pointerenter` fires, so `showClose` stays false.

**Fix:**
- Derive hover from CSS `:hover`. Chromium re-evaluates hover when layout under the pointer changes.
- The close button's visibility uses Tailwind `group`/`group-hover:` (plus the existing `closePressed`/`closeFocused` for keyboard and press).
- Delete the `hovered` state and the pointer enter/leave handlers.

**Scenario walkthrough:**
- close a tab with the pointer still: the next tab under it shows its X ✅
- move away: the X hides ✅
- keyboard focus on the close button: X shown (`closeFocused`) ✅

**Done when:** closing tabs repeatedly without moving the pointer shows the X on each tab that slides under it.

### P22. App tabs reopen blank after a restart, and agents can't see what an unloaded tab held (operator, 2026-10-20)

**Symptoms:**
- After quitting and reopening Penkra, a Browser tab opens blank (its link is gone) and an Explorer tab opens with no folder.
- Agents cannot tell which tab held a given link.

**The contract already exists (App SDK, `packages/sdk/src/runtime.ts:620-650`):**
- `tab.setRoute({route, state})`: "Record the App's current route so the host can restore it after reloads and updates." `state` is arbitrary JSON the App owns.
- `tab.onNavigate(({route, state}) => …)`: the App receives it back on restore (`appTabRestore.logic.ts:19-32` sends `route` + `state`).
- `tab.setPresentation(…)`: the tab's title and icon.
- **No new API is needed.** The host must keep what the App records.

**Evidence (code + Production DB, 2026-10-20):**
- **The desktop saves only the route and drops `state`.** `onTabRouteChanged` (`apps/desktop/src/main.ts:8026-8035`) writes `{action:"navigate", paneId, appRoute}`.
  - The shared record (`projection_folders.app_tabs` panes) holds `id, kind, appId, appSpaceId, appSlug, appName, appRoute` only.
  - The web reads `appState` from that record when restoring (`createAppTabRestoreRequest`), but it is never there after a restart.
- **Production records:**
  - `com.penkra.explorer`: 231 at `/open` (Explorer calls `setRoute("/open", location)`, `penkra-apps/explorer/app.js:482, 500, 1186`), so the location is lost.
  - `com.penkra.browser`: 132 at `/`. **Browser never calls `setRoute`.** It handles `onNavigate` `state.url` on restore (`penkra-apps/browser/app.js:148-151`), but nothing records the URL.
- **Agents read live state only.** `tabs list` (`appCommandPipeServer.ts:470-473`) returns `title: presentationTitle ?? name`, and a `url` only for a live page.

**Fix:**
1. **Record fields** (contracts, the folder App tabs pane):
   - `appState?: JsonValue`: the last `state` the App passed to `setRoute`.
   - `title?: string`: the last presentation title.
   - `lastVisibleAt?: IsoDateTime` (P23).
2. **Writes** (`updateDesktopFolderAppTabs`, one write and broadcast per change, rule 2.12):
   - `onTabRouteChanged` sends `{action:"navigate", paneId, appRoute, appState}`, with `appState` present or explicitly cleared.
   - A presentation-title change sends `{action:"present", paneId, title}`, only when the title differs from the record.
   - **Size:** `setRoute` rejects with `"Tab state is larger than 10 KB."` when `JSON.stringify(state)` exceeds `INLINE_TOOL_RESULT_BYTES` (10,000 bytes, `packages/shared/src/toolResults.ts:8`), and nothing is written. The App gets the error; nothing is truncated.
3. **Restore:** unchanged code path. `createAppTabRestoreRequest` already passes `pane.appState` as `state`; it now has a value.
4. **Agents:** `tabs list` (the only read; no new command) returns, for a tab with no live page, `title` from the record and `url` from `appState.url` when it is a string. For a live tab they use live values, as today.
   - `url` is a convention, documented in `docs/app-development.md` under `setRoute`: an App that shows a web page puts its URL in `state.url`.
5. **Apps (`penkra-apps`):**
   - **Browser:** in `runtime.browser.onState`, when the active page's committed URL differs from the last recorded one, call `runtime.tab.setRoute({route:"/", state:{url}})`. Its existing `onNavigate` already reopens `state.url`.
   - **Explorer:** no change; it already records its location.
6. **Migration:** none. Existing tabs have no state until they are next used.
7. **Rollout: two independent changes, either order.**
   - **Host** (`penkra`, this repo): steps 1–4.
   - **Apps** (`penkra-apps`): step 5, released as a Browser App update.
   - New host with old Browser: Explorer restores; Browser stays blank until its update.
   - New Browser with old host: `setRoute` already exists, so nothing breaks.
8. **Why this is the whole strategy:**
   - One rule for every App: what an App passes to `setRoute` is what it gets back on restore.
   - The host stores it, never interprets it (except reading `state.url` for agent summaries), and never special-cases Browser.
   - No new API, no host-side scraping of page URLs, no second persistence path.

**Scenario walkthrough:**

| Scenario | Result |
|---|---|
| Open a link in Browser, quit, reopen | The tab opens that URL ✅ |
| Explorer in a folder, restart | Same folder ✅ |
| An agent asks which tab has a URL | `tabs list` answers for live and unloaded tabs ✅ |
| A tab shown in two windows | One record; both see the same state ✅ |
| An App sends 50 KB of state | `setRoute` fails with the size error; the previous state stays ✅ |
| Browser navigates via redirects | One write per committed URL change, not per redirect hop ✅ |

**Done when:** in Penkra Dev, a Browser tab on a page and an Explorer tab in a folder both reopen in place after quit and relaunch, and `penkra tabs list` shows both URLs/titles before either tab is clicked.

### P23. Auto-close App tabs not visible for 24 hours (operator, 2026-10-20)

**Evidence:** tabs only accumulate. WorkApp holds 321 and Atferd 39 (2026-10-20).

**Rule (operator):**
- A tab that has not been **visible in any window for 24 hours** is closed.
- **Visible = the tab is the shown tab in some window's right panel:** `appTabs.isVisible(tab)` (`appTabViewHost.ts`, `visibleRequested && freezeDepth === 0`).
  - It does not matter whether that window is minimized, covered or in another Space. That is the same notion of "visible" agents use.
- **Agent use is covered by visibility, with no separate rule.**
  - Every agent tab action goes through `activateAppTabForAgent` (`main.ts:553-595`). It makes the tab the shown tab in a window showing its folder, and refuses with `TAB_NOT_ACTIVE` unless `isVisible(tab)` holds.
  - So an agent can only use a tab while it is visible, and that use keeps it stamped.
  - An agent-opened tab is shown when it opens (P20 step 3), so it starts visible.
- `APP_TAB_IDLE_CLOSE_MS = 24 h` is an operator-chosen product constant (rule 0.5, add it to the allowed list).

**Same shape as thread retention (`apps/server/src/threadRetention.ts`), but run by the desktop:**
- The desktop owns tab visibility and the close path (App runtimes stop there). The server cannot know whether a tab is on screen.
- `APP_TAB_IDLE_SWEEP_INITIAL_DELAY_MS = 5 min` (like `THREAD_RETENTION_INITIAL_SWEEP_DELAY_MS`).
- `APP_TAB_IDLE_SWEEP_INTERVAL_MS = 1 h`, so a tab closes at most 1 h after its 24 h.

**Sweep, in order (desktop main, one function `runAppTabIdleSweep(now)`):**
1. **Stamp:** every tab visible right now gets `lastVisibleAt = now`.
2. **Close:** every tab whose `lastVisibleAt` is more than 24 h before `now` is closed. A tab with no `lastVisibleAt` (all tabs today) gets `lastVisibleAt = now` instead, so nothing closes on day one.
   - Batches of 25 with a 50 ms pause, as in retention.
3. **Close path:** the same as the user's close (`onCloseTab`, `main.ts:8036-8046`), so the runtime stops and every window updates.
4. **Log:** one `app-tab-idle-sweep` line with `{stamped, closed, at}`.

**Other stamps:**
- When a tab stops being visible (another tab shown in its panel, pane unmount, window close, quit), write `lastVisibleAt = now`. Minimizing does not change visibility.
- A newly opened tab gets `lastVisibleAt = now`.
- A crash loses at most 1 h of visibility (the last sweep's stamp).

**Scenario walkthrough:**

| Scenario | Result |
|---|---|
| A tab not looked at for 2 days | Closed within the next hour ✅ |
| The tab you are looking at overnight | Stamped every hour, never closed ✅ |
| A visible tab, Penkra quit for 3 days | The quit wrote `lastVisibleAt`, so the first sweep after launch (5 min) closes it unless it is restored visible ✅ |
| An agent uses a tab daily | Each command presents it, so it stays ✅ |
| An agent asks for a tab closed by the sweep | "tab not found", the same as a user-closed tab; it opens a new one ✅ |
| First launch after release | Nothing closes; the 24 h count starts ✅ |
| A tab visible in window 2, hidden in window 1 | Visible, so it is stamped ✅ |
| An agent works in a tab while its window is minimized | Shown tab of that window = visible, so it is stamped ✅ |

**Done when:** in Penkra Dev with the constant temporarily set to 2 min, a hidden tab closes on the next sweep, the visible one survives, and the log line reports both.

### P24. Saved prompts: save the composer for later, per thread (operator, 2026-10-20; new feature)

**Operator decisions:**
- Cmd+S saves the composer's content to the thread's Saved list.
- A badge shows the count; clicking it lists saved prompts; clicking one restores it.
- **Per thread.**
- **Restoring moves it out of Saved**, exactly like editing a queued message, including the rule when the composer already has text.
- **Attachments are included.**
- **Stored on the server, like the queue.**
- UI and UX are designed in code by the planner thread; the implementer wires only (operator, 2026-10-20).

**How the queue works today (the model to copy):**
- `threads.queue`: a JSON array of `CleanCoreQueuedMessage` (`packages/contracts/src/cleanCore.ts:149-158`).
- `threads.draft` plus `draft_updated_at`: the server-side composer draft.
- **Edit** (`ThreadSender.ts:277-345` `removeQueued`, client `ChatView.tsx:4793-4846`):
  1. The client refuses if the draft is non-empty (toast `QUEUED_MESSAGE_EDIT_NONEMPTY_DRAFT_ERROR`).
  2. It stages attachment bytes into composer assets under the same ids.
  3. The server, in one transaction, re-checks the draft is empty (`QueuedEditDraftNotEmptyError`), removes the entry and writes it into `threads.draft`.

**Data:**
- **Migration (next number):** `ALTER TABLE threads ADD COLUMN saved TEXT NOT NULL DEFAULT '[]'`.
- **Contract:**
  ```ts
  export const CleanCoreSavedPrompt = Schema.Struct({
    messageId: MessageId,
    text: Schema.String,
    attachments: Schema.Array(ChatAttachment),
    skills: UserItemData.fields.skills,
    mentions: UserItemData.fields.mentions,
    savedAt: IsoDateTime,
  });
  ```
- **Read:** `saved` is delivered beside `queue` in the same thread read, covered by the same change signal. No new subscription.
- Saved prompts live and die with their thread. Archive keeps them; delete removes them with the thread's attachments.
- Agents have no access. They are the operator's drafts.

**RPCs** (contracts `ws.ts`/`ipc.ts`, `wsRpc.ts`, `wsNativeApi.ts`, all through `withLane(threadId)` like the queue):
1. **`cleanCore.savePrompt({threadId, message, draftUpdatedAt})`**
   - The client builds `message` with the **same code the send path uses** for a queued message: text, attachments admitted through the same attachment path, skills, mentions.
   - The server, in one transaction:
     - checks `draftUpdatedAt` against `threads.draft_updated_at` with the send path's rule (a stale composer fails with "The draft changed. Try again.");
     - appends `{…message, savedAt: now}` to `saved`;
     - clears the draft (prompt, attachments, files, assistantSelections empty; `draft_updated_at` advanced by `nextCommittedDraftTimestamp`).
   - Then it publishes.
   - An empty message (no text, no attachments) fails with "Nothing to save." The client never sends one.
2. **`cleanCore.restoreSavedPrompt({threadId, messageId, updatedAt})`**
   - Identical to `editQueued`, reading `saved` instead of `queue`.
   - **Implementation:** generalize `removeQueued`'s draft-fill into one function, `moveIntoDraft(source: "queue" | "saved", …)`, used by both. No second copy.
   - A non-empty draft fails with `SavedRestoreDraftNotEmptyError` and the message `SAVED_PROMPT_RESTORE_NONEMPTY_DRAFT_ERROR = "Clear or send your message before restoring a saved one."`, defined next to `QUEUED_MESSAGE_EDIT_NONEMPTY_DRAFT_ERROR`.
3. **`cleanCore.deleteSavedPrompt({threadId, messageId})`**
   - Removes the entry. Attachment bytes are handled as `cancelQueued` handles a cancelled queued message.

**UI: already built in `55019316e` (planner-owned, 2026-10-20). The implementer wires it and does not change any UI, styling, copy or interaction.** UI feedback goes to the planner thread.
- **`apps/web/src/components/chat/ComposerSavedPrompts.tsx`:** the bookmark button after "+", its count badge (1–9, then 9+, a 160 ms pop when the count grows), tooltip `Saved ⌘S`, and the popover list (newest first, 📎 count, age that turns into ✕ on hover or focus, ↑/↓/Enter/Delete, empty-state line).
- **Props, the only interface:**
  - `prompts: ComposerSavedPrompt[]`, newest first. It is structurally `{messageId, text, attachments: {name}[], savedAt}`; pass `CleanCoreSavedPrompt` entries directly.
  - `shortcutLabel: string | null`
  - `onRestore(messageId): boolean`: return `false` when refused synchronously; the list then stays open.
  - `onDelete(messageId)`
- **`lib/icons.tsx`:** `BookmarkIcon`.
- **`ChatView.tsx`:** the button renders in `renderComposerLeadingControls`, fed by `useComposerSavedPromptsDesignPreview()` (sample data, local only).

**Wiring (implementer):**
1. **Data:** replace `useComposerSavedPromptsDesignPreview()` in `ChatView.tsx` with the thread's `saved` list (newest first), and delete `composerSavedPromptsDesignPreview.ts`.
2. **`onRestore`:**
   - If the composer draft is non-empty (the same check as `editQueuedMessage`, `ChatView.tsx:4795-4806`): toast `SAVED_PROMPT_RESTORE_NONEMPTY_DRAFT_ERROR` and return `false`.
   - Otherwise return `true` and run `editQueuedMessage`'s sequence: stage attachment bytes into composer assets under the same ids, call `restoreSavedPrompt`, then `scheduleComposerFocus()`.
   - Share that sequence as one function with `editQueuedMessage`; do not copy it.
   - On `SavedRestoreDraftNotEmptyError`: the same toast. Any other error: toast "Couldn't restore saved prompt" with the message.
3. **`onDelete`:** call `deleteSavedPrompt`. On error, toast "Couldn't delete saved prompt".
4. **`shortcutLabel`:** the display label of `composer.saveForLater` from the fixed table, formatted as the shortcuts sheet does (`formatShortcutLabel`).
5. **Cmd+S:**
   - Add `composer.saveForLater` → `mod+s` to the fixed shortcut table (`packages/shared/src/keybindings.ts`, P7). `keybindings.json` stays retired. The shortcuts sheet lists it from that table like every other entry.
   - **Active** when focus is in the thread view (composer or transcript). Not in a terminal, and not in an App view.
   - Always `preventDefault`.
   - An empty composer does nothing.
   - Otherwise, build the message with the send path's code and call `savePrompt` with the draft's `draftUpdatedAt`. The server clears the draft; keep composer focus.
   - Ignored while a send or save is pending for the thread (the queue actions' pending guard).
   - **Before the first message** (the thread is still a client draft, `draftThreadsByThreadId`):
     - Cmd+S first promotes it through the same idempotent creator the first send uses (`promoteThreadCreate` → `cleanCore.createThread`, `lib/threadCreatePromotion.ts`), then calls `savePrompt`.
     - No message is sent and no provider starts.
     - The thread then exists like any new thread: it is in the sidebar and keeps its saved prompts across restarts. Retention treats it like any unused thread (2.20); archive keeps saved prompts.
     - Its server draft is empty, so `savePrompt`'s `draftUpdatedAt` check is the send path's rule for a freshly created thread. There is no special case.
   - No toast on success; the badge pop is the confirmation.

**Scenario walkthrough:**

| Scenario | Result |
|---|---|
| Type, ⌘S | Composer clears, badge 1 pops ✅ |
| ⌘S on an empty composer | Nothing ✅ |
| Text + 2 images, ⌘S, restore | Text and both images back in the composer; badge decrements ✅ |
| Restore while the composer has text | Toast; Saved unchanged ✅ |
| Two windows on one thread | Both badges update; restoring in one removes it from the other's list ✅ |
| Save in thread A, open thread B | B's button shows B's count only ✅ |
| ⌘S while typing in a terminal or an App tab | Not handled by the composer ✅ |
| New chat, type, Cmd+S before any message | Thread created (no agent started); prompt saved; badge 1; composer clear ✅ |
| Restart Penkra | Saved prompts still there ✅ |
| Delete the thread | Its saved prompts and their attachments go with it ✅ |

**Done when:**
- Every walkthrough row passes in Penkra Dev.
- `composerSavedPromptsDesignPreview.ts` is gone.
- `git diff 55019316e -- apps/web/src/components/chat/ComposerSavedPrompts.tsx` is empty.
- `removeQueued`'s draft-fill exists once (`moveIntoDraft`), used by both queue edit and saved restore.

### P25. One provider catalog: models, commands, skills, plugins and agents are loaded once per scope, refreshed by events, and can never stop a provider (operator, 2026-10-21)

**Why:** P15's cut-offs are one symptom of discovery having no single design. Each kind of list is fetched, cached, scoped and refreshed differently in each layer.

**Evidence (code, 2026-10-21):**

| Concern | Today | Problem |
|---|---|---|
| Who caches | Each window's React Query cache (`providerDiscoveryReactQuery.ts`). The server mostly passes through (`cached: false`). | Every window, reload and key change asks the provider again. Two windows ask twice. |
| Scope / key | Plugins keyed by `threadId` (`:408`); skills by `(cwd, agentDir)`; models by connection/binary; commands by `(cwd, threadId)`. | Opening any thread re-asks. Keys disagree on what a list depends on. |
| When | Plugins: on composer mount (`ChatView.tsx:2358`). Skills/commands: when the menu opens, **and on every window focus** (`refetchOnWindowFocus: "always"`, `:223, 241, 288`). Models: prefetched. | Constant traffic to providers for lists that rarely change. |
| Codex process choice | `resolveProcessForDiscovery` **requires an active thread session** and a matching cwd (`codexAppServerManager.ts:2580-2594`). | A folder with no running thread cannot list skills or plugins; discovery is coupled to turns. |
| Claude | Commands: from "the thread's session, else **any** live session" (`ClaudeAdapter.ts:5343-5346`, possibly another folder's), else a **single-slot cache** for one cwd, else **spawn a temporary Claude process** (`:5363`). Models: a temporary process per identity. Skills: unsupported (`[]`). | Wrong-folder answers, cache thrash between folders, process spawns on cache misses. |
| OpenCode | `withDiscoveryClient` / `withDiscoveryInventory` per call (`OpenCodeAdapter.ts:4010-4175`). | Same per-call pattern, no shared cache. |
| Codex request size | `plugin/list` without kinds returns the whole online marketplace (~18 MB). | P15. |
| Failure isolation | Any oversized reply ends the shared Codex process (`codexAppServerTransport.ts`, `handleTransportFailure`). | One list request stops every running ChatGPT thread. |
| Compatibility | Retries chosen by **error message text**: `shouldRetryPluginListWithoutMarketplaceKinds`, `isPluginListUnavailable`, `shouldRetrySkillsListWithCwdFallback` (`codexAppServerManager.ts:296-322`). | Codex and Claude are Penkra-managed runtimes (`ManagedProviderSettingsBasePatch`: no custom binary), so the version is always known; string-sniffing fallbacks are guesses (rule 0.4). |
| Freshness | Window focus or explicit reload; the provider's own change events are ignored. | Codex already emits `skills/changed` (generated protocol 0.163.0, `SkillsChangedNotification`: "treat as an invalidation signal"), `app/list/updated`, `account/updated`. Penkra handles none of them. |

**Design:**
1. **The server owns one `ProviderCatalog` service.** Clients never call providers for lists directly.
2. **Scope: what a list actually depends on, and nothing else.**

   | List | Scope | Loaded when |
   |---|---|---|
   | models (with efforts, capabilities) | `(provider, connectionId)` | first composer or picker that shows that Connection |
   | commands, skills, installed plugins, agents | `(provider, connectionId, folderId)` | first time a composer's `/` or `@` menu opens in that folder |

   Never `threadId`, never per window.
3. **One load per scope:**
   - single-flight (concurrent requests share it);
   - kept in server memory with a `version` (monotonic per scope);
   - an unchanged reload keeps the version.
4. **Freshness is event-driven.** A scope reloads only on:
   - **provider events:** Codex `skills/changed` → reload skills for that Connection's loaded folders; `account/updated` → reload models;
   - **Penkra's own actions:** installing or uninstalling a plugin or skill through Penkra; Connection sign-in, sign-out or switch; a provider runtime update (P5 updater) → reload that provider;
   - **file changes** where a provider has no events: Claude `<folder>/.claude/{commands,skills,agents}` and `~/.claude/{commands,skills,agents}`, watched only while that scope is loaded;

   No window-focus refetch, no timers, no TTL.
5. **Clients read and subscribe:**
   - `provider.getCatalog({provider, connectionId, folderId?, kinds})` → `{version, models?, commands?, skills?, plugins?, agents?}`.
   - Changes arrive on the existing server change channel as `catalog.changed {scope, version}`; the client re-reads only if it has that scope open.
   - Delete `providerSkillsQueryOptions`, `providerCommandsQueryOptions`, `providerPluginsQueryOptions`, `providerModelsQueryOptions`, `providerAgentsQueryOptions`, `providerModelPrefetch.ts` and their focus refetches. One `useProviderCatalog(scope, kinds)` hook replaces them.
6. **Each adapter implements one method, `loadCatalog(scope, kinds)`, using the provider's narrowest native requests:**

   | Provider | models | commands / skills | plugins | agents | Process used |
   |---|---|---|---|---|---|
   | Codex | `model/list` | `skills/list {cwds:[cwd]}` | `plugin/installed {cwds:[cwd]}` | (none) | the Connection's account process via `getOrCreateAccountProcess`; **no thread required** |
   | Claude | SDK model list | SDK `supportedCommands()` (includes skills/commands) | (none) | SDK agents | one discovery `query` per scope load, reused for all kinds of that load, closed after; a running session in the **same folder** may answer instead |
   | OpenCode | its server API | `command.list` | (none) | `app.agents` | its existing server process |

   - Kinds a provider does not have are absent, not `[]` with `source: "unsupported"`.
7. **A discovery failure never stops anything.**
   - A failed or oversized reply (P15 part 2) fails that load; the catalog keeps its previous version and records `error`.
   - **UI (planner-owned, landed):** `ComposerCommandMenu` prop `loadFailed: {onRetry} | null`. With no items it shows "Couldn't load commands/skills/plugins. Retry"; with previous items, "Couldn't refresh. Retry". Wire it to the catalog scope's `error` and to a catalog reload for that scope. There is **no manual Refresh control**, and `forceRemoteSync`/`forceRefetch` are deleted with the old queries.
   - No provider process, session or turn is stopped, restarted or retried because of discovery.
8. **No version guessing:**
   - Penkra knows each managed runtime's version.
   - Requests are written for the supported version only. The text-sniffing fallbacks (`shouldRetry…`, `isPluginListUnavailable`) are deleted.
   - A runtime that lacks a needed method is a version-gate error at startup (`provider.process.lifecycle`), not a silent fallback.
9. **Bounds:**
   - Lists contain only usable items: installed plugins, discovered skills and commands, available models.
   - The 16 MiB frame cap stays (P15).
   - Nothing is silently truncated.

**Scenario walkthrough:**

| Scenario | Today | After |
|---|---|---|
| Open 10 ChatGPT threads in one folder | 10 plugin requests (18 MB each), process killed | 0 requests until a menu opens; then 1 for the folder |
| Two windows, same folder, both type `/` | 2 provider requests | 1 load; both windows read it |
| Add a skill file while Penkra is open | seen on next window focus | Codex `skills/changed` / Claude file watch → reload → menu updates |
| New folder, no thread yet, type `/` | Codex: error (no active session) | loads from the Connection's account process |
| Codex catalog reply fails | may kill all threads | menu keeps previous items + "Couldn't refresh" |
| Claude: folder A then folder B menus | cache thrash, temporary process each time | one load per folder, kept |
| Sign in to a different ChatGPT account | stale lists until focus | Connection change → models and folder scopes reload |

**Done when:**
- `git grep -nE "refetchOnWindowFocus: \"always\"|providerPluginsQueryOptions|resolveProcessForDiscovery|shouldRetryPluginListWithoutMarketplaceKinds|isPluginListUnavailable|shouldRetrySkillsListWithCwdFallback|discoverCommandsViaTemporaryProcess" -- apps` is empty.
- A server log of a session that opens 10 threads and both menus shows one catalog load per scope.
- Each walkthrough row passes in Penkra Dev.

**Operator decisions (2026-10-21):**
1. Scope: all of it. P25 (discovery) + P15 (failure isolation) + **P26** (the provider runtime layer).
2. Runtime versions: pinned per Penkra release, bumped locally (P26 §Versions).
3. `@` plugin mentions: **installed plugins only** (no install suggestions).

### P26. Provider runtime layer: one owner for every start and stop, failures that stay local, no guessed timers or text matching, known versions (operator, 2026-10-21)

**Size:** about 25,000 lines.
- `ProviderService.ts` 2,571; `ClaudeAdapter.ts` 5,738; `OpenCodeAdapter.ts` 4,289; `CodexAdapter.ts` 2,119; `codexAppServerManager.ts` 4,740; `opencodeRuntime.ts` 1,498.
- `ProviderHealth.ts` 1,476; `ProviderDiscoveryService.ts` 736 (→ P25).

The planner's review was light. Step 1 is the implementer's full inventory, which the planner checks before any refactor.

**Findings (light review, 2026-10-21):**

| Concern | Today | Problem |
|---|---|---|
| Who stops a session | `stopSession` is called from 6 modules: `ProviderService` (7 sites), `ProviderThreadSwitchCoordinator` (2, on Connection/model change), `turnDispatch` (1, runtime-mode change), `threadLifecycle` (2, archive/delete), `CodexAdapter` (1), `codexAppServerManager` (2). | No single owner or reason log. A stop can race a send, and nobody can answer "why did this session end?" |
| Process ends from a request | P15: one oversized reply ends the shared Codex process. `handleTransportFailure` also fires on other request-level problems. | One request failure stops every thread on the Connection. |
| Idle stop | Claude only: `THREAD_SESSION_IDLE_MS = 30 min` with generations, in-flight maps and displaced-stop waits (`ProviderService.ts:427-560`). | A resource policy expressed as roughly 130 lines of timer bookkeeping. It applies to one provider, and it hides why a session ended. |
| Timers | `PROVIDER_START_SESSION_TIMEOUT 60 s`, `STOP 10 s`, `CLAUDE_INTERRUPT_TIMEOUT 10 s`, `CLAUDE_CONTEXT_USAGE_TIMEOUT_MS 1 s`, `OPENCODE_PROMPT_ACCEPTED_ACTIVITY_TIMEOUT_MS 60 s`, `OPENCODE_PROMPT_ACCEPTED_RECOVERY_DELAYS_MS [2, 5, 10, 20 s]`, `DEFAULT_OPENCODE_SERVER_TIMEOUT_MS 20 s`, `CODEX_PENDING_SETTLE_DEADLINE_MS 2 s`, plus 12 timer sites in the Codex manager. | Several are guesses (recovery ladders, "activity" waits), not deadlines on something that can truly hang (rule 0.5). |
| Retries | Codex manager 16 sites, OpenCode adapter 9, Codex adapter 7, Claude adapter 6. | Retries hide failures and double work (rule 0.5). |
| Error-text matching | `message.includes(...)` and similar: Claude adapter 38 sites, Codex manager 20, Codex adapter 17, OpenCode adapter 11. | Behaviour depends on provider wording, which changes with each automatic update. |
| Versions | `providerUpdateCoordinator` checks hourly (`PROVIDER_UPDATE_INTERVAL`) and installs the GitHub **`latest`** release of Codex, Claude and OpenCode when no session is active (`managedProviderArtifact.ts:119`). The adapters declare one protocol each (`MANAGED_PROVIDER_ADAPTER_RELEASES`). | Penkra runs provider versions nobody tested it with. That is why fallbacks and text matching accumulated. |
| Discovery | See P25. | |

**Design:**
1. **One owner: `ThreadRuntime`** (in `ProviderService`, replacing the scattered calls). Per thread, one state machine:
   - States: `none → starting → ready → running → stopping → none`.
   - The only entry points are `ensure(threadId, selection)`, `stop(threadId, reason)` and `onProviderExit(threadId, exit)`.
   - `reason` is one of `user-stop | archive | delete | selection-change | runtime-mode-change | connection-removed | runtime-update | idle | app-quit`.
   - Every transition writes one `provider.session.lifecycle {threadId, provider, from, to, reason}` log line. P15 step 1 already logs process exits.
   - Thread switch, turn dispatch and lifecycle code call `ensure`/`stop`; they never call `adapter.stopSession` directly.
   - A `stop` during `running` first interrupts the turn (the same path as the Stop button), then stops.
2. **Process ownership is explicit per provider.**

   | Provider | Process | Ends only when |
   |---|---|---|
   | Codex | one app-server per Connection (exists) | the Connection is removed or signed out; a runtime update (when no turn runs); app quit; or it exits by itself (logged) |
   | Claude | one SDK process per thread session | its `ThreadRuntime` stops |
   | OpenCode | its shared server (exists) | as Codex |

   Request failures never end a process (generalizes P15 part 2 to every adapter).
3. **Failure isolation rule, every adapter:**
   - A failed request rejects that request.
   - A broken transport (unparseable framing, closed pipe) or a process exit ends that process. Only the threads it served are cut off, with `provider-stopped` (P12) and the logged exit.
   - Nothing restarts automatically. Play or the next message starts a new turn (P12).
4. **Timers are deadlines on things that can truly hang, nothing else:**
   - A process start that never reports ready.
   - A stop that never exits (then SIGKILL the process tree).
   - An interrupt that is never acknowledged.

   Each is one named constant with its reason, ends in a typed error the UI shows, and is never retried. Recovery ladders and "activity" waits are deleted; the inventory (step 1) lists each one and what event replaces it.
5. **No error-text matching:**
   - Adapters classify provider errors from structured fields (codes, JSON-RPC error codes, SDK error types) for the pinned version.
   - Where a provider gives only text, classification lives in one function per adapter with tests against that version's real messages.
6. **Idle policy:**
   - Kept only where a process per thread costs memory (Claude).
   - It becomes `stop(threadId, "idle")` from one place, when the thread has been `ready` (no turn, no open question, no queued message) for `THREAD_SESSION_IDLE_MS`. That constant is kept, operator-approved, rule 0.5: about 200 MB per idle Claude process.
   - The generation/displacement bookkeeping is replaced by the state machine (an `ensure` during `stopping` waits for `none`, then starts).
7. **§Versions:** pinned per release (below). Protocol types come from the pinned version.

**§Versions: decided 2026-10-21 (operator): pinned per Penkra release, bumped locally before a release.**
- **Delete automatic provider updates:**
  - `providerUpdateCoordinator.ts` (the hourly GitHub `latest` check and install, including first install from `latest`, `:273`).
  - `versionAdvisory` / `behind_latest` in `packages/contracts/src/server.ts:40-63` and the advisory code in `ProviderHealth.ts` (`:980-1010, 1117-1145, 1273-1280`).
  - The provider update-check preference and its notifications (Settings, settings search, notification filtering; CHANGELOG lines 1029/1045 describe them).
  - Their tests.
- **Keep the installer** (`managedProviderArtifact.ts`, `managedProviderArtifactInstaller.ts`), called only with an exact version.
- **New file, committed: `providerRuntimes.json`.** It holds the exact version and per-platform `sha256` for `codex`, `claudeAgent` and `opencode`.
  - At server start, `ensurePinnedProviderRuntimes` installs any provider whose active version differs from the file, verifying the sha256.
  - It activates the new version only when no thread on that provider is running (the existing safety rule), and otherwise on the next start.
  - It never asks GitHub for "latest".
  - Rolling back Penkra brings the previous file, so the previous version is used (it is still on disk).
- **Bumping is local, before a release (simplest; no CI bot):**
  - `bun run providers:check` prints each provider's newest release next to the pinned one. Read-only.
  - `bun run providers:bump <provider> <version>` does three things:
    1. updates `providerRuntimes.json` (downloads and records sha256);
    2. regenerates protocol types (Codex `app-server generate-ts` into the repo's generated folder, the Claude SDK package version, the OpenCode SDK);
    3. runs that provider's contract tests against the real binary: start a session, a turn, steer, a question, stop, the P25 catalog, and **one call to every protocol method Penkra sends, with real params** (the list is generated from the adapter's request call sites, so a new call site is covered automatically).
  - The bump is an ordinary commit, reviewed and run through CI like any other.
  - `release.yml` only verifies that `providerRuntimes.json` exists and that each sha256 matches the downloaded artifact. It never bumps.
- **Writing to update:**
  - `docs/release.md` gets a "Provider runtimes" step: check → bump → contract tests → release notes list `old → new` per provider.
  - The release notes template.
  - `docs/provider-connections.md` and any doc or Settings copy that says providers update themselves (the implementer greps for "update" in `docs/` and Settings strings and lists each change in the commit).
  - A CHANGELOG entry for the removal.
- **Trade-off accepted:** a new model that needs a newer provider CLI arrives with the next Penkra release.

**Inventory review (planner, 2026-10-21, `docs/qa/provider-runtime-inventory.md` at `5d37f4ea8`). These amendments override "Design" above where they differ.** Row references (PS, CM, CA, CL, OA) are the inventory's.

**A. Corrections to the design:**
1. **Process ownership follows the existing launch identity** (`ProviderLaunchResolver.ts:211-214`, checked). It does not follow my "per Connection" shorthand.

   | Provider | Process key (unchanged) | A process ends only on |
   |---|---|---|
   | Codex | installation + profile (≈ Connection); threads are native conversations inside it | Connection removed or signed out, runtime activation, app quit, or its own exit |
   | Claude | one SDK process per thread session | that thread's `stop` (any reason), its own exit |
   | OpenCode | installation + profile + **native-state identity**, carrying **thread-scoped gateway credentials** (OA `3268, 3274`) | its last lease released by `stop`, Connection removal, runtime activation, app quit, or its own exit |

   - **Superseded by E:** OpenCode moves to one process per Connection with per-call thread identity (`sessionID`). Until E lands, today's per-thread OpenCode processes keep their per-thread gateway identity.
   - **A session stop is not a process stop** (CM `stopSession:2143` only interrupts and unsubscribes). `ThreadRuntime` logs both levels: `provider.session.lifecycle` and `provider.process.lifecycle`.
2. **Stop (the button) is an urgent interrupt, not disposal.**
   - `ThreadRuntime` has a fourth entry point, `interrupt(threadId)`. It never waits behind `ensure`/`starting`/`stopping` serialization (today's urgent path, PS `1838`, CL `5184`, OA `3696`).
   - If the thread is `starting`, `interrupt` cancels the start (the start's abort signal) and the state returns to `none` with reason `user-stop`.
   - `stop(threadId, reason)` disposes; `interrupt` never disposes.
3. **Idle (Claude) also waits for native background tasks.**
   - A thread is idle-eligible when it is `ready` **and** has no turn, no open question, no queued message, and **no live native background task** (today's PS `2135` check, kept).
   - The timer starts only when all five hold, and restarts when any of them changes.
4. **Deadline categories.** These are all bounded external operations, each one named constant with a typed outcome, never retried, never killing anything beyond the operation they bound.

   | Category | Kept as is (inventory rows) |
   |---|---|
   | Lifecycle | start 60 s (PS `1459`); timed-out-start cleanup 10 s (PS `1467`); interrupt ack 10 s (CL `5186`); OpenCode server ready 20 s (`opencodeRuntime:1075`) |
   | Process-tree exit proof | `supervisedProcessTeardown` (`88, 173-245`): TERM grace, force-exit wait, descendant inspection. **Kept, including its polling.** macOS gives no exit event for non-child descendants, so process-table inspection is the proof that prevents overlapping owners. This is the one allowed polling site; rule 0.5 lists it. |
   | Probes (health, version, connectivity) | CLI probes 4 s; connectivity probes 20 s (CM `2437`, CL `5616`, OA `4005`); health 20 s (`ProviderHealth`). They report `timeout` as a typed outcome; they never end a session. |
   | Install | artifact install 5 min (`managedProviderArtifactInstaller:484`) |
   | Auth helpers | browser-open 15 s and exec 30 s (`claudeManagedAccountLogin:81,99`) |
   | Request | the JSON-RPC default (CM `3877`, 20 s) stays as the deadline for **non-turn requests** and rejects only that request (it already never ends the process). Catalog loads (P25) use it. Turn-start and interrupt use their lifecycle constants. |

**B. Dispositions.** Delete = remove with its tests; Replace = use the named event or field; Classifier = one version-tested function per adapter (allowed by design 5 when only text exists).

| Inventory row | Disposition |
|---|---|
| CM `3981` 750 ms synthesized `turn/completed` after legacy `task_complete` | **Delete** once the pinned Codex contract test shows `turn/completed` always arrives (it is the v2 protocol's terminal event). No synthesized completion from silence. |
| OA `1552, 1595, 1640` quiet windows; OA `1910, 1923` 2/5/10/20 s recovery ladder + 60 s no-activity failure | **Replace** with OpenCode's ordered terminal events on its event stream (session idle / message completed for the pinned version). The contract test must prove them first; if they are not reliable at the pinned version, **stop and report** before deleting. No silence-based completion or failure. |
| OA `2046, 2102` 500 ms inline wait for prompt admission | **Replace:** admission is the HTTP response of the submit call; progress is the event stream. No window. |
| CA `99-111` rollout adoption, 50 × 20 ms polling, matched on error copy | **Replace:** adopt when Codex reports the conversation file, `Thread.path` (non-null, generated protocol 0.163.0 `Thread.ts:70`), from the `thread/start`/`thread/started`/`thread/read` payload. The contract test establishes when it is non-null. No file polling. |
| CL `2166` context usage: 1 s timeout permanently disables usage for the context | **Replace:** a usage read failure yields "unknown" for that read only; nothing is disabled. Usage is P14's server push. |
| CM `1471-1492` one automatic fresh start after a pre-open transport failure | **Delete** (design 3: no automatic restart). The start fails with its typed error; the next send or Play starts again. |
| CM `1889-1900` review interrupt retry after timeout + error copy (CM `4399`) | **Replace:** read the exact active turn from the native snapshot **before** interrupting, then interrupt once. Typed timeout, no retry. |
| PS `1576-1578` compensating restart of the previous provider after a failed cross-provider replacement | **Delete.** A failed replacement leaves the thread at `none` with the error, and its **stored selection is unchanged** (the selection commits only with a successful start). The next send `ensure`s with that selection. |
| `codexManagedAccountLogin:202-218` 40 × 100 ms account polling | **Replace** with Codex `account/updated` (protocol notification, `AccountUpdatedNotification`). |
| `opencodeRuntime:1432-1446` `models --verbose` fallback on error text | **Delete** (pinned CLI). |
| `opencodeRuntime:1340` agents 2 s timeout → empty list | **Replace:** P25 failed-kind semantics (keep the previous items + "Couldn't refresh"); timeout is the request category above. |
| CM `293-322` skills/plugins compatibility phrases and `isPluginListUnavailable` | **Delete** (P25 + pinned versions). **Corrected 2026-10-21:** Codex 0.163.0 answers an unknown method **and** a malformed request with the same `-32600 Invalid request` (planner probe in an isolated `CODEX_HOME`: `plugin/doesNotExist` and `plugin/installed {cwds: "x"}` both `-32600`). So there is **no runtime capability detection**. The `providers:bump` contract gate calls every method Penkra uses, with real params, and fails the bump if any is rejected. At runtime a rejected request fails only that request with the provider's **actual** error (code + message) and stays local. No wording-based detection, no fallback. |
| PS `1990` `issue.includes("no persisted provider binding exists")` | **Replace** with the directory's typed `Option` absence. |
| CA `220-230`, CL `1334-1341` "not found / closed" phrases | **Replace** with the adapters' own typed `requireSession` not-found/closed errors. Broad "not found" never classifies a provider error. |
| CM `4469-4472`, `providerCliOutput:26`, `ProviderHealth:283-299, 1020` | **Replace** with spawn error `code` (ENOENT), exit status + pinned auth-status JSON, and the probe's typed `outcome:"timeout"`. |
| CL `595-597, 630-634, 643, 655-664, 1111` interrupt, exit, missing-conversation and cancel text | **Classifier** (`claudeErrorClassifier.ts`) with tests against the pinned SDK's real messages. Structured SDK fields (`subtype`, `is_error`, child `code`/`signal`, pending-interrupt identity) are checked first. CL `643` (missing conversation → invalidate resume cursor) is a product rule and stays, inside the classifier. |
| CL `1118`, CA `390-405`, CM `4402-4423` type substrings | **Replace** with exact pinned discriminants (`type ===`). |
| CL `1172-1206` diagnostic/punctuation display sanitizing; CM `559-565` error rewrite; CM `3099` stderr diagnostic | **Classifier** (presentation only; never drives lifecycle). |
| OA `3040` abort regex | **Replace** with the pending abort turn id; the SDK abort discriminator is confirmed in the contract test. |
| OA `671-672` overflow regex | **Delete** the regex; the exact `ContextOverflowError` name check stays. |
| Tool-name categorization (CL `775-833`, OA `309-324`), protocol prefixes, MIME, UUID, finish reasons, cumulative-text reconciliation | **Unchanged** (not error heuristics). |
| `main.ts:436` installer → `stopAll` | **Replace:** pinned activation happens at startup before sessions. A runtime that must change while threads exist activates on the next start; no `stopAll`. |
| `wsRpc.ts:650` disconnect → adapter `stopAccount` | **Route** through `ThreadRuntime.stop(thread, "connection-removed")` for that Connection's threads, then the adapter closes the process. |
| `ProviderHealth:1455` 24 h latest advisory; `providerUpdateCoordinator` | **Delete** (§Versions). |

**C. New defects found by the inventory (fix in the step named):**
1. **Claude command discovery runs `claude` from the system PATH** (`ClaudeAdapter.ts:5309`, checked), not the managed binary. Commands can come from a different Claude version than the one running turns. **P25** loads Claude's catalog with the managed launch binary.
2. **The first install of a provider pulls GitHub `latest`** (`providerUpdateCoordinator:273`). §Versions installs only the pinned version, including the first install.
3. **The Codex catalog request is mostly discarded:** the normalizer keeps 1 of 2 marketplaces from the 18 MB reply. P25's `plugin/installed` (37 KB measured, contract-checked on 0.163.0) is both smaller and what the UI shows.

**E. Process model review (operator, 2026-10-21: "why one OpenCode process per thread?")**

**Why it is per thread today:** two choices made at process start, not requirements.
1. The Penkra agent gateway pass (the per-thread token agents use for `penkra` tools: which folder's tabs, which thread they act as) is injected as process-wide MCP config (`OPENCODE_CONFIG_CONTENT` at spawn, `OpenCodeAdapter.ts:3257-3280`).
2. Each thread's conversation storage is its own data directory (`nativeStateRoot` from `nativeStateIdentity`, `ProviderLaunchResolver.ts:156, 214`), so deleting or copying a thread is a directory operation.

**Codex already does both without a process per thread:**
- It runs one shared app-server per Connection.
- The pass is sent with each thread's start (`config: buildCodexThreadMcpConfig(lease.connection)`, `codexAppServerManager.ts:1295`).
- Conversations live in the Connection's profile and are adopted per thread (`adoptManagedCodexRollout`).

**OpenCode supports the same model (checked against the installed 1.19.x):**
- Plugin tools receive the calling conversation's `sessionID` on every call (`@opencode-ai/plugin` `ToolContext.sessionID`, `tool.d.ts:3`). Penkra already ships an OpenCode plugin (`opencode-plugins/penkra-image-transform.js`).
- Single conversations can be exported and imported (`opencode export [sessionID]`, `opencode import <file>`), and the server API deletes a session.

**Decision (planner recommendation; the operator asked for the simpler design):** one process model rule for all providers.

| Provider | Process | How a thread is identified | Conversation storage |
|---|---|---|---|
| Codex | one per Connection (unchanged) | pass sent with `thread/start` (unchanged) | Connection profile + per-thread rollout adoption (unchanged) |
| OpenCode | **one per Connection** (installation + profile, like Codex) | Penkra's gateway tools become a **Penkra OpenCode plugin**. Each call carries `context.sessionID`; the plugin calls the gateway with the **process's** Connection-scoped token plus that `sessionID`. The gateway maps `sessionID → threadId` (Penkra created the session and records the mapping at start) and refuses a session that is not registered to that process. The model cannot supply or forge `sessionID`; it comes from OpenCode's runtime context. | the Connection's OpenCode data directory. **Delete thread** = server `session.delete`. **Copy to another Connection** = `export` → `import` into the target Connection's server (replaces copying a per-thread directory). |
| Claude | **one per thread** (unchanged: the Agent SDK runs one CLI process per query) | pass in that process's MCP config (unchanged) | per-thread native state (unchanged) |

**Consequences:**
- **Idle stop stays Claude-only**, because only Claude has a process per thread. The operator's 2026-10-21 question resolves itself: there is no idle OpenCode process per thread to stop.
- An OpenCode process exit cuts off that Connection's OpenCode threads, the same as Codex. That is acceptable under the failure isolation rule (A, design 3).
- The `nativeStateIdentity` part of OpenCode's isolation key, the per-thread gateway MCP injection and per-thread `OPENCODE_CONFIG_CONTENT` are deleted. The refusal at `OpenCodeAdapter.ts:3268` becomes "session not registered to this process".

**Verify before building (contract tests on the pinned OpenCode, step D2):**
1. A plugin tool receives the right `sessionID` for concurrent sessions in different folders.
2. Each session runs in its own working directory on one server (per-request `directory`).
3. `export` → `import` round-trips a session, with tools and attachments, into another server.
4. `session.delete` removes its storage.
5. A crash of the shared server reports exit for exactly its sessions.

If any of these fails at the pinned version, **stop and report**; OpenCode then keeps per-thread processes and the idle rule extends to it.

**Migration:**
- Existing OpenCode threads have per-thread data directories. On the first `ensure` after the change, each is exported from its old directory and imported into the Connection's server, once, recorded in the thread's runtime binding.
- The old directory is deleted only after a successful import.
- Threads never opened again are migrated by retention when archived or deleted, or left as they are.

**D. Order (replaces "Work, in order" steps 3–6):**
1. **P15 part 2 + P25** (unchanged).
2. **§Versions first among the refactors.** Pinned runtimes plus the per-provider **contract-test harness** against the real pinned binaries. The silence-heuristic deletions (B) need that harness's evidence.
3. `ThreadRuntime` (A1–A3), migrating callers one module at a time. Then E (OpenCode per Connection), after its contract tests pass. Each migrated caller passes a reason; the archive call keeps its place inside the SQL transaction (inventory §1 note on `threadLifecycle.ts:143`).
4. B's Delete/Replace rows, one adapter per commit (Codex, then Claude, then OpenCode). Each commit names its inventory rows and the contract test that proves the replacement event.
5. B's Classifier rows last.

**Done when** (adds to the above):
- The inventory gains a "Status" column, with every row marked kept, replaced, deleted or classifier and a commit id.
- The contract tests for all three pinned providers run in `providers:bump`.

**Work, in order:**
1. **Inventory (implementer, deep; no code changes).** One table each for:
   - every `startSession`/`stopSession`/interrupt call site, with its trigger and reason;
   - every timer, timeout and retry, with what it waits for and the event that could replace it;
   - every `includes(`/regex on provider error or output text, with the structured field that could replace it;
   - every process-ending path in each adapter, and what triggers it.

   Commit as `docs/qa/provider-runtime-inventory.md`. The planner reviews it and amends this item before step 2.
2. **P15 part 2 + P25** (they remove the worst failure first).
3. `ThreadRuntime` owner and reasons (design 1, 6), migrating callers one module at a time.
4. Failure isolation in every adapter (design 2, 3).
5. Timers, retries and text matching, following the reviewed inventory (design 4, 5).
6. §Versions (pinned runtimes, local bump, deletions, doc updates). It can run in parallel with steps 3–5.

**Done when:**
- `git grep -nE "\.stopSession\(" -- apps/server/src` matches only `ThreadRuntime` and the adapters.
- Each session end in a day of Production logs has one `provider.session.lifecycle` reason.
- No provider process exits except for the listed reasons or by itself.
- The inventory's "delete" rows are gone.

### P27. Penkra's data folder grows without bound: 122 GB on 2026-10-22 (operator, 2026-10-22)

**Evidence (planner, read-only `du`/`find` on `~/Penkra/.penkra/userdata`, 2026-10-22):**

| Folder | Size | What fills it |
|---|---|---|
| `provider-connections/` | 49 GB | One ChatGPT Connection is **39 GB**: `codex-home/sessions` 23 GB (437 rollouts; **149 have link count 1**, i.e. no thread adopted them: probes, discovery, deleted threads), `xdg-cache` 7.1 GB (uv 3.1, pnpm 1.3, pip, bun), `codex-sqlite-home` 4.1 GB, `xdg-data` 2.5 GB, `xdg-config` 1.8 GB |
| `provider-native-state/` | 29 GB | 521 per-thread directories |
| `thread-workspaces/` | 18 GB | 253 directories; one (`agent-ed372a7c…`, App thread) is 15 GB |
| `provider-runtimes/` | 15 GB | **64 installed versions** kept forever: Claude 25 (≈190–260 MB each), Codex 25 (≈270–325 MB), OpenCode 11, Pi 3 |
| `state.sqlite` + backups + `state.sqlite.corrupt-20260808T0848Z.sqlite` | 3.4 + 3.2 + 2.7 GB | |
| `attachments`, `logs`, `tool-results` | 0.5, 0.4, 0.1 GB | |

**Rule: everything Penkra writes has an owner, and is deleted with its owner.** No size-based sweeps, no timers beyond the existing retention schedule (2.20).

| What | Owner | Deleted when |
|---|---|---|
| Provider runtime version | `providerRuntimes.json` (P26 §Versions) | After a pinned version activates, every other version is deleted **except the previous pinned one** (rollback). Runs in `ensurePinnedProviderRuntimes` at startup, only for versions no process uses. Expected 15 GB → about 1 GB. |
| Codex rollout in the Connection profile, native-state directory, thread workspace, the thread's attachments and tool results | the thread | The single thread-delete path (`threadLifecycle` delete, including retention's `deleteExpired`) removes all of them in the same operation. Today it removes only native state. |
| Discovery, probe and connectivity-test conversations (Codex rollouts, Claude/OpenCode sessions) | the probe | Deleted when the probe ends (P26 probes already close; they must also delete their native files). |
| Tool caches (`uv`, `pnpm`, `pip`, `bun`) | Penkra, shared | One shared cache directory for all Connections (`XDG_CACHE_HOME` and each tool's cache variable). Caches hold no credentials, so per-Connection copies only duplicate. The audit confirms none of these caches stores a credential before this changes. |
| `state.sqlite.backups` | the migration that made them | Keep only the newest pre-migration backup per release (rollback, 5.A); the older ones go. |

**Work:**
1. **Audit first (implementer, deep; no deletes).** For each folder above: who writes it, who deletes it today, and true bytes. Rollouts are hard-linked into native state (`adoptManagedCodexRollout`), so measure with one `du` over both trees. Also list the orphans: rollouts, native-state directories and workspaces with no live or archived thread. Commit `docs/qa/disk-usage-audit.md`. The planner reviews it before step 2.
2. Owner-based deletion for the table above, with tests. Every delete is a thread, probe or runtime lifecycle event.
3. **One-time cleanup of existing orphans:** a dry-run report (paths, bytes) to the operator first. Delete only after the operator approves. It includes `state.sqlite.corrupt-20260808T0848Z.sqlite` (2.7 GB): the August incident it preserved is closed, nothing reads it, and the planner recommends deleting it with the rest.

**Done when:** after the cleanup, the folder's size equals the sum of live and archived threads' data, plus two runtime versions per provider, plus one cache and the current database with its one backup. Deleting a thread in Dev frees its rollout, native state and workspace (measured).


**P27 addendum (planner, 2026-10-27; corrected 2026-10-28):** the live `userdata/state.sqlite` was 3.9 GB with a 3.9 GB `-wal` beside it. Investigate checkpoint progress and any blocking reader, and measure what fills the database (`dbstat`, per table) on a copy, never the live file.

**P27 evidence correction (2026-10-28):** physical WAL size alone does not prove incomplete checkpoints or a blocking reader. An exclusive-lock WAL fixture retained its allocated size after a passive checkpoint reported every frame checkpointed. The Production cause is unproven; measure checkpoint progress and transaction lifetime safely before attributing it to a reader or changing retention. The historical migration snapshot's `dbstat` and fixture results are in `docs/qa/wal-snapshot-investigation-20261028.md`; that snapshot is not a current Production copy and does not complete the current-copy audit.

### P28. Connection-native usage: remaining validation

Usage isolation and native request handling are implemented and released in 0.14.5.
Implementation, contracts, focused checks and their limits are recorded in
`docs/qa/connection-native-usage-20261022.md`; installed/public release evidence is
in `docs/qa/production-0145-local-20261022.md`.

**Standing rule:** usage comes only from the selected Connection's managed provider
runtime, never personal credential files, direct token reads or a binary on PATH.
Only native signed-out evidence means `needs-auth`; a failed usage read is
request-local `error`. Codex quota windows and credits come from
`account/rateLimits/read` (`account/usage/read` is token history, not credits).
Claude uses its managed SDK usage control request. OpenCode remains unsupported.

**Still open:**
1. Compare each Connection's displayed numbers with that account's provider dashboard.
   The recorded visual check covers one signed-in Codex Connection, not every account.
2. Demonstrate in isolated Dev that unavailable/expired personal CLI credentials cannot
   affect any Connection's displayed usage. Do not move credentials used by live
   personal sessions; native-profile tests already pass, but the planned all-account
   end-to-end check has not been completed.

**P28 amendment (operator + planner, 2026-10-26): clean Claude usage, one honest UI.**

*Cause of today's messages:* Claude usage is read by starting a whole Claude process on every open of the Connection popup (`ClaudeAdapter.ts` `withReadonlyConnectionQuery`) to call `usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET`. Any failure (credential check, spawn, early exit, popup closed) became "Usage is temporarily unavailable." with the reason only in a warning log. The observed in-turn `rate_limit_event` carried a reset time without a percentage, which produced "A reset window was reported, but no usage percentage is available." The pinned SDK also permits an optional `utilization` value in this event but does not document its units; do not infer those units. The usage-control response documents percentage units. Research: `docs/qa/claude-usage-surfaces-20261026.md`.

1. **Research first (implementer, report before building):** what Claude Code at the pinned version supports for usage: the SDK control request, `rate_limit_event` fields, and anything else documented. Report which are stable and which are marked experimental, with sources.
2. **Read from the running runtime.** Claude usage is read through the thread's already-running Claude process, at turn end and on `rate_limit_event`. No process is started to read usage. With no Claude thread running, the popup shows the last reading (decided by operator 2026-10-26).
3. **Codex unchanged** (`account/rateLimits/read` + `account/rateLimits/updated` on the Connection's app-server). The UI changes below apply to both.
4. **Failures are typed** (`sign-in`, `runtime-ended`, `provider-error`) in the snapshot's `detail`, logged with the cause. A failed read never replaces a good last reading.
5. **UI (planner, landed in `ComposerConnectionControl.tsx`, `connectionUsageDisplay.ts`):**
   - A window with only a reset time is a text row without a bar: "Weekly · resets in 3d".
   - Rows end with "As of 2:14 PM" from the snapshot's `updatedAt`.
   - Empty states: "No usage reported yet. It appears after this account's next turn." and "Couldn't read usage right now. It updates the next time this account runs."
   - The "reset window … no usage percentage" sentence is deleted.

### Remaining validation from P0–P8

Standing contracts and completion references are retained in
`docs/qa/todo-ledger-pruning-20261022.md`; do not reimplement those finished steps.

- P3: day-long panel validation (no blank panel; zero stale `window-hide-applied`).
- P5/P18: operator sleep check (`pmset -g assertions` while a thread works).

### Rules from the finished P0 of 2026-10-13 (operator decisions; the work is in git history, `Step P0 (1)`–`(7c)`)

- **D1 Failed sends.** A failed message stays in the thread as Failed and goes out with the next send or Play, in order. An app quit mid-send ends the same way (startup cut-off → Failed). There are no retry/remove buttons and no composer restore. Only provider-reported failures or a provider process exit may fail a delivery. Nothing Penkra checks before the provider call may fail on message content (an unreadable mention is sent as its plain name).
- **D2 One rule for every origin.** Once admitted, agent and user messages behave identically: a queued head that fails stays first with `last_error`, and failed direct sends go out with the next send from any origin. Each member keeps its own origin inside a combined message, and agent members carry their `<agent_message_sender>` block. The gateway call errors only when admission is rejected.
- **D3 Reasoning display = 0.14.3.** Codex: one reasoning row per completed item with a readable summary. Claude/OpenCode reasoning text: not stored.
- **D4 Stalls are removed at the cause.** No watchdog, auto-restart or "backend not responding" handling.
- **D5 Busy target threads.** Agents check `status`/`queuedTurns` before sending. A send to a busy thread returns `plan: "queue"` with `position`/`queueLength`. Acting now means `now: true` or `penkra_steer_message` on the agent's own queued message.
- **D6 History rebuild is bounded by context.** After the last compaction, newest first, within `PROVIDER_SEND_TURN_MAX_INPUT_CHARS`, with a `{kind:"limit", omittedBefore}` boundary and the `penkra threads read` pointer. Never the whole thread, never a failure.
- **Size at admission.** User-message `data` over `THREAD_ITEM_DATA_LIMIT_BYTES` is rejected at admission (nothing written, composer keeps its text). User rows never pass through `capThreadItemData`.
- **Combined size.** Each delivery sends the longest oldest-first run of [failed rows with payloads…, message being delivered] within 8 attachments and 120,000 formatted characters. The rest goes in the next turn through normal head delivery.
- **Origin.** `MessageOrigin` is `user` | `agent{senderThreadId}`. Browser inputs carry no origin; the server assigns it. Historical agent rows whose sender was lost in migration 176 (10,914) keep the agent label with no sender link.

### Later (recorded, not started)

- Steer while a send is admitted but its turn has not started yet (thread `idle`, row `sending`) is queued, not steered.
- `ThreadSender.queuedThread` scans every thread by page to find a message id (`ThreadSender.ts:383-405`).

**Items whose status is unconfirmed (pruned 2026-10-14).** B, C, D, M, N and O pass their done greps. F, G and I landed in Steps 12–13 and the 2026-10-14 Production update. All are removed (see this file's history). The rows below had no commit that clearly closes them; the implementer confirms each against its done criteria and reports, before any new work on it.

| # | item | done when |
|---|---|---|
| A | **Composer pick lives in the draft (2.4).** | Picking an account/model with no send leaves the thread row unchanged and survives reload via `threads.draft`; the next delivery carries the selection and the 4.1 switch writes `connection_id` + `native_state_id` in one write before the turn starts; a pick during a running turn leaves that turn alone; `now` with a different account interrupts, then delivers on the new selection. No server path writes `connection_id`/`model` outside a turn start. |
| E | **Rule 0.5 sweep**, with the operator decisions of 2026-10-11/12 recorded in this file's history (Codex shared app-server pool, idle processes, analytics flush, provider updates automatic only, sign-in push, filesystem query TTLs). | `git grep -nE "setTimeout\|setInterval\|_TIMEOUT\|_DELAY\|_INTERVAL\|Effect.sleep\|Schedule\." -- apps packages ':!**/*.test.*'` shows only the numbers rule 0.5 allows, each with its reason in a comment. |
| H | **Agent-facing text (2.11).** `Step 14 (a)` touched it. | One commit listing each changed text; reviewer reviews it. |
| K | **Investigate (report only): Explorer does not show file changes** (operator 2026-10-11). Decision 5 below moved `explorer.watch` onto App subscriptions (`Step 12 (ei)`). | Report: installed Explorer version, watch armed for file and directory, preview and tree re-read on change. |

### Operator decisions 2026-10-12 (these settle the open questions on C, M, K and E)

1. **Live updates re-read the latest data (C navigation, M removal).** Every push stays a bare "something changed". A re-read is authoritative for the range it covers.
   - Thread view: `CleanCoreThreadChange` stays `{threadId}`. `mergeItems` (`apps/web/src/threadItemsStore.ts`) replaces every item with `seq >=` the newest page's first seq, so rows the server deleted disappear. No removal ids, no sequence numbers.
   - Navigation: one `cleanCore.updateNavigation({update})` request whose `update` is a choice of action, following `cleanCore.updateThread`. Actions: space.create/update/archive/restore/delete, folder.create/update/move/delete. It returns the committed `{spaces, folders}`.
   - `CleanCoreSidebarChange` gets one `{kind:"navigation"}` push, replacing `navigation.restored`, `folder` and `space`. Clients and `workspaceWatcher.ts` respond by re-reading `cleanCore.getNavigation` (spaces + folders).
   - `defaultSpacesBootstrap` inserts Personal/Work plus default folders in one transaction only if `projection_spaces` has no rows at all, tombstones included.
   - Delete together: the nine orchestration navigation commands, their events, their projectors, and the web event cases.
   - Done: a test that a failed `sending` row disappears after a re-read and the draft returns; a test per navigation action; a test that first run creates the defaults; a test that deleted defaults stay deleted after a restart; the C grep counts drop.
2. **Turn timing (C).** §2.1 gains kind `turn`, status `running|done|interrupted|error`, `source_id = "turn:<turnId>"`, `data = {startedAt, endedAt}`.
   - The §2.3 consumer inserts it in the same write that sets the thread running. It settles it (status + `endedAt`) in the same write that sets idle/error. Cut-offs interrupt it like any running item.
   - Excluded from search. It feeds the existing "Worked for Xs" row (`MessagesTimeline.logic.ts`), with no UI change.
   - Notifications fire from the in-memory turn-end event.
   - Done: duration survives a restart; a test that a cut-off sets `interrupted` with `endedAt`.
3. **Send reply (M).** `CleanCoreSendResult` is replaced by `CleanCoreSendAdmission`: `{threadId, messageId, plan:"deliver"|"steer"|"interrupt-deliver", seq}` or `{threadId, messageId, plan:"queue", position, queueLength}`.
   - The server writes the row or the queue entry, then replies immediately.
   - Rejection before the write is an RPC error; nothing is written and the composer keeps its text.
   - The outcome is visible in data only: the row turns `sent`, or the row is removed with `last_error` set and the draft restored.
   - The gateway's `penkra threads send` and the SDK return the same admission. Item H's send-result text says to read the thread for the outcome.
   - Delete the provider-confirmation wait (`sendMessage.ts:104-148`, `ThreadSender.ts:217`) and the old result type.
4. **Usage history files (E, N).** Nothing visible reads them: `ProviderUsageSettingsPanel` is never mounted, and the composer account picker always passes connection ids. Delete:
   - `ProviderUsageSettingsPanel.tsx`, `useProviderUsageSummary.ts`;
   - `server.getProviderUsageSnapshot` (contracts, wsRpc, wsNativeApi, serverReactQuery);
   - `providerUsageSnapshot.ts`, `enrichWithLocalUsage`, and the no-connection branch of `listProviderUsage`.
   - The account picker's live usage stays unchanged. Done: those names have no references, and the picker's usage still shows.
5. **App subscriptions (K).** The App SDK gains `penkra.controller.subscribe(name, input, {message, end}) → stop()` (page side) and `runtime.controller.subscription(name, handler)` (controller side, with `context.send`, `context.end` and `context.signal`).
   - Penkra relays subscribe/send/end with no deadline. A subscription ends only on `stop()`, tab/App close, controller exit, or `end`; each fires `context.signal`.
   - One-off requests keep `DEFAULT_TIMEOUT_MS`.
   - Explorer moves `explorer.watch` onto it: one subscription per watched path, `stop()` on unwatch, and on `end` the path is marked not watching. No retry loop, no interval.
   - Done: a quiet watch is still open after more than 2 min and then delivers a change; closing the tab closes the controller watcher; the Explorer package version is bumped and the App is not published without approval.
6. **Turn follow-ups (2b, operator 2026-10-12; replaces decision 2's notification line).**
   - Notifications: the canonical thread shell/sidebar row gains `latestTurn {turnId, status, startedAt, endedAt}`, read from the newest `kind turn` item; it replaces the orchestration `latestTurn`. The web notifies once when a thread that is not visible has a `latestTurn` with a turnId not yet notified and a status other than `running`. Its transport is the existing bare thread push plus the sidebar re-read. Delete the rules in `taskCompletion.logic.ts:469-533` (unsettled-turn, session-status and snapshot-skip guesses). On first load, the turns already seen are the baseline (no catch-up burst).
   - Worked for: `CleanCoreListThreadItemsPageResult` gains `turns`: the turn items for the turnIds in that page (one indexed lookup, at most page-size rows). "Worked for" uses `turns[turnId]` only; delete the item-time estimate (`MessagesTimeline.logic.ts:654`). No backfill: turns from before this release show no duration.
   - Done: a test that a hidden thread notifies once per turnId, including two pushes in quick succession; a test that a turn longer than one page shows its exact duration on cold open; grep shows no orchestration `latestTurn` use in notifications.
7. **Failed sends stay in the thread (3b, operator 2026-10-12; replaces the earlier draft-recovery shape and changes decision 3's "row removed").**
   - A direct send the provider rejects after admission keeps its user row in the transcript with status `failed` and the reason (`last_error`). The composer is never touched. There is no draft restore: delete `recovery_draft`, the `draft` send input and the restore write.
   - The failed message's full send payload (text, attachments, mentions, skills) is kept uncapped in one private `send_payload` column (replacing `recovery_draft`, excluded from reads, cleared when sent), never in display `data`.
   - Historical failed, starting, steering and queued user rows are preserved as Failed with `send_payload NULL`, remain removable, and are never resent. Migration 200 deletes no user rows. The cohort includes only failed rows with a private payload.
   - The next successful send from the user delivers every failed message with a private payload in that thread plus the new one, in order, as one provider message. On ack, all of them become `sent` in one write. If that send fails, all of them stay `failed`. Nothing retries by itself.
   - Each failed message can be removed by the user (the same remove as a queued message).
   - Queued messages: the head stays in the queue until the native ack; on failure it stays at position 0 with `last_error` (unchanged). Typing during a send: the composer clears on send, and admission compare-and-clears `threads.draft` (unchanged).
   - Done: tests for a failed row staying visible after restart; the next send delivering failed + new in order and marking all sent; a failure of that combined send leaving all failed; removing a failed message; grep showing `recovery_draft` is gone.

### P29. The chat area and the right panel's tab strip go blank until the Apps icon is clicked (operator, 2026-10-24; recurring)

**Symptom (operator):** at random, the middle chat area goes empty and the right panel loses its tab strip; the App content stays. Clicking the Apps icon at the top right brings both back.

**Found (planner, light, 2026-10-24):**
- `desktop.log` holds **256,915** `Uncaught Error: The App's current Thread no longer exists.`, several per second at 18:27Z.
- **Source:** `DesktopThreadApiBridge.publish` → `folderStates` → `deriveUnmountedThreadLiveState` (`lib/desktopThreadState.ts:20`).
  - For every folder, on every store change, it walks the thread-list rows (`threadListStore`) and looks each one up in a **second** store, `sidebarThreadSummaryById`.
  - A row without a summary (not loaded yet, newly created, just deleted) throws.
- **Consequences:**
  - The throw aborts `publish` for **all later folders**, so Apps get stale thread state.
  - It logs a renderer error each time.
  - It re-serializes every folder on every store change.
- **Unproven:** that this blanks the UI. A microtask throw does not unmount React. The blank may be a separate render failure that the Apps-icon click re-mounts.

**Fix:**
1. **One source.** App thread state comes from the thread-list row itself (`state`, `queue`, `openQuestionCount` are on it: `DesktopThreadApiBridge.tsx:60-75`) plus the mounted thread's live handler. Delete the `sidebarThreadSummaryById` lookup and the throw.
2. **Folders publish independently;** one can never stop another.
3. Publish only folders whose rows changed; delete the every-folder `JSON.stringify` loop.

**Operator observation 2026-10-25:** while blank, clicking other threads in the sidebar does **not** restore it; only the Apps icon does. So the cause sits above the thread route: the shell or right-dock layout state that the Apps icon resets. The thread transcript itself is not the cause.

**Investigate the blank (implementer, deep):**
1. Add one renderer trace when the chat route renders without its transcript surface, or the right panel without its tab strip: route, threadId, folderId, mount state, the last error-boundary error, **and the shell/dock layout state that the Apps-icon click changes** (diff it before and after the click).
2. Reproduce with the fix applied, and report the cause before fixing it.

**Same screenshot, separate:** Explorer shows "Error invoking remote method 'penkra-app:call': AppRendererRpcError: Preview exceeds Explorer's 64 MiB limit." That is internal text.
- **Planner copy:** "Too large to preview (<size>). Open it with another app.", with Explorer's existing Open and Show in Finder.
- The App returns a typed `too-large {bytes, limit}`; the 64 MiB limit stays (2.21).


### P30. A thread can get stuck refusing to start: "The previous provider runtime has not finished stopping." (operator, 2026-10-25)

**Installed status (2026-10-25):** runtime and renderer fixes are installed in local Production 0.14.6 (source `01036954e`, app.asar SHA-256 `849be2c0e9cd9fee368bd2008ac49707815e2f4f669281a2881f4cf5a75039e9`). Canonical updater `20261025-105821-397927` completed successfully; independent post-helper readiness and installed hash passed. Earlier update-observer failures and exact rollback recovery are recorded in `docs/qa/p30-runtime-retirement-20261025.md`. The Mac is now unlocked and another chat visibly renders live Working/Thinking output. Strategy logs show a fresh turn at 15:18:25 MDT and a native steer at 15:24:32 MDT. Opening Strategy was refused during concurrent user interaction; its content-level visual check remains open. Do not force a folder change over the user's active browser work or repeat the completed installation.

**Cause (planner, code):** `apps/server/src/provider/ThreadRuntime.ts`.
**Approved boundary (operator “Sure continue”, 2026-10-25):** after an unconfirmed stop, retire that native conversation and rebuild a fresh provider conversation on the next message inside the same Penkra Thread, preserving visible history. Do not kill a shared Connection process or claim that detached provider work has stopped. Report the stop failure. The permanent stopping state is reproduced for all three providers. P30's original existing-generation-fence assumption is false for Codex when a replacement reuses the same native conversation: the manager routes a delayed old native notification to the new context and stamps the new generation, so `observe` accepts it. A controlled reused-ID case changes the new owner from ready to running on the old turn; a fresh-native-ID control stays ready. See `docs/qa/p30-stop-investigation-20261025.md`. Runtime retirement is now implemented in source; local Production package validation remains open.
**Approved local-detachment contract (operator “Sure proceed through”, 2026-10-25):** a confirmed Codex unsubscribe completes local detachment; do not await native memory unload (`thread/closed`). Unsubscribe is not proof that provider work ended. Keep native turn termination distinct and retain the approved fresh-conversation rule when termination is unconfirmed. The real pinned Codex 0.163.0 acknowledges `thread/unsubscribe` with `{status:"unsubscribed"}` while `thread/loaded/list` still includes that conversation. See `docs/qa/p30-stop-detachment-20261025.md`. Local failed-stop detachment is implemented and checked; complete runtime retirement/replacement remains open. No guessed timeout.
- When `adapter.stopSession` fails (`dispose`, or `stop` after native work), or a cancelled start's cleanup fails, the owner keeps `state: "stopping"` with `failure` set. Nothing ever moves it on.
- From then on every `ensure` for that thread returns this error (`:121`). The thread cannot run again until the app restarts.
- That breaks P26 design 4: a stop that fails or never exits must end at the deadline with the process tree killed, not leave a permanent tombstone.

**Fix:**
1. A stop releases the local runtime owner after native teardown or confirmed local detachment; an unconfirmed native termination retires the native continuation before any replacement. The owner reaches `none` after that boundary and the logged lifecycle line carries any failure. Local detachment is not provider memory unload or proof of termination.
   - Claude (process per thread session): SIGKILL its process tree.
   - Codex and OpenCode (shared process per Connection): detach the thread's local session. If stop is unconfirmed, durably retire its native continuation before admitting a replacement; rebuild through the existing history path with a fresh native conversation identity. Generation checks alone are insufficient when the native conversation ID is reused. The shared process is not killed for one thread (P26 design 2). Late events or cleanup from the retired context must not mutate or unsubscribe the replacement. Detachment is not proof that provider-side work stopped; retain the failure in diagnostics and report it.
2. Delete the refusal at `ensure:121` and the `cleanupFailed → "stopping"` branch. `ensure` never fails because of a past stop.
3. `cancelStart` drops "Provider startup cleanup did not complete."; it follows rule 1.
4. Test: an adapter whose `stopSession` fails, then `ensure` on the same thread starts a new runtime; for Claude, the old process is gone.

**P30 addendum (planner, 2026-10-27):** `server.log` has `ProviderProcessExitUnprovenError: Provider process tree N did not prove exit (rootExited=true, captureComplete=true; no captured descendants remain)` for Claude processes. The process exited and nothing remains, yet the stop is treated as failed. This is a likely way a thread gets stuck in `stopping`. Under P30 rule 1, an exited root with no remaining descendants is a completed stop.

**P30 reproduction (2026-10-28):** the post-deadline survivor inspection in `waitForExitProof` only populates a failure, even if it verifies zero survivors after the root exited. A deterministic fixture reproduces the exact error fields; see `docs/qa/p30-final-exit-proof-20261028.md`. Treat that final observation as proof under the same conditions as the loop: resolved root exit, complete capture, and a verified empty identity-matched survivor list. Keep incomplete capture, unverified inspection, unresolved root, and surviving descendants as failures. Add a final-inspection regression and retain those negative cases; the fixture does not prove every Production occurrence had this cause.

**Source correction (2026-10-28):** `b04839a` implements that final-inspection gate. The final TERM/KILL regressions failed before and pass after; 15 focused tests, server and workspace typechecks, and lint (0 errors) pass. This is source-only; live-provider and installed-build validation remain open.

### P31. Mixed images and videos in sent messages (operator, 2026-10-25)

The sent-message caller split images from files before the existing mixed-media gallery received them. The approved shared-group wiring is implemented in `92e8ce1e8`: messages containing a video send their image/file attachments to that gallery in original order; photo-only thumbnails and ordinary-file Open actions remain unchanged. The actual timeline reproduction failed before and passes after; 61 rendering tests, six real-browser checks, formatting/lint/typechecks and captured-fixture visual inspection passed. Evidence: `docs/qa/sent-media-group-20261025.md`. Installed with P32 in combined signed local 0.14.6 by updater `20261025-172255-555880`; exact installed hash and readiness passed. Obsolete standalone candidate and combined staging artifacts moved to Trash after installation. Installed visual verification remains open because Computer Use window and inventory calls time out. Combined installation evidence: `docs/qa/hosted-popup-crash-20261025.md`.

### P32. Production crash on hosted-popup destruction (operator, 2026-10-25)

Approved, implemented and installed in combined local 0.14.6 through canonical
updater `20261025-172255-555880` (UPDATE OK, agent exit 0). Native reproduction,
eight-case lifecycle matrix, 38 desktop tests and workspace checks pass. Exact
installed hash and fresh backend readiness verified. Post-install visual check
remains blocked by Computer Use inventory/window timeouts. Evidence:
`docs/qa/hosted-popup-crash-20261025.md`.
The 16:53:56 MDT crash enters `#disposeHostedPage` from the popup's `destroyed`
listener, then reads `page.view.webContents.id`. An isolated real Electron 44.4.1
probe reproduces `view.webContents === undefined` and the exact error after
destruction. The same code exists in `v0.14.5`; this predates today's changes.
Detached-host cleanup has the same invalid identity lookup, so guarding only
the first read is incomplete. Approved implementation: retain physical
renderer identity/reference at page creation, dispose owned resources without
querying a destroyed native getter, and make page disposal complete once.
Preserve popup/opener behavior and peer tabs/windows. Check shell-owned and
detached popups, nested restoration, explicit tab retirement and repeated
cleanup. Do not install the P31 candidate as though it fixes this crash; a
combined candidate needs rebuilding after an approved implementation.

### CI storage 500: retain diagnostics, cause still unproven

Backend runs `40380916950` (unchanged main) and `40435728082` failed during
the CLI's signed storage upload. With no storage behavior change, diagnostic
run `40452763751` passed full E2E and cleanup. Direct local Node/Bun signed
uploads also passed. Bounded storage/disk diagnostics now run before cleanup
on failure. Do not call the earlier failure fixed or attribute it to the
unrelated schema-guard log tail. Inspect those diagnostics on recurrence.
Completed auth startup/deployment/install evidence is in
`docs/qa/account-auth-storage-20261026.md`.

### P34. Browser downloads: live progress and actions through Penkra's browser session (operator, 2026-10-27)

**Implementation in progress:** host/SDK and Browser drawer wiring are in
source. Real Electron tests passed duplicate suppression, live range resume,
and partial preservation/retry across a full process restart. Focused tests
and the Browser preview passed. The sideloaded Browser source was also checked
in Penkra Dev with synthetic loopback downloads, including duplicate suppression
and pause/resume/cancel/retry. The real packaged App and packaged Production
have not yet been validated. Evidence and remaining limits:
`docs/qa/browser-download-contract-20261027.md`.

**Found:** downloading Xcode in the Browser App "did nothing", but three full 2.3 GB copies landed in that App's storage (`storage-v1/<owner>/downloads/`).
- The host (`apps/desktop/src/main.ts` `configureAppBrowserDownloads`) only emits `browser.download` `pending` and `done`, never progress.
- No App shows downloads, and a repeat click starts a duplicate.

**Decisions (operator 2026-10-27):**
- Downloads belong to Penkra's browser session, offered to any App that uses it through one API. The Browser App is the UI we ship.
- Files keep going to the owning App's storage `downloads/`. One location; agents use the same. The drawer gives Show in Finder.

**Host API (implementer)** on `penkra.browser.downloads`:
- `list(): Promise<Download[]>`, newest first.
- `onChange(cb: (downloads: Download[]) => void)`: emitted from Electron `DownloadItem` `updated` and `done` events. No polling.
- **Reveal intent (operator approved 2026-10-27):** the callback also receives an optional second argument `{ revealId: string }` when a download request should open the drawer, including a duplicate of an active download. Ordinary progress updates have no reveal intent. The Browser opens the drawer for a valid revealed ID without reopening it on ordinary progress.
- `pause(id)`, `resume(id)`, `cancel(id)`, `retry(id)`, `open(id)`, `showInFinder(id)`, `clearFinished()`.
- `retry` re-requests the URL in the same session. It resumes when the server supports ranges, otherwise it starts over.

**`Download` record:**
- `{ id, fileName, url, path, state: "progressing" | "paused" | "completed" | "failed" | "cancelled", receivedBytes, totalBytes: number | null, secondsLeft: number | null, startedAt }`
- `secondsLeft` comes from Electron's `getCurrentBytesPerSecond()`, read at each `updated` event; null while that is 0.
- `fileName` is the saved file's actual name, e.g. `Xcode_26.6_Apple_silicon-1.xip`.

**Rules:**
- **No duplicates:** a download whose URL matches one in progress for the same App is cancelled before saving; the existing record is re-emitted, and the drawer opens.
- **Persistence:** records live per App in the session store, so a restart still lists finished downloads. In-progress items become `failed` on quit and can be retried.
- **Existing event:** keep `browser.download` for Apps already listening, sourced from the same records.

**UI (planner, landed in `penkra-apps/browser`):**
- `app.js`, `styles.css`, `downloads-model.mjs` (+ tests), and `downloads-preview.html` (design preview with a fake host).
- The downloads button sits left of "+". It appears once a download exists, and draws a progress ring for running downloads.
- The drawer sits under the toolbar and grows the reported toolbar height, so the page moves down rather than being covered: hosted pages are native views drawn above App DOM.
- A new download opens the drawer automatically. Escape or the button closes it.
- Each row has its actions: Pause/Resume and Cancel while running, Show in Finder when done, Try again when failed or cancelled. Clicking a finished row opens the file.
- The Browser only shows the button when `penkra.browser.downloads` exists.

### Local Production registry trust (operator, 2026-10-27)

Installed Production's `app.asar` embeds an empty registry key. Registry-installed
Apps consequently fail policy verification on activation; Apps without registry
release metadata are not subject to that check. The release environment's public
trust key verifies the live signed production policy. `02b16e07e` adds missing-key
and built-bundle checks to local packaging; the real packaging command rejected
both missing configuration and a stale unkeyed bundle. A fresh desktop build
with the release key passes the embedded-key check. A local signed 0.14.6 test
zip was built with the pinned Apps 0.2.10 package; an independent extraction
confirmed that the actual packaged `app.asar` contains the configured trust
anchors. This does not prove runtime App activation. Production has not been
replaced, and installed-app validation remains open. Update only under rule 3.

### P35. "New thread" does nothing while viewing a thread created this session (operator, 2026-10-27; seen after cutting off a thread's first turn)

**Cause (planner, code; not yet reproduced):**
- `useHandleNewThread` asks `resolveThreadBootstrapPlan` whether the focused thread is still a local draft. `shouldReuseActiveDraftThread` (`lib/threadBootstrap.ts:139`) only checks that a draft record exists for this folder. It ignores `promotedTo`, so a draft already promoted to a server thread counts as "still a draft".
- In that case the plan is `route`, which returns the current thread id without navigating. The click does nothing.
- The draft record is never removed:
  - `markPromotedDraftThreads` runs on `thread.created` (`routes/__root.tsx:457`).
  - The only caller of `finalizePromotedDraftThreads` is `reconcilePromotedDraftFromThreadDetail` (`__root.tsx:94`), and nothing calls that.
  - Records only disappear when startup prunes them, which is why older threads work.
- Expected: every thread created in the current session shows the bug, not only ones whose first turn was cut off. The implementer confirms this before fixing.

**Fix:**
1. One rule: a local draft identity ends when the server confirms the thread (`thread.created` row). That event finalizes it, removing the draft-thread record but keeping any composer text (`finalizePromotedDraftThread` already does exactly this).
2. `shouldReuseActiveDraftThread` and `getDraftThread` callers treat a record with `promotedTo` as not a draft.
3. Delete the unused `reconcilePromotedDraftFromThreadDetail` and `detailThreadHasStarted`.
4. Test: create a thread, send (or send and Stop), click New thread → a fresh draft opens. Same after reload.

**P35 review addendum (2026-10-28):** `applyThreadCreationResponse` in `lib/threadCreatePromotion.ts` also receives an authoritative server thread and currently only marks the draft. Finalize on that confirmed response as well as the `thread.created` event, with an idempotent shared operation so either can arrive first or the event can be missed. Preserve composer state and folder mappings for unrelated drafts. Cover response-first, event-first, duplicate delivery and a confirmed `created: false` response, plus the send/stop and reload scenarios above. Do not finalize a draft on a failed or unavailable create. Check the existing create-and-send and saved-prompt paths before changing the promotion boundary.

**Pure-logic reproduction (2026-10-28):** invoking the current `resolveThreadBootstrapPlan` with a matching active draft whose `promotedTo` is already the current thread returns `kind: "route"` for that same thread. This confirms the candidate selection defect, not the end-to-end UI symptom or its frequency; the required real create/send and Stop reproductions remain open.

`getDraftThreadByFolderId` already excludes records with `promotedTo`; `getDraftThread` still returns them. Preserve the former behavior while auditing the latter's callers.

**Browser-harness attempt (2026-10-28):** the existing `creates a fresh draft after the previous draft thread is promoted` test manually clears the draft after promotion, so it does not reproduce P35 as written. Removing that manual clear and running the single test with Playwright Chromium did not reach the scenario: the chat composer failed to mount and the harness timed out. The manual-clear change was reverted; resolve the harness or reproduce in Dev before claiming the UI defect reproduced or fixed.

**Q55 acceptance (2026-10-29):** The operator’s exact create → Stop first turn → New thread path passed in the same Dev folder with GPT-6 Luna Low. The new empty draft had a different route, and the stopped Thread remained separately listed. P35 closes under the Q55 decision; evidence: `docs/qa/p35-dev-check-20261029.md`. This is not a pre-fix reproduction or packaged Production validation.

### P45. Phone backend live: migrate, deploy, start the relay, then pair a real iPhone (operator approved option A, 2026-10-30)

**Why:** a physical iPhone can't reach the Dev Mac's loopback services (Q64). Acceptance on real hardware uses the real path: the App Store build of the phone app, the operator's account, Production Penkra (which has had the phone link since the 2026-10-30 update), and `api.penkra.com` and `relay.penkra.com`. Dev iteration stays on the Simulator with the local stack (Q51); nothing changes there.

**Measured 2026-10-30:**
- `GET https://api.penkra.com/v1/devices` and `/v1/pairings` return 404, and `relay.penkra.com` doesn't answer. Its DNS already resolves to `49.13.149.60`, the same host as the API.
- The last migrate run was 2026-09-16 (batch `0057_playbooks`–`0058_playbooks_hardening`), and the last deploy 2026-10-27. Pending migrations: `0059_remote_devices`, `0060_remote_pairing_revocation`, `0061_app_project_permanent_delete_grant`. They are additive only: new tables, triggers and conditional grants; nothing existing is altered. Planner-reviewed.
- `.github/workflows/deploy.yml` builds only the main compose file. `compose.relay.yml` (the relay service, port 3013, `VIRTUAL_HOST`/`LETSENCRYPT_HOST relay.penkra.com`, health `/health`) isn't part of any deploy.

**Steps, in order.** The operator approved this batch and this deploy; any other migration or service needs a new approval.
1. **Wire the relay into deploy** (backend commit `Deploy: include the relay service`): `deploy.yml` builds and starts with `-f docker-compose.yml -f compose.relay.yml` (or the exact base file name `deploy.yml` uses). Its health loop also waits for `relay` healthy and prints its logs on failure, like `penkra-backend`. Push.
2. **Migrate:**
   - run `ops/prepare-migration-batch.sh 0059_remote_devices 0061_app_project_permanent_delete_grant migration-batch.psql` locally and note the printed batch SHA-256;
   - dispatch `migrate.yml` with `migration_start=0059_remote_devices`, `migration_end=0061_app_project_permanent_delete_grant` and that SHA;
   - its "Verify migrated schema" step must pass. Add `public.devices` and `public.device_pairings` to its required-tables list in the same step-1 commit.
3. **Deploy:** dispatch `deploy.yml` on `main`. **Check:**
   - `GET /v1/devices?kind=mac` returns 401 (the route exists and requires auth; without `kind` the route answers 400 before auth), not 404;
   - `https://relay.penkra.com/health` returns 200;
   - a WebSocket upgrade on `/v1` with `Penkra-Relay-Version: 1` and no device token returns 401 (without the version header, 426).
4. **Pair on the real iPhone 13:**
   - in Production Penkra, Settings → Phone → turn on access (sign in if asked);
   - on the iPhone, install the current `penkra-app` build. TestFlight isn't set up, so use a direct device install from Xcode with **Release** configuration, signed with the team. Release builds ignore every local-endpoint override, so it uses `api.penkra.com` and `relay.penkra.com`. Keep the installed app's data, by updating in place rather than deleting the app;
   - sign in with the operator's account, choose the Mac, and approve the code on the Mac.
5. **Acceptance on the device:**
   - the thread list loads;
   - open the 100-line thread at the newest message (P41);
   - send a message and see it on the Mac;
   - a question can be answered from the phone;
   - Stop works;
   - a push notification arrives with the phone locked;
   - VoiceOver reads the timeline in order.

   Record the results in `docs/qa/physical-iphone-20261030.md`.
**Deploy retry (Q66, planner 2026-10-30).** The step-3 deploy (run `41122375877`) failed before building anything because of the wrong compose base file name (`docker-compose.yml` instead of `compose.yml`). It's fixed in backend `50f94c0`, and `docker compose -p penkra-backend -f compose.yml -f compose.relay.yml config --quiet` passes on the runner. The migration batch 0059-0061 **succeeded**, including schema verification. **Retry the deploy once** on `50f94c0` or later; it's the same operator-approved deploy, so no new approval is needed. The step-3 checks are unchanged. If it fails again, stop and report.

**Backend CI is red, separately from the deploy** (runs since 2026-10-27; latest `50f94c0`). `pnpm local:migrate` in the CI database step reads `~/Penkra_Dev/.penkra/dev-runtime.json` (`ops/local-database-credentials.mjs` via `ops/run-local-migrate.mjs`), which only exists on a Dev Mac. **Fix:**
- `local-database-credentials.mjs` uses an explicit `PENKRA_LOCAL_DATABASE_URL` when it's set, and otherwise the Dev runtime file as today;
- `ci.yml` sets `PENKRA_LOCAL_DATABASE_URL: postgresql://penkra:penkra_local_password@127.0.0.1:5434/penkra_local`, the same URL `test:playbooks:integration` already uses, on the `local:migrate` step.
- Commit: `CI: migrate the disposable database without Dev runtime files`. CI must be green before P45 step 4.

6. **If a step fails:**
   - **failed before changing production** (no migration applied, no container rebuilt or recreated, no DNS or data change), **and** the cause and fix are mechanical and checked on the runner before retrying (a wrong file name, a wrong argument format): fix it, record it in the step's QA doc, and retry that step **once** without asking;
   - **anything else**, including a second failure of the same step or any failure after production changed: stop at that step and report in section Q. Don't roll back the migrations: they're additive and harmless unused. **Phone-app bugs found during step 5 aren't step failures (planner, 2026-10-30, after Q68–Q72):** diagnose them read-only, fix them in `penkra-app` with a test, install the signed Release in place, record them in the QA doc, and continue. Stop only for a change to Production itself (backend, relay, database or the Mac app), data deletion, or a real design decision. To take the relay down, stop just the `relay` service with compose `stop relay`.

### P44. Production updater: one committed, reviewed helper instead of an agent-written one (planner, 2026-10-29)

**Why:** the last four updater runs all stopped in preflight (`…014014`, `…212225`, `…213024`, `…213758`). Each run the Codex agent writes or adapts its own launch/readiness/rollback helper and then judges it. Each run finds a different gap, and fixing the prompt only moves the gap. Production is safe: nothing was quit or changed, and it runs the P37 build. But the update can't converge this way. The helper must become ordinary reviewed code.

**Decision:**
1. **Commit `scripts/production-update/helper.py`**, Python 3.9, standard library only. Start it from `~/Penkra/.penkra/updates/20261026-230544-692108/updater.py` and `finalize.py`, the helper of the last normal successful update, and bring it up to the full rule set:
   - **Logs:** track each log by `(st_dev, st_ino)`; on an identity change, read from byte 0; same-inode shrinkage is a hard failure (Q58).
   - **Backup confirmation:** watch `userdata/state.sqlite.backups/` and require both the new directory entry and the `database.migration.backup_ready` line naming the same path.
   - **Launch:** launch detached (`start_new_session=True`, output to a file), then re-verify the app and backend PIDs and `/status` after the helper exits.
   - **Rollback:** one path for every failure after the swap. Quit the candidate, restore the old bundle, and restore the exact app-created backup only if migrations committed (the step-6 rules in the current prompt).
   - **Timing:** no sleeps, polling or guessed deadlines. Event-driven (kqueue, process exit, HTTP readiness) as today's prompt requires.
2. **Rehearsal mode, run once now and on every helper change:** `helper.py --rehearse <dir>` runs the whole transaction against copies:
   - a copied `.app` in a scratch `Applications` folder;
   - a scratch `PENKRA_HOME`, with the database from the §3.0 snapshot;
   - each failure branch forced in turn: the candidate failing to start, the migration failing after the backup, and the helper exiting before re-verification. Each must end with the old app running and the database equivalent to before (criterion under Q60 below).

   Record the results in `docs/qa/production-updater-rehearsal-20261029.md`. This is a release tool's own check and doesn't count against the P36 test budget.
3. **The agent only runs it.** `scripts/update-production-agent.py` stops asking Codex to write or adapt helpers. It runs `helper.py` with the candidate path and reports. Codex stays only to read the report and write `report.md`. If that adds nothing, drop Codex and have `update-production.sh` call the helper directly. The implementer decides which and says so in the commit.
4. **Retry the install (Q54, operator-approved) once the rehearsal passes.** If the real run fails, the helper's own rollback has already left Production on the old build. Report it in section Q.

The helper-selection rules from Q50, Q57 and Q58 are superseded by this.

**Migration rollback, decided (Q60, planner 2026-10-29).** The helper never infers whether a migration committed; it acts on what is on disk once every Penkra process has exited.
1. **No `database.migration.backup_ready` event for this launch:** no migration started, so there is no database action. Restore the old bundle only.
2. **The marker `state.sqlite.migration-recovery.json` exists:** an attempt began and wasn't confirmed. Run the app's supported restore, `penkra-restore-migration-backup <absolute state.sqlite path>`, from the **candidate** bundle's `apps/server/dist/restoreMigrationBackup.mjs` with that bundle's Node runtime. It restores the marked backup and removes the marker (`MigrationBackup.ts:935`). Exit 0 is required; any other exit stops with `ROLLBACK INCOMPLETE` in `report.md` and touches nothing further.
3. **There was a backup event, the marker is gone (migrations committed), and the old app must come back**, because the failure came after commit: use the existing step-6 path. Move the closed database and its sidecars to `failed-db/`, copy the exact backup named by this launch's `backup_ready` event into place, then run a read-only `PRAGMA integrity_check`. The old app can't open a newer schema, so this is required, not optional.
4. **Nothing is ever deleted.** `failed-db/` and all backups stay.

**Migration without a backup: fail closed before quitting Production (Q63, planner 2026-10-29).** Measured (`MigrationBackup.ts:832-851`): a canonical-forward migration continues **without** a backup when there isn't room for one, and logs `backupOutcome: "skipped-insufficient-space"` with no `backup_ready`. The helper must never let that happen in Production.
1. **Preflight, before Production is asked to quit:**
   - read Production's highest `effect_sql_migrations.migration_id` read-only (`file:…state.sqlite?mode=ro&immutable=1`);
   - read the candidate's highest migration id from its bundle (the migration list in `apps/server/dist`);
   - **if the candidate's is higher** (a migration will run), require free space on the userdata volume ≥ the size of `state.sqlite` plus `state.sqlite-wal`. That is the same input the app's own backup space check uses (`requiredBytes`). If it isn't met: `PREFLIGHT FAILED`, naming the bytes needed and available. Nothing is quit.
   - **if they're equal**, no migration will run, the backup question doesn't arise, and it's branch 1.
2. **During the run:** a `skipped-insufficient-space` log line, or any `Continuing canonical forward migration without a pre-migration backup`, is a hard failure. Stop the candidate and report `ROLLBACK INCOMPLETE: migration ran without a backup`. Don't start the old app against the upgraded database. In this state Production is the candidate build, left stopped.
3. **Today, measured read-only:** Production is at migration 215 and the candidate's latest is 215, so no migration will run and the install is branch 1. Free space is 2.9 GiB, which doesn't matter for this install. The preflight check above still ships in the helper.

**Rehearsal storage, decided (Q62, planner 2026-10-29).** The disk has 6.1 GiB free, and `~/penkra-rehearsal` holds about 55 GiB of scratch copies of Production data: `p44-isolated-20261029` 35G, `p40-20261029` 7.8G, `p37-20261029` 7.5G, `opencode-image-budget` 1.8G, `run-8` 1.5G, `composer-png-dev` 0.9G.
1. **"Nothing is ever deleted" means Production's `userdata` and its backups only.** Rehearsal folders are disposable copies, and they hold private chats, so they shouldn't linger.
2. Once each folder's results are written in its `docs/qa/` file, move the folder to the Trash with `trash <dir>`, never `rm -rf`. Do that now for all six listed folders. They are finished: P37 is installed, P40 has landed, and the P44 exploratory runs are recorded under Q61. Copy any small `*.md`/`*.json` evidence that `docs/qa` cites into `docs/qa/evidence/` first.
3. **The P44 failure-branch rehearsals use the committed v214 fixture** `apps/server/src/persistence/fixtures/pre-migration.sqlite` (380 KB) as the scratch database, not the 3.9 GiB snapshot. Migration 215 runs on it, so branches 2 and 3 get real, tiny backups. Full-size behaviour is already proven by the §3.0 snapshot rehearsal (P37: 604 threads, matched per message). Each branch's scratch folder goes to the Trash once its result is recorded.
4. Tell the operator that emptying the Trash frees the space; the planner relays this.

**Rehearsal criterion, corrected again (Q61).** Normal startup legitimately writes to the database: provider installations, thread items and the search index all changed with no migration. So a comparison against the pre-launch dump is wrong. Compare against what each branch promises, measured **after the helper's database action and before the old app is relaunched**:
- **Branch 1 (no backup event):** there was no database action, so writes by the candidate's normal startup are expected. Require `PRAGMA integrity_check` = `ok`, the highest migration id unchanged, and no marker.
- **Branches 2 and 3 (restore):** the restored `state.sqlite` must equal the exact backup that this launch's `backup_ready` event named: the same `sqlite3 .dump` SHA-256 as that backup file, `integrity_check` = `ok`, the highest migration id equal to the backup's, and no marker.
- **All branches:** after the old app relaunches, `/status` is ready with `migration.status=ok`. The old app's own later writes are not compared.
The forced-failure rehearsals must cover branches 1, 2 and 3. Force branch 2 with a scratch migration that throws after the backup.

### P43. Build verifier: no 5-second controller handshake deadline (planner, 2026-10-29)

**Seen:** the local candidate build (`docs`, commit `549b4c3b1`) stopped once at `scripts/verify-desktop-app-controller-bundle.ts:49-52`: "App controller handshake timed out" after a fixed `5_000` ms. The same verifier passed when rerun, and the build passed on retry. That is a guessed deadline failing under load, the same class as P39 (rule 0.5).

**Fix (one commit, `Step P43: controller verifier waits for ready, startup-error or exit`):**
- in `waitForControllerReady`, delete the `setTimeout`/`clearTimeout` and the "handshake timed out" message;
- it settles only on the child's `ready` message, its `startup-error` message, its `error`, or its `exit`, all of which it already handles;
- a controller that hangs without exiting is visible as a build that doesn't finish, and Ctrl-C stops it;
- check the rest of the file (`waitForControllerResult` and any other `setTimeout`) the same way and remove guessed deadlines there too.

**Check:** run the candidate build twice while the Mac is busy; neither fails at the controller verifier.

**Implemented and checked (2026-10-29):** `16e898001` removes both controller deadlines. The standalone controller verifier, typecheck, lint, and retained suite passed. Two local signed macOS arm64 builds completed under concurrent machine load, including the desktop build and controller verifier; their logs are `/tmp/penkra-p43-build-one.log` and `/tmp/penkra-p43-build-two.log`. No Production update was performed.

**Not changed:** `verify-packaged-desktop-startup.ts --timeout-ms` belongs to the release smoke test, which already exists in the release flow, and stays as it is.

**The new local candidate (`../penkra-desktop-mac-stage-PcDPty`) is not installed.** Installing it in Production needs the operator's go-ahead, through 5.A, the same as P37.

### P42. Find: no 3-second cut-off; results stream in (planner, 2026-10-29)

**Operator decision (2026-10-29): option (a).** Keep P42 as built: find results stream, with no deadline and no timeout message. This supersedes decision 3b for find. Nothing changes in code, and the candidate build may be installed (Q54).

**Seen:** `d680ff2b2` ("Step E (find): show timed-out search surfaces") adds the copy "Some views timed out" / "Search timed out in some views". That's UI copy that came from no design, on top of an existing guessed deadline: `apps/web/src/lib/find/findCoordinator.ts:45` `DEFAULT_SEARCH_TIMEOUT_MS = 3_000`, raced in `searchSurface`, which breaks rule 0.5.

**Design (planner, done in `ChatSearchBar.tsx`):**
- the counter shows `n / N results` as soon as any view has answered, with a small spinner beside it while other views are still searching;
- with no results yet: "Searching…"; once every view has answered with none: "No results";
- Previous and Next are enabled whenever N > 0, even while views are still searching;
- no timeout copy anywhere.

**Coordinator (implementer):**
1. Delete `DEFAULT_SEARCH_TIMEOUT_MS`, `searchTimeoutMs`, the race and the `error` field in `FindState`.
2. Each surface's `search` result updates state as it settles. Add its count to the ordered results by surface order; `total` grows; `current` keeps the active hit. `pending` is true while any surface of this generation hasn't settled.
3. The first settled surface with hits activates its first hit, as today. Later surfaces never move the active hit.
4. A surface that never answers leaves `pending` true for that query only. The next query (a new generation) or closing the bar discards it, the same as today's generation check.
5. Revert the "timed out" strings from `d680ff2b2`; the planner's `ChatSearchBar` change replaces them.

**Check:** with an App tab whose find never answers, results from the transcript appear immediately, Enter moves between them, and the spinner stays until the query changes.

**Verification question (implementer, 2026-10-29):** P42 is implemented in `68430fd06` and the controlled coordinator check passes. Current non-test `useOptionalFind` registrations are the transcript, file diff, and rendered right-dock DOM; `createPdfFindSurface` has no caller, and I found no registration connecting a hosted App tab’s find operation to the global coordinator. Please specify whether P42 also requires wiring hosted App/PDF search into global find, or whether the never-answering surface should be injected only as a diagnostic fixture. Evidence: `docs/qa/find-streaming-20261029.md`.

### P41. Phone timeline scroll position: decided design, experiments stop (planner, 2026-10-29)

**Why now:** `docs/qa/mobile-network-path-20261029.md` records about 30 trial builds over four hours, all with the bottom-anchored `ScrollView` (`penkra-app/PenkraMobile/App.swift:506-524`). Two problems remain:
- the first open lands short of the newest row (a 30-row fixture stops near row 26–27, and not repeatably);
- loading an older page moves the visible text (y≈418 → 655) in the baseline and in every variant.

Both come from the same root: SwiftUI's `LazyVStack` *estimates* off-screen heights, so any position measured from the bottom of a lazily laid-out list is a guess until every row above has been measured. More anchor tweaks won't fix that. **Stop the experiments**; build this design.

**Design: an inverted timeline.** Newest is at offset 0, so nothing ever has to be measured to find it.
1. **Reverse the timeline.** The `ScrollView` content lists items newest-first. Flip the scroll view with `.scaleEffect(x: 1, y: -1)` and flip each row back the same way, so the screen reads oldest at the top and newest at the bottom. Delete all three `.defaultScrollAnchor(.bottom, …)`, the `ScrollViewReader`, the `"end"` marker, the `.task` `scrollTo` and the `.onChange(last.id)` `scrollTo`.
2. **Opening:** the offset is 0, which is the newest row, exactly, every time, with no measurement.
3. **Older pages** append at the end of the reversed content, which is visually above. Appending past the current offset never moves what is on screen. Trigger the next older page when the last (oldest) item appears (`.onAppear` on it), as today's boundary does.
4. **New rows while reading history:** insertion at index 0 would push the view.
   - Track "at newest" with `.onScrollGeometryChange(for: Bool.self) { $0.contentOffset.y <= 1 }`. While at newest, insert normally: you stay at the newest row.
   - While scrolled away, keep new rows in a pending buffer, not in the rendered list, and show a pill at the bottom edge above the composer: "↓ N new". It uses the existing small capsule style (`T.surface` background, `T.fg` text, 13pt medium).
   - Tapping it, or scrolling back to offset 0, merges the buffer and scrolls to offset 0 with the default animation.
   - Streaming text that grows the newest row while you're at newest stays pinned automatically at offset 0.
5. **Short conversations** sit at the bottom: wrap the reversed content in a frame with `minHeight` equal to the scroll container's height and `alignment: .top`. In flipped space that is the visual bottom. This matches the desktop.
6. **Accessibility:** a flipped container reverses VoiceOver order. Give the rows `.accessibilitySortPriority` equal to their chronological index, so VoiceOver reads oldest to newest. Context menus and text selection work on the flipped-back rows unchanged.
7. **Keyboard:** keep `.scrollDismissesKeyboard(.interactively)`. When the composer grows, the content stays put at offset 0.

**Check on the iOS 26.3.1 simulator and the 30-row and 100-line fixtures, three cold launches each:**
- the first open shows the newest row fully above the composer;
- with a 15 s delayed older page, the visible bubble's y doesn't change after insertion;
- while scrolled up, a new message shows "↓ 1 new" and the view doesn't move; tapping the pill lands on it;
- a short chat sits at the bottom;
- VoiceOver reads in chronological order.

**Built by the planner (2026-10-29, `penkra-app` the commit `Phone: inverted timeline (P41)`).** Two additions: the boundary row keeps its height after the last page, and the flipped edge effects are disabled and the timeline is clipped to its frame. Checked on the iOS 26.3 simulator: it opens at the newest row; an older page lands with no movement; a short chat sits at the bottom. Still for the implementer: the "↓ N new" pill with a live Mac, VoiceOver order, and three cold launches on the 100-line paired thread. The intermittent blank timeline (`75a3c2094`) is a separate issue and stays open.

**Identity correction (2026-10-29):** `penkra-app` commit `c0cbf82` keeps the same `final-<turnID>` identity while the answer streams and after it settles, removing the specific frozen-boundary identity transition found in review. The simulator build and retained Xcode test plan passed (37 tests, no skips). One isolated 30-row preview opened at Row 30; its accessibility tree was chronological. The live pending-pill check, paired 100-line cold launches, and VoiceOver spoken order remain open. Evidence: `docs/qa/p41-implementation-review-20261029.md`.

**Live follow-up (2026-10-29):** The paired 100-line thread opened at newest on three cold launches. A live exchange initially exposed a viewport shift; `penkra-app` commit `283fa47` freezes the timeline boundary before arrivals. With that build, a same-scale before/after check showed the same history line at the same position, the pending pill appeared, and tapping it revealed the new messages. The retained iOS plan passed 37 tests. VoiceOver spoken order and broader event ordering remain unverified; a separate `CancellationError` notification also needs a correlated reproduction. Details: `docs/qa/p41-implementation-review-20261029.md`.

### P40. "Cannot route thread … because no persisted provider binding exists" is back (operator, 2026-10-29)

**Not fixed before.** The earlier item (the provider-error table, row "PS `1990`") only replaced a string match on this message with a typed `Option`. It classified the error; it never removed its cause.

**Seen (Production `server.log`):**
- thread `c53cde4d-…` (Claude) went `running → ready` at 17:35:47 UTC, then logged nothing;
- at 18:35:49 a delivery of 4 combined messages logged `provider.delivery.prepared` and `wire_input`, then failed in `ProviderService.sendTurn` with this error;
- no stop, retirement or `native_termination_unconfirmed` line was logged for the thread in between.

**Cause (code):**
- `cleanCore/turnDispatch.ts:77-105` decides whether to start a session from `provider.listSessions()`. `ProviderService.listSessions` (`ProviderService.ts:2131-2156`) returns every **adapter** session, whether or not a persisted binding exists.
- `sendTurn` routes only through the binding (`resolveRoutableSession`, `:1339-1362`).
- When the adapter still holds a session but the binding is gone, dispatch skips `ensure` and `sendTurn` fails. Three paths remove the binding: `:419` `retireNativeContinuation`, `:1503` a failed replacement, `:1927` stop.
- Which path removed it here isn't proven, because binding removal isn't logged.

**Fix, revised after Q53 (planner 2026-10-29). Withdrawn: the lock across dispatch, and disposing "orphan" sessions.** The implementer's evidence gives the cause:
- Claude idle stop marks the adapter context `stopped`, but leaves it in `sessions`.
- `ClaudeAdapter.listSessions` (`ClaudeAdapter.ts:5118`) still returns it, while `hasSession` (`:5121-5125`) excludes it.
- After the 30-minute idle stop (17:35 + 30 min = 18:05), dispatch saw the stopped entry in `listSessions` and skipped `ensure`. `sendTurn` then found no binding, and the live-adapter fallback (`ProviderService.ts:1346-1358`) found no live session.

Commit: `Step P40: dispatch uses the same routability as sendTurn`.
1. **One definition of "has a session".**
   - Every adapter's `listSessions` returns only sessions that `hasSession` would report: for Claude, filter out `context.stopped`. Check OpenCode and Codex for the same mismatch and align them the same way.
   - `turnDispatch.ts:77-79` replaces the `listSessions()` lookup with a new `ProviderService.isRoutable(threadId)` that runs the exact checks of `resolveRoutableSession`: the binding plus `adapter.hasSession`, or no binding but a live adapter during startup, which `:1346-1358` documents. `false` → `ensure`.
2. **No lock; the existing idle hold covers the race.** Run the routability check, `ensure` and `sendTurn`/`steerTurn` inside `runIdleSensitiveProviderWork(threadId, …)` (`:504-523`). It already cancels a pending idle timer and waits for a running idle stop before the work, and it isn't a semaphore, so the inner `ensure`/`sendTurn` calls are unaffected. Expose it as `ProviderService.withIdleStopHeld(threadId, effect)` for dispatch. The binding, runtime-event and native-retirement locks stay exactly as they are.
3. **No disposal of sessions without a binding.** The startup window is legitimate. Item 1 makes stopped contexts invisible, which is the real defect.
4. **Every binding removal is logged:** `provider.binding.removed {threadId, provider, path: "stop"|"retire"|"replacement-failed", reason}` at `:419`, `:1503` and `:1927`, so the next occurrence names its path.
5. **The failed messages:** the 4 combined messages are already kept as failed (D2) and go out with the next send. No migration or data change is needed.
6. **Check in Penkra Dev:**
   - start a Claude thread and let it idle-stop (set `threadSessionIdleMs` low through the existing option in a Dev-only run). Confirm `listSessions` no longer returns it, then send: it starts a new session and delivers;
   - send exactly as the idle timer fires: the send waits for the stop, then ensures and delivers;
   - force `retireNativeContinuation`, then send: it delivers, and `provider.binding.removed path=retire` is logged.

### P39. `penkra app publish` fails on a busy Mac: guessed deadlines and a torn result file (operator, 2026-10-29)

**Seen:** `penkra app publish --directory …/readaloud/dist --visibility public` failed twice. The first time with "Unexpected end of JSON input"; the second with `App integration phase "tab-open" exceeded 10000 ms.` The App itself is fast; the Mac was under load.

**Cause (measured):** publish first runs the App in an isolated test host. That harness breaks rule 0.5 (no guessed numbers or polling) in four places:
- `apps/desktop/src/appTestHostPhases.ts:5`: every host phase has a 10 s wall-clock deadline, from `electron-ready` through `tab-open` and `diagnostics-read` (`appTestHost.ts:42-136`); `runtime-stop` gets 5 s and the evidence write 2 s (`:159-168`). On a loaded machine a healthy phase simply takes longer.
- `apps/server/src/appDeveloperTools.ts:39`: a 30 s limit on the whole test.
- `apps/server/src/appDeveloperTools.ts:9,155`: polls `result.json` every 25 ms (`APP_TEST_HOST_RESULT_POLL_MS`) and waits a guessed 250 ms for exit.
- **The JSON error:**
  - the host writes `result.json` with a plain `FS.writeFile` (`appTestHost.ts:164,178`);
  - when the 2 s write deadline fires mid-write, the `.catch` path writes the file a second time over the first;
  - the server then reads it whole (`appDeveloperTools.ts:41`), and a half-written file gives "Unexpected end of JSON input".

**Decision:** the test waits for the event that means "done", not a clock.
1. Delete `appTestHostPhases.ts` and `withAppTestPhaseTimeout`. `runHostPhase` keeps only its start, complete and failed diagnostic lines; it no longer sets a deadline. Each phase completes or fails on its own promise.
2. **Write the evidence once, atomically:** write `result.json.tmp`, `fsync`, then `rename` it to `result.json`. Do this exactly once, in a single `finally`, with the success or failure result. Delete the second write in `.catch`. Then `process.exit`.
3. **Server: no polling, no limits.** In `spawnAppTestHost`:
   - wait for the child's `exit` event, then read `result.json`. The rename guarantees the file is complete or absent;
   - delete `APP_TEST_HOST_RESULT_POLL_MS`, `APP_TEST_HOST_EXIT_GRACE_MS`, the poll interval, the 30 s timer and the `timeoutMs` input;
   - a missing `result.json` after exit means "The App integration host exited (code N) without a result" and includes the host's diagnostic tail.
4. **A hung App is visible and cancellable:**
   - forward the host's `[penkra-app-test] phase=… state=start|complete` lines to the publish activity, so it shows "Opening the App tab…" while waiting, not a frozen spinner;
   - cancelling the command (Ctrl-C, or stopping the activity) kills the host process tree and removes the profile, the same cleanup as today's timeout path.
5. **Check:**
   - publish `readaloud` while the Mac is busy (for example during a Penkra build): it succeeds, and the activity shows each phase;
   - with an App whose tab never becomes ready, the activity stays on "Opening the App tab…" until you cancel, and cancelling leaves no `penkra-app-test-*` profile and no host process.

### P38. Auto-steer settings: "Conversations" in General (operator, 2026-10-29)

**Today:** a message to a running thread is queued until the turn ends (`apps/server/src/cleanCore/threadQueue.ts:22` `planSend`). It steers only when the sender asks:
- in the composer, ⌘↩ (`ChatView.tsx:5826-5832`);
- for agents, `now` on `penkra_send_message` (`AgentGateway.ts:342,386`).

**Decision (operator):** two server settings in a new General → **Conversations** group, both **off by default**. When on, a plain send to a running thread steers instead of queueing.

**Design (planner, done):** `apps/web/src/components/settings/conversations-section-shared/ConversationsSectionShared.tsx`, with a story at `Settings/Sections/Conversations`. The implementer wires it and doesn't restyle it.
- **"Steer my messages":** composer sends. The description names the shortcut that does the other thing: off → "Press ⌘↩ to steer one anyway"; on → "Press ⌘↩ to queue one instead".
- **"Steer messages from other threads":** agent sends that come from another Penkra thread.

**Wiring:**
1. `packages/contracts/src/settings.ts` `ServerSettings`: add `conversations: { steerComposerMessages: boolean, steerThreadMessages: boolean }`. Both decode to `false`.
2. **Server decision.** In the send path, before `planSend`, a message whose `dispatchMode` is the default `"queue"` becomes `"steer"` when all of these hold:
   - the thread is running;
   - its queue is empty, so queued messages keep their order;
   - the provider supports native steer. OpenCode, or a different account selected, stays queued: auto-steer never interrupts. An explicit `now`/⌘↩ keeps today's interrupt-and-deliver.
   - the setting for the message's origin is on: `user` → `steerComposerMessages`, `agent{…}` → `steerThreadMessages`.
3. **Explicit choices still win: three send modes (replaces the earlier wording; Q52).** `dispatchMode: "auto" | "queue" | "steer"`:
   - `"auto"`: the default for a plain send. The server applies the setting for the message's origin (item 2): native steer if allowed, otherwise queue. It never interrupts.
   - `"queue"`: always queue (today's plain send).
   - `"steer"`: forced. Today's `now` semantics stay, including interrupt-and-deliver where native steer isn't available.
   - **Composer:** ↩ always sends `"auto"`. ⌘↩ sends the opposite of the setting: setting off → `"steer"` (forced, today's ⌘↩); setting on → `"queue"`. The composer reads the setting from the same settings query, with no extra request.
   - **Agents:** `penkra_send_message` without `now` → `"auto"` (the thread setting decides); with `now` → `"steer"`.
   - `planSend` takes the resolved mode: `"auto"` resolves to `"steer"` only when item 2's conditions hold, else `"queue"`. `"steer"` and `"queue"` are unchanged. A missing `dispatchMode` from an older client means `"auto"`.
4. **General page** (`SettingsGeneralPage.tsx`): render `ConversationsSectionShared` first, above "Open with". Read and write through `serverQueryKeys.settings()` and `server.updateSettings({ conversations: … })` with the same optimistic pattern as `SkillsSettingsPanel.tsx:63-91`. `disabled` stays true while the settings query hasn't loaded.
5. **Phone:** sends from the phone are `user` origin and follow `steerComposerMessages`. No phone UI.
6. **Tool description:** update `AgentGateway.ts:326` so agents know a busy target may steer by the owner's setting, and that `now` still forces it.
7. **Check in Penkra Dev:**
   - with both off, behaviour is unchanged;
   - with "Steer my messages" on, ↩ during a Codex turn shows the message joining that turn (`steered` result), and ⌘↩ queues it;
   - on an OpenCode thread ↩ queues;
   - a thread-to-thread send steers only with the second switch on.

**Dev checks (2026-10-29):** The default queue, Codex plain-send steer, opposite shortcut, phone send, and thread-to-thread switch behavior were observed with GPT-6 Luna Low. OpenCode's unsupported-provider fallback was observed using Beam Free: the follow-up queued and started separately. Both switches were restored to off. Details and the temporary Git workaround are in `docs/qa/mobile-pairing-environment-20261028.md`.

### P37. Opening Apps fails: "No trusted Penkra registry signing key is configured" (operator, 2026-10-29)

**Cause (measured).**
- `apps/desktop/src/appRegistryClient.ts:781-785`: the client trusts the registry signing keys embedded at build time, `__PENKRA_REGISTRY_TRUSTED_KEYS__` from `PENKRA_REGISTRY_TRUSTED_KEYS` in `apps/desktop/tsdown.config.mts:10`.
- When that is empty and the API isn't `localhost`, it throws.
- Public releases are fine:
  - `release.yml` runs in the `desktop-release` environment, whose variable `PENKRA_REGISTRY_TRUSTED_KEYS` (set 2026-08-14) holds the key below;
  - the installed `/Applications/Penkra.app` 0.14.6 has `kid` `6066d5fcc9993e30` in `dist-electron/main.js`.

  (Correction: an earlier draft said the variable was missing. That came from a repo-level `gh variable get`, which doesn't see environment variables.)
- Only builds made on this Mac leave the key empty, because the variable exists only in that GitHub environment. That means Penkra Dev, which is where the error appears.
- The key itself is public: `https://api.penkra.com/.well-known/penkra-registry-keys.json` serves `{"kty":"OKP","crv":"Ed25519","alg":"EdDSA","use":"sig","kid":"6066d5fcc9993e30","x":"t6kp1Hx74jr8zPXB1pCdFyHfwvTagzERrXhAjQL_cec"}`.

**Decision: commit the public key. No bypass and no local signing key.**
- Signature checks on Apps stay on in every build; P36 keeps tests for exactly this (`appRegistryTrust`, `appRegistryClient`, `requiredRegistryAppBootstrap`).
- A public key needs no secrecy, so a build-time secret was the wrong place for it.
- The existing loopback path (a local backend at `localhost` serving its own `/.well-known` key) stays as it is for local registry development.

**Changes (one commit, `Step P37: embed the registry trust anchor`):**
1. New `apps/desktop/registry-trust-keys.json` holding exactly the array of the one key above.
2. `apps/desktop/tsdown.config.mts`: `registryTrustedKeys` = `PENKRA_REGISTRY_TRUSTED_KEYS` if set (an override for a rotation in progress), else the contents of `registry-trust-keys.json`. Read it with `readFileSync` next to the config; a missing or empty file fails the build.
3. `.github/workflows/release.yml` keeps the environment variable. Extend its check step (lines 171-210) so it fails unless the variable's keys equal `apps/desktop/registry-trust-keys.json`, so the two can't drift. Match `scripts/release-smoke.ts:280-291` and `scripts/build-desktop-artifact.ts:735,925` to the file. `scripts/verify-desktop-registry-trust-anchors.ts` reads the file when the variable is unset.
4. `.env.example:9`: say the variable is an optional override and the default is the committed file.
5. **Rotation:** to add a new key, put it into the file next to the old one, ship it, and drop the old key one release later. Document this in two lines in `docs/` beside the release docs.

**Check:**
- `bun run --cwd apps/desktop build`, then `bun scripts/verify-desktop-registry-trust-anchors.ts` passes with the variable unset.
- In Penkra Dev, signed in, open Apps: the catalogue loads and an App installs or opens with no `APP_COMMAND_FAILED`.

**Pinned Apps source without a checkout (Q48, planner 2026-10-29).** `scripts/build-desktop-artifact.ts:873-907` requires a working tree whose `HEAD` is `required-apps.lock.json`'s `sourceCommit` (`93b2ae9a…`), which conflicts with P36's one checkout. Change the builder to read the commit straight from git objects instead. One commit: `Step P37 (build): package required Apps from the pinned commit`.
1. **Locate the repository:** `PENKRA_REQUIRED_APPS_REPOSITORY` (renamed from the source-path variable; it now names the repo root) or the sibling `../penkra-apps`. Delete the `.release-inputs/penkra-apps` candidate path.
2. **Make sure the commit exists:**
   - `git -C <repo> cat-file -e <sourceCommit>^{commit}`;
   - if it's missing, `git -C <repo> fetch origin <sourceCommit>`, then check again;
   - if it's still missing, fail with "Pinned required Apps commit <sha> is not available in <repo>".
3. **Extract:** `git -C <repo> archive --format=tar <sourceCommit> apps | tar -x -C <stage>/required-apps-source`, with the stage temp dir from `--keep-stage`/the build stage, and pass `<stage>/required-apps-source/apps` to `packageLockedAppDirectory`. The working tree's branch and state no longer matter. Delete the `rev-parse HEAD` equality check.
4. **Keep** the existing `appId`/`slug`/`version`/`packageDigest` comparison. It proves the extracted bytes are exactly the locked release.
5. **Check:** rerun `--local-sign --keep-stage` with `penkra-apps` on `main` at `6673d2d1`. The build gets past this step and the package digest matches `a541ff96…`.

**Production is down; recovery and the updater fix (Q49, planner 2026-10-29; corrected with the operator).**

**What happened:**
- The operator installed the downloaded public 0.14.6 build (CDHash `71b78051…`) over the local build at 01:08, to try to get past the registry-key error (P37). It wasn't needed.
- The local build from 2026-10-26 had migrated the database to **215**. The public build only knows migrations up to 213/214 and refuses a newer database ("Database schema migration … is newer than this Penkra build"), so the backend exits 1 at every start.
- Correction: an earlier version of this section blamed a Squirrel `ShipIt` job, and its fixes are withdrawn: no ShipIt removal, no feed change for local builds.

**Data is intact.** `state.sqlite` hasn't changed since 07:06; the failing starts exit before writing. The rehearsal on the 07:06 snapshot passed (604 threads, 846,197 items). `main` has no migration after 215, so the P37 candidate opens this database without migrating.

**Updater failure.** The agent ran `/opt/homebrew/bin/codex` 0.157.1, which rejects the operator's model `gpt-6.1-terra` ("not supported when using Codex with a ChatGPT account"). The model is right; the binary is old. Penkra itself runs Codex 0.163.0 from `~/Penkra/.penkra/userdata/provider-runtimes/codex/versions/0.163.0/bin/codex`.

**Steps:**
1. `scripts/update-production-agent.py:35`. Order of preference:
   1. `PENKRA_UPDATE_CODEX_BIN`;
   2. else the highest version directory under `~/Penkra/.penkra/userdata/provider-runtimes/codex/versions/*/bin/codex` (compare as versions, not strings);
   3. else `shutil.which("codex")`.

   Don't pass `-m`: the operator's `~/.codex/config.toml` model stays in charge. Log the chosen binary and its `--version` at the top of `run.log`. Commit: `Step P37 (updater): run the agent with Penkra's pinned Codex`.
2. Install the already-verified P37 candidate (`../penkra-desktop-mac-stage-R1XL9b/app/dist/mac-arm64/Penkra.app`) through the updater. Quit the broken app first.
   - The rollback app for this run is the public build, which can't open a 215 database. So if the candidate fails, **don't** relaunch it.
   - Stop and write the outcome into section Q. Don't restore any backup: no migration runs.
3. **Checks:** the P37 checks above (`/status` `migration.status=ok`, Apps opens, an existing Thread shows its history).

**Updater preflight failure (Q50, planner 2026-10-29).** The agent writes its launch/readiness monitor from scratch on every run. In run `20261029-014014-570246` it failed its own preflight, so nothing was touched. The 2026-10-26 run, with the same prompt, succeeded with a 313-line `updater.py` (`~/Penkra/.penkra/updates/20261026-230544-692108/updater.py`; `report.md` = "UPDATE OK"). Rebuilding a verified monitor every time is the weak point; reuse it.
1. `scripts/update-production-agent.py`, while building the prompt (line ~45):
   - find the newest earlier update folder whose `report.md` starts with `UPDATE OK` and that contains `updater.py`;
   - add one paragraph to the prompt: "A helper from the last successful update is at <path>/updater.py (and finalize.py if present). Copy it into this folder as the starting point, adapt only the candidate path, app paths and this run's recovery instructions, then run the required preflight (HTTP-worker wake, directory-event exercise, rotation handling, post-helper exit check) against the copy. Don't write a new monitor unless the copied one fails preflight; then report why."
   Commit: `Step P37 (updater): reuse the last verified updater helper`.
2. Rerun the updater once with the same candidate and the existing no-rollback recovery paragraph. Production stays down until this succeeds; nothing else changes.
3. **If preflight fails again,** write the exact failing preflight check and its output into section Q. Don't run a third attempt.

**Helper selection, corrected (Q57, planner 2026-10-29).** The Q50 rule "reuse the newest successful helper" picked run `20261029-014331-945079`. That was the one-off recovery whose prompt contained "For this recovery only… do not restore a backup or relaunch the old app", so its helper has no rollback.
1. `scripts/update-production-agent.py:73`: choose the newest earlier run whose `report.md` starts with `UPDATE OK` **and** whose `prompt.md` does **not** contain `For this recovery only`. Today that is `20261026-230544-692108/updater.py`, which has the normal rollback paths.
2. Write the chosen folder and the reason into `run.log` at the top.
3. Leave the prompt's preflight requirements unchanged: the copied helper must pass them, including the rollback, rotation and post-helper recovery branches, before anything is quit or swapped.
4. Retry the Q54 install once (operator-approved). If preflight fails again, write the failing branch into section Q; don't run a third attempt.

**Log monitor, decided (Q58, planner 2026-10-29).** The retry's preflight refused because the copied monitor might miss lines "when a file is truncated and regrows before the next read".

**Measured: Penkra never truncates its logs in place.** `packages/shared/src/logging.ts`:
- appends with `appendFileSync` (`:24`);
- rotates by `renameSync(file, file.1)` (`:15`);
- rewrites by writing a temporary file and then `renameSync(temporary, file)` (`:122-133`).

Every reset of `desktop.log`/`server.log` therefore gives the path a **new inode**. Same-inode truncation and regrowth can't happen.

**Steps:**
1. `scripts/update-production-agent.py` adds one paragraph to the prompt:
   "Penkra's logs are append-only and are replaced only by rename (`packages/shared/src/logging.ts`). Track each log by `(st_dev, st_ino)`. When the identity at the path changes, read the new file from byte 0. In the same identity, a size below the read offset can't occur. Treat it as a failed run (`PREFLIGHT FAILED`, nothing quit), not as a case to handle. Exercise the identity-change path in preflight by renaming a scratch log and recreating it. Don't require a same-inode truncation test.
   For the backup event, also watch `userdata/state.sqlite.backups/` for the new file and require both the directory entry and the `database.migration.backup_ready` line naming the same path."
2. **One more attempt is authorized** (planner, superseding Q57's "no third attempt" for this specific correction). Any other preflight failure goes back to section Q, and this time it's final.

**Then get Dev and local Production running on `main` (operator, 2026-10-29: "get Penkra app updated / running").**
1. **Order:**
   1. the P36 deletion-and-wiring commit (tree committed; `bun typecheck`, `bun lint`, `bun run test` pass);
   2. the P37 commit;
   3. restart Penkra Dev on `main` (P36 step 1.5 A launchers);
   4. a local Production update from `main` through 5.A only. No public release, version bump or push. Run it with `PENKRA_REGISTRY_TRUSTED_KEYS` unset, to prove the committed file is used.
2. **After installing, check:**
   - `/status` reports `migration.status=ok`;
   - Apps opens without `APP_COMMAND_FAILED`;
   - an existing Thread opens with its history.
3. **Report:** the source SHA, the updater report path, and the three checks.
4. **If the rehearsal or any check fails,** don't install. Write the failure into section Q.

### P36. One checkout, and a test suite of only the tests that are truly needed (operator, 2026-10-28)

**Why:**
- ~920 test files and ~190k lines, about 70% of the product code's 272k. They cost time on every change and keep breaking in ways unrelated to the product (e.g. `MessagesTimeline.test.tsx` cannot load in this environment).
- Work is also spread over worktrees: this one on `main`, `penkra/` on an old detached commit, and two prunable ones in `/private/tmp`.

**The bar:** a test exists only if both hold:
- a bug there would be **invisible until it damages something** (corrupt or lost data, a silent hang, a security hole, a broken provider after a version bump);
- neither the type checker nor using the app would catch it.

Everything else is covered by types, by the planner's UI review in Storybook and the real app, or is not needed.

**Order and transition (planner, 2026-10-28; answers the implementer's ordering question).**
- Rule 0.6 in its new form (kept suite must pass, no tests outside the P36 list) takes effect **when step 5 lands**.
- Until then the previous commit rule applies, with one exception: the step 1 preservation commits below.
- The order is:
  1. Step 1: preserve, then consolidate.
  2. Step 2–5 as one deletion-and-wiring change.
  3. Then finish P35, the mobile work, and the rest, under the new rule.

**Step 1: preserve uncommitted work, then one checkout (implementer, first).**
1. **Preserve each worktree's uncommitted work as a commit where it already is.** No stash, no patch files, no new branches.
   - **On a branch** (e.g. backend `feat/playbooks-backend`, `mobile-client-auth`): commit on that branch, in that worktree. The branch already keeps the work safe, and committing there mixes nothing.
   - **On `main`:** commit on `main`.
   - **Detached HEAD:** commit there, then tag it `archive/wip-<repo>-<worktree>` (rule 0.2 allows local `archive/*` tags) so the commit can't be lost when the worktree is removed.
   - **Commit format:** one commit per topic, as it is, tests included: `WIP (P35): …`, `WIP (mobile 7.x): …`. The message states what is unfinished and whether typecheck and lint pass. They need not pass, and tests are not run. These commits are local and never pushed (rule 0.2).
   - **Plan:** `TODO.md` goes in its own commit, on whichever checkout holds it.
   - **Generated files are not work and are never committed.** Before the check, each is handled as follows (and listed to the operator with its size):
     - **Build output** (e.g. the 366 MB Xcode build directory, `dist/`, `DerivedData`): deleted. If git shows it, its pattern goes into that repo's `.gitignore` in its own commit (`Chore: ignore <pattern>`).
     - **Untracked `node_modules` symlinks:** deleted (the package manager recreates them on install), and `node_modules` added to `.gitignore` if missing.
     - **Test screenshots and other test output:** deleted, and their output folder added to `.gitignore`. Their tests are deleted in step 3 anyway.
     - **Nested registered worktrees** (e.g. scratch worktrees inside a repo folder): these are worktrees, not artifacts.
       - Apply rule 1 above to each: commit its uncommitted source where it is, or tag it if detached.
       - List it, merge it or mark it abandoned per step 2, then `git worktree remove` it.
       - Their own build output and `node_modules` are deleted with them.
     - **Unsure whether a file is generated:** treat it as work. Commit it as `WIP` and say so in the list.
   - **Check:** afterwards `git status` is clean in every worktree. The implementer lists to the operator each worktree with its commit or tag.
**Step 1.0: inventory, measured and decided by the planner (2026-10-28).** Every worktree and every local branch in every repo is listed below with its decision, so nothing is left to judge.

- **Measured against `origin/main` after `git fetch`.** Local `main` is behind it in three repos (backend by 10, apps by 115, website by 3), so `origin/main` is the true base.
- **Each repo's first merge** is `git merge --ff-only origin/main` into local `main` (apps: `git merge --no-ff origin/main`, because local `main` has one local commit).
- **Pushing:** fetching is allowed; nothing is pushed (rule 0.2).
- **"Landed":** the branch's change is in `origin/main`, found by its PR title or because its added code is present there.
- **Decisions used below:**

| Decision | Meaning |
|---|---|
| **delete** | `git branch -D`; its commits are already reachable from `origin/main`, or its content is identical there |
| **archive** | `git tag archive/<repo>/<branch> <branch>`, then `git branch -D` |
| **merge** | `git merge --no-ff <branch>` into `main`, resolved as stated |
| **port** | `git cherry-pick -x <commits>` onto `main`, resolved as stated |
| **remove** | `git worktree remove <path>` (clean); for paths that no longer exist, `git worktree prune` |

- **Tests in ported or merged changes:** they are classified and deleted in P36 step 3 like all others.
- **If the state changes:** a ref whose tip differs from the SHA recorded at the time of merging, or a conflict this table does not name, stops that one item and goes to the planner. The rest proceed.

**Desktop `penkra`** (local `main` = `origin/main` + 92 local commits; only `main` and `archive-design` exist):

| Ref / worktree | State | Decision |
|---|---|---|
| `main` @ `penkra-worktrees/release-0143` | holds all current work; `TODO.md` dirty | commit `TODO.md` (`Plan: …`); this `main` is the result |
| `penkra/` (detached `b4eda1eba`, 2026-10-09 "WIP snapshot before branch cleanup") | clean; pre-squash history, already tagged `archive/qa/all-candidate-20260916` | `git -C penkra checkout main` after `release-0143` is removed, so `penkra/` becomes the one checkout; no port, because it predates the 2026-10-23 re-root |
| `archive-design` (`/private/tmp/archive-design`, missing) | unrelated pre-squash history; last commits superseded by `settings/pages/archive/` | archive; prune |
| `/private/tmp/r143` (detached `445bc9b8c` = tag `v0.14.3`) | missing | prune |
| `penkra/.release-inputs/penkra-apps` | a **`penkra-apps`** worktree, detached `93b2ae9a` (in apps `origin/main`), clean | remove (from `penkra-apps`) |

**Backend `penkra-backend`:**

| Branch | State vs `origin/main` | Decision |
|---|---|---|
| `main` (worktree `.penkra/scratch/project-incremental-catchup`) | 10 behind | remove that scratch worktree; in `penkra-backend/` check out `main` (after `feat/playbooks-backend` is committed), then `--ff-only origin/main` |
| `codex/app-project-concurrency`, `codex/canvas-snapshot-read-performance`, `codex/canvas-trash-count-safety`, `codex/canvas-trash-root`, `codex/faster-folder-listing`, `codex/fix-snapshot-upload-grants`, `feat/playbooks-backend-main`, `fix/registry-thread-send` | no commits ahead | delete; remove their worktrees (`.penkra/scratch/canvas-snapshot-read-performance`, `.penkra/scratch/canvas-trash-root`, `~/Desktop/Workspace/PenkraHQ/Base/penkra-backend-thread-send`) |
| `fix/account-session-failure-status`, `fix/canvas-folder-realtime`, `fix/registry-published-metadata`, `service/restart-policy-r716x` | content identical in `origin/main` (PRs #16, #18, #29, #30) | delete; remove `~/Desktop/Workspace/PenkraHQ/Base/penkra-backend-restart-r716x` |
| `codex/canvas-architecture-rev4`, `codex/canvas-library-storage-20260906` | landed: #13, #15, schema handshake and migration-on-open present (`CANVAS_SCHEMA_MIGRATION_REQUIRED`, `assertCanvasSchemaSession`), path input present; its MinIO CI commit is superseded by SeaweedFS | archive |
| `feat/app-members`, `fix/account-profile-registry-contract` | landed (#11 + #12, #19) | archive |
| `mobile-client-auth` (worktree `penkra-backend-mobile-client-auth`) | +6, merges clean; adds migrations `0059`, `0060` | **merge first** |
| `feat/playbooks-backend` (worktree `penkra-backend/`) | +6. Landed: `feat(playbooks)` (#28), SeaweedFS CI fix (`084ae8c`), auth fix (#30). New: local-dev WIP `15bc132`, `5a8a28a` SeaweedFS preallocation, `9377b7b` ignore scratch | **merge second**; one conflict, `.github/workflows/ci.yml` → take `main`'s version |
| `fix/canvas-permanent-delete-permission` (worktree `.penkra/scratch/canvas-permanent-delete-permission`) | +2, **not landed, and needed**. Canvas on `main` calls `POST /projects/:id/move-to-new-folder` (`canvas/src/canvas-api.mjs:131`), which the backend lacks. The runtime role lacks `DELETE` on `app_project.project` (`0044` grants only `project_update`, `project_snapshot`), so permanent document delete fails | **merge third**, merges clean. Then one commit renames `drizzle/0057_app_project_permanent_delete_grant.sql` → `0061_app_project_permanent_delete_grant.sql`: `0057` is taken by `0057_playbooks.sql`, and `0059`/`0060` by mobile. Before committing, confirm the migration runner orders by filename (`meta/_journal.json` stops at `0022`) |
| `codex/canvas-readonly-state-release` | +1 (`7ad4dd4`). **Correction 2026-10-28: not needed.** No Canvas on `main` (0.2.83 onward) calls `GET /projects/:id/state`; only the unreleased 2026-09-05 parallel baseline did. The implementer already ported it as `4994640` "Add non-opening App project state reads" | `git revert --no-edit 4994640` (unused route and option = dead code, rule 0.4); then archive the branch |
| `.penkra/scratch/*` folder copies | not source | deleted once their worktrees are removed |

**Apps `penkra-apps`** (main checkout today is `~/Desktop/Workspace/PenkraHQ/Base/penkra-apps-open` on `main`; the workspace folder `penkra-apps/` is on `feat/playbooks-app`):

| Branch(es) | State | Decision |
|---|---|---|
| `main` @ `~/Desktop/…/penkra-apps-open` | `origin/main` is 115 ahead; local has 1 commit, `f8ed8e34` WIP (mail), a new `mail/` App | in that checkout: `git merge --no-ff origin/main`, then remove that worktree (and its 3 nested `.penkra/scratch` worktrees, all clean) and check out `main` in the workspace `penkra-apps/` |
| the 26 no-commits-ahead branches (`codex/app-updates-20260821`, `codex/canvas-0.2.87-large-document-startup`, `codex/canvas-0.2.88-collection-cache`, `codex/canvas-greeting-root`, `codex/canvas-native-component-integrity`, `codex/canvas-progressive-assets`, `codex/canvas-snappy-collections`, `codex/canvas-trash-count-safety`, `codex/canvas-trash-root`, `feat/canvas-tab-presentation-20260923`, `feat/playbooks-app-main`, `fix/canvas-0.3.1-integration`, `fix/canvas-component-property-parity`, `fix/canvas-conditional-text-fill-review`, `fix/canvas-design-system-parity`, `fix/canvas-extract-chat-parity`, `fix/canvas-icon-chunk-render`, `fix/canvas-instance-gap-inheritance`, `fix/canvas-overflow-consistency`, `fix/canvas-path-image-ref-emoji`, `fix/canvas-single-build-cache`, `perf/canvas-viewport-scene`, `qa/canvas-full-sideload`, `release/canvas-0.2.97`, `release/canvas-0.3.0-20260923`, `review/canvas-open-pr-consolidation`) | in `origin/main` | delete |
| every `codex/canvas-*-2026090[5-9]`, `codex/canvas-luna-*`, `codex/canvas-release-0.2.72`, `codex/mobile-flow-fix-20260907`, `codex/canvas-architecture-rev4`, `release/canvas-0.2.83`, `codex/canvas-complete-{mobile,web,docformats}-20260909` (with worktrees `~/Penkra/canvas-parallel-20260909/*`, all clean) | the September parallel Canvas effort at Canvas ≤ 0.2.83, released as "Release Canvas 0.2.83 (#8)". `main` is Canvas **0.3.13** | archive; remove the 4 `canvas-parallel-20260909` worktrees |
| `codex/canvas-authoring-validation`, `codex/app-operation-guides`, `fix/canvas-public-readme`, `release/canvas-0.2.85`, `fix/canvas-workapp-hydration-lag`, `feat/canvas-component-variant-sets`, `codex/canvas-hide-rulers`, `release/canvas-0.3.1-20260924`, `codex/canvas-documents-rename` (#19), `fix/canvas-live-font-fidelity` (font-generation code present), `fix/canvas-pr-consolidation` (#33; lines present), `fix/explorer-path-handler` (#7) | landed | delete; remove the `canvas-documents-rename` worktree |
| `fix/canvas-frame-title` | landed (#54); extra commit ignores `node_modules`, already in `main`'s `.gitignore` | delete |
| `fix/canvas-sharing-operation-shape` | +1 (`42603972`), **not landed**: `sharing.list`/`sharing.add` on `main` still return raw API rows. Cherry-pick conflicts in `canvas/src/operations.mjs`: `main` added `saveSnapshotBestEffort` directly above `sharing.list` | **port by hand** (no cherry-pick), one commit `fix(canvas): project sharing grants to the declared operation shape (from 42603972)`. In `canvas/src/operations.mjs`, keep `saveSnapshotBestEffort` unchanged and replace only the `sharing.list` and `sharing.add` handlers with exactly the code below. Drop the commit's `operations.test.mjs` change (P36) |
| `codex/canvas-structural-startup`, `investigate/canvas-interaction-latency`, `codex/canvas-live-load-diagnostics`, `fix/canvas-startup-performance` | WIP investigations on Canvas forked 2026-09-14…21 (45–84 commits behind). One deletes `canvas/src/migrations.mjs`; one adds a 234k-line generated bundle | archive, **not merged**: they would regress current Canvas. Any finding still wanted is redone on current Canvas as its own plan item. Remove their worktrees |
| `codex/explorer-pdfjs-viewer` | +1 (`d83fd212`, PDF.js rendering); landed: `main` ships `explorer/vendor/pdf-runtime.mjs` and `pdf.worker.min.mjs` in Explorer 0.2.15 | delete |
| `codex/explorer-0.2.15` | 0.2.15 released on `main` (`9891fa48`); its WIP `1e4fb829` reverts `openResource` to the older `tab.navigate` path | archive, not merged |
| `feat/playbooks-app` (workspace `penkra-apps/`) | +32. Canvas part (Sept 4–13) superseded by `main`; Explorer identical to `main`; **Browser 0.2.14 newer than `main`'s 0.2.7**; Playbooks on the branch is a superset of `main`'s #36 (every `main` line present, commands namespaced `playbooks runs …`); holds my downloads design | **merge** `git merge --no-ff feat/playbooks-app`, then resolve **every** path exactly as in the table below (dry-run conflicts: 74 under `canvas/`, plus `AGENTS.md`, `README.md`, `apps/INSTRUCTIONS.md`, `apps/README.md`, `apps/design/README.md`, `browser/design/README.md`, `playbooks/{INSTRUCTIONS.md,app.js,operations.js,penkra-app.json}`, `simulator/design/README.md`) |
| `/private/tmp/canvas-before-spacing`, `/private/tmp/penkra-apps-canvas-030` (`release/canvas-0.3.0-20260923`), `/private/tmp/penkra-explorer-0215-release` | missing; their commits are in `origin/main` | prune |


**Sharing port, exact result** (`canvas/src/operations.mjs`, after `saveSnapshotBestEffort`; `sharing.remove` unchanged):

```js
function operationGrant({ id, email, status, accountId, createdAt }) {
  return { id, email, status, accountId, createdAt };
}

runtime.operations.handle("sharing.list", async ({ documentId }) => {
  const grants = await api.listGrants(documentId);
  return { items: grants.items.map(operationGrant) };
});
runtime.operations.handle("sharing.add", async ({ documentId, email }) =>
  operationGrant(await api.grantAccess(documentId, email)),
);
```

**`feat/playbooks-app` merge, exact resolution** (`restore` without overlay also removes files absent from the source, so a whole directory matches one side exactly):

| Path | Result | Command |
|---|---|---|
| `canvas/**` | `main`'s, entirely | `git restore --source=main --staged --worktree -- canvas` |
| `explorer/**` | `main`'s | `git restore --source=main --staged --worktree -- explorer` |
| `mail/**` | `main`'s (exists only there) | none |
| `browser/**` | branch's, entirely | `git restore --source=feat/playbooks-app --staged --worktree -- browser` |
| `playbooks/**` | branch's, entirely | `git restore --source=feat/playbooks-app --staged --worktree -- playbooks` |
| `simulator/**`, `apps/design/README.md` | branch's (same Canvas-authority meaning as `main`, newer wording) | `git restore --source=feat/playbooks-app --staged --worktree -- simulator apps/design/README.md` |
| `AGENTS.md`, `README.md` | `main`'s. Its planning-authority section is identical to the branch's, and its Canvas-authority wording already replaces Pencil | `git restore --source=main --staged --worktree -- AGENTS.md README.md` |
| `apps/INSTRUCTIONS.md` | branch's, plus `main`'s paragraph appended at the end of its "Apps list is the source of truth" section: "Use `apps open --slug <installed-slug>` to open an installed App in the current Thread. Use the slug returned by `apps list`." | restore from the branch, then add that paragraph |
| `apps/README.md` | branch's, plus `main`'s bullet "- `TODO.md` names the current authoritative Canvas document for the App's UI and lifecycle states." in its list of App files | restore from the branch, then add that bullet |
| `.gitignore` and any other path | git's automatic merge result; a conflict in any path not in this table stops the merge and goes to the planner | none |

Then `git commit` (`Merge feat/playbooks-app: Browser 0.2.14, Playbooks, downloads design`).

**Website `penkra-website`:** `mobile-client-auth` = `origin/main` (3 commits ahead of local `main`).
- `--ff-only origin/main`;
- delete the branch;
- remove the `penkra-website-mobile-client-auth` worktree.

**iPhone `penkra-app`:**
- `main` holds 62 local commits not on `origin` and stays as it is.
- `mobile-client-auth` is already in `main` → delete it.

**`penkra-node`, `penkra-app-expo`:** `main` only, clean. Nothing to do.

**Merge order per repo:** as listed above; across repos, any order. P36 step 1.3 (one checkout) follows only after every row is done.

**Unrelated history (no merge base with `main`).** Desktop `main` was re-rooted at the squashed release commit `4587a81a1` (0.14.6). A branch with no merge base, such as `archive-design` with 3,553 commits from the original `f194c9661` "Monorepo electron init", carries that **pre-squash history**.
- It is **never merged**: `--allow-unrelated-histories` would graft 3,553 old commits and duplicate the whole tree.
- Instead:
  1. Tag its tip `archive/<branch>` (rule 0.2) and delete the branch.
  2. List only its commits newer than the re-root (author date after `4587a81a1`'s) in the inventory. The planner decides for each one: re-apply onto `main` (`git cherry-pick`, one commit per source) or drop.
- `archive-design` is decided:
  - it has no commits newer than the re-root (2026-10-23). Its last two (`0a2c392e0`, `02dbc22cd`, 2026-10-10, "Design mock: Settings Archive page") are superseded by `settings/pages/archive/` on `main`;
  - **drop** them, tag `archive/archive-design`, delete the branch.

2. **Then merge into `main`, one source at a time**, per the consolidation rules below (list to the operator first).
   - **Where:** run merges in the worktree that has `main` checked out.
   - **If no worktree of a repo has `main`:** after step 1 leaves that repo's own workspace folder clean, check out `main` there (e.g. `penkra-apps`, currently on `feat/playbooks-app`). Git allows a branch in only one worktree, so `main` is never checked out twice.
   - Each branch or `archive/wip-*` tag is merged with `git merge --no-ff`, so each source stays one identifiable merge commit and work is never mixed.
   - Merge order: oldest divergence first.
   - Conflicts are resolved in favour of the newer intended design; anything unclear goes to the planner before that merge is committed.
   - A source the operator calls abandoned is not merged; its `archive/*` tag keeps it.
3. Each repo's own workspace folder (`penkra/`, `penkra-apps/`, `penkra-backend/`, `penkra-website/`, …) checks out `main` at the result. For desktop this means `penkra/` replaces `penkra-worktrees/release-0143`. Then remove the other worktrees:
   - `git worktree remove` for each;
   - `git worktree prune` for the prunable `/private/tmp` ones.
   - Delete branches other than `main` after they are merged and listed.
   - Update `.claude/launch.json` paths to `penkra/`.
4. **WIP tests are not special.** The tests added in the WIP commits go through the same step 3 classification as every other test. Any `NEEDED` assertion moves into a kept file; the rest are deleted. After step 5, P35 and the mobile work are finished with no tests beyond the kept list.

**Step 1.5: remnants outside git (planner, measured 2026-10-28 14:00).** `git worktree remove` deletes only tracked files, so ignored and untracked files stay behind. Every leftover in and around the workspace is listed below with its action, and nothing else is touched.
- **Actions:**
  - **trash:** `trash <path>` (macOS `/usr/bin/trash`). It stays recoverable until the operator empties the Trash. Never `rm -rf`.
  - **move:** `mv` to the stated place.
  - **keep:** leave untouched.
- **Before acting:** send the operator the list (path, size, action) and wait for their yes, per the consolidation rules.
- **Order:** A to I, as written.
- **If a path changed since this measurement** (new files dated after 2026-10-28 14:00, or different contents), stop that row and ask the planner.

**A. Repair Penkra Dev first: it is broken now.**
- The three launchers (`/Applications/Penkra Dev.app`, `Penkra Dev 2.app`, `Penkra Dev 3.app`) and `~/Penkra_Dev/.launcher/workspace.json` all have `desktopRoot` = the removed `penkra-worktrees/release-0143`.
- The Dev supervisor failed at 13:55:
  - `failure.json`: "A shared Penkra Dev service exited unexpectedly".
  - `launcher.log`: `failed to load config from …/release-0143/apps/web/vite.config.ts`.
  - A Dev 2 launch then re-created the empty `release-0143/apps/desktop/.electron-runtime/instances/2`.
- **Steps:**
  1. Quit every Penkra Dev instance.
  2. In `penkra/`: `bun install`, then `bun run dev:desktop:install-app`. This installs instances 1–3 and rewrites `workspace.json`, discovering the sibling `penkra-backend`, `penkra-website` and `penkra-apps` folders.
- **Check:**
  - `workspace.json` `desktopRoot` ends in `/penkra`.
  - `grep -c release-0143` on each launcher's `Contents/MacOS/*` prints 0.
  - Penkra Dev opens.
  - `~/Penkra_Dev/.launcher/status.json` is not `failed`.
- Do A before B, so nothing re-creates the old folder.

**B. The old checkout `penkra-worktrees/release-0143`** (7.3 GB, no longer a git repo):

| Path | Measured | Action |
|---|---|---|
| `CLAUDE.md`, `KEYBINDINGS.md`, `.mise.toml`, `required-apps.lock.json`, `src/` (empty); the 1,929 non-generated files under `apps/` | byte-identical to `penkra/` | trash |
| `apps/*/node_modules`, `dist`, `dist-electron`, `.turbo`, `.astro`, `tsconfig.tsbuildinfo` | build output | trash |
| `apps/desktop/.electron-runtime/instances/2` | empty, made by the broken Dev 2 launch (A) | trash |
| `.penkra/scratch/browser-download-qa` (92 KB) | P34 native download fixtures, synthetic data; P34 is still open | move to `penkra/.penkra/scratch/browser-download-qa`; trash when P34 closes |
| `.penkra/scratch/p4-rehearsal` (3.2 GB) | `state.sqlite` is a full copy of Production (590 threads), kept only "until combined P0–P6 QA"; that work shipped in 0.14.4–0.14.6 | trash **first**: it is private data |
| `.penkra/scratch/o-live-verify` (864 MB) | a Dev home with provider state and six OpenCode databases | trash |
| `.penkra/scratch/release-0144` (1.6 GB, 90k files) | `git archive` of `0f0eec136` (in tag `v0.14.4`) plus dependencies | trash |
| `combined-0144-candidate`, `composer-model-priority`, `p0-restore`, `tool-output-p0`, `stream-steer-regressions` (≈1.7 GB) | signed local 0.14.4 candidate builds and logs; every source commit is in `v0.14.4`; durable evidence is in `docs/` | trash |
| `p3-native`, `p4-render-boundary`, `p5-native-power` (incl. a Chromium profile), `queue-index-20261009`, `release-0144-verification`, `remote-lifecycle`, `toast-center`, `performance-20260908`, `crash-20261018-0835`, `local-file-access-0145`, `stage-folder-hotfix`, `p26-production`, `explorer-k-probe`, and the empty `codex-frame-repro`, `p25-catalog`, `opencode-gateway-plugin`, `provider-contracts`, `providers-bump` | finished investigations, ≤ 8.4 MB each; their conclusions are in `docs/` and commits | trash |

Then `trash penkra-worktrees/release-0143`.

**C. The rest of `penkra-worktrees/`:**

| Path | Measured | Action |
|---|---|---|
| `gateway-turn-baseline-wip-20261009.tgz` (44 KB) | pre-squash QA scripts and a diff, superseded by the 0.14.6 re-root | move to `penkra/.penkra/archive/` |
| `pruned-branches-20260926.txt`, `pruned-branches-report-20260926.md` | record of the operator-approved 2026-09-26 branch deletions (13 of 22 tips still reachable, 7 only until `git gc`, 2 already gone); not re-tagged, as that was decided then | move to `penkra/.penkra/archive/` |

Then `rmdir penkra-worktrees`. (`/.penkra/` is ignored in `penkra/`.)

**D. Ignored state inside the live `penkra/` checkout:**

| Path | Measured | Action |
|---|---|---|
| `apps/desktop/.electron-runtime/instances/*` except `1`, `2`, `3` (24 folders, ≈6.2 GB) | `Electron.app` copies for retired Dev instances 4–98; `electron-launcher.mjs` rebuilds any instance on launch | trash |
| `apps/desktop/.penkra/dev` (675 MB, last written 2026-08-12) | Dev state from before `~/Penkra_Dev`, incl. `secrets/` and `state.sqlite` | trash |
| `release/` (607 MB: 0.8.6, 0.8.7, 0.12.10, 0.13.0 zips), `.penkra/release-publish` (1.3 GB, Aug) | old release staging; every version is tagged | trash |
| `.penkra/qa` (549 MB), `.penkra/scratch/*` (2.3 GB; `lifecycle-2218` holds an original chat attachment), `.penkra/repros`, `.qa-artifacts` (26 MB) | evidence for finished September work; `docs/` keeps the conclusions and SHA-256s | trash |
| `apps/web/.vitest-attachments`, every `apps/web/src/**/__screenshots__/` | test output (P36 step 3 removes their tests) | trash |
| `.turbo`, `dist/`, `storybook-static`, `*.tsbuildinfo`, `node_modules`, `.penkra/thread-workspaces` | live build cache and app state | keep |

**Stashes:** `penkra` has 5 stashes from before the squash (2026-07-30 and 2026-08-04).
- Tag each one, then run `git stash clear`. The tags:
  - `archive/stash-20260730-pre-consolidation`
  - `archive/stash-20260804-design-qa`
  - `archive/stash-20260804-provider-icons`
  - `archive/stash-20260804-composer-chip`
  - `archive/stash-20260804-qa-state`
- They are not merged: they predate the 0.14.6 re-root.

**E. Ignored scratch in the other checkouts.** Build caches (`build`, `dist`, `.next`, `.build`, `.gradle`, `.expo`, `ios`, `android`, `storybook-static`) stay.

| Path | Action |
|---|---|
| `penkra-apps/tmp/` (153 MB), `penkra-apps/canvas/tmp/` (327 MB), `penkra-apps/canvas/output/` (68 MB, packaged Canvas 0.2.83 and PDF output) | trash |
| `penkra-backend/tmp/`, `penkra-backend/firebase-debug.log` | trash |
| `penkra-backend/.env` | keep (local secrets) |
| `penkra-app/.verification/` (15 MB, M0/M2 Tailscale-era evidence) | trash, with F |

**F. Tailscale-era phone runtime** (§7.2.11 "Local"). The phone already uses the relay, and `EmbeddedNetwork.swift` is gone. These are its remaining pieces:
- **`penkra-mobile-dev-server/`** (4.0 GB, not git):
  - a 0.14.4 snapshot of tag `archive/mobile-v1`;
  - `.mobile-dev` (2.4 GB): Headscale keys, scratch Codex credential homes, LAN homes, logs, and launchd plists (none loaded).
  - Action: trash.
- **Docker containers** `penkra-mobile-relay-dev`, `penkra-mobile-headscale-dev` and `penkra-mobile-auth-postgres` (stopped two weeks ago): `docker rm -v`.
- **`penkra-app` files that point at it:** delete `QA/start.mjs`, `QA/start-lan.mjs` and `QA/tailnet-proxy.go`, and remove the dev-server paragraphs from `VALIDATION.md`. One commit: `Chore: remove Tailscale-era QA runtime (7.2.11)`. Nothing else references them.
- **Keep until 7.3 acceptance, then remove both:** the running `penkra-mobile-e2e-20261027` container and `/private/tmp/penkra-mobile-dev-Bg9bKO` (727 MB, same E2E run).

**G. Workspace root (`00000000-…/`):**

| Path | Action |
|---|---|
| `penkra-desktop-win-stage-E4qkQ3/` (1.7 GB Windows build stage, 2026-09-14) | trash |
| `playbooks/SPEC.md`, `playbooks/examples/whatsapp-sales/` (the product contract `penkra-apps/playbooks/README.md` cites "in the workspace root") | move into `penkra-apps/playbooks/`. Change that README line to "`SPEC.md` beside this file". One commit: `Docs (playbooks): keep the product contract in the repo` |
| `playbooks/design/` (112 generator scripts and commands that drew the Canvas design; Canvas is the authority) | trash, then `rmdir playbooks` |
| `performance-audit-2026-08-28.md` (not in any repo) | move to `penkra/docs/`. Commit: `Docs: keep the 2026-08-28 performance audit` |
| agent QA output: `browser-d1.png`, `browser-fixed.png`, `canvas-*.png`, `canvas-pointer-drag.trace.json`, `canvas-real-interaction.webm`, `pb-*.png`, `playbooks-*.png`, `artifacts/`, `tmp/` | trash |
| `Samuel_Kyeremeh_Recommendation_Letter.pdf`, `listing-*.jpg`, `assets/` | keep: operator's own files |
| `.penkra/` (workspace client config and token), `.claude/`, `.pnpm-store`, `.DS_Store` | keep |

**H. Outside the workspace: not P36. Listed so none of it is mistaken for a leftover.**
- **Production:** `~/Penkra/.penkra/userdata` (172 GB) and `updates/` (862 MB) are Production (rule 0.3), and `/Applications/Penkra.app` too. Untouched. The 172 GB size is reported to the operator as its own item.
- **Dev data:** `~/Penkra_Dev/` (incl. the 379 MB `launcher.log`). Keep.
- **Other workspace folders** (`~/Penkra/qa-*`, `canvas*`, other client folders) may be registered in Production. Keep.
- **Old Desktop workspace:** in `~/Desktop/Workspace/PenkraHQ/Base/`, the `base-*` and `schoolbase-*` repos are separate projects (clean): keep. The empty `penkra/` folder there: trash.
- **Background jobs:** launchd `com.penkra.workapp.local.*` (8 jobs). Keep.
- **Temp files:**
  - In `/private/tmp/`: `penkra-signin-qa-FR90u1`, `penkra-mobile-dev-x4Vs7y`, `penkra_prepare.py` and `penkra_refine.py`: trash.
  - `/private/tmp/penkra-501` (correction, Q2): keep. It is the live app command-pipe directory (`apps/desktop/src/appCommandPipeServer.ts:169`, `/tmp/penkra-<uid>`), shared by Production and Dev; its sockets are owned by the running apps.
  - The `$TMPDIR/penkra-*` folders (empty, managed by the OS): keep.

**I. Git state still open:**
- The backend revert of `4994640` from step 1.0 is not done yet: `penkra-backend` `main` is still at `4994640`.
- **Remote branches** are left alone: deleting them is a push, which needs the operator's approval. `origin` still has 31 (desktop), 30 (apps), 15 (backend) and 1 dependabot (website).
- **Local `main` exists only on this Mac.** It is ahead of `origin/main` by 94 (desktop), 62 (penkra-app), 36 (apps) and 19 (backend). Rule 0.2 forbids pushing, so the operator is told this risk.

**Step 1 done when:**
- `penkra-worktrees/` no longer exists.
- A's checks pass.
- `.claude/launch.json` has no `release-0143`.
- In every repo:
  - `git worktree list` shows one line;
  - `git branch` shows only `main`;
  - `git stash list` is empty;
  - `git status` is clean.
- The operator received the list with the total reclaimed (≈30 GB).

**Step 2: the kept suite.** Exactly these files, plus the release smoke test:

| Area | File | Protects |
|---|---|---|
| Phone link wire | `apps/server/src/remoteLink/relayProtocol.test.ts` | relay message format |
| | `remoteLink/pairingProtocol.test.ts` | pairing handshake and its keys |
| | `remoteLink/tunnelCodec.test.ts` | tunnelled request/response encoding |
| | `remoteLink/wsTextChunks.test.ts` | Noise messages ≤ 65,535 bytes, chunk split |
| | `remoteLink/wsTextReceiver.test.ts` | reassembly, ordering, oversize rejection |
| | `remoteLink/sendWindow.test.ts` | 4 MiB in-flight window; large files never hang the link |
| | `remoteLink/sealedPush.test.ts` | push notification encryption |
| Providers | `apps/server/integration/provider-contracts/*` (run by `providers:bump`, config `provider-contracts.config.ts`) | every method Penkra calls works on the pinned Codex, Claude and OpenCode versions (P26) |
| Data | `apps/server/src/persistence/Migrations.test.ts` | all migrations run in order on a fresh database **and on a real older database** (new: see step 4) |
| | `persistence/MigrationBackup.test.ts`, `src/restoreMigrationBackup.test.ts` | the pre-migration backup is written and restores |
| Runtime | `apps/server/src/provider/ThreadRuntime.test.ts` | start/stop state machine, including P30 |
| Security, provider contracts and silent stalls | `apps/server/src/windowsProcessEffect.test.ts` | protects process arguments and credential boundaries and keeps provider locks and cancellation from silently stalling |
| Security, data and stall prevention | `apps/server/src/codexAppServerManager.test.ts` | protects scoped credentials, process teardown, transcript continuity and native turn authority; live resume is covered by the provider contract (Q40) |
| Local auth (Q11) | `apps/server/src/wsRpc.auth.test.ts`, only "rejects an unauthorized websocket upgrade on a non-loopback bind", "does not accept a legacy query token on a non-loopback bind" and "disables the legacy loopback query token when an HTTPS public origin is configured" | nobody on the LAN can open the server's WebSocket without a session |
| | `auth/Layers/ServerAuth.test.ts`, only "logs out the current session, invalidates its websocket ticket, and preserves others" and "bootstraps a remote owner session without accepting the legacy websocket token" | a logged-out ticket and the legacy token never open a session. The other cases (accept paths, error mapping, pairing issuance, listing) break visibly: delete them and helpers only they use |
| | `apps/server/src/authEffectRoute.test.ts`, only "rejects every cookie-authenticated mutation without a trusted origin" and "rejects ambient cookie uploads without an origin and accepts explicit bearer auth" (Q16) | CSRF: no cookie-authenticated mutation or upload from an untrusted or missing origin |
| Resume (Q40) | `integration/provider-contracts/codex.contract.ts`, at its existing `thread/resume` call: change the runtime mode on resume and assert the turns sent before resume are still in the resumed thread | resuming never loses a conversation on the pinned Codex version. It runs with `providers:bump` on the real binary; delete the live case "keeps prior thread history when resuming with a changed runtime mode" from `codexAppServerManager.test.ts` |
| | `src/codexAppServerManager.test.ts`: of its resume cases, only "propagates Codex resume failure without issuing a replacement request" (Q40). Its standing-rule cases (scoped credentials, process teardown, turn authority) also stay (Q44) | a failed resume never silently starts a fresh thread in place of the user's conversation |
| Sign-out (Q45) | `apps/desktop/src/accountAuthStorageContract.integration.ts` with its `vitest.auth-contract.config.ts`, only "honors response ownership through the real SDK (signedOut=%s)" (both parameters) | a late `get-session` response never restores a revoked cookie or account after sign-out, against the pinned Better Auth Electron SDK. Root `test` script appends `&& bun run --cwd apps/desktop vitest run --config vitest.auth-contract.config.ts` (1.05 s measured). Delete its other three cases |
| Candidates approved 2026-10-29 | `providerPermissionPolicy.test.ts` (C1), `remoteLink/pushSender.test.ts` (C7), `agentGateway/diagnosticSanitizer.test.ts` (C10, C11), `agentGateway/commandSurface.test.ts` (C18), `remoteLink/devicesControl.test.ts` (C28, C29), `remoteLink/tunnelPaths.test.ts` (C31, C32). Each file keeps only its named cases | see each candidate line |
| Windows (Q46) | `apps/server/src/windowsProcessEffect.test.ts` | arguments reach the Windows shell verbatim. It skips on non-Windows hosts and runs in `.github/workflows/release.yml` on the `windows-2025` matrix entry, in a step `bun run vitest run apps/server/src/windowsProcessEffect.test.ts` placed before packaging. Rule 0.6: a platform-gated kept test may skip only on hosts that are not its platform |
| Swaps 2026-10-29 (2) | `agentGateway/Layers/AgentGateway.test.ts` (C470, C471), `remoteLink/relaySessionStart.test.ts` (C450, C451) | no gateway call without a valid, still-owning token; no relay session for an unpaired or denied phone |
| Swaps 2026-10-29 | `apps/desktop/src/electronUpdaterSecurity.test.ts` (C348), `apps/server/src/localImageRoute.test.ts` (C424, C425) | an update feed can't pick its own trusted publisher; a website or network client can't read local files |
| Consent (Q39) | `apps/desktop/src/androidSdkLicenseReviewer.test.ts`, only "answers multiple prompts only after trusted acceptance" and "enters review mode without treating it as license acceptance" | Penkra never accepts an SDK license the user didn't accept. Answering every prompt and the cancel/cleanup flows are visible: delete them |
| Security and data | only revocation, failed activation, disable and concurrent lifecycle cases | prevents blocked or disabled Apps retaining authority and rolls back failed activation |
| Security and runtime | only credential isolation, runtime flags, malformed reply and process teardown | prevents secret inheritance and retains bounded controller ownership |
| Security and runtime | only controller API boundary and cancellation | confines controller capabilities and cancels outstanding operations |
| Security and data | only atomic marker, artifact binding and failure-recording cases | rejects substituted handoffs and preserves install recovery evidence |
| Security and data | only authorization and guarded-swap cases | verifies sideload identity and keeps registry replacement guarded |
| Security | only failed-start cleanup | shuts down simulator automation after a failed start |
| Security and runtime | only loopback binding and bounded session cleanup/start cases | confines automation and prevents silent cleanup stalls |
| Security and data | only immutable package, symlink, digest and scoped cleanup cases | rejects substituted packages and prevents cleanup outside the package store |
| Security | only lifecycle, host-owned context and operation-scoped handle cases | prevents forged tab access and removes controller authority after exit |
| Security and data | only CSP, revision, mutation refusal, runtime injection, blob-range and origin/path isolation cases | confines package access and preserves streamed bytes across revisions |
| Data | only profile targeting, recovery gating and update handoff cases | blocks startup on unresolved or untrusted migration recovery |
| Security and consent | verified installation, required grants and verified rollback | preserves release verification and prevents installing without required consent |
| Silent stalls | download progress and cancellation classification | detects stalled downloads without suppressing unrelated updater failures |
| Security and silent stalls | renderer identity, scoped context calls, cancellation and timeout | prevents forged responses and bounds pending renderer operations |
| Security and data | Space isolation, package identity, retained state and corrupt metadata cases | protects installation identity and persisted state from collision or silent loss |
| Security and data | owned devices, persistence rollback and live lease cases | keeps simulator devices isolated and prevents conflicting access or lost definitions |
| Security and data | pinned release and ownership, collision and existing-package preservation cases | protects required App identity and avoids replacing installed data with unexpected bytes |
| Security, data and silent stalls | origin/header isolation, response ranges, bounded retries and download integration | prevents credential leaks and corrupted downloads, and bounds stalled transfers |
| Data and silent stalls | subscription registration and termination cases | prevents losing early stream events or leaving subscriptions silently active after termination |
| Security | target ownership, App enablement, schema validation and caller attribution cases | confines operations to their authorized App, Space and tab and validates host-facing data |
| Security, data and silent stalls | authenticated loopback shutdown, exit proof, bounded fallback and update handoff cases | protects the shutdown credential and prevents unsafe handoff or indefinitely stuck shutdown |
| Security and data | identity, credential confinement, verified downloads, policy cache and account-bound receipts | protects registry trust and prevents credentials or account receipts crossing boundaries |
| Security, consent and data | permission review, secrets, update rollback and scoped erasure cases | preserves user decisions and recoverable installation data across updates and uninstall |
| Security and silent stalls | credential authority, subscription authentication, tab scope and disconnect cancellation | confines privileged commands and cancels abandoned operations |
| Security and data | protected-value redaction, stale references, action delivery and validated uploads | prevents disclosure and unintended or falsely confirmed browser actions |
| | `auth/Layers/SessionCredentialService.test.ts`, only these (Q16) | a ticket is used once; revoked or expired sessions can't connect or stay connected: |
| | • "leaves a client unusable when renewal races explicit revocation" | |
| | • "never resumes revoked clients, another phone, or an owner credential" | |
| | • "rejects malformed session tokens" | |
| | • "consumes websocket tickets exactly once under concurrent verification" | |
| | • "interrupts every connection for a revoked session without affecting other sessions" | |
| | • "rejects connection registration after revocation" | |
| | • "interrupts revoked connections before revoke-all-except returns" | |
| | • "rejects websocket tokens once the parent session has expired" | |
| | • "interrupts an established connection when its session expires" | |
| Release | `apps/desktop` `smoke-test` (`scripts/smoke-test.mjs`) | the installed app launches; run before shipping only |

**Step 3: delete everything else, in one commit.**

**Commit shape, corrected (Q26, planner 2026-10-28).** The planner's commits `5a2329bba`, `86be943e7` and `c655fdfca` used `git commit -a`. That swept the implementer's uncommitted P36 work into `Plan:` commits:
- `5a2329bba`: `ThreadRuntime.test.ts`;
- `86be943e7`: `Migrations.test.ts`;
- `c655fdfca`: `.github/workflows/ci.yml`, the trimmed `ServerAuth.test.ts` and `wsRpc.auth.test.ts`, `apps/server/vitest.config.ts`, `package.json`.

This was the planner's mistake.
- **Don't rewrite them.** They are local, and rewriting history under concurrent work risks more than it fixes.
- **Complete P36 steps 2–5 in one final commit on top of them.** Its message names those three commits and the files they carried, so the transition reads as one change.
- **Rule 0.6 still applies to the final commit.** The kept suite must pass.
- **From now on the planner commits only with `git add TODO.md && git commit`, never `-a`.**
- Every other `*.test.ts`, `*.test.tsx`, `*.test.mjs` and `*.browser.tsx` in `apps/*` and `packages/*`, including the ~10 per-migration tests (those migrations have already run on every install).
- Test-only code nothing else imports:
  - fixtures, mocks, `TestProviderAdapter.integration.ts`, `providerService.integration.test.ts`;
  - the browser vitest configs (`vitest.browser*.config.ts`) and Playwright;
  - `test:browser*` scripts and test-only devDependencies.
  - `vitest` itself stays: the kept tests and the provider contracts use it.
- `penkra-apps` gets the same treatment, keeping `browser/downloads-model.test.mjs` only if it meets the bar. It does not, so delete it.

**Rule — deletion never loses a needed check.** Before deleting, the implementer reads each test file's assertions and classifies it as:
- `type-covered`;
- `visible-in-app`;
- `not-needed`;
- `NEEDED`.

Any `NEEDED` assertion not already covered by the kept list is moved into the kept file for its area, with no new files. The commit message lists every `NEEDED` assertion moved, and states that all other files were checked. If an area needs a test the table lacks, it goes back to the planner; the implementer does not add files.

**Vendored third-party source** (`canvas/vendor/**`) is outside P36 and stays intact (Q37).

**Desktop kept count after the 2026-10-29 rulings: 29 of 30.** That is 11 original + `wsRpc.auth`, `ServerAuth`, `authEffectRoute`, `SessionCredentialService`, `androidSdkLicenseReviewer`, `codexAppServerManager`, `accountAuthStorageContract` + 10 approved candidates + `windowsProcessEffect`. Provider contracts aren't counted; they run only on `providers:bump`.

**Kept-suite enforcement (planner, 2026-10-29). This replaces the standing rule from Q13–Q22, which is revoked.**
Under that rule the desktop kept table grew from ~12 files to 439, as rows grouped under class labels ("Security and data", "Security, data, provider contracts and silent stalls", …). Separately, the root `test` script lists 188 files. That is not the P36 suite. The planner set a rule loose enough to allow it; this replaces it.
- **Only the planner adds kept rows.** Approved means one of these:
  - a row in the original step 2 table;
  - a row whose text cites a planner answer `(Qn)`;
  - a row the planner later moves from Candidates into the table.
  Every other row in any kept table, including all rows whose Area cell is a list of classes and all rows marked `(standing rule)` in every repo, is **not approved**.
- **Candidates instead of questions.** When a case looks `NEEDED`, add one line under `### P36 candidates` (directly below this paragraph) and continue:
  - format: `- [ ] C<n> <repo>:<file> — "<case name>" — <the concrete failure it prevents that a user would not notice>`;
  - a class name alone ("security", "silent stall", "provider contract") is not a failure; name what breaks, for whom, and why nobody sees it;
  - one line per case, not per file.
  The planner rules on the whole list at each 10-minute check:
  - `[x] kept → <kept file>` if approved;
  - `[x] delete` otherwise.
  Candidates aren't questions; don't put them in section Q.
- **Where approved cases go:** into an existing approved file for their area, moving the case if needed. A new kept file only when the planner names it.
- **Budget (operator, 2026-10-29):** desktop ≤ 52 kept files in `bun run test`. `windowsProcessEffect` (release job only) and provider contracts (`providers:bump` only) aren't counted. Backend: 44 files, including the Q30 database contract (Q47). `penkra-apps` ≤ 15, others ≤ 10. The desktop and backend budgets are full: a new candidate is kept only by swapping out a weaker kept case, and the planner decides swaps. `bun run test` stays under 60 s. Going over needs the operator's approval, and the planner asks.
- **Fix now, in this order:**
  1. For every not-approved row, write its strongest cases as candidates (at most 3 per file; most files have none), then delete the file (or its other cases if it also has approved cases).
  2. The root `test` script lists only approved files.
  3. Report the counts in the commit.
- **Provider behaviour** is tested only in `integration/provider-contracts/*` against real binaries. Unit tests of adapters are not provider contracts.
- **Already-run migrations:** a case that only proves a historical migration (one already applied on every install or database) is deleted. This is the desktop per-migration rule.
- **Duplicates:** a UI-model check that duplicates a host-side guard is deleted; the host guard is authoritative.

### P36 candidates

- [x] C475 penkra:apps/server/src/auth/Layers/ServerAuthPolicy.test.ts — "uses remote-reachable policy for wildcard desktop mode" — a network-accessible desktop server could expose local-only bootstrap policy. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C476 penkra:apps/server/src/auth/Layers/ServerAuthPolicy.test.ts — "uses remote-reachable policy for non-loopback web mode" — a network-accessible web server could be assigned a loopback-only authentication policy. → delete (desktop budget full at 52; not more severe than the kept set)

- [x] C460 penkra:apps/server/src/cleanCore/sendMessage.test.ts — "stale draft admission preserves a newer draft and failure cannot overwrite it" — a delayed send failure could silently overwrite newer composer text. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C461 penkra:apps/server/src/cleanCore/sendMessage.test.ts — "a draft-clear failure rolls back admission and publishes nothing" — a failed transaction could publish a message that was not durably admitted. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C462 penkra:apps/server/src/persistence/Layers/ManagedAttachments.test.ts — "uses exact IDs and owners even when legacy-safe thread segments collide" — one Thread could claim another Thread's attachment. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C463 penkra:apps/server/src/persistence/Layers/ManagedAttachments.test.ts — "converges file-backed crash windows without deleting claimed bytes" — crash recovery could silently delete an attachment already claimed by a message. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C464 penkra:apps/server/src/codexAccountPool.test.ts — "coalesces concurrent starts and discovery per account and attributes interleaved MCP calls" — shared Codex processes could attribute one account's tool call to another account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C465 penkra:apps/server/src/provider/opencodeRuntime.test.ts — "strips inherited credentials and Penkra authority from managed server processes" — a provider process could inherit host or other-account credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C466 penkra:apps/server/src/provider/Layers/CodexAdapter.test.ts — "retires a native session that becomes ready after startup was cancelled" — a cancelled startup could retain a provider session and its authority. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C467 penkra:apps/server/src/provider/Layers/ProviderConnectionLoginCoordinator.test.ts — "logs out and verifies a managed account before disconnecting it" — a removed Connection could retain valid provider credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C468 penkra:apps/server/src/cleanCore/providerStreamConsumer.test.ts — "a failed turn settlement rolls back state and items and publishes nothing" — a failed transaction could publish a completed turn whose saved state was rolled back. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C469 penkra:apps/server/src/cleanCore/ThreadSender.test.ts — "claims queued attachments atomically and delivers them with their original owner" — queued sends could access another Thread's attachments or lose their ownership. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C470 penkra:apps/server/src/agentGateway/Layers/AgentGateway.test.ts — "rejects requests without a valid bearer token" — an unauthenticated caller could invoke agent gateway operations. → kept → `apps/server/src/agentGateway/Layers/AgentGateway.test.ts` (swap: replaces C2/C3 and C8/C9)
- [x] C471 penkra:apps/server/src/agentGateway/Layers/AgentGateway.test.ts — "rejects a provider-scoped token that no longer owns the thread" — a revoked provider session could continue acting on a Thread. → kept → `apps/server/src/agentGateway/Layers/AgentGateway.test.ts` (swap: replaces C2/C3 and C8/C9)
- [x] C472 penkra:apps/server/src/provider/Layers/OpenCodeAdapter.test.ts — "issues no credential or native session when gateway declarations cannot be prepared" — a failed startup could grant a provider session authority without its gateway boundary. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C473 penkra:apps/server/src/provider/Layers/ClaudeAdapter.test.ts — "derives bypass permission mode from full-access runtime policy" — a provider could receive a permission mode different from the user's selected runtime policy. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C474 penkra:apps/server/src/provider/Layers/ProviderService.test.ts — "lets an active turn drain before adopting a new credential generation" — an in-flight turn could silently switch to another credential generation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C450 penkra:apps/server/src/remoteLink/relaySessionStart.test.ts — "writes an explicit rejection frame when the Mac has no phone trust" — an unpaired phone could establish a remote session. → kept → `apps/server/src/remoteLink/relaySessionStart.test.ts` (swap: replaces C2/C3 and C8/C9)
- [x] C451 penkra:apps/server/src/remoteLink/relaySessionStart.test.ts — "routes a real XX pairing and an explicit denial through the session owner" — a denied pairing could gain access despite the owner's decision. → kept → `apps/server/src/remoteLink/relaySessionStart.test.ts` (swap: replaces C2/C3 and C8/C9)
- [x] C452 penkra:apps/server/src/remoteLink/loopbackHttp.test.ts — "does not follow redirects or forward cookies" — a paired phone's proxied request could forward local credentials to another origin. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C453 penkra:apps/server/src/orchestration/providerRuntimeActivityProjection.test.ts — "does not project provider reasoning into activities" — private provider reasoning could be persisted or exposed as ordinary activity. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C454 penkra:apps/server/src/provider/managedProviderRuntime.test.ts — "fails closed when the activation record or executable is invalid" — an unverified or missing provider executable could become active. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C455 penkra:apps/server/src/textGeneration/Layers/CodexTextGeneration.test.ts — "uses the exact managed Codex profile and selected credential" — title generation could use another provider account's credential. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C456 penkra:apps/server/src/agentGateway/creationCoordinator.retry.test.ts — "rejects a child moved to another space before resolving or dispatching" — a retry could send work into a child Thread that moved outside the caller's Space. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C457 penkra:apps/server/src/provider/Layers/ProviderTurnSelectionResolver.test.ts — "uses the host default and never replaces an incompatible explicit account" — an explicit account choice could silently fall through to a different account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C458 penkra:apps/server/src/provider/Layers/ProviderLaunchResolver.test.ts — "launches only the selected OpenCode Go credential in isolated state" — a provider process could receive another connection's credential. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C459 penkra:apps/server/src/codexAppServerTransport.test.ts — "does not expose unrecognized structural protocol labels in diagnostics" — malicious provider output could leak untrusted data into diagnostic logs. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C441 penkra:apps/server/src/outboundHttp.test.ts — "pins requests to an exact HTTPS origin" — a provider redirect could send credentials or data to another origin. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C442 penkra:apps/server/src/remoteLink/pairingConnection.test.ts — "invalid XX proof never opens the consent prompt or writes trust" — a phone without the correct handshake proof could become trusted. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C443 penkra:apps/server/src/remoteLink/pairingConnection.test.ts — "disconnect while awaiting consent dismisses the request without a grant or fabricated result" — disconnect could silently authorize a phone without the owner's consent. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C444 penkra:apps/server/src/remoteLink/httpBridge.test.ts — "refuses forbidden paths without HTTP access and leaves the session usable" — a paired phone could reach an unauthorized local HTTP endpoint. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C445 penkra:apps/server/src/workspace/Layers/WorkspaceFileSystem.test.ts — "rejects symlinks that escape the workspace root" — a workspace read could expose files outside its authorized root. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C446 penkra:apps/server/src/remoteLink/phoneRegistry.test.ts — "reconciling another account does not remove a saved phone from the original account" — switching accounts could silently erase another account's pairing. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C447 penkra:apps/server/src/provider/supervisedProcessTeardown.test.ts — "fails closed when forced termination cannot prove process-tree exit" — a replacement provider could start while a previous process still owns shared state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C448 penkra:apps/server/src/provider/providerAttachmentPaths.test.ts — "rejects a claimed managed attachment whose storage object is missing" — a message could be dispatched without an attachment the user believed was present. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C449 penkra:apps/server/src/wsRpc.connectionLifecycle.test.ts — "accepts a websocket ticket only once while preserving the established socket" — a stolen WebSocket ticket could be replayed to create another session. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C434 penkra:apps/server/src/provider/Layers/ProviderNativeStateMaterializer.test.ts — "rejects cloning native state onto its source folder" — a native state clone could overwrite its own source conversation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C435 penkra:apps/server/src/http.test.ts — "rejects browser authority, query, cookie, missing, malformed, and wrong tokens" — a browser or unauthenticated caller could invoke the private desktop shutdown endpoint. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C436 penkra:apps/server/src/remoteLink/pairedConnection.test.ts — "revocation closes the authenticated Noise session and clears viewing state" — a revoked phone could keep an existing encrypted connection. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C437 penkra:apps/server/src/provider/Layers/ProviderCatalog.test.ts — "fails a missing selected Connection without choosing another account or loading" — provider discovery could silently use a different account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C438 penkra:apps/server/src/agentGateway/httpRoute.test.ts — "resolves a registered native session before binding ingress authority and rejects other process scopes" — one provider process could impersonate another agent session. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C439 penkra:apps/server/src/agentGateway/httpRoute.test.ts — "authenticates before reading the body and enforces the 1 MiB limit" — an unauthenticated caller could consume unbounded server resources before rejection. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C440 penkra:apps/server/src/codexAppServerManager.shutdown.test.ts — "reports failed tree proof without claiming exit and retries proof before respawn" — a replacement provider could start while the previous process still owns shared native state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C426 penkra:apps/server/src/managedAttachmentProcessLoss.test.ts — "converges reserve/write/rename/finalize windows while preserving a claimed blob" — recovery after a crash could silently delete an attachment already claimed by a message. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C427 penkra:apps/server/src/cleanCore/savedPrompts.test.ts — "rejects stale saves and failed attachment claims without clearing the draft" — a failed save could silently erase the user's draft or attachments. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C428 penkra:apps/server/src/remoteLink/tunnelChannel.test.ts — "rejects replayed packets and unknown ACKs by closing the session" — a remote session could accept a replayed encrypted packet. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C429 penkra:apps/server/src/databaseMaintenance.test.ts — "discards a semantically invalid cutover candidate and leaves the source selected" — maintenance could replace the user's database with an invalid compacted copy. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C430 penkra:apps/server/src/remoteLink/relayConnection.test.ts — "wake replaces a live connection only after session cleanup, and parent abort stops it" — an old remote session could overlap its replacement after wake. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C431 penkra:apps/server/src/persistence/Layers/ProviderConnections.test.ts — "keeps secret references internal and filters terminated Connections" — a caller could receive credential references for another or terminated Connection. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C432 penkra:apps/server/src/provider/admittedThreadRuntime.test.ts — "rejects an ambiguously owned OpenCode conversation before preparing a process" — a Thread could resume a different account's native conversation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C433 penkra:apps/server/src/provider/admittedThreadRuntime.test.ts — "refuses an unadmitted Connection change before preparing a process" — a Thread could silently run under an account it did not select. → delete (desktop budget full at 52; not more severe than the kept set)
**Kept by operator decision 2026-10-29 (from the held candidates).** Each file keeps only the named cases:

| Repo | File | Cases |
|---|---|---|
| `penkra` | `apps/server/src/workspace/Layers/WorkspacePaths.test.ts` | C269 |
| `penkra` | `apps/desktop/src/appDataVault.test.ts` | C252 |
| `penkra` | `apps/desktop/src/appBlobUrlRegistry.test.ts` | C255 |
| `penkra` | `apps/desktop/src/updateArtifactIdentity.test.ts` | C256, C257 |
| `penkra` | `apps/desktop/src/appIdentityToken.test.ts` | C260 |
| `penkra` | `apps/desktop/src/appScopedFileHandleStore.test.ts` | C262 |
| `penkra` | `apps/desktop/src/desktopStaticProtocol.test.ts` | C246 |
| `penkra` | `apps/desktop/src/appNetworkFetch.test.ts` | C247, C248 |
| `penkra` | `apps/desktop/src/defaultRegistryAppsBootstrap.test.ts` | C250 |
| `penkra` | `apps/server/scripts/providers-verify.test.ts` | C236 |
| `penkra` | `apps/web/src/lib/externalUrl.test.ts` | C181 |
| `penkra` | `apps/web/src/lib/shellQuote.test.ts` | C183, C184 |
| `penkra` | `apps/web/src/lib/pdf/pdfLinks.test.ts` | C189 |
| `penkra` | `packages/shared/src/windowsProcess.test.ts` | C167, C168 |
| `penkra` | `packages/shared/src/windowsCertificate.test.ts` | C169 |
| `penkra` | `packages/sdk/src/permissions.test.ts` | C174, C175 |
| `penkra` | `apps/server/src/cleanCore/threadQueue.test.ts` | C156 |
| `penkra` | `apps/server/src/persistence/SqliteSafety.test.ts` | C158 |
| `penkra` | `apps/server/src/provider/providerConnectionManifests.test.ts` | C160 |
| `penkra` | `apps/server/src/provider/providerCredentialBroker.test.ts` | C144 |
| `penkra` | `apps/server/src/remoteLink/relaySessions.test.ts` | C145 |
| `penkra` | `apps/server/src/remoteLink/pairingControl.test.ts` | C146 |
| `penkra` | `apps/server/src/auth/Layers/BootstrapCredentialService.test.ts` | C151, C152 |
| `penkra` | `apps/server/src/provider/pinnedProviderRuntimes.test.ts` | C153, C154 |
| `penkra-apps` | `canvas/src/script-runtime.test.mjs` | C129 |
| `penkra-apps` | `mail/mail-model.test.mjs` | C136 |
| `penkra-apps` | `mail/operations.test.mjs` | C137 |
| `penkra-apps` | `canvas/src/operation-document-store.test.mjs` | C124 |
| `penkra-apps` | `canvas/src/export-bundle.test.mjs` | C110 |
| `penkra-backend` | `apps/server/src/lib/app-registry-developer.test.ts` | C67, C68 |
| `penkra-backend` | `apps/server/src/lib/app-registry-publishing.test.ts` | C69, C70, C71 |
| `penkra-backend` | `apps/server/src/lib/app-publisher-domain.test.ts` | C73, C74 |
| `penkra-backend` | `apps/server/src/lib/thread-sync.test.ts` | C75, C76 |
| `penkra-backend` | `apps/server/src/lib/channel-attachments.test.ts` | C78 |
| `penkra-backend` | `apps/server/src/lib/realtime.test.ts` | C81, C82, C83 |
| `penkra-backend` | `apps/server/src/lib/operation-registry.test.ts` | C84 |
| `penkra-backend` | `apps/server/tests/operations.test.ts` | C85 |
| `penkra-backend` | `apps/server/src/lib/canvas-image-generation.test.ts` | C86 |
| `penkra-backend` | `apps/server/src/lib/env.test.ts` | C53, C54 |
| `penkra-backend` | `apps/server/src/lib/remote-push.test.ts` | C55 |
| `penkra-backend` | `apps/server/src/lib/app-project-folders.test.ts` | C61 |
| `penkra-backend` | `apps/server/src/lib/app-project-trash.test.ts` | C62 |
| `penkra-backend` | `apps/server/src/lib/app-package-validation.test.ts` | C63, C64 |
| `penkra-backend` | `apps/server/src/lib/app-registry-policy.test.ts` | C65 |
| `penkra-backend` | `apps/server/src/lib/app-registry-members.test.ts` | C66 |
| `penkra-backend` | `apps/server/tests/health.test.ts` | C40, C41 |
| `penkra-backend` | `apps/server/src/routes/registry.test.ts` | C42 |
| `penkra-backend` | `apps/server/src/routes/webhooks.test.ts` | C43 |
| `penkra-backend` | `apps/server/src/lib/app-registry.test.ts` | C44, C45 |
| `penkra-backend` | `apps/server/src/lib/playbooks-domain.test.ts` | C46 |
| `penkra-backend` | `apps/server/scripts/local-target.test.ts` | C49 |
| `penkra-backend` | `apps/gateway/src/app.test.ts` | C50, C51, C52 |
| `penkra-backend` | `apps/server/tests/dispatches.test.ts` | C36, C37 |
| `penkra-backend` | `apps/server/tests/programs.test.ts` | C38, C39 |

- [x] C418 penkra:apps/server/src/cleanCore/threadStore.test.ts — "a conflicting item kind changes neither its row nor the thread summary" — a conflicting provider event could silently corrupt a saved message and Thread summary. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C419 penkra:apps/server/src/atomicWrite.test.ts — "rejects a symlinked parent directory without changing its outside target" — an atomic state write could modify a file outside its authorized directory. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C420 penkra:apps/server/src/atomicWrite.test.ts — "creates and replaces files with owner-only permissions" — private state files could become readable by other local users. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C421 penkra:apps/server/src/provider/ProviderCatalog.test.ts — "rejects a mixed scope before any provider work" — one account's catalog request could be executed against another account's provider scope. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C422 penkra:apps/server/src/remoteLink/relaySocket.test.ts — "authenticates with headers, preserves binary frames and receives immediately on open" — a relay could connect without the owning device credential or silently lose its first frame. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C423 penkra:apps/server/src/trustedOrigins.test.ts — "requires browser mutations to have a trusted origin or explicit bearer provenance" — a hostile website could submit authenticated state changes without the user's intent. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C424 penkra:apps/server/src/localImageRoute.test.ts — "does not expose local preview bytes to untrusted web origins through CORS" — a hostile website could read local preview files. → kept → `apps/server/src/localImageRoute.test.ts` (swap: replaces C20, C30)
- [x] C425 penkra:apps/server/src/localImageRoute.test.ts — "still rejects unauthenticated external-file requests when server auth is configured" — an unauthenticated network client could read local files. → kept → `apps/server/src/localImageRoute.test.ts` (swap: replaces C20, C30)
- [x] C409 penkra:apps/server/src/provider/openCodeFileExport.test.ts — "captures large UTF-8 output completely, privately, with exact native identity and cleanup" — a provider export could silently truncate a conversation or expose its private contents. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C410 penkra:apps/server/src/persistence/DatabaseLifecycleLock.test.ts — "makes recovery refuse while a server layer owns the database" — a recovery process could overwrite the live database while the server is writing it. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C411 penkra:apps/server/src/persistence/DatabaseLifecycleLock.test.ts — "makes server startup refuse while recovery owns the database" — the server could write the database during restoration. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C412 penkra:apps/server/src/provider/Layers/ProviderDiscoveryService.test.ts — "does not silently choose the first account when the default Connection is ambiguous" — a Thread could be sent through an unintended provider account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C413 penkra:apps/server/src/cleanCore/folderAppTabs.test.ts — "never closes a recently stamped tab based on a stale sweep read" — an idle sweep could silently close a recently used App tab based on stale data. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C414 penkra:apps/server/src/provider/providerLifecycleCoordinator.test.ts — "restores the previous generation when a run fails before taking ownership" — a failed replacement could silently discard the active native conversation owner. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C415 penkra:apps/server/src/config.permissions.test.ts — "repairs an upgraded home without following symlinks" — permission repair could change files outside the user's Penkra state root. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C416 penkra:apps/server/src/config.permissions.test.ts — "creates representative fresh state files with owner-only permissions" — private state files could be readable by other local users. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C417 penkra:apps/server/src/desktopThreadCommands.test.ts — "binds a composition receipt to the App tab that created it" — one App tab could claim or alter another tab's pending composition. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C403 penkra:apps/server/src/provider/openCodeConversationTransfer.test.ts — "does not delete a target when an owned file cannot be preserved" — a failed native conversation transfer could silently delete the destination's existing data. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C404 penkra:apps/server/src/provider/openCodeConversationTransfer.test.ts — "rejects a native part owned by another conversation" — one provider Thread could adopt another conversation's data. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C405 penkra:apps/server/src/orchestration/exportThreadArchive.test.ts — "preserves attachment, skill, and mention references in thread.json" — a Thread export could silently omit references needed to recover its context. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C406 penkra:apps/server/src/orchestration/exportThreadArchive.test.ts — "streams the archive as multiple chunks that reassemble into a valid zip" — a large export could silently contain a truncated or invalid archive. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C407 penkra:apps/server/src/cleanCore/threadItemsPage.test.ts — "reads the newest 50 items, then pages older by seq cursor" — transcript paging could silently omit or duplicate saved messages. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C408 penkra:apps/server/src/provider/claudeProcessEnv.test.ts — "does not grant Penkra control-plane authority to Claude" — a provider subprocess could inherit privileged desktop control-plane credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C393 penkra:apps/server/src/agentGateway/sessionLease.test.ts — "keeps replacement runtimes on independent leases" — revoking an old provider session could invalidate or reuse a replacement session's authority. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C394 penkra:apps/server/src/remoteLink/noise.test.ts — "refuses replays and closes a cipher after authentication fails" — a phone session could accept replayed or forged encrypted frames. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C395 penkra:apps/server/src/remoteLink/noise.test.ts — "authenticates the prologue and refuses an incorrect known static key" — an untrusted device could impersonate a paired phone. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C396 penkra:apps/server/src/persistence/Layers/Sqlite.test.ts — "recovers an existing WAL without touching its stale shared-memory sidecar" — database recovery could silently mix incompatible SQLite sidecar state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C397 penkra:apps/server/src/appDeveloperTools.test.ts — "rejects symlinks and output paths inside the package root" — an App test host could write through a symlink or modify its verified package. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C398 penkra:apps/server/src/remoteLink/accountWork.test.ts — "does not open a relay with another account's registration" — one account could connect using another account's device credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C399 penkra:apps/server/src/remoteLink/accountWork.test.ts — "cancels and joins credential preparation before an account can be replaced" — credential preparation from an old account could complete under a replacement account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C400 penkra:apps/server/src/provider/managedProviderArtifactInstaller.test.ts — "fails before activation when the artifact checksum differs" — a tampered provider executable could be activated. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C401 penkra:apps/server/src/remoteLink/registry.test.ts — "posts sealed notifications with only the device credential" — a notification request could expose the owner's account cookie or plaintext content. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C402 penkra:apps/server/src/remoteLink/registry.test.ts — "uses device auth and the exact pairing/device routes without an account cookie" — a phone registry request could send an account cookie to a device endpoint. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C383 penkra:apps/server/src/cleanCore/threadDraft.test.ts — "queue admission preserves a newer draft and its selection" — sending a queued message could silently overwrite newer composer text. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C384 penkra:apps/server/src/provider/managedProviderArtifact.test.ts — "fails closed when official metadata omits the selected artifact digest" — a provider executable without a verified digest could be installed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C385 penkra:apps/server/src/provider/claudeThreadNativeState.test.ts — "refuses to expose a Thread's Claude project to a different subscription account" — one provider account could read another account's native conversation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C386 penkra:apps/server/src/provider/codexManagedNativeState.test.ts — "rejects ambiguous exact rollouts instead of choosing one" — resuming a Thread could silently adopt another native conversation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C387 penkra:apps/server/src/remoteLink/trustStore.test.ts — "persists Allow, survives store recreation, and replaces/revokes a previous pairing atomically" — pairing replacement could leave an old phone trusted or lose the approved key. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C388 penkra:apps/server/src/remoteLink/trustStore.test.ts — "rolls back failed Allow and Remove without leaking credentials or interrupting a valid connection" — a failed pairing mutation could expose credentials or revoke an unrelated phone. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C389 penkra:apps/server/src/remoteLink/pairedSession.test.ts — "does not authorize or renew an approval still pending registry acknowledgement" — a phone could gain access before pairing approval is committed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C390 penkra:apps/server/src/remoteLink/pairedSession.test.ts — "refuses wrong keys and swapped device IDs before renewing, and refuses explicit revocation after valid proof" — an untrusted or revoked phone could renew its session. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C391 penkra:apps/server/src/agentGateway/Layers/AgentGatewaySessionRegistry.test.ts — "attributes native sessions only within their registered process and revokes both boundaries" — a provider process could impersonate another process's agent session. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C392 penkra:apps/server/src/agentGateway/Layers/AgentGatewaySessionRegistry.test.ts — "binds writes to one live provider session and invalidates that authority on revoke" — a revoked session could continue writing to a Thread. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C373 penkra:apps/server/src/agentGateway/errorProvenance.test.ts — "does not enumerate unknown cause objects and marks the typed chain bounded" — an agent error response could disclose private data from an arbitrary cause object. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C374 penkra:apps/server/src/providerUsage/connectionUsage.test.ts — "reads each exact Connection independently" — one account could receive another provider connection's usage information. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C375 penkra:apps/server/src/persistence/NodeSqliteClient.test.ts — "poisons the connection after SQLite reports database corruption" — the server could continue writing through a corrupted database connection. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C376 penkra:apps/server/src/workspaceEntries.test.ts — "rejects symlinked directories that escape the workspace root" — a workspace search could read files outside the authorized root. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C377 penkra:apps/server/src/provider/ensurePinnedProviderRuntimes.test.ts — "does not activate an unverified artifact or retry an installation failure" — an unverified provider executable could become active. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C378 penkra:apps/server/src/provider/openCodeToolOutputFiles.test.ts — "refuses corrupt destinations and source links escaping the owned root" — provider output could overwrite an unintended file or copy data from outside its owned root. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C379 penkra:apps/server/src/provider/openCodeToolOutputFiles.test.ts — "keeps the full output readable after deleting the source and is repeatable" — a provider result could silently disappear after its temporary source is removed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C380 penkra:apps/server/src/remoteLink/reconnect.test.ts — "waits for the old attempt's cleanup before replacing it, coalescing simultaneous events" — old and replacement remote sessions could overlap after a reconnect. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C381 penkra:apps/server/src/processTreeKiller.test.ts — "validates captured child commands before delayed SIGKILL" — a recycled process ID could cause an unrelated process to be killed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C382 penkra:apps/server/src/remoteLink/sessionBridge.test.ts — "closes after failed ciphertext authentication" — a relay session could continue accepting forged encrypted frames. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C364 penkra:apps/server/src/remoteLink/accountLifetime.test.ts — "retains failed cleanup ownership and never admits a replacement" — a new account relay could overlap an old account session whose cleanup failed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C365 penkra:apps/server/src/wsConnectionSessions.test.ts — "issues unguessable, unique keys per connection" — a client could guess another WebSocket connection's session key. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C366 penkra:apps/server/src/codexAppServerManager.startup.test.ts — "retains a failed startup's transport and retries tree proof before another spawn" — a second provider process could start while the failed process still owns the same native state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C367 penkra:apps/server/src/providerChildEnvironment.test.ts — "strips Penkra control-plane and inherited native capabilities" — a provider child could inherit privileged desktop credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C368 penkra:apps/server/src/providerChildEnvironment.test.ts — "gives managed harnesses only their selected credential and isolated home" — one provider connection could inherit another account's credential. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C369 penkra:apps/server/src/cleanCore/threadTurnSelection.test.ts — "commits the copied native folder and selected account in one turn-admission write" — a turn could silently bind native state to the wrong provider account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C370 penkra:apps/server/src/remoteLink/pairingApprovals.test.ts — "only the current request can receive answer %s, once" — an old or replayed approval could authorize a different phone pairing. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C371 penkra:apps/server/src/agentGateway/toolResultFiles.test.ts — "never overwrites an earlier operation result" — a later tool result could silently replace an earlier saved result. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C372 penkra:apps/server/src/provider/boundedCallbackIngress.test.ts — "reserves capacity and evicts only non-terminal work for terminal events" — a saturated provider stream could drop the terminal event and leave a turn silently unsettled. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C350 penkra:apps/desktop/src/appPackageProtocol.test.ts — "does not follow a package symlink outside the verified root" — a packaged App could read files outside its verified root. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C351 penkra:apps/desktop/src/appPackageProtocol.test.ts — "rejects blob tokens presented from another App origin" — one App could read another App's blob data. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C352 penkra:apps/desktop/src/appSessionManager.test.ts — "isolates the same App across Spaces" — the same App could share browser session data across Spaces. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C353 penkra:apps/desktop/src/requiredRegistryAppBootstrap.test.ts — "rejects an archive whose bytes do not match the release lock" — a substituted required App package could be installed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C354 penkra:apps/desktop/src/appControllerHost.test.ts — "rejects missing and forged tab handles with stable scoped codes" — an App could use a forged handle to control another tab. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C355 penkra:apps/desktop/src/appOperationBroker.test.ts — "routes cross-App calls through the callee schema and preserves caller attribution" — an App could bypass the callee's validation or impersonate another caller. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C356 penkra:apps/desktop/src/appOperationBroker.test.ts — "rejects a tab outside the invocation's folder" — an operation could target another folder's tab. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C357 penkra:apps/desktop/src/appTabObserver.test.ts — "returns Playwright-shaped semantic refs and redacts protected values" — an agent could read protected browser field values. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C358 penkra:apps/desktop/src/appCommandPipeServer.test.ts — "keeps every RemoteLink credential operation behind backend-only authority" — an App or unauthenticated caller could obtain device credentials from the desktop command pipe. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C359 penkra:apps/desktop/src/resumableUpdateDownload.test.ts — "flags a different host as cross-origin (GitHub -> signed CDN)" — a redirect could forward update credentials to another host. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C360 penkra:apps/desktop/src/appInstallationService.test.ts — "requires an explicit grant or denial for every new permission in an enabled Space" — an App update could gain a permission the user never approved. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C361 penkra:apps/desktop/src/appInstallationService.test.ts — "restores the prior package and runtime when updated activation fails" — a failed update could silently replace a working App and lose its prior state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C362 penkra:apps/desktop/src/appRegistryClient.test.ts — "downloads a package only after digest and pinned registry-attestation verification" — a substituted or unsigned App package could be installed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C363 penkra:apps/desktop/src/backendShutdown.test.ts — "rejects instead of allowing updater handoff while the child is still alive" — an updater could replace the application while its backend still writes the database. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C339 penkra:apps/desktop/src/appRuntimeLifecycle.test.ts — "rejects blocked Apps before creating a session or controller" — a revoked App could retain host authority after it is blocked. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C340 penkra:apps/desktop/src/desktopUserDataProfile.test.ts — "never adds a foreign SQLite sidecar beside an existing Penkra database" — profile recovery could silently mix a different database's WAL with the user's database. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C341 penkra:apps/desktop/src/simulatorManager.test.ts — "scopes saved devices to one App and Space without returning ownership metadata" — an App could access another App or Space's simulator definitions. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C342 penkra:apps/desktop/src/desktopMigrationRecovery.test.ts — "does not accept a restore that leaves a marker the backend could still retry" — startup could resume migration against a partially restored database. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C343 penkra:apps/desktop/src/appInstallationState.test.ts — "retains Space state on uninstall until explicitly erased" — uninstalling an App could silently delete its saved Space data without the user's erase decision. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C344 penkra:apps/desktop/src/registryAppInstaller.test.ts — "passes only a verified, compatible package and reviewed grants to installation" — an unverified package or unreviewed permission could reach installation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C345 penkra:apps/desktop/src/accountAuthLifecycle.test.ts — "sign-out invalidates a late authentication callback before it can trigger renewal" — a late callback could renew device authority after sign-out. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C346 penkra:apps/desktop/src/appRegistryTrust.test.ts — "rejects tampering, unknown keys, and release-selection mismatches" — an attacker could substitute an unsigned or different App release. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C347 penkra:apps/desktop/src/remoteLinkRegistration.test.ts — "an account switch during the response cannot store a token for the wrong account" — a delayed registration response could install one account's device token under another account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C348 penkra:apps/desktop/src/electronUpdaterSecurity.test.ts — "uses only embedded full publisher DNs and never feed-controlled names" — an update feed could choose its own trusted publisher and deliver a malicious update. → kept → `apps/desktop/src/electronUpdaterSecurity.test.ts` (swap: replaces C20, C30)
- [x] C349 penkra:apps/desktop/src/accountAuthStartup.test.ts — "rejects a launch read begun while sign-out cleanup was still in progress" — a stale startup read could restore a signed-out account. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C321 penkra:apps/desktop/src/remoteAccountCoordinator.test.ts — "cannot restore a stale startup account after sign-out" — a late startup result could restore an account after the user signed out. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C322 penkra:apps/desktop/src/remoteAccountCoordinator.test.ts — "waits for the old account to close before returning from account change" — an old account's relay could remain active after a new account is admitted. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C323 penkra:apps/desktop/src/appInstallationStore.test.ts — "quarantines corrupt state for safe start without losing its bytes" — startup could silently overwrite the only copy of corrupt installation state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C324 penkra:apps/desktop/src/appScopedFileWriteStore.test.ts — "discards a write whose checksum does not match" — an App could commit corrupted file bytes without detection. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C325 penkra:apps/desktop/src/appScopedFileWriteStore.test.ts — "revokes only the exact retired generation before asynchronous disposal" — a closed App generation could retain write access or revoke another generation's write. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C326 penkra:apps/desktop/src/appAccountData.test.ts — "keeps requests inside the calling App namespace and hides the session cookie" — an App could access another App's account data or receive the account cookie. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C327 penkra:apps/desktop/src/appAccountData.test.ts — "rejects namespace escapes, including encoded traversal" — an App could access data outside its authorized namespace. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C328 penkra:apps/desktop/src/appleAppiumAutomation.test.ts — "creates a loopback XCUITest session with unique WDA and MJPEG ports" — simulator automation could be exposed on a network interface or collide with another session. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C329 penkra:apps/desktop/src/developmentAppSideload.test.ts — "authorizes the validated manifest before installing and persists registry identity" — sideloading could install an App without the required authorization or with another identity. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C330 penkra:apps/desktop/src/appPackageIngestor.test.ts — "rejects symbolic links instead of copying outside the package" — a package symlink could read or write outside its authorized App package. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C331 penkra:apps/desktop/src/appPackageIngestor.test.ts — "rejects a registry archive whose digest changed before extraction" — a substituted App archive could be installed after verification. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C332 penkra:apps/desktop/src/appRuntimePolicy.test.ts — "isolates persistent partitions by both App and Space without exposing either identifier" — browser storage could leak between Apps or Spaces. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C333 penkra:apps/desktop/src/appRuntimePolicy.test.ts — "rejects encoded traversal, invalid encoding, NUL bytes, and non-App protocols" — an App URL could escape its package or use an unsafe protocol. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C334 penkra:apps/desktop/src/appBrowserDownloadManager.test.ts — "preserves partial bytes on quit and restores the final name after resuming" — interrupted downloads could silently lose or corrupt retained bytes. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C335 penkra:apps/desktop/src/appTransfer.test.ts — "pipes a renderer request body through one pinned, single-use endpoint" — one renderer could replay or redirect another renderer's transfer. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C336 penkra:apps/desktop/src/electronAppControllerProcess.test.ts — "inherits ordinary OS context without leaking host or provider credentials" — an App controller process could inherit the user's credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C337 penkra:apps/desktop/src/updateInstallMarker.test.ts — "rejects handoff when the attempt or artifact identity changed" — an updater could install a substituted artifact after handoff. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C312 penkra:apps/desktop/src/mediaPermissions.test.ts — "rejects destroyed renderers, subframes, and mismatched origins" — an untrusted frame could obtain microphone permission. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C313 penkra:apps/desktop/src/mediaPermissions.test.ts — "rejects a main-frame request with a cross-origin embedding origin" — a cross-origin embedded page could obtain microphone permission. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C314 penkra:apps/desktop/src/appNodeControllerRuntime.test.ts — "exposes only the supported controller contract" — an App controller could gain unsupported host capabilities. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C315 penkra:apps/desktop/src/remoteLinkCredentialVault.test.ts — "isolates accounts and account services, persists rotation, and removes only its own identity" — one account could access or erase another account's paired-device identity. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C316 penkra:apps/desktop/src/remoteLinkCredentialVault.test.ts — "fails closed on corrupt storage rather than silently replacing an identity" — corruption could silently replace the trusted device identity. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C317 penkra:apps/desktop/src/appRendererRpc.test.ts — "resolves only a response from the exact target renderer" — one renderer could forge another renderer's operation response. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C318 penkra:apps/desktop/src/appRendererRpc.test.ts — "binds renderer context calls to their exact parent request and target" — an App renderer could use another renderer's operation context. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C319 penkra:apps/desktop/src/androidSimulatorAdapter.test.ts — "routes erase, frames, input, rotation, close, and deletion to their owners" — an App could control or erase another owner's simulator. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C320 penkra:apps/desktop/src/appOperationCatalog.test.ts — "rejects symlinked package instructions" — an App could make its instruction path read outside the verified package. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C299 penkra:apps/desktop/src/appRegistryPackageDownload.test.ts — "rejects a body that ends before its release metadata size" — a truncated App package could be accepted as a complete release. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C300 penkra:apps/desktop/src/providerCredentialVault.test.ts — "persists only encrypted secrets and consumes a lease exactly once" — provider credentials could be stored in plaintext or a one-use lease could be replayed. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C301 penkra:apps/desktop/src/providerCredentialVault.test.ts — "expires leases and revokes outstanding leases when a secret is removed" — a removed credential could remain usable through an outstanding lease. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C302 penkra:apps/desktop/src/composerDraftJournal.test.ts — "stores binary attachments durably" — a crash could silently lose an attachment referenced by a saved draft. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C303 penkra:apps/desktop/src/composerDraftJournal.test.ts — "recovers only acknowledged voice batches after interruption" — interrupted voice recovery could corrupt recorded audio by including an incomplete batch. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C304 penkra:apps/desktop/src/appleSimulatorAdapter.test.ts — "closes automation and shuts down CoreSimulator when startup fails" — failed setup could leave a simulator automation endpoint active. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C305 penkra:apps/desktop/src/appUpdateJournal.test.ts — "restores the exact previous snapshot after an interrupted package switch" — an interrupted App update could silently lose the previous installation state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C306 penkra:apps/desktop/src/accountAuthIpc.test.ts — "authorizes every live shell independently of focus, but rejects App and destroyed renderers" — an App renderer could invoke account authentication operations reserved for the shell. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C307 penkra:apps/desktop/src/appRendererIpcBridge.test.ts — "routes responses and context calls using Electron's sender identity" — one App renderer could receive another renderer's response or authority. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C308 penkra:apps/desktop/src/automaticRegistryAppUpdates.test.ts — "leaves the working version active when a release adds permission authority" — an automatic update could grant new permissions without the user's review. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C309 penkra:apps/desktop/src/androidEmulatorSessionHost.test.ts — "drops controller authority after an unexpected emulator exit" — a closed simulator controller could retain access after the emulator exits. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C310 penkra:apps/desktop/src/appControllerSubscriptions.test.ts — "tab and generation close cancel only resources owned by that generation" — closing one App tab could cancel or retain another generation's subscriptions. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C311 penkra:apps/desktop/src/simulatorIpc.test.ts — "passes the host-asserted App, Space, and tab owner to scoped operations" — an App could submit another App's or Space's simulator identity. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C288 penkra:apps/desktop/src/appOperationSchema.test.ts — "bounds invocation data before validation" — an untrusted App operation could exhaust host resources before schema validation. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C289 penkra:apps/desktop/src/remoteLifecycleHost.test.ts — "does not admit a replacement after an unconfirmed disconnect" — a new account relay could overlap an old account's still-live session. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C290 penkra:apps/desktop/src/desktopStorageMigration.test.ts — "does not replace a newer snapshot with an older export" — a late migration export could silently overwrite newer local data. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C291 penkra:apps/desktop/src/appleAppiumServer.test.ts — "binds only to loopback without relaxed security or session override" — simulator automation could be exposed to remote clients or allow unsafe commands. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C292 penkra:apps/desktop/src/simulatorHostRuntime.test.ts — "reports and quarantines corrupt state" — a corrupt simulator definition file could be silently overwritten with empty state. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C293 penkra:apps/desktop/src/appStorage.test.ts — "rejects traversal, oversized writes, and symlink escapes" — an App could read or write outside its storage root. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C294 penkra:apps/desktop/src/appStorage.test.ts — "erases only the requested App and Space root" — deleting one App's data could erase another App or Space's data. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C295 penkra:apps/desktop/src/appIntentRouter.test.ts — "resolves only enabled compatible handlers in the explicit Space" — an App intent could be routed to a handler in another Space. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C296 penkra:apps/desktop/src/appPermissionQuery.test.ts — "uses only the renderer-bound App installation and Space grant" — a renderer could query or use another App's grants. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C297 penkra:apps/desktop/src/appPermissionQuery.test.ts — "does not reveal or grant undeclared and unsupported authority" — an App could gain undeclared host permissions. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C298 penkra:apps/desktop/src/simulatorDeviceStore.test.ts — "quarantines corrupt state instead of silently overwriting it" — a damaged device-definition file could be silently replaced with an empty one. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C278 penkra:apps/server/src/persistence/Layers/ProviderInstallations.test.ts — "rejects reusing an installation identity for different immutable bytes" — an installed provider generation could be silently replaced by different executable bytes. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C279 penkra:apps/server/src/remoteLink/wsBridge.test.ts — "rejects forbidden paths before connecting" — a paired phone could open an unauthorized local WebSocket route. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C280 penkra:apps/server/src/managedAttachmentCleanup.test.ts — "keeps a durable retry when physical deletion fails" — a failed deletion could leave private attachment bytes on disk indefinitely without a retry. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C281 penkra:apps/server/src/textGeneration/auxiliaryNativeState.test.ts — "retains state when provider teardown cannot prove process exit" — native state could be deleted while a provider process still owns it. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C282 penkra:apps/server/src/orchestration/spaces.test.ts — "blocks delete while a Space owns live content" — deleting a Space could silently erase or orphan its saved content. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C283 penkra:apps/server/src/orchestration/spaces.test.ts — "moves folders atomically between real Spaces" — a partial move could silently split saved folder and Thread ownership. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C284 penkra:apps/server/src/provider/OpenCodeDiscovery.test.ts — "filters anonymous Zen inventory from authoritative zero pricing" — a user choosing a Free route could silently be offered a paid model. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C285 penkra:apps/server/src/provider/openCodeGatewayPlugin.test.ts — "uses native context attribution and preserves text, images, resources and tool errors" — a provider tool call could be attributed to the wrong Thread or silently lose part of its result. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C286 penkra:apps/server/src/remoteLink/desktopCredentials.test.ts — "requires backend authority before opening a pipe" — an unauthenticated caller could access desktop device credentials. → delete (desktop budget full at 52; not more severe than the kept set)
- [x] C287 penkra:apps/server/src/remoteLink/desktopCredentials.test.ts — "rejects wrong response identities and closes cancelled requests" — a reply for a different request could be accepted as the current account's credentials. → delete (desktop budget full at 52; not more severe than the kept set)
**Budget decision (operator approved 2026-10-29: keep all held cases).** Ruling on C53–C270 showed that the 30/10 budget can't hold every real security and supply-chain check. The cases held are listed in this section as `(waiting on operator: budget)`:
- update and runtime substitution: `updateArtifactIdentity`, `windowsCertificate`, `pinnedProviderRuntimes`, `providers-verify`;
- the App renderer receiving the account cookie;
- replaying pairing links;
- phone-to-phone and phone-approves-pairing;
- App network SSRF;
- App updates gaining permissions or audiences without review;
- required-App publisher swap;
- path escapes and shell, Windows and URL injection;
- SQLite corruption and queued-message loss;
- cross-Space secrets and file handles.

In backend and Apps:
- registry takeover and tampering, domain-proof replay;
- realtime cross-account and cookie leaks, operation guards;
- deleting another owner's documents, Thread file loss;
- Canvas script sandbox, Mail XSS and password disclosure.

If all are kept: desktop ≈ 52 files, backend ≈ 40, Apps ≈ 15, node 1. Every other open candidate is deleted.
- **Implementer:** delete the `delete` ones now. Leave the held files untouched until the operator decides.

- [x] C271 penkra:apps/desktop/src/appSideloadOwnership.test.ts — "propagates account-service ownership conflicts before installation" — a sideloaded App could take over another owner's registered identity. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C272 penkra:apps/desktop/src/appTabResourceStores.test.ts — "removes file-watch authority before fallible disposal and matches the full generation" — an expired App generation could retain file-watch access after its tab closes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C273 penkra:apps/desktop/src/appRendererIdentityStore.test.ts — "detaches only a matching full generation owner" — closing an old renderer could detach another App generation's authority. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C274 penkra:apps/desktop/src/remoteAccessIpc.test.ts — "permits only the shell and never reports an old account's access state" — an App renderer could control remote access or see a previous account's access state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C275 penkra:apps/desktop/src/appScopedFilePaths.test.ts — "rejects traversal, absolute paths, drive paths, NULs, and file descendants" — an App could access a file outside its granted root. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C276 penkra:apps/desktop/src/appScopedFilePaths.test.ts — "rejects read and write through symlinks that escape the selected root" — an App could follow a symlink to read or write outside its granted root. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C277 penkra:apps/desktop/src/browserSessionPolicy.test.ts — "derives stable opaque App/Space partitions and configures each independently" — browser storage could be shared across unrelated Apps or Spaces. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C263 penkra:apps/server/src/provider/terminalTurnApplicability.test.ts — "rejects a terminal event for a different turn without losing its identity" — a delayed provider event could silently settle the wrong active turn. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C264 penkra:apps/server/src/auth/Layers/AuthControlPlane.test.ts — "issues bearer sessions and lists them without raw tokens" — session listing could disclose reusable bearer credentials. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C265 penkra:apps/server/src/provider/reconstructedContinuation.test.ts — "keeps retained text exact and tells the agent how to retrieve older context" — rebuilding a provider conversation could silently alter retained user or assistant text. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C266 penkra:apps/server/src/agentGateway/threadSummary.test.ts — "continues a long message losslessly without rewriting its text" — a paginated agent transcript could silently omit part of a long message. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C267 penkra:apps/server/src/cleanCore/navigation.test.ts — "requires project to have no remaining threads before delete" — deleting a folder could silently delete or orphan its saved Threads. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C268 penkra:apps/server/src/codexThreadMcp.test.ts — "sends fresh thread lease headers on start and resume without a process credential" — a provider session could receive an unrelated process-wide credential instead of its scoped Thread lease. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C269 penkra:apps/server/src/workspace/Layers/WorkspacePaths.test.ts — "rejects paths that escape the workspace root" — a caller could address files outside the authorized workspace. → kept → `apps/server/src/workspace/Layers/WorkspacePaths.test.ts` (operator 2026-10-29)
- [x] C270 penkra:apps/server/src/persistence/Layers/ProviderConnectionLogins.test.ts — "keeps sign-in progress in memory and only the credential profile in SQLite" — transient sign-in data could be persisted in the database. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C252 penkra:apps/desktop/src/appDataVault.test.ts — "erases secrets only in the requested Space" — erasing one Space could silently delete another Space's App secrets. → kept → `apps/desktop/src/appDataVault.test.ts` (operator 2026-10-29)
- [x] C253 penkra:apps/desktop/src/remoteAccessController.test.ts — "a later disable cancels an in-flight enable before it can publish" — remote access could become enabled after the user turned it off. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C254 penkra:apps/desktop/src/appAccountDataSubscriptionBridge.test.ts — "delivers an initial event emitted before the subscription ID returns" — an initial account-data change could silently be missed during subscription setup. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C255 penkra:apps/desktop/src/appBlobUrlRegistry.test.ts — "mints origin-bound URLs and lets only the creating tab revoke them" — one App tab could access or revoke another tab's blob URL. → kept → `apps/desktop/src/appBlobUrlRegistry.test.ts` (operator 2026-10-29)
- [x] C256 penkra:apps/desktop/src/updateArtifactIdentity.test.ts — "rejects changed or missing payloads" — a substituted update payload could be installed after verification. → kept → `apps/desktop/src/updateArtifactIdentity.test.ts` (operator 2026-10-29)
- [x] C257 penkra:apps/desktop/src/updateArtifactIdentity.test.ts — "rejects symlink payloads" — a symlink could redirect update installation to an unintended file. → kept → `apps/desktop/src/updateArtifactIdentity.test.ts` (operator 2026-10-29)
- [x] C258 penkra:apps/desktop/src/androidEmulatorLauncher.test.ts — "accepts only the expected authenticated endpoint from the PID discovery file" — a forged emulator endpoint could receive control commands or credentials. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C259 penkra:apps/desktop/src/appIdentityService.test.ts — "is stable across restarts and pairwise across Apps and Spaces" — an App could correlate an account identity across unrelated Apps or Spaces. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C260 penkra:apps/desktop/src/appIdentityToken.test.ts — "keeps the Account cookie in the trusted request and returns only the token" — an App renderer could receive the user's account session cookie. → kept → `apps/desktop/src/appIdentityToken.test.ts` (operator 2026-10-29)
- [x] C261 penkra:apps/desktop/src/appIdentityToken.test.ts — "rejects undeclared-shaped audiences before a request" — an App could request identity for an undeclared audience. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C262 penkra:apps/desktop/src/appScopedFileHandleStore.test.ts — "does not expose a handle to another App or Space" — one App or Space could read another's file handle. → kept → `apps/desktop/src/appScopedFileHandleStore.test.ts` (operator 2026-10-29)
- [x] C245 penkra:apps/desktop/src/simulatorLicenseReview.test.ts — "renders complete official text as inert content in trusted chrome" — third-party license text could execute markup in the privileged acceptance dialog. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C246 penkra:apps/desktop/src/desktopStaticProtocol.test.ts — "keeps encoded traversal inside the root and safely handles malformed encoding" — a desktop resource URL could read outside the packaged application root. → kept → `apps/desktop/src/desktopStaticProtocol.test.ts` (operator 2026-10-29)
- [x] C247 penkra:apps/desktop/src/appNetworkFetch.test.ts — "recognizes local, private, link-local, multicast, and mapped addresses" — an App could fetch private network endpoints through the host. → kept → `apps/desktop/src/appNetworkFetch.test.ts` (operator 2026-10-29)
- [x] C248 penkra:apps/desktop/src/appNetworkFetch.test.ts — "rejects non-HTTPS, embedded credentials, and unsafe methods before transport" — an App could send privileged requests or credentials to an unsafe network origin. → kept → `apps/desktop/src/appNetworkFetch.test.ts` (operator 2026-10-29)
- [x] C249 penkra:apps/desktop/src/appTheme.test.ts — "rejects CSS statement injection" — an App theme value could inject arbitrary CSS statements into the shell. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C250 penkra:apps/desktop/src/defaultRegistryAppsBootstrap.test.ts — "refuses a registry slug that resolves to another immutable identity" — a required App could be replaced by a different publisher's App. → kept → `apps/desktop/src/defaultRegistryAppsBootstrap.test.ts` (operator 2026-10-29)
- [x] C251 penkra:apps/desktop/src/accountServiceEndpoints.test.ts — "rejects partial overrides that would mix account environments" — authentication credentials could be sent to a mismatched account service. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C238 penkra:apps/desktop/src/devRemoteDebugging.test.ts — "leaves Chromium debugging disabled unless explicitly requested" — a default debugging port could expose the desktop renderer to local processes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C239 penkra:apps/desktop/src/appTabAgentSurface.test.ts — "wraps untrusted page text in an unpredictable matching boundary" — web page text could impersonate the boundary of agent browser output. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C240 penkra:apps/desktop/src/bundleSwapDetection.test.ts — "rejects an unreadable archive because snapshot integrity is unknown" — an update could proceed without proof that the installed application archive is stable. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C241 penkra:apps/desktop/src/bundleSwapDetection.test.ts — "rejects a changed archive" — an update could proceed while the installed archive changes underneath it. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C242 penkra:apps/desktop/src/simulatorNativeCommand.test.ts — "runs arguments without shell interpolation and captures bytes" — a simulator argument could execute an unintended shell command. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C243 penkra:apps/desktop/src/diagnosticsQaEnvironment.test.ts — "removes every diagnostics QA variable without changing normal backend values" — a packaged backend could inherit a QA secret or fixture configuration. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C244 penkra:apps/desktop/src/accountAuth.test.ts — "accepts only the callback scheme registered by this app flavor" — a development callback could be accepted by the production app and cross authentication boundaries. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C236 penkra:apps/server/scripts/providers-verify.test.ts — "verifies the actual streamed download against the committed hash" — a modified provider executable could be accepted if download bytes were not checked against the pinned digest. → kept → `apps/server/scripts/providers-verify.test.ts` (operator 2026-10-29)
- [x] C237 penkra:apps/server/integration/provider-contracts/codexRequestCoverage.test.ts — "fails closed when a new call cannot be enumerated statically" — a new native Codex request could escape the provider compatibility gate without being tested. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C221 penkra:apps/web/src/threadItemsStore.test.ts — "an older response cannot overwrite a refreshed row or its turn timing" — an older transcript response could silently replace newer message state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C222 penkra:apps/web/src/threadListStore.test.ts — "keeps a newer move and visit when an older page reply arrives after a broadcast" — a stale page could silently replace a newer Thread move. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C223 penkra:apps/web/src/hooks/useSidebarThreadActions.test.ts — "continues project deletion after failures and reconciles only successful ids" — a partial deletion could silently remove failed Threads from local state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C224 penkra:apps/web/src/lib/providerConnectionCapabilities.test.ts — "preserves a started Thread's exact binding without falling through to another Connection" — a Thread could silently send its contents through a different account. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C225 penkra:apps/web/src/lib/providerConnectionCapabilities.test.ts — "honors an explicit OpenCode Free selection independently of saved paid accounts" — a Free selection could silently use a paid account. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C226 penkra:apps/web/src/useThreadItems.test.ts — "keeps each segment's range and older-page cursor independent" — loading one transcript segment could silently skip another segment's history. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C227 penkra:apps/web/src/composerDraftSync.test.ts — "keeps a newer edit when the preceding save fails" — a failed save could silently discard text typed after it began. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C228 penkra:apps/web/src/composerDraftSync.test.ts — "saves newer local input before applying a remote admission clear" — a remote clear could silently erase a newer local draft. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C229 penkra:apps/web/src/composerDraftSync.test.ts — "does not apply an earlier read over input composed while that read is pending" — a late read could silently replace text entered by the user. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C230 penkra:apps/web/src/lib/composerSend.test.ts — "cancels an earlier staged attachment when a later sequential upload fails" — a failed send could leave a private staged attachment accessible on the server. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C231 penkra:apps/web/src/lib/composerSend.test.ts — "reads genuine empty files instead of treating them as folders" — a genuine empty file could be silently omitted from a message. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C232 penkra:apps/web/src/composerDraftStore.attachments.test.ts — "keeps a shared image blob referenced until every copied draft removes it" — clearing one draft could silently delete an image still used by another. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C233 penkra:apps/web/src/composerDraftStore.attachments.test.ts — "applies a recovered voice job exactly once in one draft mutation" — a recovered voice recording could be inserted twice or lost. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C234 penkra:apps/web/src/wsTransport.test.ts — "retries an idempotent orchestration command after reconnect" — a lost transport response could leave a user's accepted operation silently unresolved. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C235 penkra:apps/web/src/wsTransport.test.ts — "does not retry an explicit orchestration rejection" — a rejected operation could be repeated despite the server's decision. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C210 penkra:apps/web/src/lib/assistantSelections.test.ts — "strips assistant selections while preserving trailing pasted text blocks" — editing selected context could silently remove unrelated pasted text. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C211 penkra:apps/web/src/storageOriginMigration.test.ts — "imports missing keys without overwriting current-origin state" — a storage migration could silently replace newer drafts with stale data. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C212 penkra:apps/web/src/storageOriginMigration.test.ts — "does not acknowledge when renderer storage rejects a write" — a partial storage failure could discard the only recoverable copy of a draft. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C213 penkra:apps/web/src/lib/voiceTranscriptionSequence.test.ts — "transcribes chunks serially and removes normalized overlap" — transcription could silently lose or duplicate words at chunk boundaries. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C214 penkra:apps/web/src/composerDraftStore.test.ts — "appends a cancelled turn after existing composer content and merges attachments" — restoring a cancelled send could silently overwrite a newer draft or lose its attachments. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C215 penkra:apps/web/src/composerDraftStore.test.ts — "ends promoted draft identity without deleting newer composer state" — confirming a new Thread could silently delete text typed while it was being created. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C216 penkra:apps/web/src/pendingUserInput.test.ts — "prefers a custom answer over a selected option" — the app could submit a preset choice instead of the user's explicit answer. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C217 penkra:apps/web/src/pendingUserInput.test.ts — "returns null when any question is unanswered" — an incomplete prompt could be submitted as though the user answered every question. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C218 penkra:apps/web/src/lib/terminalContext.test.ts — "preserves all hidden composer blocks when editing display text" — editing a prompt could silently discard attached context. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C219 penkra:apps/web/src/lib/threadCreatePromotion.test.ts — "keeps composer and unrelated drafts when confirmation is %s and duplicated" — duplicate or reordered server confirmations could silently delete newer draft text or another folder's draft. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C220 penkra:apps/web/src/lib/threadCreatePromotion.test.ts — "propagates a failed creation without receipt or snapshot recovery" — a failed Thread creation could silently discard the local draft. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C201 penkra:apps/web/src/rightDockStore.test.ts — "keeps a newer broadcast when an older folder read arrives" — an older read could silently replace a newer saved App tab state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C202 penkra:apps/web/src/lib/fileComments.test.ts — "round-trips append -> extract for multi-line comment text" — editing a prompt could silently discard attached file comments. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C203 penkra:apps/web/src/lib/composerMentions.test.ts — "parses an unclosed quote followed by a backslash run in linear time (no ReDoS)" — crafted composer text could freeze the renderer through excessive parsing work. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C204 penkra:apps/web/src/feedback.test.ts — "adds useful runtime diagnostics without adding project or conversation content" — feedback diagnostics could silently disclose private project paths or conversation content. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C205 penkra:apps/web/src/feedback.test.ts — "fails closed without a Penkra-owned delivery endpoint" — a feedback submission could be sent to an unintended endpoint. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C206 penkra:apps/web/src/composerDraftPersistence.test.ts — "carries the whole draft and hydrates every composed field" — reloading a draft could silently discard text or attachments. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C207 penkra:apps/web/src/components/chat/appTabRestore.logic.test.ts — "never restores a pane into a different Space" — an App pane could be restored into another Space and expose its state there. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C208 penkra:apps/web/src/lib/composerDropPaths.test.ts — "keeps genuine empty files when directory metadata is absent" — an empty file could be silently omitted from an intended message attachment. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C209 penkra:apps/web/src/hooks/useComposerCommandMenuItems.test.ts — "disambiguates duplicate titles with the project name so mention tokens stay unique" — a Thread mention could silently refer to a different Thread with the same title. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C190 penkra:apps/web/src/lib/markdownTaskList.test.ts — "preserves the rest of the line and the other lines verbatim" — toggling one task could silently change unrelated document text. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C191 penkra:apps/web/src/lib/composerImageBlobStore.test.ts — "keeps referenced blobs regardless of age" — attachment cleanup could silently delete an image still referenced by a draft. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C192 penkra:apps/web/src/lib/composerPastedText.test.ts — "round-trips content that looks like old delimiters or transport tags" — pasted text could silently lose content when it resembles a transport delimiter. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C193 penkra:apps/web/src/components/desktopThreadApiTarget.test.ts — "rejects missing, archived, and cross-Space Threads" — an App could target a Thread in another Space. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C194 penkra:apps/web/src/hooks/useLocalStorage.test.tsx — "switches keys before committing a stale value and writes only the new key" — changing a storage key could overwrite another saved value with stale state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C195 penkra:apps/web/src/lib/voiceTranscriptionJobStore.test.ts — "promotes interrupted audio to ready and discards empty journals" — a restart could silently discard a recoverable voice recording. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C196 penkra:apps/web/src/hooks/useProviderCatalog.test.ts — "does not leak another Connection's previous items while the selection changes" — one provider connection could briefly receive another connection's catalog data. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C197 penkra:apps/web/src/pairingBootstrap.test.ts — "scrubs the fragment before exchanging it and redirects after success" — a pairing credential could remain in browser history after authentication. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C198 penkra:apps/web/src/components/chat/chatSelectionActions.test.ts — "rejects missing or ambiguous marker selections" — an ambiguous selection could attach the wrong transcript text to an agent request. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C199 penkra:apps/web/src/lib/voiceRecordingChunks.test.ts — "covers arbitrarily sized input without gaps and repeats only the configured overlap" — transcription could silently omit sections of a voice recording. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C200 penkra:apps/web/src/lib/voiceRecordingChunks.test.ts — "reconstructs an interrupted recording from only complete float samples" — recovery could silently corrupt recorded audio after interruption. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C180 penkra:apps/web/src/lib/threadResourceOpener.test.ts — "rejects relative paths without a Thread directory and traversal" — an untrusted relative link could open a file outside the Thread's directory. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C181 penkra:apps/web/src/lib/externalUrl.test.ts — "rejects %s" — an untrusted external link could execute script or open a local file instead of an HTTP URL. → kept → `apps/web/src/lib/externalUrl.test.ts` (operator 2026-10-29)
- [x] C182 penkra:apps/web/src/persistedRecord.test.ts — "ignores prototype-polluting keys from untrusted input" — a crafted stored record could alter inherited object behavior throughout the renderer. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C183 penkra:apps/web/src/lib/shellQuote.test.ts — "wraps tokens that contain shell metacharacters" — a file path used in a shell command could execute unintended commands. → kept → `apps/web/src/lib/shellQuote.test.ts` (operator 2026-10-29)
- [x] C184 penkra:apps/web/src/lib/shellQuote.test.ts — "escapes embedded single quotes using the close/escape/open idiom" — a quoted file path could break out of its shell argument. → kept → `apps/web/src/lib/shellQuote.test.ts` (operator 2026-10-29)
- [x] C185 penkra:apps/web/src/lib/siteFavicon.test.ts — "keys the request by hostname so links on one site share a cache entry" — full private URL paths or query strings could be sent to a favicon service. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C186 penkra:apps/web/src/lib/chatWorkspaceFolders.test.ts — "adds numeric suffixes when the same slug already exists" — a new chat could silently reuse another chat's workspace directory. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C187 penkra:apps/web/src/bootstrap.test.ts — "migrates desktop storage before loading modules that hydrate app stores" — stores could load empty state before migration and overwrite existing local drafts. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C188 penkra:apps/web/src/lib/connectionDefaults.test.ts — "does not overwrite an established host default with stale browser state" — a stale renderer could silently replace the selected provider account. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C189 penkra:apps/web/src/lib/pdf/pdfLinks.test.ts — "drops unsafe external annotation URLs instead of falling back to unsafeUrl" — a malicious PDF annotation could open a local file or execute a script URL. → kept → `apps/web/src/lib/pdf/pdfLinks.test.ts` (operator 2026-10-29)
- [x] C165 penkra:packages/shared/src/threadExport.test.ts — "blocks export while any message is still streaming" — an export could silently contain an incomplete assistant message. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C166 penkra:packages/shared/src/migrationRecovery.test.ts — "refuses to guess at a marker it cannot trust" — a malformed recovery marker could cause the wrong database backup to be restored. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C167 penkra:packages/shared/src/windowsProcess.test.ts — "skips current-directory command hits from where.exe" — a malicious workspace executable could impersonate a trusted Windows command. → kept → `packages/shared/src/windowsProcess.test.ts` (operator 2026-10-29)
- [x] C168 penkra:packages/shared/src/windowsProcess.test.ts — "rejects batch tokens with cmd.exe control characters" — untrusted arguments could inject commands into a Windows batch process. → kept → `packages/shared/src/windowsProcess.test.ts` (operator 2026-10-29)
- [x] C169 penkra:packages/shared/src/windowsCertificate.test.ts — "rejects incomplete pins and mismatched signer fields" — an update signed by an unexpected publisher could be accepted. → kept → `packages/shared/src/windowsCertificate.test.ts` (operator 2026-10-29)
- [x] C170 penkra:packages/shared/src/serverSettings.connectionDefaults.test.ts — "opencode: established null default is not replaced by paid seed alpha" — startup could silently replace a Free connection choice with a paid account. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C171 penkra:packages/shared/src/desktopIdentity.test.ts — "gives Stable and Dev distinct account-auth callback schemes" — a development instance could receive a production authentication callback. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C172 penkra:packages/shared/src/logging.test.ts — "appends through the threshold and rotates only at the next startup" — process logs containing private data could be created with permissions allowing other users to read them. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C173 penkra:packages/shared/src/conversationRollback.test.ts — "collects unique turn ids from a target message through the tail" — rollback could silently delete the wrong conversation turns. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C174 penkra:packages/sdk/src/permissions.test.ts — "requires review when an identity audience changes" — an App update could send account identity to a new audience without user review. → kept → `packages/sdk/src/permissions.test.ts` (operator 2026-10-29)
- [x] C175 penkra:packages/sdk/src/permissions.test.ts — "distinguishes authority expansion from reductions and explanatory changes" — an App update could gain new required permissions without user review. → kept → `packages/sdk/src/permissions.test.ts` (operator 2026-10-29)
- [x] C176 penkra:packages/sdk/src/manifest.test.ts — "rejects unsafe entrypoints and duplicate declarations" — an App manifest could reference files outside its package or use ambiguous declarations. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C177 penkra:packages/sdk/src/manifest.test.ts — "rejects undeclared host authority instead of accepting arbitrary permission names" — an App could declare unreviewed host authority. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C178 penkra:packages/contracts/src/orchestration.test.ts — "drops legacy provider passwords from decoded provider options" — a legacy password could be propagated into persisted or transmitted provider options. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C179 penkra:packages/contracts/src/orchestration.test.ts — "accepts bounded raster folder icons and rejects untrusted image data URLs" — an SVG or oversized icon could inject active content or exhaust resources. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C162 penkra-node:tests/index.test.ts — "rejects unsigned invocation" — an unsigned caller could invoke a developer's operations without Penkra authorization. → kept → `tests/index.test.ts` (already approved; no new file)
- [x] C163 penkra-node:tests/index.test.ts — "binds developer-page launches to the page audience and exact path" — a launch token could be replayed for a different developer page or approval audience. → kept → `tests/index.test.ts` (already approved; no new file)
- [x] C164 penkra-node:tests/index.test.ts — "keeps exact signed bytes through every supported adapter" — an adapter could verify reserialized data or accept an unauthenticated approval form instead of the signed request bytes. → kept → `tests/index.test.ts` (already approved; no new file)
- [x] C155 penkra:apps/server/src/provider/defaultConnection.test.ts — "keeps explicit OpenCode Free distinct from Go/Zen accounts" — a Free choice could silently send work through a paid account instead. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C156 penkra:apps/server/src/cleanCore/threadQueue.test.ts — "queue is a FIFO persisted on threads.queue" — queued messages could be silently lost or delivered out of order after a restart. → kept → `apps/server/src/cleanCore/threadQueue.test.ts` (operator 2026-10-29)
- [x] C157 penkra:apps/server/src/serverSettings.test.ts — "does not silently replace a disabled text generation selection" — startup could overwrite a user's explicit disabled-provider setting. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C158 penkra:apps/server/src/persistence/SqliteSafety.test.ts — "requires the first SQLite release containing the WAL-reset fix" — an unsafe SQLite runtime could silently corrupt the user's database under concurrent writes. → kept → `apps/server/src/persistence/SqliteSafety.test.ts` (operator 2026-10-29)
- [x] C159 penkra:apps/server/src/voiceTranscription.test.ts — "rejects a provider-returned transcription origin before forwarding the token" — a provider response could redirect a user's transcription credential to an untrusted origin. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C160 penkra:apps/server/src/provider/providerConnectionManifests.test.ts — "keeps Codex credentials and its rebuildable rollout index Connection-scoped" — one provider connection could use or overwrite another connection's credential files. → kept → `apps/server/src/provider/providerConnectionManifests.test.ts` (operator 2026-10-29)
- [x] C161 penkra:apps/server/src/provider/providerConnectionManifests.test.ts — "fails closed for undeclared authentication methods" — an undeclared provider authentication method could be accepted without a configured authority. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C144 penkra:apps/server/src/provider/providerCredentialBroker.test.ts — "disables secret methods when desktop safe storage is unavailable" — a provider credential could be stored without the required desktop secure storage. → kept → `apps/server/src/provider/providerCredentialBroker.test.ts` (operator 2026-10-29)
- [x] C145 penkra:apps/server/src/remoteLink/relaySessions.test.ts — "routes data independently and joins every aborted session on disconnect" — one phone's relay data could be delivered to another phone's session. → kept → `apps/server/src/remoteLink/relaySessions.test.ts` (operator 2026-10-29)
- [x] C146 penkra:apps/server/src/remoteLink/pairingControl.test.ts — "refuses both prompt reads and answers from a phone session" — a paired phone could approve a new pairing on the Mac owner's behalf. → kept → `apps/server/src/remoteLink/pairingControl.test.ts` (operator 2026-10-29)
- [x] C147 penkra:apps/server/src/attachmentStore.test.ts — "parses exact thread segments from attachment ids without prefix collisions" — a Thread could resolve another Thread's attachment when their IDs share a prefix. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C148 penkra:apps/server/src/config.remoteAccess.test.ts — "fails closed for authenticated plaintext remote binds" — remote session credentials could be sent over unencrypted HTTP without explicit opt-in. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C149 penkra:apps/server/src/scratchWorkspaces.test.ts — "does not let path-like thread ids escape the durable root" — an attacker-controlled Thread identifier could write outside the intended workspace root. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C150 penkra:apps/server/src/scratchWorkspaces.test.ts — "adopts surviving files from the legacy temp workspace" — an upgrade could silently abandon existing Thread workspace files. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C151 penkra:apps/server/src/auth/Layers/BootstrapCredentialService.test.ts — "rejects consumed credentials" — a one-use pairing credential could be replayed to create another authenticated session. → kept → `apps/server/src/auth/Layers/BootstrapCredentialService.test.ts` (operator 2026-10-29)
- [x] C152 penkra:apps/server/src/auth/Layers/BootstrapCredentialService.test.ts — "revokes active pairing links" — a revoked pairing link could still be used to authenticate a device. → kept → `apps/server/src/auth/Layers/BootstrapCredentialService.test.ts` (operator 2026-10-29)
- [x] C153 penkra:apps/server/src/provider/pinnedProviderRuntimes.test.ts — "rejects non-official or mutable sources and escaping executable paths" — a provider runtime could be installed from an attacker-controlled source or executable path. → kept → `apps/server/src/provider/pinnedProviderRuntimes.test.ts` (operator 2026-10-29)
- [x] C154 penkra:apps/server/src/provider/pinnedProviderRuntimes.test.ts — "rejects missing targets, invalid digests, and crossed provider/version/platform identity" — a substituted or mismatched runtime artifact could be accepted for installation. → kept → `apps/server/src/provider/pinnedProviderRuntimes.test.ts` (operator 2026-10-29)
- [x] C129 penkra-apps:canvas/src/script-runtime.test.mjs — "execute scripts cannot reach host services" — an untrusted Canvas script could access privileged host services outside its document. → kept → `canvas/src/script-runtime.test.mjs` (operator 2026-10-29)
- [x] C130 penkra-apps:canvas/src/script-runtime.test.mjs — "removing a still-used component property fails without a partial edit" — a failed script could silently leave a document partially edited. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C131 penkra-apps:canvas/src/script-runtime.test.mjs — "Update validates a replacement child tree before applying it" — invalid script output could partially corrupt an authored document hierarchy. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C132 penkra-apps:canvas/src/pending-update-queue.test.mjs — "removes an acknowledged update without touching another document" — acknowledging one document could silently discard unsent edits for another. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C133 penkra-apps:canvas/src/rich-text.test.mjs — "interpolation shifts marks and paragraphs in UTF-16 units" — an edit could silently move hidden link and formatting ranges to the wrong text. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C134 penkra-apps:canvas/src/surface-mutation-boundary.test.mjs — "renderer synchronization cannot author document mutations" — renderer synchronization could silently persist unintended document edits. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C135 penkra-apps:canvas/src/svg-vectors.test.mjs — "fails closed when editable conversion would lose SVG features" — converting an SVG could silently discard unsupported artwork. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C136 penkra-apps:mail/mail-model.test.mjs — "escapeHtml neutralises markup" — a received message could inject executable markup into the Mail interface. → kept → `mail/mail-model.test.mjs` (operator 2026-10-29)
- [x] C137 penkra-apps:mail/operations.test.mjs — "accounts.add stores metadata and a vault password; list hides it" — listing mail accounts could disclose saved passwords to callers. → kept → `mail/operations.test.mjs` (operator 2026-10-29)
- [x] C138 penkra-apps:canvas/collaboration/pen-yjs-model.test.mjs — "concurrent property edits converge without collapsing independent properties" — concurrent collaborators could silently lose independent document edits. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C139 penkra-apps:canvas/collaboration/pen-yjs-model.test.mjs — "invalid subtree insertion is rejected before any partial Yjs mutation" — invalid edits could partially corrupt shared document state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C140 penkra-apps:canvas/collaboration/pen-yjs-model.test.mjs — "undo tracks only the initiating user's transactions" — one collaborator's undo could silently reverse another collaborator's work. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C141 penkra-apps:canvas/src/openpencil-engine.test.mjs — "a remote component refresh cannot echo renderer lifecycle events as authored updates" — rendering a remote change could silently write a new unintended document update. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C142 penkra-apps:canvas/src/openpencil-engine.test.mjs — "a selected frame edit does not serialize derived geometry onto untouched nodes" — editing a frame could silently alter unrelated nodes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C143 penkra-apps:canvas/src/openpencil-engine.test.mjs — "rich-text edits persist style runs and remap nonvisual links in UTF-16 offsets" — a text edit could silently corrupt saved link ranges and formatting. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C119 penkra-apps:canvas/src/exporters/mobile-fonts.test.mjs — "mobile bundles carry exact font bytes and native loaders, with no silent font substitution" — an exported mobile app could silently use a substitute font instead of the authored font. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C120 penkra-apps:canvas/src/exporters/mobile-fonts.test.mjs — "generated source bundles reject normalized name collisions before losing a screen" — colliding generated names could silently drop an exported screen. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C121 penkra-apps:canvas/src/exporters/pdfx-fonts.test.mjs — "PDF export rejects missing glyphs instead of drawing a silent notdef box" — a PDF export could silently replace unsupported text glyphs with boxes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C122 penkra-apps:canvas/src/ooxml-package.test.mjs — "post-generation OOXML injection preserves a PptxGenJS slide and raw DrawingML" — packaging could silently omit or corrupt slide content in an exported PowerPoint file. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C123 penkra-apps:canvas/src/operation-document-store.test.mjs — "applies verified incremental updates before reusing a hydrated document" — an agent could modify stale document state and silently overwrite a newer edit. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C124 penkra-apps:canvas/src/operation-document-store.test.mjs — "does not expose a retained document after access removal" — a revoked user could continue reading a cached document. → kept → `canvas/src/operation-document-store.test.mjs` (operator 2026-10-29)
- [x] C125 penkra-apps:canvas/src/operation-document-store.test.mjs — "serializes operations for one document" — concurrent document operations could overwrite each other. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C126 penkra-apps:canvas/src/operations.test.mjs — "a projection-based edit rehydrates once and rejects a newer authoritative sequence" — a stale edit could silently replace newer document changes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C127 penkra-apps:canvas/src/operations.test.mjs — "invalid execute output fails before any shared update or snapshot write" — invalid agent output could corrupt the shared document before being rejected. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C128 penkra-apps:canvas/src/operations.test.mjs — "a failed post-commit snapshot does not turn a saved edit into a failed execute" — a caller could retry an already committed edit and apply it twice after snapshot failure. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C113 penkra:apps/server/src/provider/claudeManagedAccountLogin.test.ts — "does not surface an untrusted authorization URL" — a provider output could direct a user to a third-party sign-in URL and disclose authentication state. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C114 penkra:apps/server/src/appRuntimeCli.test.ts — "does not evaluate shell-looking content while tokenizing" — untrusted command text could execute shell substitutions instead of remaining literal input. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C115 penkra:apps/server/src/provider/providerProcessDiagnostics.test.ts — "bounds stderr, redacts split credentials, and does not invent memory observations" — credentials split across provider stderr chunks could be written into logs unnoticed. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C116 penkra:apps/server/src/rpcMessageSizes.test.ts — "does not log arbitrary method names or payloads and ignores observer failures" — monitoring could log private RPC payloads or method names. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C117 penkra:apps/server/src/siteFaviconCache.test.ts — "uses the shared bounded outbound policy" — favicon retrieval could reach a private network address or return an unbounded response. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C118 penkra:apps/server/src/appDeveloperLifecycle.test.ts — "rejects changed bytes under an existing version before signing or visibility mutation" — a developer could replace an immutable App release with different bytes under the same version. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C101 penkra-apps:canvas/src/node-reference.test.mjs — "uses the authored path at runtime while resolving effective properties" — a nested component edit could silently target a different authored node. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C102 penkra-apps:canvas/src/image-materialization.test.mjs — "materializes an absolute local image into a durable Canvas blob path" — a design could save a temporary local image path and lose the image after restart. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C103 penkra-apps:canvas/src/image-materialization.test.mjs — "stores imported SVG source bytes without changing their format" — importing an SVG could silently replace the source asset with transformed bytes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C104 penkra-apps:canvas/src/image-materialization.test.mjs — "keeps existing relative asset paths and rejects new relative paths" — a new image path could resolve to an unintended file instead of a durable asset. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C105 penkra-apps:canvas/src/document-model.test.mjs — "Canvas restores cloud snapshots and preserves unsupported content" — restoring a design could silently discard data the current renderer does not understand. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C106 penkra-apps:canvas/src/document-model.test.mjs — "Canvas applies missed lower-sequence updates after its offline update advances the watermark" — an offline edit could cause another user's earlier update to be silently missed. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C107 penkra-apps:canvas/src/document-model.test.mjs — "Canvas undo tracks local edits and leaves remote edits intact" — undo could silently erase another collaborator's work. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C108 penkra-apps:canvas/src/export-bundle.test.mjs — "concurrent directory exports publish exactly one complete bundle" — concurrent exports could silently leave a partial or mixed bundle. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C109 penkra-apps:canvas/src/export-bundle.test.mjs — "concurrent single-file exports never overwrite the winning artifact" — a concurrent export could overwrite the first user's file. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C110 penkra-apps:canvas/src/export-bundle.test.mjs — "dangling symlinks are existing destinations and bundle collisions fail before writes" — an export could follow a symlink or overwrite an existing destination. → kept → `canvas/src/export-bundle.test.mjs` (operator 2026-10-29)
- [x] C111 penkra-apps:canvas/src/export-service.test.mjs — "directory extraction names artifacts by node ID and rejects collisions before writing" — colliding output names could silently replace one exported node with another. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C112 penkra-apps:canvas/src/exporter-ir.test.mjs — "SVG extraction keeps ancestor modes across nested component refs" — an SVG export could silently use the wrong component values. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C90 penkra-apps:canvas/src/document-projection.test.mjs — "projection mutations update properties and structure without replacing the document" — applying an edit could silently replace unrelated document structure. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C91 penkra-apps:canvas/src/document-projection.test.mjs — "recursive scene deletion persists only the highest deleted ancestor" — deleting a scene could persist conflicting descendant deletions and corrupt the document. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C92 penkra-apps:canvas/src/canvas-imports.test.mjs — "Canvas imports enforce exact revisions and namespace library-owned assets" — importing a design could silently load another revision or substitute another library's assets. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C93 penkra-apps:canvas/src/canvas-imports.test.mjs — "Canvas imports reject a document cycle with its concrete path" — a cyclic document import could prevent the design from opening indefinitely. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C94 penkra-apps:canvas/src/document-assets.test.mjs — "keeps SVG source bytes and prepares a separate renderer cache" — rendering an SVG could silently overwrite the user's original asset bytes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C95 penkra-apps:canvas/src/canvas-api.test.mjs — "Canvas retries a transient read transport failure but never replays a write" — a retry could apply the same document mutation twice. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C96 penkra-apps:canvas/src/canvas-api.test.mjs — "Canvas uploads every multipart byte under the exact Pencil asset path" — a multipart upload could silently omit or misplace part of an authored asset. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C97 penkra-apps:canvas/src/canvas-api.test.mjs — "Canvas reassembles bounded asset ranges" — a downloaded asset could silently contain missing or reordered bytes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C98 penkra-apps:canvas/src/canvas-schema.test.mjs — "validation rejects mutual component recursion before resolver expansion" — mutually recursive components could make document expansion hang indefinitely. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C99 penkra-apps:canvas/src/canvas-resolver.test.mjs — "qualified refs use the library namespace and namespace its owned image assets" — an exported design could silently use another library's image asset. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C100 penkra-apps:canvas/src/canvas-resolver.test.mjs — "imported paragraph styles keep source identity while following consumer modes" — an export could silently apply another document's text style. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C67 penkra-backend:apps/server/src/lib/app-registry-developer.test.ts — "rejects an identifier claimed by another developer" — another developer could take over an existing App identity. → kept → `apps/server/src/lib/app-registry-developer.test.ts` (operator 2026-10-29)
- [x] C68 penkra-backend:apps/server/src/lib/app-registry-developer.test.ts — "lists resumable submissions only after verifying App ownership" — an account could inspect another owner's unpublished submissions. → kept → `apps/server/src/lib/app-registry-developer.test.ts` (operator 2026-10-29)
- [x] C69 penkra-backend:apps/server/src/lib/app-registry-publishing.test.ts — "rejects publication through another account's development claim" — one account could publish using another account's App claim. → kept → `apps/server/src/lib/app-registry-publishing.test.ts` (operator 2026-10-29)
- [x] C70 penkra-backend:apps/server/src/lib/app-registry-publishing.test.ts — "finalizes only after S3 size and checksum verification" — tampered package bytes could be published as a verified App release. → kept → `apps/server/src/lib/app-registry-publishing.test.ts` (operator 2026-10-29)
- [x] C71 penkra-backend:apps/server/src/lib/app-registry-publishing.test.ts — "does not disclose or query validations for an unowned submission" — one account could inspect another developer's private submission. → kept → `apps/server/src/lib/app-registry-publishing.test.ts` (operator 2026-10-29)
- [x] C72 penkra-backend:apps/server/src/lib/app-registry-release.test.ts — "publishes every required immutable artifact before making the version visible" — a published release could point to missing or mutable artifacts without the installer knowing. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C73 penkra-backend:apps/server/src/lib/app-publisher-domain.test.ts — "verifies split TXT segments and consumes the challenge atomically" — a publisher-domain proof could be replayed after its first successful use. → kept → `apps/server/src/lib/app-publisher-domain.test.ts` (operator 2026-10-29)
- [x] C74 penkra-backend:apps/server/src/lib/app-publisher-domain.test.ts — "does not verify when DNS publishes another challenge" — an account could claim a domain without proving control of its DNS challenge. → kept → `apps/server/src/lib/app-publisher-domain.test.ts` (operator 2026-10-29)
- [x] C75 penkra-backend:apps/server/src/lib/thread-sync.test.ts — "never deletes S3 files when the local thread folder is missing" — a missing sandbox folder could silently delete the user's durable Thread files. → kept → `apps/server/src/lib/thread-sync.test.ts` (operator 2026-10-29)
- [x] C76 penkra-backend:apps/server/src/lib/thread-sync.test.ts — "never deletes remote files when a restarted sandbox presents an empty folder" — sandbox restart could silently erase durable Thread files. → kept → `apps/server/src/lib/thread-sync.test.ts` (operator 2026-10-29)
- [x] C77 penkra-backend:apps/server/src/lib/thread-sync.test.ts — "restores one newly received attachment without overwriting the whole thread" — restoring an attachment could overwrite unrelated Thread files. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C78 penkra-backend:apps/server/src/lib/channel-attachments.test.ts — "normalizes a WhatsApp document filename without accepting traversal" — a received document name could write outside its Thread directory. → kept → `apps/server/src/lib/channel-attachments.test.ts` (operator 2026-10-29)
- [x] C79 penkra-backend:apps/server/src/lib/channel-attachments.test.ts — "keeps every part within the provider limit without losing text" — a long outbound answer could silently lose content when split for delivery. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C80 penkra-backend:apps/server/src/lib/durable-jobs.test.ts — "keeps agent-turn expiry beyond the intended maximum turn duration" — a durable agent turn could expire while still working and lose its result. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C81 penkra-backend:apps/server/src/lib/realtime.test.ts — "authenticates an installed App without exposing the account cookie to the renderer" — an App renderer could obtain the owner's account session cookie. → kept → `apps/server/src/lib/realtime.test.ts` (operator 2026-10-29)
- [x] C82 penkra-backend:apps/server/src/lib/realtime.test.ts — "isolates project collection events to the authenticated Account" — realtime events could disclose another account's project changes. → kept → `apps/server/src/lib/realtime.test.ts` (operator 2026-10-29)
- [x] C83 penkra-backend:apps/server/src/lib/realtime.test.ts — "evicts an Account from an App channel immediately when access is revoked" — a revoked account could continue receiving private App events. → kept → `apps/server/src/lib/realtime.test.ts` (operator 2026-10-29)
- [x] C84 penkra-backend:apps/server/src/lib/operation-registry.test.ts — "guards every routed operation with its canonical registry key" — a route could omit its operation guard and grant an unauthorized caller access. → kept → `apps/server/src/lib/operation-registry.test.ts` (operator 2026-10-29)
- [x] C85 penkra-backend:apps/server/tests/operations.test.ts — "derives server authorization from each registry operation's scopes" — an operation could execute without its required account scope. → kept → `apps/server/tests/operations.test.ts` (operator 2026-10-29)
- [x] C86 penkra-backend:apps/server/src/lib/canvas-image-generation.test.ts — "does not expose generation through another App's project namespace" — one App could invoke image generation on another App's project. → kept → `apps/server/src/lib/canvas-image-generation.test.ts` (operator 2026-10-29)
- [x] C87 penkra-backend:apps/server/src/lib/canvas-image-generation.test.ts — "rejects malformed or non-PNG generation responses before storage" — invalid image bytes could be stored as a valid document asset. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C88 penkra-backend:apps/server/src/lib/telegram-orchestrator.test.ts — "does not resend an unconfirmed delivery attempt" — a retry after uncertain delivery could send the same answer twice. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C89 penkra-backend:apps/server/src/lib/telegram-orchestrator.test.ts — "delivers a persisted answer that has never been attempted" — recovery could silently drop a saved answer before any delivery attempt. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C53 penkra-backend:apps/server/src/lib/env.test.ts — "requires a 32-byte hexadecimal scope key with a client database pool" — a missing signing key could allow database client scopes to be forged. → kept → `apps/server/src/lib/env.test.ts` (operator 2026-10-29)
- [x] C54 penkra-backend:apps/server/src/lib/env.test.ts — "requires the same signed scope key for the developer pool" — a missing developer scope key could allow forged developer authority. → kept → `apps/server/src/lib/env.test.ts` (operator 2026-10-29)
- [x] C55 penkra-backend:apps/server/src/lib/remote-push.test.ts — "rejects a phone sender and an unpaired recipient" — a phone could send notifications or target an unpaired device. → kept → `apps/server/src/lib/remote-push.test.ts` (operator 2026-10-29)
- [x] C56 penkra-backend:apps/server/src/lib/remote-push.test.ts — "clears only the specific token APNs reports as invalid" — one invalid push token could silently disable notifications for another device. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C57 penkra-backend:apps/server/tests/skills-kinds.test.ts — "rejects blind and stale skill updates with the current revision" — a stale client could silently overwrite a newer skill edit. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C58 penkra-backend:apps/server/src/lib/app-project-domain.test.ts — "quiesces at an exact sequence and completes one atomic Canvas schema snapshot" — an interrupted migration could leave a Canvas snapshot inconsistent with its document schema. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C59 penkra-backend:apps/server/src/lib/app-project-domain.test.ts — "takes one project update lock before checking and appending an update" — concurrent edits could silently overwrite or misorder document changes. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C60 penkra-backend:apps/server/src/lib/app-project-domain.test.ts — "forbids a collaborator from undoing another account's operation" — a collaborator could undo another account's document change without authority. → delete (planner 2026-10-29: visible on use, already covered by a kept case, a UI/renderer race that reload or re-edit fixes, or weaker than the cases held for the budget decision)
- [x] C61 penkra-backend:apps/server/src/lib/app-project-folders.test.ts — "does not permanently delete a folder containing another owner's document" — deleting a folder could permanently erase another owner's document. → kept → `apps/server/src/lib/app-project-folders.test.ts` (operator 2026-10-29)
- [x] C62 penkra-backend:apps/server/src/lib/app-project-trash.test.ts — "does not partially empty Trash when a folder contains another owner's document" — emptying Trash could partly erase documents before discovering an unauthorized item. → kept → `apps/server/src/lib/app-project-trash.test.ts` (operator 2026-10-29)
- [x] C63 penkra-backend:apps/server/src/lib/app-package-validation.test.ts — "fails permission review when the manifest differs from submitted evidence" — an App package could gain permissions the reviewer never approved. → kept → `apps/server/src/lib/app-package-validation.test.ts` (operator 2026-10-29)
- [x] C64 penkra-backend:apps/server/src/lib/app-package-validation.test.ts — "rejects native executable content even when its filename is disguised" — a package could smuggle native executable content past publication validation. → kept → `apps/server/src/lib/app-package-validation.test.ts` (operator 2026-10-29)
- [x] C65 penkra-backend:apps/server/src/lib/app-registry-policy.test.ts — "signs only active immutable revocations with explicit targets" — a revoked App release could remain active because the signed policy omits its revocation. → kept → `apps/server/src/lib/app-registry-policy.test.ts` (operator 2026-10-29)
- [x] C66 penkra-backend:apps/server/src/lib/app-registry-members.test.ts — "enforces the developer and publisher role hierarchy" — a developer without publisher authority could gain publisher access. → kept → `apps/server/src/lib/app-registry-members.test.ts` (operator 2026-10-29)
- [x] C40 penkra-backend:apps/server/tests/health.test.ts — "classifies configured dependencies without exposing secret values" — a public health response could expose database or service credentials. → kept → `apps/server/tests/health.test.ts` (operator 2026-10-29)
- [x] C41 penkra-backend:apps/server/tests/health.test.ts — "uses Postgres SSL for remote databases and plain connections for local dev" — a remote database connection could silently omit TLS and expose credentials or data in transit. → kept → `apps/server/tests/health.test.ts` (operator 2026-10-29)
- [x] C42 penkra-backend:apps/server/src/routes/registry.test.ts — "rejects legacy API tokens even when they identify a client" — a legacy client token could impersonate an Account session at registry routes. → kept → `apps/server/src/routes/registry.test.ts` (operator 2026-10-29)
- [x] C43 penkra-backend:apps/server/src/routes/webhooks.test.ts — "rejects tampering and malformed hex" — a forged WhatsApp webhook could be accepted as authentic. → kept → `apps/server/src/routes/webhooks.test.ts` (operator 2026-10-29)
- [x] C44 penkra-backend:apps/server/src/lib/app-registry.test.ts — "presigns only release package objects selected by App and version" — a caller could obtain a signed download for another App's package. → kept → `apps/server/src/lib/app-registry.test.ts` (operator 2026-10-29)
- [x] C45 penkra-backend:apps/server/src/lib/app-registry.test.ts — "does not expose private or revoked release objects" — a private or revoked App release could be returned for download. → kept → `apps/server/src/lib/app-registry.test.ts` (operator 2026-10-29)
- [x] C46 penkra-backend:apps/server/src/lib/playbooks-domain.test.ts — "does not let a viewer re-share a private Playbook through a collection" — a viewer could disclose a private Playbook to other accounts. → kept → `apps/server/src/lib/playbooks-domain.test.ts` (operator 2026-10-29)
- [x] C47 penkra-backend:apps/server/src/lib/playbooks-domain.test.ts — "returns the existing Run when create is retried for the same Playbook and Thread" — a retry could silently create duplicate Runs and execute work twice. → delete (duplicate Runs are visible)
- [x] C48 penkra-backend:apps/server/src/lib/playbooks-domain.test.ts — "reads a retained Run snapshot after its source Playbook has been deleted" — deleting a Playbook could silently erase the historical Run snapshot. → delete (duplicates the Q30 integration case)
- [x] C49 penkra-backend:apps/server/scripts/local-target.test.ts — "accepts only an explicit localhost local/test/e2e database" — the local bootstrap script could modify a remote or production database. → kept → `apps/server/scripts/local-target.test.ts` (operator 2026-10-29)
- [x] C50 penkra-backend:apps/gateway/src/app.test.ts — "rejects missing internal authentication on both proxy surfaces" — an unauthenticated caller could invoke internal provider proxy endpoints. → kept → `apps/gateway/src/app.test.ts` (operator 2026-10-29)
- [x] C51 penkra-backend:apps/gateway/src/app.test.ts — "forwards an end-user SDK capability only through the internal boundary" — an untrusted external caller could use a privileged SDK capability. → kept → `apps/gateway/src/app.test.ts` (operator 2026-10-29)
- [x] C52 penkra-backend:apps/gateway/src/app.test.ts — "validates hosts, addresses, and content types at the fetch boundary" — an external download request could reach private network addresses or untrusted hosts. → kept → `apps/gateway/src/app.test.ts` (operator 2026-10-29)
- [x] C34 penkra-backend:ops/dev-workspace-supervision.test.mjs — "request failures are observations, not fabricated process exits" — private request error text could be exposed in launcher health observations without the operator seeing the disclosure. → delete (dev tooling)
- [x] C35 penkra-backend:ops/dev-workspace-paths.test.mjs — "preserves an existing Compose identity across folder renames" — renaming a workspace could silently select a new empty database volume instead of existing data. → delete (dev data only)
- [x] C36 penkra-backend:apps/server/tests/dispatches.test.ts — "forces partner-token list queries to that partner" — a partner could list dispatches belonging to a different partner by choosing a query parameter. → kept → `apps/server/tests/dispatches.test.ts` (operator 2026-10-29)
- [x] C37 penkra-backend:apps/server/tests/dispatches.test.ts — "appends server-authored history instead of accepting replacement updates" — a caller could silently forge or replace the recorded dispatch history. → kept → `apps/server/tests/dispatches.test.ts` (operator 2026-10-29)
- [x] C38 penkra-backend:apps/server/tests/programs.test.ts — "scopes client program lists to the authenticated client" — one client could read another client's programs. → kept → `apps/server/tests/programs.test.ts` (operator 2026-10-29)
- [x] C39 penkra-backend:apps/server/tests/programs.test.ts — "rejects a todo outside the program before state or successor writes" — a caller could change another program's task or successor state. → kept → `apps/server/tests/programs.test.ts` (operator 2026-10-29)
- [x] C30 penkra:apps/server/src/appSkillsCatalog.test.ts — "rejects mismatched attribution from the desktop boundary" — an App could publish a skill under another App's identity and cause the agent to use it without noticing. → removed 2026-10-29 (swapped out for C348/C424/C425; delete the file)
- [x] C31 penkra:apps/server/src/remoteLink/tunnelPaths.test.ts — "refuses forbidden paths: %s" — a paired phone could reach local secret or authentication routes outside the intended tunnel API. → kept → `apps/server/src/remoteLink/tunnelPaths.test.ts`
- [x] C32 penkra:apps/server/src/remoteLink/tunnelPaths.test.ts — "refuses extra WebSocket routes, authority query parameters, and method confusion" — a phone could inject authority parameters or invoke a different local route through the tunnel. → kept → `apps/server/src/remoteLink/tunnelPaths.test.ts`
- [x] C33 penkra:apps/server/src/wsStreamBackpressure.test.ts — "can fail on overflow so snapshot-backed streams restart" — a dropped stream update could leave a client silently displaying stale Thread state without resynchronizing. → delete (stale state is visible, and reload resyncs)
- [x] C24 penkra:apps/server/src/effectServer.remoteAccess.test.ts — "rejects an invalid public URL before constructing runtime services" — a non-HTTPS public origin could expose session credentials to a network observer. → delete (over budget. Refusing a non-HTTPS public URL is config validation the operator sets deliberately)
- [x] C25 penkra:apps/server/src/codexHomePaths.test.ts — "uses the isolated overlay as Codex's write home" — a provider process could write account credentials into a different user's shared Codex home. → delete (over budget. A single-user Mac; account mixing shows in the connection)
- [x] C26 penkra:apps/server/src/cleanCore/messageAdmission.test.ts — "finds the exact admitted user item or queue entry, scoped to its thread" — an uncertain send retry could duplicate a user's message or mistake another Thread's message for its own. → delete (a duplicate message is visible)
- [x] C27 penkra:apps/server/src/provider/providerCliVersionProbe.test.ts — "classifies timeouts" — an unresponsive provider version command could silently block startup indefinitely. → delete (a stall is visible)
- [x] C28 penkra:apps/server/src/remoteLink/devicesControl.test.ts — "rejects a stale account's list when ownership changes during the read" — switching accounts during a device-list read could expose the previous account's paired devices to the new account. → kept → `apps/server/src/remoteLink/devicesControl.test.ts`
- [x] C29 penkra:apps/server/src/remoteLink/devicesControl.test.ts — "prevents phone clients from reading, changing, or subscribing to device state" — a paired phone could inspect or alter device settings reserved for the Mac owner. → kept → `apps/server/src/remoteLink/devicesControl.test.ts`
- [x] C21 penkra:apps/server/src/codexAppServerManager.failures.test.ts — "rejects a provider request timeout and clears the pending request" — a Codex request that never receives a reply could leave a user turn waiting indefinitely and retain its pending request. → delete (a stuck turn shows a spinner forever, so it's visible)
- [x] C22 penkra:apps/server/src/stream/collectUint8StreamText.test.ts — "truncates by bytes while continuing to drain the stream" — stopping reads at the diagnostic byte limit could fill a provider pipe and silently block its process. → delete (a blocked provider shows as a stuck turn, so it's visible)
- [x] C23 penkra:apps/server/src/serverRuntimeStartup.test.ts — "fails queued commands when startup readiness fails" — commands queued before a failed startup could otherwise remain unresolved forever. → delete (a startup failure is visible)
- [x] C16 penkra:apps/server/src/provider/claudeSharedMcpConfig.test.ts — "copies only shared MCP definitions and preserves isolated account state" — copying shared Claude settings could overwrite one account's authentication identity with another account's. → delete (over budget. The wrong account shows in the connection)
- [x] C17 penkra:apps/server/src/persistence/Migrations/215_ScopedRemoteDevices.test.ts — "preserves unexpected unowned trust rather than guessing ownership or deleting it" — migration could silently delete existing paired-device trust or assign it to the wrong account. → delete (already-run migration (215 is applied))
- [x] C18 penkra:apps/server/src/agentGateway/commandSurface.test.ts — "returns session, thread and turn authorization failures" — an inactive agent session or turn could execute a write command after its authority ended. → kept → `apps/server/src/agentGateway/commandSurface.test.ts`
- [x] C19 penkra:apps/server/src/provider/qaFixtureLaunch.test.ts — "requires a test build and exact disposable Dev profile" — a scripted QA provider could run against a production profile and touch real user state. → delete (QA tooling, not product)
- [x] C20 penkra:apps/server/src/persistence/DatabaseHealth.test.ts — "rejects malformed canonical item JSON" — a corrupt database could be accepted as a healthy recovery source and silently lose unreadable thread content. → removed 2026-10-29 (swapped out for C348/C424/C425; delete the file)
- [x] C13 penkra:apps/server/src/provider/openCodeNativeSnapshots.test.ts — "rejects invalid native hashes and escaping project identities before invoking Git" — a provider-supplied project identity could address a path outside the intended snapshot root. → delete (over budget. The identity comes from Penkra's own pinned OpenCode)
- [x] C14 penkra:apps/server/src/provider/openCodeNativeSnapshots.test.ts — "rejects a source/destination collision including a revert-only snapshot" — snapshot restoration could overwrite the source data when both paths identify the same location. → delete (over budget. A collision fails the restore visibly)
- [x] C15 penkra:apps/server/src/startupAccess.test.ts — "detects loopback hosts" — a non-loopback address could be treated as local and bypass protections meant for network clients. → delete (covered by the kept non-loopback cases in `wsRpc.auth.test.ts`)
- [x] C7 penkra:apps/server/src/remoteLink/pushSender.test.ts — "seals only for paired phones not viewing the thread" — an unpaired phone could receive a notification, or private thread title and body could be sent to the relay in plaintext. → kept → `apps/server/src/remoteLink/pushSender.test.ts`
- [x] C8 penkra:apps/server/src/provider/providerNativeStatePaths.test.ts — "gives each immutable credential generation a distinct address" — a newly authenticated provider connection could reuse a previous generation's credential files without the account owner noticing. → removed 2026-10-29 (swapped out for C450/C451/C470/C471; delete the file)
- [x] C9 penkra:apps/server/src/provider/providerNativeStatePaths.test.ts — "rejects malformed profile references instead of guessing an address" — a malformed credential reference could resolve to another connection's files. → removed 2026-10-29 (swapped out for C450/C451/C470/C471; delete the file)
- [x] C10 penkra:apps/server/src/agentGateway/diagnosticSanitizer.test.ts — "redacts sensitive keys and secrets embedded in strings" — credentials could be returned in agent gateway diagnostics without the user seeing their disclosure. → kept → `apps/server/src/agentGateway/diagnosticSanitizer.test.ts`
- [x] C11 penkra:apps/server/src/agentGateway/diagnosticSanitizer.test.ts — "redacts URL credentials and sensitive query parameters" — diagnostic URLs and headers could leak tokens and passwords to an agent. → kept → `apps/server/src/agentGateway/diagnosticSanitizer.test.ts`
- [x] C12 penkra:apps/server/src/orchestration/messageTurnId.test.ts — "keeps the existing turn id when a later event carries a different one" — a delayed provider event could silently reassign a saved message to a different turn. → delete (turn ordering is visible in the transcript)
- [x] C1 penkra:apps/server/src/provider/providerPermissionPolicy.test.ts — "declines restricted execution" — a provider could execute a restricted command without the approval the user requested. → kept → `apps/server/src/provider/providerPermissionPolicy.test.ts`
- [x] C2 penkra:apps/server/src/processArgumentRedaction.test.ts — "redacts sensitive flag values in both supported forms" — API keys and tokens passed in command arguments could be written to diagnostic logs without the user seeing the leak. → removed 2026-10-29 (swapped out for C450/C451/C470/C471; delete the file)
- [x] C3 penkra:apps/server/src/processArgumentRedaction.test.ts — "redacts bearer and OpenAI-style secret tokens" — bearer and API secrets in process diagnostics could reach logs unnoticed. → removed 2026-10-29 (swapped out for C450/C451/C470/C471; delete the file)
- [x] C4 penkra:apps/server/src/cleanCore/threadErrors.test.ts — "terminates on a cyclic cause chain" — a cyclic provider error could trap request handling indefinitely instead of completing it. → delete (a cyclic-error hang shows as a request that never finishes, so it's visible)
- [x] C5 penkra:apps/server/src/provider/providerConnectionDisplayIdentity.test.ts — "uses a manifest prefix and the exact final four credential characters" — a connection label could expose more of a saved API key than its intended suffix. → delete (the connection label is visible)
- [x] C6 penkra:apps/server/src/httpByteRange.test.ts — "resolves %s over %s bytes" — an incorrect byte range can silently return the wrong part of an attachment or downloaded file. → delete (a wrong byte range gives a visibly broken file)


**Step 4: the one added test.** In `Migrations.test.ts`, add a run on a real older database:
- A checked-in fixture `apps/server/src/persistence/fixtures/pre-migration.sqlite`, made from a **rehearsal copy** (rule 0.3, §3.0) of an older Penkra database.
- Trimmed to a few threads, with all personal content replaced by placeholder text.
- Under 1 MB.

Assert that every migration completes, `PRAGMA integrity_check` = `ok`, and thread, message and folder counts match the fixture's.

**Fixture source (Q6, planner 2026-10-28):** use the existing updater snapshot from 2026-10-26 (schema v214, before the v215 migration; `quick_check` ok in `docs/qa/wal-snapshot-investigation-20261028.md`). It is a stopped, consistent pre-migration copy, which is what §3.0 exists to produce, so Production does not need to be quit.
1. Copy it without opening it for writing: `sqlite3 'file:<snapshot>?mode=ro&immutable=1' "VACUUM INTO '$PWD/.penkra/scratch/migration-fixture/raw.sqlite'"`. The snapshot itself is never opened any other way, moved or changed.
2. Work only on `raw.sqlite`:
   - keep 3 threads in 2 folders (one with a finished turn, one with a tool call, one with a queued or steered message if any exists), and delete all other threads with their rows;
   - replace every value written by a person, agent, tool or provider (message and item text, titles, prompts, tool input/output, provider payload JSON, attachment names and paths, folder names and paths, account name/email) with `placeholder <n>`;
   - delete attachment blobs and any secrets or tokens;
   - a column whose content you can't classify is replaced too.
3. `VACUUM INTO apps/server/src/persistence/fixtures/pre-migration.sqlite`. Check:
   - it is < 1 MB;
   - `PRAGMA integrity_check` = `ok`;
   - `strings` on it finds none of: the operator's name, email, `/Users/`, `@penkra.com` or any real thread title from the snapshot.
4. Trash `.penkra/scratch/migration-fixture/`.

**Privacy check, clarified (Q7):** the `strings` rule means no original content, not every substring coincidence. The fixture passes when all of these hold:
- no exact original thread title appears;
- no original title of 8 or more characters appears as a substring;
- every text value outside `sqlite_master` and `effect_sql_migrations` is a placeholder, an enum or JSON-structural value, an id or a timestamp;
- the FTS index holds only trigrams of placeholder text.

Shorter titles (4–7 characters) that occur inside schema SQL or binary pages are coincidences and are allowed. The planner verified the current 380,928-byte fixture against these on 2026-10-28:
- the only remaining texts are `placeholder space/folder/thread/model/message`, `folder`, `project`, `codex`, `full-access`, `idle`, `user`, `{"panes":[]}`, `[]` and `version`;
- `fts5vocab` lists only trigrams of "placeholder message".

Commit it as is.

**Step 5: wiring.**
- `bun run test` = the kept files only (server vitest include list = the table above, minus contracts). It runs in under a minute.
- `providers:bump` runs the contract suite. The smoke test runs only in the release flow.
- `.github/workflows/ci.yml`: one job running typecheck, lint and `bun run test`. Delete the `browser_tests` and `workspace_tests` jobs.
- `verify:affected` becomes `brand:check && fmt:check && lint && typecheck && test`.
- `AGENTS.md`: replace any instruction to write or run other tests with the P36 bar.

**Done when:**
- `git worktree list` shows one entry and `git branch` only `main`;
- `find apps packages -name '*.test.*' -o -name '*.browser.tsx'` lists only the table's files (plus contract files);
- `bun run test` passes in under a minute;
- CI has one test job.

**P36 across every Penkra repo (operator, 2026-10-28: "Yes all").** The same rules (one checkout on `main`, no worktrees or branches, only truly needed tests) apply to every repo in the workspace. State measured 2026-10-28:

| Repo | Checkout today | Worktrees / branches | Test files |
|---|---|---|---|
| `penkra-apps` | on `feat/playbooks-app`, not `main` | 19 / 88 | ~630 outside `.penkra/` scratch (canvas 596) |
| `penkra-backend` | on `feat/playbooks-backend`; `penkra-backend-mobile-client-auth` is its worktree on `mobile-client-auth` | 8 / 21 | ~50 in `apps/` + `ops/`, plus copies under `.penkra/scratch` |
| `penkra-website` | `main`; `penkra-website-mobile-client-auth` is its worktree | 2 / 2 | 5 |
| `penkra-app` (iPhone) | `main` | 1 / 2 | 21 |
| `penkra-node`, `penkra-app-expo` | `main` | 1 / 1 | 1 (kept, trimmed), 0 |

**Consolidation rules (each repo, implementer, before any test deletion):**
1. **List first, then merge.** For each worktree and branch, list the commits not on `main` and anything uncommitted, and show the list to the operator. Unmerged work is **merged into `main`**, never deleted, unless the operator says it is abandoned. This covers `mobile-client-auth`, which holds the phone relay and auth work, and both `feat/playbooks-*` branches.
2. Then each repo's single checkout is its folder in the workspace, on `main`. Remove the extra worktrees (`git worktree remove`, `git worktree prune` for the `/private/tmp` ones) and the merged branches. Delete the `*-mobile-client-auth` folders once merged.
3. `.penkra/scratch/` copies inside repos are not source: they are excluded from the counts and deleted (after listing) if they hold nothing uncommitted.

**Order across repos:** consolidate every repo (step 1 and the consolidation rules) before deleting tests in any of them. The `mobile-client-auth` merge decides which relay-server tests exist to keep.

**Kept tests per repo** (same bar; everything else deleted under the same classify-before-delete rule):

| Repo | Keep | Protects |
|---|---|---|
| `penkra-app` | `RelayFrameTests`, `RelayPairingTests`, `TunnelCodecTests`, `TunnelTextReceiverTests`, `TunnelSendWindowTests`, `SealedPushTests` | the phone side of the same wire formats, chunking, send window and push encryption as the desktop's kept remoteLink tests |
| | `PendingSendTests` | the durable `messageId`: a resent message is never delivered twice |
| | `AccountAuthTests`, only `testWrongSchemeAndNonceNeverExchangeAndExpiredSessionClears` (Q4) | a callback with the desktop scheme or a wrong state never reaches the code exchange; an expired session is cleared; an invalid configuration never deletes the session |
| | `RemoteDeviceTests`, only `testTrustIsScopedToAccountAndRequiresRegistration` (Q4) | a Mac's key is trusted only for the account that accepted it, never before this phone is registered, and never empty |
| | the rest of `AccountAuthTests` (`testRFC7636Challenge`, `testMobileCallbackExchangesPKCEPersistsAndRestoresAccount`, the device-only `testPhysicalProductionAccountSession`) and of `RemoteDeviceTests`: delete, with helpers only they use (`MemoryAccount`, `fixture`, `MemoryPhoneIdentity` stay if the kept case uses them) | happy-path sign-in and registration fail visibly |
| `penkra-backend` | `auth.test`, `account-auth-trusted-origins.test`, `app-identity-tokens.test`, `app-identity-access.test`, `security-primitives.test`, `master-password.test` | sign-in, token and secret handling |
| | `apps/server/tests/providers.test.ts`, only these (Q13) | provider credentials can't be tampered with, picked by another client or leaked: |
| | • "round trips authenticated encryption and rejects tampering or the wrong context" | |
| | • "allows a client credential or explicitly shared global only" | |
| | • "returns a normalized report without leaking the credential into output or audit" | |
| | • "prevents a client token from selecting another client's credential" | |
| | `apps/server/tests/updates.test.ts`, only "rejects a missing token before redirecting to the release", "fails closed when the gate secret is not configured" and "rejects unknown platforms and unsafe filenames" (Q13) | no update download without the gate token, and no path injection |
| | `apps/server/src/lib/instructions.test.ts`: the four stale-revision cases (Q24, under the standing rule) | a stale instruction revision never overwrites newer user-authored content |
| | the real-storage e2e version (`ops/run-disposable-e2e.mjs:848-876`, Q24): delete. It adds one fact: SeaweedFS honours S3 conditional writes (`If-Match`/`If-None-Match`). That is a property of the pinned image, so verify it when the image changes, not on every run. Add this line to the SeaweedFS section of `penkra-backend/README.md`: "When bumping the SeaweedFS image (`chrislusf/seaweedfs:3.96` today), confirm a `PutObject` with a stale `If-Match` returns 412 before merging." | |
| | unknown-email sign-in (Q15): move the e2e assertion (`ops/run-disposable-e2e.mjs:908-921`) into `apps/server/src/lib/auth.test.ts` as one case. Mock the mail sender. Assert that an unknown email gets the same response body and status as a known one, and that the sender is never called. | sign-in doesn't reveal which emails have accounts |
| | e2e data-preservation scenario (`ops/run-disposable-e2e.mjs:506-565`, Q14): delete. It proves already-applied migrations of legacy queue and key data (already-run migrations rule). | |
| | `app-registry-signing.test`, `app-registry-revocation.test`, `registry-permission-contract.test` | a tampered, revoked or over-permissioned App can't be published or installed |
| | `scoped-sql.test` | one account can never read another's data |
| | relay server wire tests on `mobile-client-auth` (once merged) | the relay end of the phone wire format |
| | `apps/server/src/routes/remote-devices.test.ts`, whole file (Q5) | sealed-notification requests are authenticated; registration uses the session's account, never a caller-sent one; a device bearer never replaces the account session; caller-written presence and malformed identities are refused; a Mac reads only its own pairings; every mutation acts on the bearer's device |
| | `apps/server/src/lib/account-auth-electron.test.ts`, only "rejects an unregistered client" and "retains state and PKCE verification for mobile" (Q5) | an authorization code is never issued to an unknown client, and mobile sign-in cannot skip state or PKCE. The other five cases (upstream pin, mobile cookie selection, shipped packets, legacy default, email verification) are visible when broken: delete |
| | `apps/server/tests/webhooks.test.ts`, only "maps invalid Stripe signatures to a typed client error" and "rejects invalid Paystack webhook signatures" (Q8) | a forged payment event is never accepted. The other four cases (not-configured errors, signed-payload parsing, malformed signed payload) are visible or need a valid provider signature: delete |
| | `apps/server/tests/durable-turns.test.ts`, whole file (Q8) | a terminal invalid turn releases the thread's strict FIFO (otherwise every later message silently stalls), and a non-terminal one stays retryable |
| | **Role privileges (Q10): not a test file.** The check moves from `ops/run-disposable-e2e.mjs:576-615` into `.github/workflows/migrate.yml` step "Verify migrated schema", so it runs against the real database after every migration. See the SQL below. | developer and client roles can never read `pgboss.job` or call each other's enqueue functions |
| `penkra-website` | `lib/download-assets.test.ts`, only "rejects untrusted download origins" | the download button can never point at a non-`https://github.com/penkrahq/penkra/releases/` file; losing that check silently ships an attacker's executable |
| | `lib/electron-auth-query.test.ts`, only "rejects malformed padding and unrelated clients" and "accepts and preserves the separate mobile client while rejecting desktop overrides" | a sign-in request for an unknown `client_id`, flavor or instance is refused, so an authorization code is never issued for another app |
| | `lib/auth-client.test.ts`, only "returns the mobile client to its own scheme without changing desktop callbacks" | the code is never returned to an unknown app's scheme (`unknown-app` and dev-instance mobile → `undefined`) |
| | everything else in these three files, plus `app/download/[platform]/route.test.ts` and `components/download-page.test.ts`: delete | asset choice, platform routes and the happy-path callbacks are visible when broken (sign-in or download fails) |
| `penkra-apps` | `apps/ui-model.test.mjs`: only "renders bounded Markdown without trusting raw HTML or unsafe links" (Q17) | registry Markdown can't run script |
| | `apps/operations.test.mjs`: only "rejects installation mutations from another App" and "requires explicit update grants and rejects self-management" (Q17) | another App can't install, update or remove Apps |
| | `explorer/operations.test.mjs`: only "rejects parent escapes and symlink escapes for reads and writes" and "in-root symlinks use target metadata; dangling and escaping links are unavailable" (Q18) | no read, write or mkdir outside the root |
| | `explorer/explorer-model.test.mjs`: only "HTML escaping protects generated tree markup" (Q18) | a file name can't inject markup |
| | `playbooks/operations.test.mjs`: only "updates supplied fields while preserving the complete existing content" (Q19) | a partial update never drops description, files, App or model selections |
| | `canvas/src/collection-cache.test.mjs`: only "collection caches are account scoped and malformed entries are ignored" (Q20) | another account never reads the cache |
| | `canvas/src/share-people.test.mjs`: only "Navii receives only an account ID seed and initials remain local" (Q20) | names and emails never reach the avatar service |
| | `canvas/src/vector-path.test.mjs`: only "DrawingML fill lowering preserves both source rules under either destination rule" (Q21) | exported shapes keep their fill geometry (silent corruption of the exported file) |
| | everything else, including `browser/downloads-model.test.mjs` and `simulator/simulator-model.test.mjs` (Q22: its in-use refusal duplicates the host guard in `apps/desktop/src/simulatorManager.ts:261-285`, and its cancellation case is visible) | App UIs are reviewed by the planner |

**Test command (`penkra-apps`):** the root `package.json` gets `"test": "node --test <the kept files above>"`. CI runs it in its single job.

**Canvas export compatibility suites (Q34–Q36, planner 2026-10-28).**
- **Keep only `canvas/compatibility/pdf-profile-conformance.test.mjs`, as a release check.** It does not run in CI.
  - Why: `src/exporters/pdf.mjs` writes PDF/A and PDF/UA identification metadata. A file that claims a profile it fails looks perfect, and is only rejected later by an archive or accessibility check. That is the silent "falsely labelled" case.
  - Before publishing any Canvas version, run `node --test canvas/compatibility/pdf-profile-conformance.test.mjs`, with Docker image `penkra-verapdf:1.30.2` present (or `CANVAS_VERAPDF` pointing at veraPDF 1.30.2), and report the result in the release notes.
  - Add that sentence to the release section of `canvas/README.md` (or create a `## Release` heading there).
- **Delete every other `canvas/compatibility/*.test.mjs` and the assets only they use:**
  - `pdf-text-render`;
  - `mobile-export-compilation` and the six `mobile-*-fidelity`;
  - `vector-fidelity`, `pdf-vector-render`, `raster-compositing-fidelity`, `powerpoint-render-evidence`.
- **Why those go:**
  - generated SwiftUI or Compose code that doesn't compile fails visibly when the App is built;
  - visual differences (fonts, sizing, paint, blending, placement) and unselectable PDF text are visible when the exported file is opened;
  - export appearance is the planner's review in the real app;
  - the one silent geometry loss (fill rules) is already kept as a unit case in `vector-path.test.mjs` (Q21).
- **Before deleting,** check the `mobile-fixtures/` projects and `canvas/research/` captures for anything a kept file uses. If nothing uses them, delete them with the tests.
- **Q38 decision, which replaces the previous bullet:**
  - **Delete** the QA harnesses and their inputs:
    - `scripts/verify-mobile-corners.mjs`, `verify-mobile-gaps.mjs`, `verify-mobile-shape-opacity.mjs`, `verify-mobile-vectors.mjs`, `verify-powerpoint-vectors.mjs`, `verify-roleless-pdf.mjs`;
    - `scripts/generate-mobile-qa-fixtures.mjs`, `generate-font-delivery-fixtures.mjs`;
    - `canvas/compatibility/` except the kept `pdf-profile-conformance.test.mjs` and the files it imports;
    - `canvas/research/` (≈236 MB).
    They are measurement tests in script form, and the same P36 reasoning applies. `scripts/generate-icon-chunks.mjs` is a build step: keep it.
  - **`src/capability-tables.mjs` keeps every row and its status and measured claims.** In each evidence string, replace the cited paths (`compatibility/…`, `research/…`, `scripts/verify-…`) with `(evidence removed in P36; see <sha>)`. `<sha>` is the last commit that contains those files, i.e. the parent of the deletion commit. The claims stay true and traceable in git, with no dangling paths.
  - **Commit:** the deletion and the citation edit go together in the P36 deletion commit for `penkra-apps`.

**`penkra-apps` CI (Q25).** The Apps are independent plain-JavaScript folders, so there is no typecheck step.
- **Root `package.json`:**
  - `"private": true`, no workspaces;
  - devDependency `oxlint` exact `1.56.0`;
  - scripts `"lint": "oxlint --quiet --report-unused-disable-directives"` and the `test` script above.
- **Root `.oxlintrc.json`:** a copy of `penkra/.oxlintrc.json` with `ignorePatterns` = `["**/node_modules", "**/dist", "**/build", "**/output", "**/tmp", "canvas/vendor", "canvas/research", "canvas/compatibility", "**/*.min.js"]`.
- **New `.github/workflows/ci.yml`**, one job `check` on `ubuntu-latest`, triggered by `push` to `main` and `workflow_dispatch`. Steps:
  1. `actions/checkout@v7`;
  2. `actions/setup-node@v6` with Node 22;
  3. `oven-sh/setup-bun@v2` with `bun-version: 1.4.0`;
  4. `npm ci`;
  5. `bun install --cwd canvas --frozen-lockfile` (the Canvas export check needs those dependencies);
  6. `npm run lint`;
  7. `npm test`.
- **Commit:** `Chore: one CI job for the Apps repo`. Lint errors follow the website's 20-error rule.
| `penkra-app-expo` | none | |

**Wiring per repo:**
- Its test command runs only the kept files, in under a minute.
  - For `penkra-app`, that is the Xcode test plan of the unit-test target listing only the kept test classes.
  - **How the one-minute limit is measured for `penkra-app` (Q12):** the limit covers running the tests, not building the app or booting the simulator.
    1. `xcrun simctl boot "iPhone 17"` (or any installed iPhone simulator) and wait for `xcrun simctl bootstatus <udid> -b`.
    2. `xcodebuild build-for-testing -scheme PenkraMobile -testPlan PenkraMobile -destination 'id=<udid>'`.
    3. `time xcodebuild test-without-building` with the same arguments.
    - Step 3 must take under 60 s; report its time and the `xcresult` test duration.
    - A cold CoreSimulator launch, like the 384.6 s one, is an environment cost and is not counted. Rerun step 3 on the booted simulator.
    - If step 3 is still over 60 s on a booted simulator, write the `xcresult` per-test durations into section Q. Don't change the runner.
  - The UI-test target is removed from the scheme and the project.
- Its CI (if any) is one job: typecheck, lint, tests.
  - **`penkra-website` lint (Q3):** add `oxlint` at the desktop's version, exact `1.56.0`, as a devDependency (`pnpm add -D oxlint@1.56.0`).
    - `package.json` gets `"lint": "oxlint --quiet --report-unused-disable-directives"`.
    - New `.oxlintrc.json`, a copy of `penkra/.oxlintrc.json` (same plugins, categories and three rules) with `ignorePatterns` = `[".next", "storybook-static", "node_modules", "*.tsbuildinfo", "next-env.d.ts"]`.
    - `ci.yml` gets a `Lint` step (`pnpm lint`) between `Typecheck` and `Test`. `Build` stays.
    - One commit: `Chore: lint the website with oxlint`. Errors found by `--quiet` are fixed in that commit; if there are more than 20, list them in section Q instead of fixing.
  - **`penkra-backend` role-privilege check (Q10).** Append this block to the `DO $verify$` body in `migrate.yml` "Verify migrated schema", before its final `END`. It uses the same roles as the step "Reconcile client-schema guard" and the same expectations as the e2e assertion. Make it in the same commit that deletes the e2e suite.
    Add `r record;` under the existing `DECLARE required_table text;`, and in the body:
    ```sql
    SELECT client_role, developer_role INTO r FROM core.client_schema_guard_config WHERE singleton;
    IF NOT has_table_privilege(r.developer_role, 'client.approval', 'SELECT,INSERT,UPDATE')
       OR NOT has_table_privilege(r.developer_role, 'client.notification', 'INSERT')
       OR NOT has_table_privilege(r.developer_role, 'client.organization_key', 'SELECT')
       OR has_table_privilege(r.developer_role, 'pgboss.job', 'SELECT')
       OR has_table_privilege(r.client_role, 'pgboss.job', 'SELECT')
       OR NOT has_function_privilege(r.developer_role, 'pgboss.enqueue_approval_execution(uuid,uuid,uuid)', 'EXECUTE')
       OR has_function_privilege(r.developer_role, 'pgboss.enqueue_agent_turn(uuid,uuid)', 'EXECUTE')
       OR NOT has_function_privilege(r.client_role, 'pgboss.enqueue_agent_turn(uuid,uuid)', 'EXECUTE')
       OR has_function_privilege(r.client_role, 'pgboss.enqueue_approval_execution(uuid,uuid,uuid)', 'EXECUTE')
    THEN
      RAISE EXCEPTION 'Role privileges wrong after migration: developer %, client %', r.developer_role, r.client_role;
    END IF;
    ```
    - Before deleting the e2e suite, read the rest of `ops/run-disposable-e2e.mjs` for other `NEEDED` assertions. Any such assertion becomes a `migrate.yml` check if it is about database state, otherwise it goes to section Q.
  - **`penkra-backend` lint (Q9):** the same tool and config as the website. Exact `oxlint@1.56.0` as a root devDependency.
    - Root `package.json`: `"lint": "oxlint --quiet --report-unused-disable-directives"`.
    - Root `.oxlintrc.json`: a copy of `penkra/.oxlintrc.json` with `ignorePatterns` = `["**/dist", "node_modules", "*.tsbuildinfo", "services/sandbox/penkra-sandbox", "tmp"]`.
    - `ci.yml` keeps one job with these steps: install, `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.
    - **Revised by Q27–Q31: the e2e suite is trimmed, not deleted.** Some security and data boundaries only exist in real PostgreSQL, so backend CI keeps one database step after `pnpm test`, in the same job:
      `pnpm local:infra:up`, then `pnpm qa:disposable-e2e`, then `PLAYBOOKS_INTEGRATION_DATABASE_URL=… pnpm test:playbooks:integration`, then `pnpm local:infra:reset`. Keep the existing failure-diagnostics step.
      - **`ops/run-disposable-e2e.mjs` is trimmed in place to exactly:**
        - its setup (infra, roles, migrations, server start) and teardown;
        - the role-privilege check, until the `migrate.yml` version (Q10) lands, then delete it here;
        - lines 1075-1204, real RLS refusing unsigned, forged, substituted and cross-transaction-replayed scope proofs (Q27);
        - lines 1605-1849, the schema guard repairing or refusing isolation-disabling changes, partitions included (Q27);
        - lines 953-1006, a client update without `instructions` keeps the 12,000-character value and an explicit empty value clears it (Q31).
      - **Everything else in it is deleted:**
        - the approval kill-and-requeue scenario, lines 1492-1572 (Q28). It tests a manual requeue procedure, not automatic recovery. Turn-queue stalls stay covered by `durable-turns.test.ts`;
        - the provider audit scenario, lines 2206-2259 (Q29), which moves as below;
        - every other scenario not named above.
      - **`apps/server/src/lib/playbooks-domain.integration.test.ts` (Q30):** keep only the access-union and revocation cases (direct grants, several collections) and the Run-snapshot-after-deletion case. It runs in the database step above.
      - **The one-minute limit** applies to `pnpm test` only. The database step is timed separately; report its time.
    - **Provider audit (Q29):** add one case to the kept `apps/server/tests/providers.test.ts`. Use the real `startAudit`/`finishAudit` with the database `query` mocked (as `durable-turns.test.ts` mocks `getPool`), and assert that no persisted `detail` or `error` parameter contains the credential string. Delete the e2e version.
    - **Sandbox Go tests (Q32):** keep `services/sandbox/uidmap_test.go`, trimmed to these cases:
      - stable per-client UID;
      - cross-client reuse refusal;
      - traversal and symlink escape refusal;
      - user files kept during cleanup.
      In the CI job, add `actions/setup-go@v6` with `go-version-file: services/sandbox/go.mod`, then `go test ./...` with `working-directory: services/sandbox`. Locally, `/usr/local/bin/go` is an x86_64 binary and won't run on this Mac. Use an arm64 Go 1.25 (`mise use -g go@1.25`) to run it; don't change the Mac's global Go setup.
    - The other workflows (deploy, migrate, smoke, storage-governance, configure-model-provider) are unchanged.
    - Commit: `Chore: lint the backend with oxlint`. Lint errors follow the same 20-error rule as the website.
- Its `AGENTS.md`/README test instructions point to the P36 bar.
- Xcode UI tests (`AccountSignInUITests`) and the `phone-proxy.test.mjs` harness in `penkra-app` are deleted.

**Done when, for every repo:**
- `git worktree list` shows one entry;
- `git branch` shows only `main`;
- only the kept test files exist;
- its test command passes in under a minute.

### P46. Phone: match the desktop for thread composer, folders and loading (operator, 2026-10-30; after P45)

Found by the operator on the iPhone, causes verified in `penkra-app` by the planner.

0. **Done by the planner (`penkra-app`, 2026-10-30):** sending from the new-thread screen used to push a second screen with the thread. Now home has one navigation path (`HomeStack`, `HomeRoute`), and the new-thread route is replaced by the thread in place, so Back returns to the list. Verified in the simulator. Keep this when wiring P46 items 4–5: a waiting new thread opens the same way.

1. **Composer model and effort per thread, set before anything loads.**
   - Cause: `Store` keeps one global `model`/`effort`. `openThread` changes the model only after subscribing, reading items and restoring the draft, so the previous thread's choice shows first. The effort is never taken from the thread at all: the summary's `modelOptions` (JSON: `effort` for Claude, `reasoningEffort` for others; see `penkra/apps/server/src/wsRpc.ts:477`) is ignored, and the default is the hard-coded `"High"`.
   - Fix, the same way the desktop does it (`ChatView.tsx`: thread `modelSelection`, overridden by the thread's composer draft `modelSelectionByProvider`):
     - the composer selection is keyed by thread (`""` = new thread), like `drafts`;
     - a thread's selection starts from its summary's `model`, `connectionId` and parsed `modelOptions`, and is set synchronously at the start of `openThread`, before any `await`;
     - changing model or effort in a thread changes only that thread's selection; the new-thread composer keeps its own;
     - remove the `"High"` default: with no thread value, use the model's first supported effort, as today's `didSet` does;
     - compare effort values in their wire form (lowercase) and capitalize only in the label.
   - Acceptance: a test opens a thread whose summary has `medium` while the previous thread used `high`; the composer reads `Medium` with no other value shown first. On the iPhone, opening three threads with different models and efforts shows each one's own right away.
2. **Folders with no threads don't open.** A folder with zero threads has no open or closed state: tapping its row does nothing, it keeps the closed folder glyph, and there is no "No threads" row. The new-thread pencil stays. While searching, folders with no matches are hidden, as today.
3. **Folder icons.** Folders carry `iconDataUrl` (`packages/contracts/src/cleanCore.ts:402`) and the desktop sidebar draws it. On the phone, decode it once per change into `images`, and draw it at 17 pt with a 4 pt corner radius in place of `t-folder`. Without one, keep `t-folder`/`t-folder-open`. Include it in `FolderM` and in the stored sidebar (item 4).
4. **Local-first phone store (replaces the JSON cache; operator, 2026-10-30).**
   - **Today:** `Store.Cache` is one JSON file holding the sidebar list and the models. Nothing inside a thread is kept: every open goes over the relay (subscribe, then read items), so a thread is blank or stale until the Mac answers, and unreadable while the Mac is asleep or offline.
   - **What the phone is for:** a window into the Mac, often on weak networks and while the Mac sleeps. Its jobs are a glance at status, reading the latest reply, answering a question, and sending or steering. It should:
     - open anything already seen instantly, including offline;
     - never show a value it doesn't know (better blank than wrong, as with the composer);
     - be honest about freshness;
     - keep every send even when it can't be delivered yet.
     The screen reads the local copy first, and the network refreshes it.
   - **A copy, not a replica (operator, 2026-10-30).** The phone keeps what it last saw, not the Mac's full history. There are no server or contract changes, and no Production update.
   - **Store:** SQLite through the system `SQLite3` library, with no new package, in WAL mode. One database per account and Mac, placed and removed exactly like today's cache file. It replaces `Store.Cache`. Tables:
     - `sidebar`: one row holding the `getNavigation` result and the thread summaries, and when they were saved;
     - `models`;
     - `thread_page`: per thread, the last `listThreadItemsPage` response as received (items, turns, finals, segments, `nextCursor`) and when it was saved;
     - `composer`: the selection per thread.
     Drafts keep their current path (`getThreadDraft` plus `PendingSendStore`). `PendingSendStore` stays the outbox.
   - **Reading:**
     - At launch, `Store` loads the sidebar and models from the database.
     - `openThread` draws the stored page and the thread's composer selection in the same frame, before any `await`.
     - Then the existing `readNewestItems` runs unchanged. Its merge already replaces everything from the newest page's lowest `seq` onwards. After each read, save the newest page.
     - Older pages loaded by scrolling are not saved.
   - **Sidebar refresh:** keep the full re-list on `subscribeSidebar`, but run the per-folder `listThreads` calls concurrently in a task group. Save the result in one transaction.
   - **What's kept:** pages for threads opened in the last 30 days, pruned at launch. The sidebar is always kept. Photos in a stored page aren't stored: offline, they show the existing image placeholder until the Mac is back.
   - **Migration:** on first launch with the database, read the old cache file once if it's there, then delete it. A failed read just starts empty.
   - **Freshness:** when the Mac is offline, the home screen and the thread show "Mac offline · updated 5 min ago" in the existing banner style. When online, show nothing extra.
   - **Acceptance:**
     - tests for save, load and prune, and for the composer selection being restored before the first frame;
     - on the iPhone 13: open 5 threads, put the Mac to sleep, relaunch the phone, and all 5 open instantly with their last content, model and effort, plus the offline line;
     - wake the Mac, and the open thread catches up through the existing read;
     - record cold-launch and thread-open times before and after in the QA doc.
   - **Designed in code by the planner (`d99c6a9`):**
     - `OfflineBanner` is now one quiet line, "Mac offline · updated 5 min ago", on home, the new-thread screen and the thread. Its age comes from `lastUpdated`: set that to the stored copy's save time.
     - A thread with nothing stored, opened while offline, shows "This thread loads when your Mac is back."
     - There's no other loading state: a stored thread draws at once, and an online thread with nothing stored keeps today's behavior.
     The implementer builds the store and the sync.
4b. **Launch goes straight to where you were (operator, 2026-10-31; next commit after item 5, before anything else).**
   - **Seen:** signed in, yet every launch shows the sign-in screen, then Choose Mac, then home. iOS relaunches apps often, so it looks like the app keeps navigating to sign-in.
   - **Cause (verified):**
     - `Store.signedIn` starts `false` and turns true only after `AccountAuth.restore()` finishes a network `get-session` call (`AccountAuth.swift:150`);
     - `mac` stays `nil` until `loadRemoteDevices()` has registered and fetched Macs over the network (`Store.swift` ~1670);
     - `RootView` routes on both, so each wait shows a screen.
   - **Design (planner): the phone opens on the screen you left, from local state only; the network only confirms.**
     1. `AccountAuth.savedUser()` reads the persisted session synchronously (Keychain, no network).
     2. `Store.init`: with a saved user, set `signedIn = true` and `accountLabel` at once. With a saved selected Mac (the existing `selectedMacKey`) whose trust key exists (`PhoneTrust`, synchronous Keychain read), set `mac`, `macName` (store the name next to the id when it's selected), call `activateMacState`, and restore the local copy (item 4). The first frame is home with the stored threads.
     3. Then run `restore()` and `loadRemoteDevices()` in the background, as today:
        - sign out only when `restore()` says the session is invalid (it returns `nil`); a network error keeps you signed in;
        - go to Choose Mac only when the device list says the selected Mac is no longer paired.
     4. **Connecting isn't offline.** Add `macPresenceKnown`, false at launch and after a relay reconnect. `OfflineBanner` shows only when `!macOnline && macPresenceKnown`, which is set by the first presence or by a failed connect. Launch doesn't flash "Mac offline".
     5. `RootView`: no transition animation between root screens. `SignInView` only when there's no saved session; `ChooseMacView` only when there's no saved paired Mac.
   - **Acceptance:**
     - tests: saved session plus saved Mac means the first state is home; an invalid session means sign-in after the check; a network error stays home; an unpaired Mac means Choose Mac;
     - on the iPhone: kill the app and relaunch 5 times, and home shows on the first frame every time (screen recording or XCTest snapshot at launch), with no "Mac offline" flash while connecting.
5. **Messages wait while the Mac is offline (operator, 2026-10-30: "wait in queue… nothing complex").** This builds on `PendingSendStore`, which already persists a send per slot (`thread:<id>`, `new-thread`) with its message id, and `resolvePendingSend`, which already tells admitted from lost by message id.
   - **Which actions wait:** only sending a message and starting a new thread. Everything that acts on the Mac's live state (Stop, answering a question, steering, editing or cancelling Mac-side queued messages, saving a prompt) keeps the Q69 banner, because doing it late would be wrong.
   - **Sending while offline** (the `requireMac` gate says offline or not connected):
     - write the `PendingSend` with the payload built and photos kept as local keys (not staged), marked `waiting`;
     - clear the composer;
     - show the message at the end of the timeline as a normal user bubble with a "Waiting for Mac" line under it.
     A new thread shows in its folder as a row titled with the message and the same waiting status. Opening it shows the bubble.
   - **Send stays enabled while offline.** Today `Composer.swift:128` disables it on `!store.macOnline`, which swallows the tap silently (Q71). After this, Send is disabled only for an empty draft or a send in progress. A missing model still reaches the gate's 'Choose a model' banner.
   - **One waiting message per thread, and one waiting new thread,** which is the existing slot model. A second send while one is waiting shows "A message is already waiting for the Mac." Tapping the waiting bubble offers **Edit** (back into the composer; the waiting record is removed) and **Delete**, matching how the phone already edits queued messages.
   - **Delivery:** when the Mac connects (the `macOnline` change and a live socket), send the waiting records oldest first: stage photos, call the stored RPC, then use `resolvePendingSend` with retry allowed, so a send that was admitted but never confirmed isn't duplicated.
     - On success, remove the record and refresh the thread.
     - On failure, keep it, show the reason in the banner, and try again on the next connect. There's no timer loop.
   - **Kept:** records live in the per-Mac pending directory, so they survive relaunch. Signing out or removing the Mac discards them, as today.
   - **Acceptance:**
     - tests for: waiting then delivered on connect; admitted-but-unconfirmed isn't sent twice; a second send refused; edit and delete; photos staged only at delivery;
     - on the iPhone 13: Mac asleep, send in a thread and start a new thread, both show waiting; wake the Mac and both arrive once.
   - **Designed in code by the planner (`penkra-app` `d99c6a9`; preview with `-design-preview -design-offline`).** It replaces the "bubble" wording above.
     - The waiting message is the **first row of the existing queued panel** above the composer: a clock, the text, "Waiting for Mac", and a `…` menu with Edit and Delete. It isn't a timeline bubble: it hasn't happened in the thread yet.
     - The thread row shows a clock (`Status.waiting`) in place of its status.
     - Send is already enabled offline.
     - Wire the real data into `ThreadM.waiting`, and `Store.editWaiting` / `Store.deleteWaiting` to the pending-send record (their preview branches show the behavior).
   - **Wiring rules found while designing:**
     - A thread created from the new-thread composer, waiting or sent, starts with the selection it was sent with: copy the `""` composer selection to the new thread id. Today it shows "No model" (seen in preview).
     - Editing a waiting **new** thread returns its text to that folder's new-thread screen and removes the local row, because the thread never existed on the Mac.
     - The never-loaded caption shows only for threads the Mac has, never for a local waiting thread.
6. **Planner UX pass (planner-owned; it adds numbered items here as it goes, and doesn't block items 4, 5 and 7).** A first-principles review of the whole phone app: home, thread, composer, questions, pairing, offline and errors. It's checked against the desktop and the iOS Human Interface Guidelines, and built as designs in code. Each change becomes a numbered item here, before wiring.
7. While doing this, compare every other composer and sidebar behavior on the phone with the desktop source it names in comments. Fix plain mismatches and list them in the QA doc. Raise a question only for a real design choice.

**Order:** items 1–3 (done); then items 4 and 5 (designs landed in `d99c6a9`); then item 7. Item 6 adds items as it goes. Commit per item (`Phone: …`). Acceptance on the iPhone 13 with a Release build, recorded in `docs/qa/physical-iphone-20261030.md`.

### P47. Phone work steps read like the desktop (operator, 2026-10-31; after P46 items 4–5)

**Seen by the operator:** the same running turn on the phone and on the desktop.
- **Phone:** every step is expanded and wraps to two lines, shows the raw tool name (`mcp__penkra__penkra_exec_command: penkra threads read …`), and uses a terminal glyph.
- **Desktop:**
  - settled steps fold into one row, "Ran 5 commands ›";
  - each step is one line with a readable label (`penkra tabs evaluate --input …`), the step's own icon (the Penkra mark for Penkra tools) and a `›`;
  - in smaller, muted text.

**Cause:** the phone draws `item.text` / `data.summary` as-is. The desktop derives labels and groups in the web layer:
- `apps/web/src/lib/toolCallLabel.ts`, about 1,300 lines (`deriveReadableToolTitle`, `derivePenkraMcpToolTitle`, `deriveReadableCommandDisplay`);
- `components/chat/toolCallGroup.logic.ts` (`summarizeToolCallGroup`, categories, `MIN_COLLAPSIBLE_TOOL_GROUP_SIZE = 2`);
- fed by `threadItemMappers.ts`.

**Decision (planner): one source of truth, not a Swift port.**
1. **Move the pure labelling and grouping functions** (`toolCallLabel.ts`, `toolCallGroup.logic.ts`, and the parts of `threadItemMappers` / `session-logic` they need) to `packages/shared`. The web imports them from there, with no behavior change; the existing web tests prove it.
2. **The Mac server adds a `display` object** to each `tool` item's `data` JSON, as it serves `listThreadItemsPage` and `listTurnItems`. It's computed with those same shared functions:
   - `label`: the desktop's one-line text;
   - `category`: `command` | `edit` | `read` | `search` | `agent` | `tool` | `other`;
   - `icon`: one of a small set of names the phone has glyphs for (`terminal`, `edit`, `read`, `search`, `agent`, `penkra`, `web`, `tool`), plus the URL host for web fetches;
   - `summarizable`: as `isSummarizableToolCallEntry`.
   This is additive: `data` is already a JSON string, so there's no contract change, and the desktop ignores it.
3. **The phone (design in code by the planner):**
   - a step is one line, `.footnote`, `T.secondary`, truncated at the tail, with a 14 pt leading icon from `display.icon` and no wrap;
   - a run of 2+ settled, summarizable consecutive steps folds into one row with the desktop's summary text (`Ran 5 commands, Edited 2 files`), the first step's icon and a chevron, and tapping it expands the steps in place;
   - running steps never fold;
   - an item without `display` (an older Mac) falls back to today's text, minus an `mcp__<server>__<tool>: ` prefix.
   The summary wording comes from the shared `summaryPartLabel` rules. The phone ports only that small function (pluralization and order) and the fold rule, with a test that compares its output to fixed strings taken from the web tests.

**Acceptance:**
- The web chat tests pass unchanged after the move.
- A server test shows `display` on tool items for a command, an edit, a read, a Penkra MCP exec and a web fetch.
- A phone test covers the fold rule (running never folds, 1 doesn't fold, 2+ settled folds) and the summary strings.
- On the iPhone, the operator's screenshot case (5 Penkra commands, then 2 `tabs evaluate`) reads like the desktop.

**Release:** steps 1–2 change the Mac app, so they reach Production with the next Mac release through the normal updater. The phone's fallback covers the gap.

### P48. Every message says who really sent it (operator, 2026-10-31; desktop, next after P46)

**Seen:** in a desktop thread, messages that agents wrote show "Steering conversation", the marker for the user's own steer, with no thread name. They read as if the user typed them.

**Cause (verified, Production read-only):**
- There are two ways to send into a thread.
  - **From inside a Penkra thread** (`penkra_exec_command` → gateway): origin `agent` with `senderThreadId`, shown as "Sent/Steered by <thread>". This is correct.
  - **Through the desktop WebSocket** (`cleanCore.sendMessage`): `wsRpc.ts:315` stamps every message `origin: { _tag: "user" }`, whatever the client is. The standalone `penkra` CLI (`/usr/local/bin/penkra`, connecting to `ws://127.0.0.1`) uses this path. So any agent outside a Penkra thread that runs `penkra threads send` (Claude Code, a terminal Codex, a script) is stamped as the user.
- Since 2026-10-24: 547 steered and 1,437 other user-origin messages. In thread `477ace2d…` alone, dozens are agent reports ("R514 evidence correction…", "R498 ready…") marked `user` and `steered`.

**Decision (planner): the server stamps the origin from who is connected; a client never chooses it.**
1. **A new origin, `{ _tag: "external", client: string }`.** The WebSocket server knows each connection's kind at the handshake:
   - the desktop renderer and the paired phone are `user`;
   - every other client (the `penkra` CLI, the SDK) is `external`, with the client name it declares (default "Terminal").
   `cleanCore.sendMessage` and `createAndSendThread` stamp from the connection, never from the payload. The contract and `UserItemData` gain the variant; it's additive.
2. **The CLI inside a Penkra agent's shell** (thread identity in its environment) keeps going through the gateway as `agent` with its sender. Verify it does. If it falls back to the WebSocket when that identity is present, fix it to use the gateway.
3. **Markers (`userTurnMarker.ts` and the phone):**
   - `external` shows "Sent from Terminal" or "Steered from Terminal" (the client name), with the terminal icon;
   - `agent` with a sender whose title isn't loaded fetches the shell (`getThreadShell`) instead of falling back to the generic label;
   - "Steering conversation" stays only for the user's own steer.
4. **Old rows stay as they are.** There's no way to tell them apart afterwards, and no backfill guess.

**Acceptance:**
- server tests: a CLI connection's send is stored as `external`, a renderer send as `user`, and a gateway send as `agent` with its sender;
- a web test for the three markers;
- on the desktop: `penkra threads send` from a terminal shows "Sent from Terminal", and a Penkra thread's send shows "Sent by <thread>".

**Release:** a Mac app change. It reaches Production with the next release through the normal updater.

### P49. No separate "activate" for App tabs: operations that need a presented tab activate it themselves (operator, 2026-10-31; desktop)

**Today:**
- before pointer, keyboard, upload or dialog interaction, or a geometry or screenshot capture, an agent must run `penkra tabs activate --tab-id`, take a fresh snapshot, and then act;
- otherwise the operation fails with `TAB_NOT_ACTIVE` (`appTabObserver.ts` `#requireActive`, `main.ts` activation; `SERVER.md` "Seeing what the user sees"; `appRuntimeCli.ts` `activate`).
That's an extra step, an extra error and an extra rule for every agent, and the step is always the same.

**Decision (operator; planner details):**
1. **`#requireActive` becomes "ensure presented".** When the tab isn't presented, the operation first runs the existing activation routine (it selects the tab in its folder and doesn't take Mac application focus), then continues. When activation can't happen, it returns exactly what `activate` returns today (`FOLDER_NOT_OPEN`, `TAB_GONE`, `TAB_NOT_ACTIVE` "lost presentation during activation", …), with `dispatched: false`.
2. **Which operations:** only those that need presentation, which are `tabs act` (every step kind), geometry snapshots (boxes) and screenshots. Text snapshots and other reads never activate, so reading a background tab never changes what the user sees.
3. **When the user switches away during an operation,** it still stops as today (`dispatched` / `outcome` reported). It doesn't re-activate in the middle of a sequence: the user taking over wins.
4. **Element references stay valid** across activation (same loader). There's no "take a fresh snapshot after activating" rule. A `STALE_REFERENCE` still means re-snapshot.
5. **Remove `penkra tabs activate`:**
   - from the CLI catalog and help;
   - the activation paragraph and `TAB_NOT_ACTIVE` pre-check wording in `SERVER.md`, `appRuntimeCli.ts` and the tabs help text (keep one sentence: "Interaction selects the tab in its folder when needed.");
   - the tests for the old two-step flow (rewrite them as auto-activation tests).
   There's no alias: an agent that still calls it gets the normal unknown-command help.

**Acceptance:**
- **checks run once, not kept** (Q75): `act` on a background tab selects it and dispatches; `act` with the folder not open returns `FOLDER_NOT_OPEN` without dispatching; a text snapshot of a background tab doesn't change the selected tab; the user switching tabs mid-sequence stops it with the right `dispatched` value. Run them as scratch checks and record the results in the commit message;
- a real Penkra thread clicks a button in a background App tab with one `tabs act` call.

**Release:** a Mac app change, in the next release.

### P50. Phone thread screen: real text, live motion, honest presence, instant open, desktop formatting and menu (operator, 2026-10-31; phone, next; before P46 item 6)

The operator's iPhone 13 recording (2026-10-31 11:19) shows seven faults. Each cause below was found in the code.

1. **Long-press turns the text upside down and the copy menu misbehaves.**
   - **Cause:** `ChatView` (`App.swift` ~575) flips the `ScrollView` with `scaleEffect(y:-1)` and flips each row back (P41). The context-menu preview snapshots the row without the outer flip, so it shows mirrored text. On top of that, `.textSelection(.enabled)` and `.contextMenu` on the same `Text` fight over the long-press.
   - **Fix:**
     - Drop the flip. Use a normal chronological `ScrollView` + `LazyVStack` with `.defaultScrollAnchor(.bottom)`. Keep the `ScrollPosition` for "jump to newest". When older pages are prepended, keep the reader's place by scrolling back to the previously first visible row ID (`scrollPosition(id:)`, anchor `.top`), not by estimated heights.
     - Text gets the desktop behaviour: long-press selects text with the system selection handles (`textSelection(.enabled)`). Remove the custom `.contextMenu` "Copy" on assistant and user text. The system Copy in the selection menu replaces it, so a whole-message copy is select-all → Copy, as on the desktop.
     - P41's three goals still hold: open at newest, no jump when older pages land, the "N new" pill. Check all three on the phone.
2. **The spinner and the "Thinking" shimmer don't move.**
   - **Cause:** `WorkStatus` and `Shimmer` start a `repeatForever` animation from `onAppear`. A row that appears during the navigation push, or that `AnyView` rebuilds on every `Store` publish, loses that animation, which is transaction-bound.
   - **Fix:** drive both from time, not state. Use `TimelineView(.animation)` and compute the angle or the shimmer offset from `context.date`. Then nothing outside can stop them.
   - Respect Reduce Motion: show a static icon and plain "Thinking".
3. **"Mac offline" while the Mac is working.**
   - **Cause:**
     - `rpc.onDisconnect` sets `macOnline = false` on every socket drop, including the normal disconnect when the phone locks or backgrounds (`RelayLifecycle.setForeground(false)`).
     - On return, `macOnline` stays false until `subscribeConfig` **and** a full `loadNavigation()` finish (`Store.swift` ~850). That is the 11–17 s "connecting" seen in P45.
     - Any error in that chain marks the Mac offline, including the `Swift.CancellationError` that showed as a push-style banner in the operator's screenshot.
   - **Fix:**
     - Offline means the Mac is away, not that our socket is reconnecting. Keep a separate `connection: .connecting | .connected | .macAway` state.
     - Set `.connected` as soon as the paired channel answers its first call. Load navigation after that, in the background.
     - Show "Mac offline · updated N min ago" only for `.macAway`: the relay reports the Mac absent, or reconnect has failed for 10 s **after** the app is foreground. During `.connecting`, show nothing, or a quiet thin progress line under the title only after 2 s.
     - A background or lock disconnect never changes presence.
   - `CancellationError` and `URLError.cancelled` are never reported to the user (`Store.report` drops them). Recorded as a mechanical bug.
4. **Opening a thread starts blank.**
   - **Cause:** `openThread` shows the local copy only if this thread was saved before. If it wasn't, or while `macOnline` is false (see 3), it returns, and nothing draws until the Mac reconnects and `readItems` finishes.
   - **Fix:**
     - With item 3 fixed, an open while `.connecting` waits for the connection instead of returning.
     - Every thread row shown in the sidebar saves its newest page (50 items, `THREAD_ITEMS_PAGE_SIZE`) to the local copy when the sidebar is loaded and the thread changed since it was last saved. Do this in the background, at most 3 at a time, newest-updated first, top 20 threads. So opening is instant, then refreshed live.
     - While truly nothing is cached and the Mac is connecting, show the "Loading earlier messages" row style at the bottom, not an empty screen.
5. **Formatting doesn't match the desktop.**
   - **Cause:** `Markdown` (`App.swift` ~860) parses `.inlineOnlyPreservingWhitespace`, so block syntax (`> quote`, fenced code, headings, numbered lists, tables, rules) shows as raw characters. The desktop renders GFM through `react-markdown` + `remark-gfm` (`apps/web/src/components/ChatMarkdown.tsx`).
   - **Fix:** a block renderer built on `AttributedString(markdown:, options: .full)` presentation intents, or swift-markdown (Apple, `swiftlang/swift-markdown`), mapped to the desktop's look from `ChatMarkdown.tsx`:
     - paragraphs;
     - headings at desktop sizes;
     - block quotes with a 2 pt `T.border` left bar and `T.secondary` text;
     - fenced code in a rounded `T.userBubble` box, monospaced `.footnote`, horizontal scroll, no wrapping;
     - inline code;
     - bullet and numbered lists with hanging indent;
     - links tappable;
     - tables as a horizontally scrolling grid;
     - horizontal rules.
     
     Every block keeps `textSelection(.enabled)`.
6. **Paging.** It already follows the desktop: the newest page of 50 opens, and the boundary row loads 50 older when it scrolls into view (`loadOlder`, P4/P41). Item 1 must keep it.
   - **Check:** scroll up through a 300+ item thread with no jumps or duplicates, and the boundary row disappears at the first item.
   - Item 4 makes the first page come from the local copy instantly.
7. **The model menu lists every provider's models, then effort.**
   - **Cause:** `ModelEffortMenu` (`App.swift` 490) puts Effort first, then a section per provider with all `visibleModels`. iOS opens the menu upward, so the order flips and the models show on top. The desktop (`ComposerModelEffortPicker.tsx`) shows Effort as the main list, then **one** row with the provider icon and current model name that opens a submenu. Once a thread has started, that submenu is locked to the thread's provider (`ChatView.tsx` `lockedProvider`).
   - **Fix:** match the desktop.
     - Main menu: the Effort picker (inline), a divider, then a `Menu` row "‹icon› Opus 5.5" that opens the model submenu.
     - The submenu lists only the locked provider's models on a started thread. On a new thread it lists models grouped by provider, as on the desktop.
     - Use `menuOrder(.fixed)` so iOS doesn't reverse the order.

8. **Raw error text shows as a fake push notification.**
   - **Cause:** `Store.report` (~747) puts every error's `localizedDescription` into `banner`, which `RootView` draws like an iOS notification at the top. That includes background work and cancellations, like the "Swift.CancellationError error 1" in the screenshot: a thread open or a stream superseded by the next one.
   - **Convention (decided):**
     - Background work never interrupts. Streams, refreshes, presence, push token, images and paging go to `NSLog` only, and show as state where it matters: the offline line, "Not delivered" on a message.
     - Cancellation is never a failure.
     - Only an action the person just took and that failed says so, in plain words, in an `ActionToast` above the composer, with Retry when the action can just run again. The notification-style `banner` is used only for real notices (sign-in, design preview), never for errors.

**Design (planner, done in code, penkra-app `c7d228f`):** `ChatMarkdown.swift`, `LiveMotion.swift` (`Spinner`, `.liveShimmer()`), `ComposerModelMenu.swift`, `ActionToast.swift` (`FailurePresentation`). They're new files, and the app type-checks with them.

**Implementer wiring:**
- `Markdown(text:)` → `ChatMarkdown(text:)` for assistant text and work-step text. User bubbles use `ChatMarkdown(text:, keepsLineBreaks: true)`.
- `WorkStatus .running` → `Spinner()`. `.modifier(Shimmer())` → `.liveShimmer()`. Delete `Shimmer`.
- `ModelEffortMenu` → `ComposerModelMenu(lockedProvider:)`, passing the thread's provider once it has any item (nil on `NewThreadView`). Delete `ModelEffortMenu`.
- `report(_:)` logs only. Add `fail(_ action: String, _ error: Error, retry: (() -> Void)?)` that sets `@Published var toast` from `FailurePresentation.message`. Call it only at user-action sites: send, stop, answer, sign in, pair, add photo, edit or delete a waiting message, and review. `ChatView` and `NewThreadView` show `ActionToast` above the composer. Never put an error in `banner`.
- After xcodegen, the four files are in the target.

**Progress (planner, 2026-10-31 11:40, in the working tree, not committed; include it in your P50 commit):**
- **Item 1 done** (`ChatView`): a chronological `LazyVStack` with `defaultScrollAnchor(.bottom)` for initial offset, size changes and alignment; `atNewest` is measured from the bottom; the "N new" pill scrolls to `.bottom`. `NoScrollEdgeEffect`, the per-row flip and `TimelineEntry.order` are gone. The custom Copy `contextMenu`s on message text are removed; user bubbles render inline Markdown and are selectable.
- **Wiring for 2, 5 and 7 done:** `Spinner`, `.liveShimmer()`, `ChatMarkdown`, `ComposerModelMenu(lockedProvider:)`. `Shimmer`, `Markdown` and `ModelEffortMenu` are deleted.
- **Item 8 done:**
  - `report` is log-only;
  - `fail(error, action)` is used at the user-action sites (send, stop, answer, sign in/out, pair, switch Mac, edit, delete or steer messages, prompts, review, export, rename, archive, compact);
  - refreshes after a successful action stay `report`;
  - `say(text)` replaces the `("Penkra", …)` banners and the Composer's `report(RPCError(message:))`;
  - `RootView` draws the `ActionToast`.
- `xcodegen generate` adds the four files to `project.pbxproj`. Restore the shared scheme after it: XcodeGen drops its local-dev environment variables.
- Simulator Debug build: **BUILD SUCCEEDED**.
- **Left to the implementer:** items 3 (in progress), 4 and 6, and the live phone acceptance.

**Timeline correction (planner, 2026-10-31 14:30, penkra-app `d1286c4`):** fixes the "33 new" and "2 new" pills from the QA run.
- Rows freeze behind the pill only after the reader's own drag.
- At the newest row, every content-height change re-pins to the bottom, so the first frame is right despite lazy height estimates.
- In history, `scrollTargetLayout` holds the row being read while the turn settles below it or an older page lands above it.
- A send jumps to the newest row.
- The older-page row is drawn only while older pages exist.

Checked in the simulator preview. **Implementer:** install a Release build and repeat the five-thread open check, the running-thread open check and the send-from-history check on the iPhone.

**Operator correction (2026-10-31 21:00), planner, penkra-app `c3aef28`:**
- **No "N new" pill and no held-back rows.** Every row shows as it arrives, so sending or receiving never needs a tap.
- **At the newest row** the view follows new rows.
- **Scrolled up by the reader's own drag,** it holds the row being read, and a small round ↓ button returns to the newest row.
- **Each thread reopens where it was left** (in memory, per session): at the newest row if it was left there, otherwise on the same top row.

Checked in the simulator. **Implementer:** check this on the iPhone with a Release build along with the other P50 checks.

**Item 1 (the un-flipped timeline) is planner design work:** I do it in `ChatView` myself once the implementer's current `App.swift` edits are committed. Until then the implementer doesn't touch the timeline's scroll structure.

**Item 1 phone finding (implementer, 2026-10-31):** In the current working-tree design, a running thread opened above its newest items with a “33 new” pill; in the QA thread, sending from the newest position left the just-sent message behind a “2 new” pill. The screenshots and steps are recorded in `docs/qa/physical-iphone-20261030.md`. The planner-owned timeline still needs the open-at-newest and follow-newest behavior corrected and rechecked.

**Implementer handoff:** the combined phone work is committed as `penkra-app` `6ac4d77`, so the planner can now revise the timeline. The 63 retained physical-device tests passed on the combined working tree; the timeline findings above remain open.

**Order:** commit the current uncommitted phone work first. Then 3 → 4 → 8 → wiring of 2/5/7 → planner item 1 → 6 (check). Items 3–4 come first because they remove the blank and offline screens on every open.

**Acceptance (phone, real Mac, not the preview):**
- lock the phone for 1 min, then unlock: no offline banner, and the thread updates within 3 s;
- open 5 different threads: each shows content immediately;
- long-press assistant text: the selection handles appear the right way up, and Copy works;
- the spinner and the shimmer move during a running turn;
- a reply with `> quote`, a code block, a numbered list and a link renders like the desktop (compare screenshots side by side);
- in a started Claude thread, the model menu shows Effort and one model row, and the submenu has only Claude models;
- quit Penkra on the Mac: "Mac offline" appears within 10 s.

**Tests:** P36 applies. A kept test only for the `.connecting` / `.macAway` presence rule, which nobody would notice failing. Everything else is checked once on the phone and recorded in the commit message.

**Release:** a phone app change only (TestFlight build after acceptance). No server change.

### P51. Switching an OpenCode thread to another account never fails the send; provider limits are shown (operator, 2026-11-01; desktop server, next, before P46 item 6)

**Permission exposure (Q85):** commit `09ecf7d1a` (2026-10-09) introduced the prompt `tools: { task: false }`; the first release tag containing it is `v0.14.4` (package version 0.14.4). The installed Production app reports 0.14.6, and its bundled server still contains that field. Thus restricted OpenCode prompts in affected builds can replace their verified permission rules; the precise first deployment date is not established by the local tag.

Production (Chore thread, 2026-11-01): the old OpenCode Go account hit its monthly limit at 2026-10-31T19:23Z. Every turn after that ended "interrupted"; the limit reached only `server.log` (`providerStreamConsumer.ts:310` logs `runtime.warning` and drops it). The operator added a second account and picked it. Every send since then fails with "Could not transfer the exact native conversation.": the export succeeds (71 MB, 4,845 messages), the import fails, and `ProviderThreadSwitchCoordinator.ts:249` drops the cause. Claude and Codex switch by copying the folder (`materializer.clone`). OpenCode goes through export and import over a live server, and §4.1's rule ("the exact conversation is unavailable" must not reach the user) was applied only to the case with nothing to copy.

1. **The send never fails on a switch.** If an OpenCode copy fails for any reason (export, import, verify, `project.current`), start a fresh provider session on the target account with the reconstructed continuation (`buildReconstructedTurnInput`). In one write, set `connection_id` and a new `native_state_id`, then deliver the message. Visible history is unchanged. The source native state stays the committed owner until the fallback commits; after that it is discarded as today (Q78). Switching back is an ordinary switch. Apply the same rule to the Claude/Codex `clone` failure branch. Keep the shared-peers refusal: it is a safety stop, not a transfer failure.
2. **The cause is kept.** Log the failed copy step with its full cause (step, bytes, message counts, the error and its chain) as `provider.storage.copy-failed`. Then reproduce the Chore import failure on a rehearsal copy taken in an offline window (Q78), never on Production. Fix the real cause; a 71 MB conversation must transfer exactly.
3. **Provider limits are shown.** A `runtime.warning` that ends or blocks a turn (usage limit, quota, credits) is saved on the turn and shown on desktop and phone as the reason for the interruption, with its reset time. It is not a generic "interrupted".
4. **No doomed retries.** A queued message behind a failed send is not sent automatically. It stays queued and shows Send and Edit.

Done when: on a rehearsal copy of Chore, picking ••••jG9s and sending "Hey" delivers it on the new account, either exactly transferred or reconstructed, with no red toast. Picking ••••-7Yq again also delivers. A usage-limited turn shows the limit and reset time on both apps. Then ask the operator for approval to update Production.

### P52. Every thread uses its model's largest context window (operator, 2026-11-01; desktop server, next)

The operator wants each model to run at its maximum context, for example 1M where a model offers it. Today:
- **Claude:** Penkra sends no context-window choice. `mapSupportedModels` (`ClaudeAdapter.ts:508`) collapses rows by `resolvedModel` and drops any `[1m]` variant, and `contextWindowOptions` is empty, so Claude Code's default applies (usually 200K). The `[1m]` handling in `composerDraftModels.ts:158` and `claudeTokenUsage.ts:13` covers only old drafts and the meter.
- **Codex:** it runs at the model's own window, as the catalog reports it.
- **OpenCode:** it runs at the model's context limit; `OpenCodeDiscovery.ts:343` offers one option.

1. **Claude:** from the installed SDK's `supportedModels()`, find each model's largest window. That is the `[1m]` value (or the SDK's equivalent setting) when one exists for that model. Launch every Claude thread at its largest window: new threads, and existing threads at their next turn. Record the exact mechanism (model value suffix, beta flag or setting) with the SDK file and line in the commit. No picker: the largest is the only choice, so `TraitsPicker` shows no window label.
2. **Codex:** confirm that the window each model reports is its maximum and that Penkra sets no lower `model_context_window`. If Penkra lowers it anywhere, remove that. Otherwise no change.
3. **OpenCode:** no change. Confirm that no Penkra config caps `limit.context`.
4. **The meter** shows the real maximum for each thread: 1,000,000 on a 1M Claude thread.
5. **Account limits:** a model or account that refuses the 1M window (plan or entitlement) falls back to that model's default window for that thread, logged as `provider.context-window.fallback` with the reason. It never fails the send.

Done when a new and an existing Claude thread on a 1M-capable model show a 1M maximum in the meter after a turn, and Codex and OpenCode threads show their models' full limits. P36: no kept test, because a wrong window is visible in the meter.

### P53. Account and usage in the model picker; choose the context window (operator, 2026-11-02; desktop, next)

**Context window choice is replaced by P54; the account and usage work here stands.**

**Design done (planner, `956963acd`):** the composer's person icon is gone. The model picker, including the split picker on a new thread, ends with Connection: the account switcher and the Session and Weekly bars. Context Window sits under Effort: radio choices when a model has more than one option, a read-only row when it has one, nothing when unknown. Story: `Composer/Model Picker`. Wire it; don't restyle it. The implementer checks it live, including a thread on an API key and an anonymous route.

**What is native (checked in source, not yet on a live thread):**
- **Claude:** a real choice. `supportedModels()` lists a `[1m]` value beside the base model, and `setModel` switches between turns.
- **Codex:** `thread/start` and `thread/resume` accept `config` overrides (`ThreadStartParams.ts:43`, `ThreadResumeParams.ts:67`), and `Config` has `model_context_window`. It applies per thread at start or resume, not per turn. Whether it changes anything beyond compaction timing is unproven.
- **OpenCode:** no per-session setting. `limit.context` comes from the model and drives overflow (`session/overflow.ts`); a config override applies to the whole profile.

0. **Research first; the menu follows the findings.** No size or label is decided yet. "Standard" and 200K were planner guesses; the current story shows sample data only. For each provider, from its docs, installed SDK or source, and a disposable live thread, record in `docs/qa/` with citations:
   - each available model's real window sizes, including the base size of Claude models without `[1m]`;
   - each native control, whether it applies per thread or per turn, and whether it changes what the model can hold or only when it compacts. For Claude that includes `[1m]` and `autoCompactWindow` (100K to 1M or `auto`, SDK settings types); for Codex `model_context_window`; for OpenCode `limit.context`;
   - what happens when a thread already larger than a newly chosen size continues;
   - account or plan limits on any size.
   Then post the findings and a proposed menu per provider as a question in section Q. The planner and operator decide the options from them. Build items 1 to 5 only after that answer, and treat their sizes and labels as provisional until then.
1. **Claude server:** in `mapSupportedModels`, give each model the `contextWindowOptions` the research settles on, labelled by size, with the largest as default. Honour `options.contextWindow` when choosing the model at `ClaudeAdapter.ts:4786`; today's largest-available rule and Q91's refusal handling stay as the default path.
2. **Choice:** sticks per thread like Effort and applies from the next message. P52's "no picker" is replaced by this; the largest stays the default.
3. **Test before shipping:** dropping from 1M to Standard on a thread holding more than 200K. Record what Claude does. If the turn fails rather than compacts, report it in section Q before release.
4. **Codex:** no choice until the research is answered. Show the read-only row where the size is known. The window from Codex usage events is known only after a turn, so before that the row is absent.
5. **OpenCode:** read-only row from the existing single option. No choice.
6. The context meter stays on the composer. P36: no kept test; a wrong window is visible.

Done when: the research is recorded and answered; a Claude thread can switch between the decided sizes and the meter's maximum follows after a turn; a new and a started thread both show the account and usage in the picker; Codex and OpenCode show their row without a choice.

### P54. Context window slider: Penkra decides when to compact (operator, 2026-11-03; desktop, next; replaces the radio choices and the 872K/1M defaults from `364099fac`)

Why: 1M costs too much and 200K compacts too early, on every provider. The operator wants a position in between. This relaxes "no invented levels" from Q96 and Q98: the stops are ours, and the top stop is the model's real maximum.

**Design done (planner):** `apps/web/src/components/chat/ContextWindowSlider.tsx`, used by `TraitsPicker.tsx` when a model has more than one option. Story: `Composer/Model Picker`, `With Context Choice`. Wire it; don't restyle it. The story's selection is fixed, so its thumb returns to 400K on release. Dragging was checked there; the implementer confirms on a live thread that the value holds, by mouse and by arrow keys.

**How it works:** the slider sets a compaction threshold. It does not change what the model can hold or use a provider's window setting. After a turn reports token usage, Penkra compares it with the thread's value. If the thread is past it, Penkra compacts before delivering the next message, then delivers it.

1. **Stops (server, per model):** 200K, 400K, 600K, 800K, then the model's real maximum, leaving out any stop above it: Claude 1M, Codex 872K, OpenCode the catalog's `limit.context`. A model whose maximum is at or below 200K gets no slider and keeps the read-only row. Labels are sizes only. Codex's top stop stays the published 872K; usable capacity is lower, so past about 828K Codex's own compaction may get there first.
2. **Default:** new threads start at 400K, or the model's top stop if lower. Existing threads with no stored value get the same on their next message. A stored value from `364099fac` maps to the nearest stop at or below it. Choice stickiness and queue rules stay as in Q99.
3. **Remove the old mechanism:** Claude's `CLAUDE_CODE_DISABLE_1M_CONTEXT` choice and its restart and resume, and Codex's `max_context_window` override as a user choice. Models run at their largest window, so changing the slider never restarts anything.
4. **Compact, using each provider's native command:**
   - Codex: `thread/compact/start` (`generated/codex/ClientRequest.ts`).
   - OpenCode: session `summarize` (`opencode/src/server/routes/instance/httpapi/{groups,handlers}/session.ts`).
   - Claude: `/compact` sent as a prompt is the planner's memory, not verified; the adapter only observes compaction today (`ClaudeAdapter.ts:3446`, `:3487`). Confirm it in the installed SDK and on a live session.
   Use the existing compaction activity in the timeline. The check sits in one place on the delivery path, not in each adapter.
5. **Failure:** if compaction fails, say so in the thread and still send the message; the provider's own compaction guards the hard limit. Don't retry in a loop. Check once per message, so a thread that stays past the value after compacting isn't compacted again before that message.
6. **Busy threads:** nothing interrupts a running turn. A queued message passes through the same check when it's delivered. Sending while compaction runs follows the existing compaction state; walk this case and report it if it can lose or reorder a message.

**Known limits, stated in the release note and not worked around:** it acts only between messages, so one huge turn or a long autonomous tool run can pass the value. Cost is estimated from tokens, not promised.

**Live checks, one each on Claude, Codex and OpenCode, on Dev 2 with a disposable thread:** set a value below the thread's size and send. Record that compaction ran, the size before and after, that the message continued with its context, and that no restart happened. On Claude, also compare the tokens and usage of the same work at 400K and at 1M. P36: no kept test unless a check finds a silent failure; a wrong size is visible on the meter.

Done when: the three checks are recorded in `docs/qa/`; the slider holds its value and applies from the next message on all three providers; the old radio options and restart path are gone. A provider whose command fails its check is a question in section Q before release.

**Production follow-up (2026-11-06):** The local 0.14.10 update exposed an unrelated `paper` MCP startup warning being mistaken for a compaction failure, after which the send was rejected while Codex was still compacting. Commit `e38684dd3` fixes the wait and a controlled reproduction passes; it has not been installed in Production. The 0.14.10 public release workflow was cancelled. Production changes and publication need the operator’s sign-off.

### P55. The model picker shows every model the provider offers, and recovers when discovery fails (operator, 2026-11-06; desktop server, next; investigate first)

**What the operator saw:** OpenCode offers models such as Crouton Alpha Free that the picker doesn't list. After a restart under load, the picker showed "Models unavailable" until the next restart.

**How discovery works today:** there is no fixed list in Penkra. At startup it asks each provider for its models; OpenCode answers via `provider.list` (`opencodeRuntime.ts:1136`), and `OpenCodeDiscovery.ts` keeps only connected providers and, for a free-only provider, only free models. `ProviderCatalog.ts` asks once per kind and never retries a failure, so only `reload()` or a restart refreshes the list.

**Likely causes, to be confirmed before any fix:**
1. OpenCode drops models marked `alpha` unless `OPENCODE_ENABLE_EXPERIMENTAL_MODELS` is set, and Penkra doesn't set it. Check this against the installed OpenCode source and a `provider.list` response.
2. OpenCode's own copy of its model list may be out of date. Find how it refreshes and whether Penkra's spawn blocks the refresh.
3. A model that `isAuthoritativelyFreeOpenCodeModel` rejects because its price data is missing or not quite zero.

**Fixes:**
- **Hidden alpha models:** show them with an "Alpha" tag. Use the flag only if no other way works.
- **Discovery that fails:**
  - accept the result when the root process has exited but the process-tree check timed out, which was the 2026-11-04 failure;
  - keep the last good list for each connection and show it until a new list arrives;
  - try again when the picker opens, and add a Retry button to "Models unavailable".
- **Lists that go stale:** refresh in the background on a fixed interval or when the window gets focus, whichever is cheaper.

Done when:
- a note in `docs/qa/` names the cause for Crouton Alpha Free, with the evidence;
- Crouton Alpha Free can be picked and sends one message on Dev 2;
- a forced discovery failure shows the last good list and recovers with Retry, without a restart.

**Local implementation (2026-11-06):** `a3da366d5` passes typecheck, lint and 258 retained tests. Dev 2 discovered and sent with Crouton Alpha Free; a controlled failure retained the last list and Retry recovered it in the picker. Details and the unforced Claude cleanup edge are in `docs/qa/model-discovery-20261106.md`. The implementation has not been installed or published.

### P57. Computer Use for every provider, owned by Penkra (operator, 2026-11-11; desktop, next; evaluate first)

**Why:** only Codex can use the computer today, through OpenAI's bundled plugin.
- Claude's built-in `computer-use` server needs an interactive terminal session. It is "not available in non-interactive mode" ([Claude Code docs](https://code.claude.com/docs/en/computer-use)), and Penkra runs Claude through the Agent SDK. Its per-app prompt also exists only in the terminal.
- Penkra's `enableClaudeComputerUse` (`ClaudeAdapter.ts:1419`, called at `:4786`) fails silently on every thread start.
- OpenCode and the other providers have nothing.

Synara (MIT) gives every provider the same `computer_*` tools from a driver its own app hosts, a patched Cua.

**Decisions (operator, 2026-11-11):**
1. **One Penkra service.** The Penkra desktop app hosts the driver and holds the macOS Accessibility and Screen Recording permissions, granted once to Penkra and not per provider or per account home. The server offers the tools to every provider as one tool server named `penkra-computer`, because `computer-use` is reserved by Claude Code.
2. **Codex moves to it too.** OpenAI's plugin stays as a fallback until the Dev 2 checks pass on ours, then it's removed.
3. **No approval prompts for now.** No per-click, per-app or per-thread approval, and no extra approval for tasks started from the phone. One setting turns Computer Use on or off for all threads, on by default. Stop in the thread ends the action at once. Every action is still shown in the thread as a tool call, so it's visible afterwards.
4. **macOS first, portable later.** Native control differs per OS: macOS uses the Accessibility tree and CGEvent input, Windows uses UI Automation, and Linux depends on X11 or Wayland. The tool names, arguments and results don't depend on the OS, and the driver sits behind one interface, Windows and Linux drivers are built too, where the chosen base supports them, but only macOS is tested for now; the others are labelled untested in Settings.
5. **Adapt before building.** Start from an existing open-source driver.

**Steps:**
1. **Remove the silent Claude switch-on.** Remove `enableClaudeComputerUse` and its thread-start call. Until step 4 lands, the thread shows nothing about Computer Use on Claude rather than a false "available".
2. **Driver evaluation, one day at most.** Try Cua (Synara's base), open-computer-use and mcp-server-macos-use. For each, record in `docs/qa/` the licence, how it's signed and packaged inside an Electron app, whether it reads the accessibility tree without screenshots, background input (no focus steal), multiple displays, and speed for one click-and-read round trip. Pick one, or report in section Q if none fits.
3. **Tools:** `computer_get_state` (accessibility tree plus an optional screenshot), `click`, `type_text`, `press_key`, `scroll`, `set_value`, `launch_app`, `read_clipboard` and `paste`. Results say what changed; a sent action is not proof, so the model is told to check with `get_state`. One thread uses the computer at a time, and a second gets a clear "in use by thread X" error.
4. **Providers:** inject `penkra-computer` into Claude, Codex and OpenCode sessions, then any others with tool server support. The existing `computerUseCapability.ts` health snapshot reports the new route, and the thread shows "Computer Use unavailable: <reason>" when it isn't ready.
5. **Permissions:** Settings shows whether Penkra has Accessibility and Screen Recording, with buttons that open the right System Settings pane. It checks the real grant, not just that an entry exists. A grant must survive Penkra updates and restarts: macOS keys it to the app's signature (`com.penkra.app`, team `Q3DX82J2GK`), so every build, local candidates included, is signed with that same identity, and the driver runs inside Penkra.app rather than from a cache path that changes by version. Today's repeating prompt (operator, 2026-11-11: approved, yet the popup returns when threads use Computer Use) is reproduced and its cause recorded before this step closes. Suspects: OpenAI's plugin was re-cached at a new version (`1.0.1001874`, 2026-11-11 06:40), Codex's own per-session app-access prompt, or a Penkra build signed differently.

**Live checks on Dev 2:** using Claude Sonnet, OpenCode with one free model, and Codex, each opens TextEdit, types a line and reads it back. Record it in `docs/qa/`. Also check Stop mid-action, a second thread that's refused while one is using the computer, and the setting turned off, which removes the tools from new turns.

Done when the three providers pass and OpenAI's plugin is no longer needed for Codex.

### P58. A macOS permission granted once stays granted (operator, 2026-11-11; desktop, now; investigate first)

**What the operator saw:** macOS permission prompts keep coming back in any thread whose work needs a protected resource, even though they were already approved.

**Evidence (2026-11-11):**
- Providers run from versioned paths that Penkra downloads, such as `userdata/provider-runtimes/claudeAgent/versions/2.1.307/claude`, `codex/versions/0.163.0/bin/codex` and `opencode/versions/1.19.3/opencode`.
- Claude Code has 27 versions on disk, 2.1.246 to 2.1.308, so it updates almost daily.
- Each binary is signed by its vendor: Anthropic `Q6L2SF6YDW`, OpenAI `2DC432GLL2`, OpenCode `5NZ4Q7NXJ4`, not by Penkra `Q3DX82J2GK`.

**Prompt seen (operator, 2026-11-11):** Screen Recording, "\"Penkra\" would like to record this computer's screen and audio", with Open System Settings and Deny. It names Penkra, so macOS already treats Penkra.app as responsible for its providers, and the path cause below doesn't explain this prompt. It still applies to any prompt that names a provider binary. The installed `com.penkra.app` keeps a team-based designated requirement (`Q3DX82J2GK`), so a reinstall alone shouldn't drop the grant. Penkra Dev, Dev 2 and Dev 3 are separate identities (`com.penkra.app.dev*.launcher`, team `YYQGFQJT8R`) and need their own grants. macOS is 27.0.1. Next suspects: the grant is held by a stale entry (reset with `tccutil reset ScreenCapture com.penkra.app`, re-grant, relaunch, then re-test), or macOS 27 re-asks when a child process such as `screencapture` captures. Find which with the TCC log in step 1.

**Cause, confirmed from the TCC log (2026-11-11 08:48):** `tccd` logged "Failed to match existing code requirement for subject com.penkra.app and service kTCCServiceScreenCapture", with responsible path `/Applications/Penkra.app`, PID 698. The stored grant was made to a Penkra signed with **"Apple Development: Emmanuel Gyekye Atta-Penkra (W4HHC8PG2J)"**. The installed Penkra is signed with the **Developer ID** chain (team `Q3DX82J2GK`). The two designated requirements differ, so macOS treats Penkra as not granted, while System Settings still shows the old entry switched on. Some local candidates have been signed with the development certificate and others with Developer ID, so each switch between them drops every grant: Screen Recording, Accessibility, Files & Folders and the rest.

**Fix:**
1. Every build installed as `/Applications/Penkra.app` (local candidates, updater installs, releases) is signed with the same Developer ID Application certificate. The development certificate is used only for the Dev apps, which have their own bundle IDs.
2. The candidate and updater scripts refuse to install a `com.penkra.app` whose designated requirement differs from the installed one.
3. Penkra asks for Accessibility properly. Clicks and key presses from providers are denied silently ("kTCCServicePostEvent does not allow prompting; returning denied", 08:53), and without a request Penkra never appears in the Accessibility list. Before input is needed, Penkra calls `AXIsProcessTrustedWithOptions` with the prompt option, or `CGRequestPostEventAccess`. Settings shows the state and offers a button that opens the pane through the `Privacy_Accessibility` deep link. On macOS 27 the pane is called **Device Control and Data Access**, not Accessibility, so every instruction uses the name for the running macOS.
4. One-time recovery, done by the operator: `tccutil reset ScreenCapture com.penkra.app` (and `Accessibility` if it's affected), then re-grant and relaunch.

**Earlier suspect, for prompts that name a provider binary:** macOS records a command-line tool's grant against its path. If a grant attaches to the provider binary rather than to Penkra.app, every update gives the binary a new path, and the prompt appears again.

**Steps:**
1. **Reproduce first.** Use a fresh thread on each provider and a task that reads `~/Desktop`. Record the exact prompt text, which app it names, and whether it returns after a provider update. Use `log stream --predicate 'subsystem == "com.apple.TCC"'` to see which process macOS treats as responsible.
2. **Keep the grant on Penkra.** Providers are spawned so that Penkra.app stays the responsible process (don't disclaim responsibility, and don't launch through `open` or launchd). Grants then belong to Penkra.app, once.
3. **If a grant must attach to the binary,** run each provider from one stable real path per provider, such as `provider-runtimes/claudeAgent/current/claude`, updated in place rather than through a symlink. Remove old versions on disk, keeping the last two for rollback.
4. **Settings** lists what Penkra has been granted (Files & Folders, Full Disk Access, Accessibility, Screen Recording), with buttons that open the right System Settings pane.

**Live check on Dev 2:** grant once, update a provider, open a new thread, and repeat the task. No prompt appears. Record it in `docs/qa/`.

## 2. Rules the built design must keep true

These are built. Step C and later must not reintroduce anything they forbid; the final checks (F, G, 6) verify them.

### 2.1 Data model
- Kept tables, unchanged and not renamed: `projection_spaces`, `projection_folders` (+ `app_tabs`, 2.12), `space_navigation_state`, `auth_sessions`, `auth_pairing_links`, `provider_connections`, `provider_credential_profiles`, `provider_installations`, `managed_attachment_blobs`, `managed_attachment_cleanup_jobs`, `connection_usage_daily`, `connection_usage_turn_events`, `retention_active_days` (2.20), `effect_sql_migrations`.
- `threads` columns: `id` (client UUID), `space_id`, `folder_id NOT NULL REFERENCES projection_folders`, `title`, `provider`, `connection_id` (NULL = anonymous route; always the account that owns `native_state_id`/`provider_session_id`, 2.4), `model`, `model_options`, `runtime_mode`, `provider_session_id`, `native_state_id`, `state` (idle | running | error), `active_turn_id`, `last_error`, `draft`, `draft_updated_at`, `queue`, `created_by`, `created_by_thread_id`, `sidebar_sort_order`, `last_activity_at`, `last_message_preview`, `last_user_message_at`, `last_visited_at`, `archived_at`, `deleted_at`, `created_at`, `updated_at`. No parent thread, deck, working directory, pin or owner column.
- `thread_items (thread_id, seq, source_id, turn_id, kind, status, text, data, created_at, updated_at)`, PK `(thread_id, seq)`, UNIQUE `(thread_id, source_id)`, FTS `thread_items_search`. Statuses: user `sent|failed`; text `streaming|done|interrupted`; tool `running|done|error|interrupted`; question `open|answered|cancelled`; notice `done`; turn `running|done|interrupted|error` (decision 2, excluded from search). Nothing else is written.
- Sidebar status is derived in the read: running → attention (open questions or `state='error'`) → done (`last_activity_at > last_visited_at`) → idle.
- One item write (upsert on `(thread_id, source_id)`, `seq` assigned on first insert) that updates the thread summary columns in the same transaction. `kind` is fixed at creation; a conflicting `kind` on update is a logged defect that writes nothing (P9). `data` ≤ 64 KB, one copy, `"truncated": true` + original length when cut. No query scans items across threads.
- Open-question state is derived from `question` items, never stored (P1). A turn's end cancels its open questions.
- `tool` output lives only in `data.payload.data.rawOutput`: a head + tail window ≤ `INLINE_TOOL_RESULT_BYTES` (`truncated`, `bytes`). Tool deltas never write `text` or `status` (P0).
- The search index holds only `user`/`text` rows that are not `streaming` (P0.2, one delete-then-insert update trigger).
- Every turn has one `turn` row preceding its provider (non-user) items; user rows keep admission order. `seq` runs 1..n per thread (P4).
- Pages: the outline (`user`, `question`, `turn` and turnless rows, 50 newest-first, with each turn's final answer and `hasSteps`) and each expanded turn's steps (50 newest-first) are paged separately. Agent reads keep raw records (P4).
- Provider warnings are logged, not stored. Unrecognized provider item types produce no row. Provider reasoning is not stored (P4, P9).
- Every `turn` row has `startedAt`; `endedAt` is null only while running (P10).
- Transcript events (connection/model changes, provider stopped, future turn-context changes) are turnless `notice` rows written when the change commits, optionally `anchor`ed to a message for display. Rows are never renumbered at runtime (P12, P13).

### 2.2 No receipts, no journal
- Create = client UUID + `ON CONFLICT DO NOTHING`. Set state = plain `UPDATE` to the target value. Each operation validates, writes in one transaction, publishes. One in-memory publisher per thread; nothing persisted for the stream.

### 2.3 Turn state
- One consumer per thread: `turn started` → running; item events → upsert; `turn ended` → idle (or error with `last_error`), settling running/streaming items to `interrupted` in the same write.
- Cut-offs only: provider process exit, Penkra start → idle, items interrupted, one notice "This turn was cut off because the provider stopped." No automatic resume. A turn that fails to start never becomes running and inserts no user item. `error` blocks nothing. Archive allowed unless running. Stop shows "Stopping…" until the end event or exit. No turns table.

### 2.4 Sending, queue, steer, interrupt
- `threads.queue`: `{ messageId, text, attachments, origin, queuedAt }` (`origin` per "Rules from the finished P0"), oldest first, mirrored in memory. An entry stores no provider, model or connection; delivery uses the draft's selection at that moment, else the thread's current values.
- Composer pick (operator, 2026-10-11): picking provider/account/model writes only the draft selection in `threads.draft`. `connection_id`, `model`, `native_state_id` change only when a turn starts on the new selection; a different account of the same provider goes through the 4.1 switch. Applies to every provider. A running turn keeps the account and model it started on.
- Plain send: deliver if not running and the queue is empty, else append. Turn end delivers the head. A head that fails to start stays at the head, the thread goes to `error`, and nothing more is delivered until the next send (which retries the head) or the user removes/edits it.
- `now`: Codex/Claude native steer; OpenCode, or a different account selected: interrupt, then deliver as the next turn ahead of the queue. Nothing running → plain send. Delivery inserts the `user` item `sent` at that moment.
- Send results, returned on the event, no timer: `started` (`turnId`), `steered` (`turnId`), `interrupted` (`turnId`), `queued` (`position`, `queueLength`, `runningTurnId`), `failed` (`error`, unchanged provider text). All return `threadId`, `messageId`.
- `penkra threads interrupt`: `--thread-id` interrupts the running turn; `--message-id` removes a queued message. No `--turn-id`.
- Edit a queued message only with an empty composer (moves it to the draft in one write); otherwise the toast "Clear or send your message before editing a queued one." and nothing changes; the server enforces the same rule.
- Removed and must not return: editing sent messages, pinned messages, thread notes, sidebar pinning, `/fork`.

### 2.5 Questions, approvals, subagents
- Questions are `question` items (open → answered/cancelled). Approvals removed entirely. Subagents disabled: Claude `disallowedTools: ["Task","Agent"]`, OpenCode session rule `task` deny (prompt `tools` replaces session permissions and must not be sent, Q85), Codex `features.multi_agent=false`.

### 2.6 Composer draft
- One draft per thread in `threads.draft` (text, attachments, pasted text, comments, mentions, skills, selections, terminal contexts, model and account selection, runtime mode). Written 300 ms after the last keystroke; later `draft_updated_at` wins; broadcast to other windows. Sending clears it in the same write. No localStorage drafts. A "+" draft tab exists only in window memory until its first send (2.19 C).

### 2.7–2.10
- Attachments: files on disk, providers get paths. OpenCode keeps image parts only in the newest user message (`[image: <path>]` elsewhere).
- One SQLite connection; every query bounded, timed and under 50 ms on a Production copy; fix slow queries at the cause.
- The app never refuses to start: a failed migration rolls back and shows "Penkra could not upgrade your data: <error>. Your data is unchanged; contact support.", read-only from the old tables. Plain logs in `userdata/logs/{server,desktop}.log`, rotated at start above 50 MB. No diagnostics machinery or `diagnostics.sqlite`. `DatabaseLifecycleLock` stays.
- Credentials are read only when a provider process launches; the credential pipe has no timer.

### 2.11 Agent-facing text (item H)
- Scope: the `penkra` MCP host prompt, `penkra --help`, every operation's `--help`, `SERVER.md`. Every statement true for the code as built; every result says what it means and what the caller does next; nothing said twice; no mention of approvals, subagents, diagnostics, interrupt turn ids, receipts, decks or pins.

### 2.12–2.13 App tabs and tool results
- Only the tab list is shared, in `projection_folders.app_tabs` (one write + broadcast per change); selection, panel visibility and dock width stay per window in memory.
- No `--tab-id` → always a new tab; `--tab-id` → that tab or `TAB_NOT_FOUND`. Window choice: P3's agent permission rule (open windows showing the folder, i.e. not minimized or app-hidden; skip the focused window whose right panel the user is working in; home window first). Otherwise the tab opens in the background (`visible: false`), and activation/actions fail with `FOLDER_NOT_OPEN` or `USER_IN_FOLDER_TABS`, whose agent-facing text never mentions windows. No timer.
- Results up to `INLINE_TOOL_RESULT_BYTES` inline, larger ones to `userdata/tool-results/<threadId>/<opId>.txt` as `{ resultFile, bytes }`. `tabs list` returns only `tabId, appId, appName, title, status, visible`, plus `url` for web pages. No `tabs diff`; screenshot has no `document` option; the agent cursor shows only agent input.

### 2.14–2.19 Navigation
- Sidebar search runs on the server (`searchThreads`), never in the browser. The shell comes only from the startup bootstrap (spaces, folders, running threads) and the live stream; no fallback re-reads; other thread rows come from paged lists and `getThread`.
- A folder is the tab set; every thread has exactly one folder and runs in the folder's `workspace_root`, else its scratch directory. Folders can set and clear a directory. Migration `183_FolderOwnedThreads.ts`, before dropping `threads.working_directory` (operator decision 2026-10-12): for each folder with null `workspace_root`, if its non-deleted threads' non-null `working_directory` values are exactly one distinct path, set the folder's `workspace_root` to it. Leave the folder untouched when it already has a root, has no such threads, or the threads disagree. No existence check, no fallback, no runtime compatibility code; log `adoptedFolderRoots` and `conflictingFolders` counts. Done: a 183 test covering adopted, already-set, conflicting and no-directory folders. Settings "Archive" lists archived Spaces, Folders and chats with Restore only.

### 2.20 Retention
- Auto-archive after 7 active days without activity (not running, no open question); delete any archived chat after 30 active days from `archived_at`. Constants in one module; no marker of who archived.

### 2.21 Explorer 0.2.14
- Path-based `resources.open`; no host handles, no `setTimeout`, no polling; `explorer.watch` resolves on change and rejects on abort or watcher error. Typeahead has no timer (clears on click, blur, non-printable key).

## 3. Migration of Production (in place, keep every chat)

0. **Rehearsal copies:** only `sqlite3 'file:<Production>?mode=ro' "VACUUM INTO '<dest>'"`, only while Penkra is quit (it holds an exclusive lock; no busy timeout). Ask the operator to quit Penkra, copy, require `PRAGMA integrity_check` = `ok`, then tell the operator it can be reopened.
1. At startup under `DatabaseLifecycleLock`: require free disk >= 4 × logical live database bytes (`(page_count - freelist_count) × page_size`, measured rehearsal TEMP/growth plus snapshot/WAL allowance); otherwise do not migrate (banner "not enough free disk space (need <n> GB)"); else `VACUUM INTO state.pre-0.14.4.sqlite` and require `integrity_check` = `ok`.
2. One transaction: create and fill the new tables; verify thread counts, user + text item counts per thread, open questions; any mismatch rolls back with the banner naming it.
3. After commit: drop every table in 4.1 that is replaced, folded or dropped, then `VACUUM`. Keep `state.pre-0.14.4.sqlite` until the operator deletes it.

Open in the mapping (item B):
- `threads.connection_id` = the account that owns the thread's native state. Old builds wrote `projection_threads.connection_id` as soon as the composer pick changed, so it can differ from the owner. Establish from the old code which column records the owner (expected `thread_runtime_bindings.connection_id`; cite file:line), use it, and fall back to `projection_threads.connection_id` only for threads with no native state.
- `retained` native-state folders are deleted during the backfill; a failure rolls back and the banner names the path and error.

## 4. Tables still to remove (4.1)

- **Folded into `threads`, then dropped:** `provider_session_runtime` (→ `provider_session_id`), `thread_runtime_bindings` (→ owner `connection_id`, 3), `provider_native_state_generations` (`active` row → `native_state_id`), `thread_harness_states` (`provider_session_id`, `native_state_generation_id` → `native_state_id`; the rest dropped). After the migration no table references a dropped table.
- **Replaced by `threads`/`thread_items`:** projection_threads, projection_thread_sessions, projection_thread_messages (+ `_search*`), projection_thread_activities, operations, notices, projection_pending_interactions, projection_turns, projection_turn_provider_bindings.
- **Dropped journals:** orchestration_events, orchestration_command_receipts, orchestration_event_deliveries, orchestration_consumer_state, projection_state; provider_intent_outbox, provider_intent_outbox_cutover, provider_intent_outbox_reconciliations, provider_delivery_reconciliations; provider_runtime_events, provider_runtime_event_consumers, provider_runtime_open_turns, provider_runtime_projection_failures, provider_runtime_retention_event_work, provider_runtime_retention_state, provider_runtime_retention_turn_work, provider_runtime_thread_cursors, provider_runtime_diagnostic_episodes; restart_turn_recoveries, queued_turn_promotions, lost_and_found, operational_diagnostics; provider_auth_circuits, connection_rate_limits, provider_connection_logins, provider_connection_operations (all in memory now).
- **Replaced by a plain write:**
  - `agent_gateway_creation_admissions` → client-chosen thread id + `ON CONFLICT DO NOTHING`.
  - `provider_thread_switch_operations`, `provider_native_fork_operations` → the account switch (same provider only): copy the active native-state folder to a new folder, write `threads.connection_id` and `native_state_id` in one write, then start the turn. With no native conversation to copy (missing `native_state_id`, folder or provider session), start a fresh provider session with the reconstructed continuation from Penkra's transcript (today's `buildReconstructedTurnInput`). "The exact Claude conversation is unavailable" must not reach the user.
  - `provider_native_state_deletions` → deleting a thread deletes its native-state folder first, then the row; a folder that cannot be deleted fails the delete with path and cause, and the row stays. Nothing logged-and-continued; no `retained-native-state.txt`.
- Claude background tasks (`trackedTasks`) are not persisted; the list starts empty after a restart (operator, 2026-10-11).

## 5. Release documentation and Production updater (item I)

First review and report what is wrong or missing in: `docs/release.md`, `docs/release-0.14.3-notes.md`, `docs/npm-package-release.md`, `scripts/penkra-release-verify.mjs`, `scripts/release-smoke.ts`, `scripts/verify-release-source-provenance.ts`, `scripts/write-release-artifact-provenance.ts`, `scripts/update-release-package-versions.ts`, `githubUpdateFeed.ts` and the updater setup in `main.ts`. Then replace them with one `docs/release.md` in which every step is a script or command, and delete what it replaces.

**A. Update Production on this Mac (`scripts/update-production.sh <path-to-new-Penkra.app>`).** Runnable from a Penkra thread, although quitting Penkra ends that thread's turn:
1. Verify the locally built new app first: `codesign --verify --deep --strict` must pass with a Developer ID signature; otherwise exit non-zero and change nothing. For this local non-quarantined 5A install, `spctl --assess --type execute` is informational; notarization belongs to 5B.
2. Start a one-shot detached Codex outside Penkra with a written 5A prompt, using a double fork (`scripts/update-production.sh`); never use `launchctl submit`. The agent owns the update, reports failures and rolls back; helpers are tools only. Then return and report "Updater started; Penkra will quit and relaunch."
3. The updater asks Penkra to quit (`osascript -e 'quit app "Penkra"'`) and waits for the process to exit (driven by process exit, not a sleep).
4. Move `/Applications/Penkra.app` to `~/Penkra/.penkra/updates/<timestamp>/Penkra.app` and copy the new app into `/Applications`. The app makes the database copy itself at first start (3.1).
5. Launch the new app and check that the local status endpoint reports the new version and the migration result is `ok` (from `server.log`). The check ends when the server answers or the app process exits.
6. On failure: quit the new app and wait for all owners to exit. If migration committed, move current `state.sqlite` and its `-wal`/`-shm` into `updates/<ts>/failed-db/`, copy the verified `state.pre-0.14.4.sqlite` into place and require `integrity_check=ok`; never delete or edit either database. Restore and relaunch the old app and record the outcome. The detached agent must leave a working old or new Penkra in `/Applications`.
7. Append every step to `~/Penkra/.penkra/updates/<timestamp>/update.log`. After relaunch the operator asks the thread to read the newest `update.log`.
8. Test the rollback once with a deliberately broken build (server exits at start) and attach the log to the step commit.

**B. Publish** (only when the operator asks): bump the version, tag `v0.14.4`, build, sign, notarize, staple, `spctl --assess` passes, run A on this Mac, then the operator publishes the GitHub release and confirms electron-updater sees it.

## 6. Done when

- A valid Production copy (3.0) migrates: thread count equal to the source at copy time; all user and assistant messages present; file size and free pages reported.
- Archive works on every non-running thread, including the ones stuck today.
- A steered message appears where the provider received it.
- Every query is under 50 ms on that copy, from the per-query timing log.
- The tables in section 4 are gone and no code refers to them.
- Subagents are unavailable in all three providers; OpenCode keeps working after 25 images.
- A failed migration leaves the data unchanged and the app shows the banner (tested by injection).
- Every send returns one of the five results in 2.4, each covered by a test.
- `docs/release.md` is complete and A, including the rollback test, has run once on this Mac with operator approval.
- Upload and tab-activation behavior verified in the packaged build.

## 7. iPhone app v1: open (own repo `penkrahq/penkra-app`, its own thread)

**Status:**
- Not part of the 0.14.4 release; tracked only here (this file is the one TODO for everything).
- The native iPhone app lives in `penkrahq/penkra-app`. The older Expo app is `penkrahq/penkra-app-expo`, archived.
- No branch of the `penkra` repo holds mobile-only work, and the mobile repo keeps no TODO of its own.
- Targets the 0.14.4 clean core (threads and thread_items over the WebSocket RPC).
- No deploy, DNS, firewall, App Store Connect/TestFlight, publish or push without the operator's explicit approval for that action.
- "Whatever gets done gets done" (operator, 2026-10-21): these items run alongside the 0.14.x work, in order, with no release gate.

Completed mobile setup evidence: `docs/qa/todo-ledger-pruning-20261022.md`.

### 7.1 Decisions (operator, 2026-10-21)

1. **Transport B: relay with end-to-end encryption. No Tailscale.** This supersedes the embedded-Tailscale/Headscale decision of 2026-10-11 and `docs/mobile-plan.md` § Architecture.
   - The Mac keeps one outgoing WebSocket to `relay.penkra.com`; the phone connects to the same relay.
   - Phone and Mac encrypt everything between them; the relay forwards sealed frames.
   - Industry pattern: Codex in ChatGPT, Remodex, Happy.
2. **UI and UX are planner-owned** (rule 0.10). The phone UI is built in `penkra-app` as a full mock (`-design-preview`, sample data, every interaction working locally). Implementers wire data to it and never change it.
   - Done so far: `7d5ca22`, `86d57a1`, `efea76b`.
3. **The phone follows the desktop.** Same sidebar (spaces, folders, threads, status marks, active-row highlight), same transcript structure (P4/P11/P12/P13/P17), same question panel, queued panel, voice recorder and composer behaviour. No phone-only sections.
4. **Testing:** the Simulator for design; the cable-connected iPhone 13 for device checks. TestFlight later.

### 7.2 Architecture

```
 iPhone (Penkra app)                 relay.penkra.com              Mac (Penkra desktop)
 ┌────────────────────┐   wss    ┌─────────────────────┐   wss   ┌──────────────────────────────┐
 │ Store ── RPC.swift │◀════════▶│ routes sealed frames │◀═══════▶│ RemoteLink (server process)  │
 │   RelayTransport   │  Noise   │ by (macDeviceId,     │  Noise  │  ├ Noise sessions per phone  │
 │   Noise (CryptoKit)│ sessions │  sessionId); never   │         │  ├ trust store (SQLite)      │
 │ Keychain: identity │          │  sees plaintext      │         │  └ loopback bridge ──▶ /ws,  │
 └─────────┬──────────┘          └──────────┬──────────┘         │      /ws/bootstrap,          │
           │ https                          │ reads devices,     │      GET /attachments/*      │
           ▼                                │ writes presence    │  Penkra server (127.0.0.1)   │
 ┌──────────────────────────────────────────▼───────────────┐    └──────────────┬───────────────┘
 │ api.penkra.com (penkra-backend: Express 5, Better Auth,   │◀─── https ────────┘ register,
 │ Drizzle, Postgres)  devices · device_pairings · push      │     pairings, push requests
 │ ──▶ APNs (token auth, .p8)                                │
 └───────────────────────────────────────────────────────────┘
```

**Principles:**
- **The phone speaks the same RPC as the web client.** Inside the encrypted channel are the exact WebSocket frames the phone sends today: `bootstrap.negotiate`, `cleanCore.*`, `orchestration.subscribeShell`, `provider.*`. There is no new RPC surface on the Mac server. Only the transport under `RPC.swift` changes.
- **Trust is a key, not a URL.**
  - Each device has a static X25519 identity key. A phone is trusted by a Mac when the Mac holds that phone's public key, written only when the operator clicks Allow.
  - Account sign-in proves who owns a device; it never by itself grants access to a Mac.
- **The relay is untrusted for content.** It authenticates devices (who may connect) and routes frames, but cannot read or forge them. A compromised relay can only drop traffic.
- **No polling.** Presence and changes are pushed over the open sockets. Transport keepalive is the only periodic traffic.

#### 7.2.1 Components and owners

| Component | Repo / location | Owner |
|---|---|---|
| Device registry, pairings, push fan-out | `penkra-backend` `apps/server` (new routes + Drizzle tables) | implementer |
| Relay | `penkra-backend` new `apps/relay` (Node, `ws`), compose service `relay` | implementer |
| RemoteLink (Mac side) | `penkra` `apps/server/src/remoteLink/` (Effect layers in the server process) | implementer |
| Desktop UI: "Allow iPhone?", Settings → iPhone | `penkra` `apps/web` + `apps/desktop` | **planner designs**, implementer wires |
| Phone transport, Noise, registration, pairing, push extension | `penkra-app` | implementer (UI already designed) |

#### 7.2.2 Identities and credentials

| Secret | Created by | Stored | Used for |
|---|---|---|---|
| Account session (Better Auth) | website sign-in | Mac: desktop `accountAuth`; phone: Keychain (M3) | calling `api.penkra.com/v1/*` to register a device |
| Device identity key (X25519 static) | each device, once | Mac: desktop main's OS-encrypted RemoteLink vault (Keychain-backed on macOS); phone: Keychain `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly` | Noise handshakes; never leaves the device |
| Device token (32 random bytes, base64url) | backend, at registration | same places as the identity key; backend stores only `sha256(token)` | authenticating to the relay and to `/v1/push`, `/v1/pairings` |
| Phone server session (existing `SessionCredentialService`, role `client`, subject = phone device id) | Mac server, at Allow | Mac only (`remote_devices.session_id`) | RemoteLink authenticates its loopback connections for that phone. **The phone never holds a Mac bearer.** |

- `ThisDeviceOnly` means a new or restored phone re-pairs. That is intended.

#### 7.2.3 Persistence

**Backend Postgres (Drizzle, `penkra-backend` migration):**

```sql
CREATE TABLE devices (
  id               uuid PRIMARY KEY,
  account_id       text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN ('mac','phone')),
  name             text NOT NULL,              -- "Emmanuel's MacBook Pro", "Emmanuel's iPhone"
  model            text NOT NULL,              -- "MacBookPro18,3", "iPhone14,5"
  app_version      text NOT NULL,
  identity_key     bytea NOT NULL CHECK (length(identity_key) = 32),
  token_hash       bytea NOT NULL UNIQUE,      -- sha256(device token)
  presence         text NOT NULL DEFAULT 'offline' CHECK (presence IN ('online','asleep','offline')),
  last_seen_at     timestamptz,
  apns_token       text,                       -- phones only
  apns_environment text CHECK (apns_environment IN ('sandbox','production')),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_account_kind ON devices(account_id, kind);

CREATE TABLE device_pairings (
  mac_device_id   uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  phone_device_id uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mac_device_id, phone_device_id)
);
```

- A device row is deleted (not soft-deleted) on sign-out or removal. Cascades remove its pairings.
- Account deletion cascades everything.
- **Mac local SQLite** (`penkra` migration, next number):

  ```sql
  CREATE TABLE remote_devices (
    device_id         TEXT PRIMARY KEY,          -- backend devices.id of the phone
    name              TEXT NOT NULL,
    identity_key      BLOB NOT NULL,             -- 32 bytes
    session_id        TEXT NOT NULL,             -- SessionCredentialService session for this phone
    paired_at         TEXT NOT NULL,
    last_connected_at TEXT
  ) STRICT;
  ```

  - Removing a phone deletes its row and revokes its session in one transaction.
  - The Mac's own `device_id` and token live in desktop main's OS-encrypted RemoteLink vault with its identity key. The backend reads them over its private authenticated command pipe; never expose these methods to agents or renderers.
- **Phone:**
  - Keychain: account session (M3), identity key, device token, per Mac `{macDeviceId, macIdentityKey}`.
  - Application Support: one cache file per Mac (existing `mobile-<hash>.json`, file protection `completeUntilFirstUserAuthentication`), keyed by Mac device id instead of URL.
  - UserDefaults: selected Mac id.

#### 7.2.4 Backend API (`api.penkra.com`, JSON, Better Auth session or device token)

| Method & path | Auth | Body → result | Rules |
|---|---|---|---|
| `POST /v1/devices` | account session | `{kind, name, model, appVersion, identityKey(base64)}` → `{deviceId, deviceToken}` | One call per install; re-register replaces the row with the same `identityKey` |
| `GET /v1/devices?kind=mac` | phone device token | → `[{id, name, model, presence, lastSeenAt, paired}]` | Same account only; `paired` from `device_pairings` |
| `PATCH /v1/devices/self` | device token | `{name?, appVersion?, apnsToken?, apnsEnvironment?}` | |
| `DELETE /v1/devices/self` | device token | → 204 | Sign-out; the relay is told to close that device's sockets |
| `POST /v1/pairings` | Mac device token | `{phoneDeviceId}` → 204 | Only after Allow; same account required |
| `GET /v1/pairings` | Mac device token | → `[{phoneDeviceId}]` | Only the authenticated Mac's pairings; no target/query parameters (approved 2026-10-23) |
| `DELETE /v1/pairings/{phoneDeviceId}` | Mac device token | → 204 | Remove phone on the Mac |
| `POST /v1/push` | Mac device token | `{threadId, kind: "question"\|"finished", sealed: {phoneDeviceId: base64}}` → 202 | Fans out to paired phones with an APNs token; see 7.2.8 |

- Errors use the backend's existing JSON error shape.
- Every route has tests for cross-account denial and for revoked or unknown tokens.

#### 7.2.5 Relay (`wss://relay.penkra.com/v1`)

**Connection:**
- `Authorization: Bearer <device token>`, plus `Penkra-Relay-Version: 1`.
- The relay resolves the token (`sha256` → `devices`).
- A Mac gets the role `mac`; a phone gets the role `phone`.
- One socket per device; a second socket for the same device replaces the first.

**Frames:** binary WebSocket messages, header then payload.

```
u8  version (=1)
u8  type     1 OPEN  2 DATA  3 CLOSE  4 PRESENCE  5 ERROR  6 SLEEP
16B session id (uuid, chosen by the phone; zero for PRESENCE/SLEEP)
16B peer device id (OPEN: target Mac, from phone; Mac receives the phone's id)
u8  OPEN only: mode (1 pairing, 2 session; operator-approved 2026-10-23)
... payload (DATA: one Noise transport message; OPEN: Noise handshake message 1; CLOSE/ERROR: utf8 reason)
```

**Routing rules:**
1. `OPEN` from a phone is forwarded only if the target Mac is in the same account and online. Its explicit mode is `pairing` or `session`; only pairing needs no pairing row. Never infer the mode from a Noise payload. Otherwise the relay replies `ERROR` with `mac-offline`, `not-paired` or `forbidden`.
2. `DATA` and `CLOSE` are forwarded only within an open session, between its two devices.
3. A Mac socket closing sends `CLOSE` with `mac-offline` for each of its sessions.

**Presence:**
- On Mac connect: `presence='online'`, `last_seen_at=now()`.
- On `SLEEP` (sent by the desktop on `powerMonitor` `suspend`): `presence='asleep'`.
- On close without `SLEEP`: `offline`.
- Each change is pushed as `PRESENCE` (`{macDeviceId, presence, lastSeenAt}` JSON) to that account's connected phones.

**Limits (named constants, operator-approved per rule 0.5):**
- `RELAY_MAX_FRAME_BYTES = 1 MiB`: largest RPC frame (an image upload is ≤ 1 MiB after the existing webp/jpeg data-URL encoding).
- `RELAY_KEEPALIVE_MS = 30 s`: WebSocket ping; below common NAT idle timeouts.
- `RELAY_KEEPALIVE_MISSES = 2`: then the socket is closed and presence written.

**Backpressure:**
- Per session, if the receiver's buffered amount exceeds 8 frames, the relay pauses reading from the sender (`ws` `pause`/`resume`).
- There is no relay-side queue.

**Logging:** connection, OPEN/CLOSE and presence metadata only. Never payload bytes.

**Deploy:**
- Compose service `relay` with `VIRTUAL_HOST=relay.penkra.com` behind the existing `nginx-proxy` (WebSocket upgrade), on port 443 only. No UDP.
- DNS `relay.penkra.com → 49.13.149.60`. Needs operator approval.
- The relay reads `devices` and `device_pairings` and writes presence through the backend's Drizzle schema package.

#### 7.2.6 Encryption: Noise

**Libraries:** `@noble/curves` x25519, `@noble/ciphers` chacha20poly1305 and `@noble/hashes` (Node); CryptoKit `Curve25519.KeyAgreement`, `ChaChaPoly`, `HKDF<SHA256>` and SHA256 (Swift). Both sides follow the Noise spec (rev 34) exactly; the test vectors from the spec are run on both.

**Prologue:** `"penkra-remote/1" || macDeviceId || phoneDeviceId`, which binds the session to both device ids.

**Pairing (unpaired phone), `Noise_XX_25519_ChaChaPoly_SHA256`:**
1. The phone opens a session and sends XX message 1, with a payload of `{"type":"pair","name","model"}`.
2. The Mac replies with message 2; the phone sends message 3. Both now know each other's static key.
3. **Code:** both compute `sas = (u32be(HKDF(handshakeHash, "penkra-sas")[0..4]) mod 1_000_000)` as 6 zero-padded digits.
   - The phone shows "Approve on your Mac" with the code (designed).
   - The Mac server emits `remote.pairingRequested {requestId, phoneName, phoneModel, code}` to the desktop UI, which shows "Allow iPhone?" with the same code (planner designs).
4. **Allow:**
   - The Mac writes `remote_devices` and creates the phone's server session, both in one transaction.
   - It calls `POST /v1/pairings`, then sends `{"type":"paired"}` over the channel and closes the pairing session.
   - The phone stores the Mac's static key and reconnects with KK (below).
5. **Deny or Cancel:** the Mac sends `{"type":"denied"}`; nothing is stored.
6. **Expiry:** with no answer in `PAIRING_REQUEST_TTL_MS = 120 s`, the phone shows "Request expired" (designed), and the Mac dismisses its prompt.
7. One pending request per phone. A new request replaces the old one.

**Sessions (paired), `Noise_KK_25519_ChaChaPoly_SHA256`:**
- Both static keys are known in advance; the Mac rejects any phone key not in `remote_devices`.
- After the handshake, every DATA payload is one Noise transport message (64-bit nonce, never reused).
- Inner messages are length-prefixed JSON envelopes (7.2.7).
- Rekey per the Noise `Rekey()` function every 2^20 messages.

**What the relay and backend can see:** device ids, names, presence, timing and sizes. Never prompts, outputs, titles or file contents.

#### 7.2.7 Inside a session: tunnel envelope

```json
{"t":"ws.open","id":1,"path":"/ws/bootstrap"}         // or "/ws?x-penkra-client-build=..."
{"t":"ws.msg","id":1,"data":"<text frame>"}
{"t":"ws.close","id":1,"code":1000}
{"t":"http","id":7,"method":"GET","path":"/attachments/<id>"}
{"t":"http.res","id":7,"status":200,"headers":{"content-type":"image/webp"},"body":"<base64, ≤ 1 MiB per frame, chunked with \"more\":true>"}
{"t":"viewing","threadId":"…"|null}                   // phone → Mac, for push suppression
```

**RemoteLink bridge rules (Mac):**
1. **Allowed:** `ws.open` paths `/ws/bootstrap` and `/ws` (with the existing compatibility query); `http` `GET /attachments/*`. Everything else returns `{"t":"error","reason":"forbidden-path"}`.
2. Each `ws.open` becomes a loopback WebSocket to the server with `Authorization: Bearer <phone's session credential>`. The server's existing auth, policy and `remoteAccessPolicyError` apply unchanged, because the connection is loopback and authenticated.
3. Closing the Noise session closes all of its loopback sockets.
4. **Phone side:**
   - `RPC.swift` keeps its API.
   - `RelayTransport` implements what `URLSessionWebSocketTask` did today (open, send, receive, close) as `ws.*` envelopes on one Noise session.
   - Image loads go through `http` envelopes.

#### 7.2.8 Push notifications (APNs)

**Events, decided on the Mac** (it owns thread state):
- **question:** a `question` row opens. Title: thread title. Body: the question text, first line.
- **finished:** a thread leaves `running` without an open question. Body: the first line of the final answer, or "Stopped before finishing" (P12).

**Suppression:** no push for a thread that a connected phone currently has open (`viewing` envelope, 7.2.7).

**Privacy: the payload is sealed per phone.**
- The Mac encrypts `{title, body, threadId, macDeviceId}` to each paired phone's static key (X25519 ECDH with an ephemeral key, HKDF, ChaChaPoly; a one-message `Noise_N` pattern).
- The Mac posts `{phoneDeviceId: sealed}` to `/v1/push`.
- The backend sends `{"aps":{"alert":{"title":"Penkra","body":"New activity"},"mutable-content":1,"thread-id":<threadId hash>},"s":"<sealed>"}` with `apns-collapse-id` = sha256(threadId)[0..16].
- A **Notification Service Extension** in `penkra-app` decrypts with the identity key (shared Keychain access group) and replaces the title and body.
- If decryption fails, the generic text stays.

**Tap:** opens `com.penkra.mobile://thread/<threadId>?mac=<macDeviceId>`, which selects that Mac and opens the chat.

**Tokens:**
- The phone registers for remote notifications after pairing its first Mac, and sends the token via `PATCH /v1/devices/self`.
- The environment is `sandbox` for Debug and `production` for TestFlight and App Store builds.
- On APNs `410 Unregistered` (or `BadDeviceToken`), the backend clears that token.

**APNs credentials:** a token-based .p8 key for team `Q3DX82J2GK`, stored as backend secrets (`APNS_KEY_ID`, `APNS_KEY`, `APNS_TEAM_ID`). Creating the key needs operator approval.

#### 7.2.9 Phone lifecycle

1. **Launch:**
   - Signed out → Sign in (M3).
   - Signed in with no device row → `POST /v1/devices`.
   - Then `GET /v1/devices?kind=mac`, and open the relay socket. Presence then arrives live.
2. **Choose your Mac (designed):**
   - Paired Mac online → KK session → RPC as today.
   - Paired Mac asleep or offline → cached state, read-only, with the offline banner (designed).
   - Unpaired online Mac → pairing (7.2.6).
3. **Foreground and background:**
   - On background, the app finishes in-flight sends (`beginBackgroundTask`), then closes the socket.
   - On foreground, it reconnects. Each subscription re-reads its newest page (P2 single-flight, latest-wins).
   - No background polling; push brings the user back.
4. **Transcript reads follow P4.**
   - The outline is `listThreadItemsPage` (50 newest; older pages when the top boundary row renders). Expanded turns are `listTurnItems`.
   - Mapping to the phone's rows: `user` → user (with `data.steer` → Steered); `turn` → "Worked for …" (`startedAt`/`endedAt`); the turn's last `text` → final answer; turnless `notice` `provider-stopped` → separator; transcript events (P13) → event line; the running turn's items → live rows.
   - **Delete `readItemsSnapshot`'s read-every-page loop.**
5. **Sign-out:**
   - `DELETE /v1/devices/self`, then clear the Keychain items and caches.
   - The Macs learn of it through relay `CLOSE` and the backend cascade. Their `remote_devices` rows are removed on the next start (RemoteLink reconciles against `GET /v1/devices`) or when the operator removes them.

#### 7.2.10 Mac lifecycle

1. **Phone access is off by default.**
   - Settings → **iPhone** (planner designs): "Allow access from iPhone", which needs Penkra account sign-in. Turning it on registers the Mac (`POST /v1/devices`) and starts RemoteLink.
   - **Account setting (operator approved):** each Penkra account on this Mac remembers its own on/off setting. A newly signed-in account starts off; returning to a previously enabled account restores its setting and saved pairings. This refers to Penkra account sign-out/sign-in, not provider Connection changes.
   - The section also lists paired phones (name, last connected) with **Remove**.
2. **RemoteLink start and stop:**
   - It starts with the server when access is on and the device token exists, and keeps the relay socket open.
   - Relay reconnection follows 7.5.10's event-first, bounded-backoff rule, not
     P18's local backend-ready rule. It adds no idle or agent watchdog.
3. **Sleep and wake:** desktop `powerMonitor` `suspend` → `SLEEP` frame; `resume` → reconnect.
   - Keep-awake is unchanged (P5: only while agents work). A phone connection does not keep the Mac awake.
4. **Remove a phone:** delete the `remote_devices` row and revoke its session in one transaction, then `DELETE /v1/pairings/{id}` and close its sessions.

#### 7.2.11 What is deleted when this lands

**`penkra-app`:**
- `EmbeddedNetwork.swift`, `Frameworks/TailscaleKit.xcframework`, `build-tailnet.mjs`, `tailnet.lock.json`
- the `PENKRA_MOBILE_TAILNET_*`/`HEADSCALE` options
- the `-server`/`-bootstrap` launch path
- `NSAllowsLocalNetworking`, the tailnet ATS exceptions, and `NSLocalNetworkUsageDescription`
- the `CredentialStore` bearer-per-URL code

**`penkra`:** `PENKRA_ALLOW_INSECURE_REMOTE` and the non-loopback bind path, if no other caller needs them. Check with `git grep` and report.

**Local:** the scratch LAN jobs `com.penkra.mobile-native.server` and `com.penkra.mobile-v1.tailnet`, the local Headscale and relay containers, and `penkra-mobile-dev-server/` (moved there from `penkra-worktrees/mobile-v1`; see P36 step 1.5 F). Report them to the operator before deleting.

**Inspection, 2026-10-27:** `penkra-mobile-relay-dev` and
`penkra-mobile-headscale-dev` containers exist and are stopped. Neither named
launchd job was listed, and the listed mobile-v1 scratch directory was absent.
Nothing was removed. `PENKRA_ALLOW_INSECURE_REMOTE` and its command-line flag
remain a general server LAN feature (`apps/server/src/main.ts` and `config.ts`),
not a mobile-only path; the plan's condition for deleting it is not established.

### 7.3 Work items, in order

R1 is implemented and verified locally (2026-10-23), not deployed. Evidence:
`penkra-backend-mobile-client-auth/docs/mobile-device-registry.md` (9 HTTP tests,
real PostgreSQL isolation/revocation/cascade checks; full backend suite 265 pass).
R2's explicit OPEN pairing/session marker was approved by the operator on 2026-10-23.
R2/R3 are implemented and verified locally, not deployed. Evidence:
`docs/qa/mobile-noise-20261023.md` and backend `docs/mobile-relay.md`.
The operator approved `GET /v1/pairings` on 2026-10-23. It is implemented locally
and verified through HTTP tests and real PostgreSQL same-account Mac isolation;
see backend `docs/mobile-device-registry.md`. It is not deployed.
The operator approved desktop main's existing OS-encrypted storage mechanism
(Keychain-backed on macOS) for RemoteLink on 2026-10-23. Do not use the raw-file
`ServerSecretStore` for these credentials; no plaintext fallback.
Credential boundary evidence: `docs/qa/mobile-credentials-20261023.md`.
Trust/lifetime implementation evidence: `docs/qa/mobile-trust-20261023.md`.
Account/Mac-owned trust is implemented and locally checked, not installed or
mounted: `docs/qa/mobile-account-trust-20261025.md`. Migration 215 requires the
previously unused unscoped table to be empty; it preserves unexpected rows by
failing transactionally rather than guessing their owner. The mounted R4
lifecycle must close/join the old account's relay and sessions before replacement;
saved pairing rows are retained. Production remains the desktop P31/P32 build.
R4 lifecycle transport approved by operator (2026-10-26): reuse the existing
backend-authorized private desktop command pipe for an initial authoritative
account/access snapshot and subsequent account/power/network events. Account
replacement closes and joins the old relay/session scope before acknowledging
the transition and admitting a new owner. No renderer-owned relay, account
polling, second transport, or new UI. Define cancellation/disconnect and
post-restart snapshot tests before implementing the pipe protocol change.
The private channel and account-work ownership are now implemented and checked
with real pipe/relay/child-process fixtures. Sign-out now awaits cleanup and
fences a newer sign-in. Evidence: `docs/qa/mobile-lifecycle-channel-20261026.md`.
Still assemble these into the actual desktop/backend startup, account/access
settings, power/network sources and planner-owned UI; this source work has not
enabled mobile access or changed Production.
Desktop startup now attaches the private lifecycle host to the command pipe,
initializes its account snapshot from the encrypted per-account access setting,
and routes sign-in/sign-out through an account coordinator. Stale initial or
access reads cannot reopen an account after sign-out, and the host is notified
only on the supervised backend child's actual exit. Backend subscription,
relay/session assembly, power/network events and UI remain open; no mobile
access is enabled by this partial wiring.
R4 lifecycle rule (operator-approved 2026-10-23): after proving its already-paired
key, a phone automatically receives a renewed local credential on natural expiry.
Explicit session revocation or phone removal never auto-renews. Keep the existing
30-day credential lifetime; pairing lasts until removal/revocation, without a new
prompt on natural expiry. This is an internal Mac credential operation, not a new
public RPC or a bearer sent to the phone.

| # | Item | Done when |
|---|---|---|
| R4 | **Mac RemoteLink** (`penkra`): registration, relay client, pairing (emits `remote.pairingRequested`, takes `remote.answerPairing {requestId, allow}`), `remote_devices` migration, KK sessions, bridge (7.2.7) with path allow-list, push sender with suppression and sealing (7.2.8), sleep frames. Desktop UI is wired to the planner's components. | Dev Mac pairs with the Simulator through the local relay; RPC, image load and Remove work; forbidden paths refused; tests for each rule. |
| R5 | **Phone** (`penkra-app`): registration, Mac list + live presence, `RelayTransport` under `RPC.swift`, pairing wired to the designed sheet, P4 paging and row mapping (7.2.9 #4), queued steer/edit/remove, rename/archive, photos (upload as today's data-URL attachments), voice (on-device `SFSpeechRecognizer`, or the Mac's transcription RPC if one exists; report which), deletions of 7.2.11. The design-preview data stays for review. | Every designed interaction works against a Dev Mac on the Simulator and the iPhone 13. |
| R6 | **Push** (both repos + backend): APNs key (operator approval), `/v1/push`, Notification Service Extension, deep link. | A question and a finished turn on the Dev Mac notify the iPhone with the decrypted title/body; tapping opens the thread; no push while that thread is open on the phone. |
| R7 | **Production:** deploy backend + relay (approval), the operator turns on iPhone access on their Mac, pairs the iPhone 13, uses real chats. | The operator uses it on real chats, at home and away from home. |

**R4/R5 local pairing environment gap (2026-10-28):** the canonical numbered Dev launcher fixes its account API and website to ports 3012/3000, whose running backend checkout lacks the mobile device routes; the isolated mobile fixture uses 3402/3400 and a local relay on 3013. The desktop remote runtime defaults to the production relay when no relay URL is supplied. The numbered-launcher rules prohibit ad hoc environment-based recreation, so these pieces cannot currently be combined into an isolated real pairing test as launched. Specify a supported, explicitly local test topology and verify that both peers use the same local account and relay before enabling access. See `docs/qa/mobile-pairing-environment-20261028.md`; signing in to the standard Dev account is not pairing evidence.

**R4/R5 local pairing topology, decided (Q51, planner 2026-10-29).** One local stack, all launcher-owned, so pairing tests never need ad hoc environment overrides. The numbered Dev launcher already pins the account API to `http://localhost:3012` and the website to `http://localhost:3000` (`scripts/penkra-dev-launcher.ts:590-593`); the relay joins them.
1. **Backend dev workspace runs the relay** (`penkra-backend/ops/dev-workspace.mjs`): add a supervised `relay` service beside the server, `pnpm --filter @penkra/relay start` with `PORT=3013`, `HOST=127.0.0.1` and the **same** `DATABASE_URL` the 3012 server uses. The relay authenticates devices against that database (`apps/relay/src/main.ts`), so both peers resolve to the same local accounts. Health = the WebSocket upgrade on `/v1` (`relay.ts:346`). Backend commit: `Dev workspace: supervise the local relay on 3013`.
2. **The Dev launcher pins the relay** (`scripts/penkra-dev-launcher.ts`, the same env block): add `PENKRA_REMOTE_RELAY_URL: "ws://127.0.0.1:3013/v1"`. The server's `wss://relay.penkra.com/v1` default (`apps/server/src/main.ts:431`) then applies only to builds without the launcher, i.e. Production. Reinstall the launchers (`bun run dev:desktop:install-app`). Desktop commit: `Dev launcher: use the local relay`.
3. **Phone in the Simulator**: these three environment variables go in the shared `PenkraMobile` scheme's Run action (Debug only, which the code already enforces: `AccountAuth.swift:54-61`, `Store.swift:1298-1305`), committed in `penkra-app`:
   - `PENKRA_MOBILE_ACCOUNT_API_URL=http://localhost:3012/auth`;
   - `PENKRA_MOBILE_ACCOUNT_SIGN_IN_URL=http://localhost:3000/sign-in`;
   - `PENKRA_MOBILE_RELAY_URL=ws://127.0.0.1:3013/v1`.

   The Simulator reaches the Mac's loopback directly.
4. **One account on both peers:** sign Penkra Dev (instance 1) and the Simulator app in to the same seeded local account from `seed:local-accounts` (`list` prints them). The website at 3000 is the only sign-in path for both.
5. **Verify before enabling pairing:**
   1. the relay log (JSON, `component: "relay"`) shows two authenticated device connections;
   2. local Postgres has the Mac's and the phone's device rows with the **same** `user_id`, by a read-only query on the device tables the relay store reads;
   3. the phone's Mac list shows this Mac online.

   Only then send the pairing request and answer it in Penkra Dev. Record the three checks in `docs/qa/mobile-pairing-environment-20261028.md`; signing in alone is not pairing evidence.
6. Supersedes the "R4/R5 local pairing environment gap" paragraph above. The isolated 3402/3400 fixture is no longer used for pairing.

### 7.5 Amendments after implementer review (2026-10-23). These override 7.2 where they differ.

1. **Attachments reuse today's desktop flow.**
   - The desktop uploads binary files to `ATTACHMENT_UPLOAD_ROUTE_PATH` (`http.ts:943, 1199`); photos do not travel as data URLs.
   - The tunnel allow-list (7.2.7) becomes `/ws/bootstrap`, `/ws`, `GET /attachments/*` and **the upload route (POST, and cancel when the desktop cancels an upload)**.
   - The phone calls exactly what the desktop calls.
2. **Noise messages are at most 65,535 bytes** (Noise spec §3).
   - Delete `RELAY_MAX_FRAME_BYTES = 1 MiB`.
   - Every envelope (WS text, HTTP body) is split into chunks of at most 65,535 − 16 (tag) − header bytes, each its own Noise message, as `{"t":…,"id":…,"seq":n,"more":true}` and a final chunk without `more`.
   - The receiver reassembles per `id`.
   - Bounded: at most 4 MiB in flight per session (`TUNNEL_MAX_INFLIGHT_BYTES`; rule 0.5, covers one photo upload); beyond that the sender waits for the receiver's per-`id` ack. No drops, no unbounded buffers.
3. **Pairing and removal under interruption.**
   - **Completion rules approved (operator, 2026-10-25):** after Allow, a failed backend POST retains the durable pending grant, closes that attempt and returns the phone to Choose your Mac with the existing error banner; retry the POST only at the already-approved next relay connection. No false success/denial/expiry or indefinite waiting. Send an explicit encrypted `{"type":"expired"}` control result for the Mac's 120-second no-answer deadline, never infer expiry from a disconnect or add a guessed phone-side timer. Existing paired/denied controls remain unchanged. Planner supplies banner copy/presentation under 0.10.
   - **Allow is one Mac transaction** that writes the `remote_devices` row and the phone's session, marked `pending-backend`. Then `POST /v1/pairings` is attempted. On success the mark clears; on failure the row stays `pending-backend` and the post is retried at RemoteLink's next relay connection (an event, not a timer). The relay only routes KK sessions for pairings that exist in the backend, so the phone cannot use access the backend has not recorded. Repeating the post is idempotent (primary key).
   - **The phone disconnects before receiving `paired`:** on its next attempt it tries KK first. If the Mac accepts, it is paired. If the Mac rejects it, it shows Choose your Mac and pairs again; the new Allow replaces the old row.
   - **Remove takes effect immediately:** in one transaction the Mac deletes the row and revokes the session, then closes that phone's open Noise sessions and loopback sockets, then calls `DELETE /v1/pairings` (a failure retries at the next relay connection). An existing session never survives a Remove.
4. **No duplicate sends on reconnect.**
   - The phone assigns `messageId` (the desktop's durable message identity, `CleanCoreQueuedMessage.messageId`) before sending, and keeps it in the draft until the Mac confirms.
   - After a reconnect, a send whose confirmation never arrived is resolved by reading the thread (the user item with that `source_id` exists, or the queue contains it) **before** resending. A resend uses the same `messageId`, and the server's existing idempotent admission treats it as the same message.
5. **The phone targets the current desktop contracts, not the 0.14.4-era ones** the slice was built on.
   - Send uses the current `CleanCoreSendMessageInput` exactly as the desktop builds it.
   - Transcript reads use P4 outline/detail paging (`listThreadItemsPage` newest page + boundary loads, `listTurnItems` on expand).
   - **Delete** `readItemsSnapshot`'s read-every-page loop and the old `message()` payload.
   - R5's contract test diffs the phone's encoded requests against the desktop's for the same actions.
6. **Voice uses the desktop's existing voice-upload HTTP route** (amended 2026-10-24: recordings can exceed the voice RPC's WebSocket message limit). It is added to the tunnel allow-list next to the attachment upload. No on-device pipeline.
8. **Files stream** (2026-10-24): uploads and downloads go through the tunnel as acknowledged chunks under 2's 4 MiB in-flight bound. The existing per-file size limits apply unchanged; nothing is held whole in memory.
9. **Whole RPC messages, separate from the transport window** (2026-10-24, after the `b6eb36382` deadlock):
   - **Acknowledge a chunk when it is stored**, not when its message is complete. The 4 MiB window then limits only bytes on the wire, and a message larger than the window can no longer stall waiting for acks it is withholding.
   - **One message-size limit for every WebSocket message the Mac server sends, to any client:** `RPC_MAX_MESSAGE_BYTES`, enforced where the server writes. A reply over it fails **that request** with a typed `reply-too-large {bytes, limit}` error (the P15 rule), for the desktop and the phone alike, so both see the same behaviour.
   - The phone reassembles at most one message per WebSocket stream at a time (streams are ordered), up to that limit, and fails the stream's open request if a message would exceed it.
   - **Value: measured, not guessed.**
     - The implementer adds a log of the largest outgoing message per method, and reports a day of Production use plus the contract bounds: P4 pages (50 items), `data` ≤ 64 KB, tool output bounded by `INLINE_TOOL_RESULT_BYTES`, and catalogs.
     - The planner sets the constant from that report, with its reason (rule 0.5).
     - Until then the phone uses 16 MiB, the same cap Penkra applies to Codex's messages, and the server only logs replies above it.
   - Anything legitimately larger than the limit is a design bug in that reply (it should page or stream), fixed in that RPC, never by raising the limit.
7. **Document contradictions are removed in R5's first commit.**
   - `penkra-app/README.md` is rewritten for the relay design: no TailscaleKit, no LAN `-server` launch, design-preview instructions.
   - `docs/mobile-plan.md` keeps its superseded banner (done) and its Architecture text is deleted.
   - 7.4 lists every designed screen as done (passes 1–7); the remaining planner check is tapping through the photo viewer and Copy.


10. **Relay reconnect (Mac RemoteLink and the foreground phone), 2026-10-25.**
   - **Account switching approved (operator, 2026-10-25):** retain paired phones for their original Penkra account but keep them inactive while another account is signed in. Returning to that account restores access to its saved pairings. Account switching is not phone removal or revocation. Scope local trust and reconciliation to the account-service/account/Mac registration identity, matching credential ownership; no new UI.
   - **Events first.** Reconnect immediately, and reset any backoff, on:
     - wake (`powerMonitor` resume; phone foreground);
     - a network path change (macOS/iOS network path monitor: interface up, path satisfied);
     - sign-in;
     - access turned on.
   - **Backoff only where no local event can exist.** A relay restart, deploy or outage while this device's network is fine produces no event on the device, so after a **confirmed** connection failure (connect error or socket close), retry with full-jitter exponential backoff:
     - first delay random in 0–5 s, doubling, ceiling 30 s;
     - named constants `RELAY_RECONNECT_BASE_MS = 5000` and `RELAY_RECONNECT_MAX_MS = 30000`, added to rule 0.5's list with this reason: standard WebSocket guidance, which spreads reconnects across all Macs after a relay restart.
   - **Stop, with no retries:** sign-out, access turned off, or an authentication or protocol rejection from the relay. These show their state in Settings → iPhone, not a retry loop.
   - **Registration renewal approved (operator, 2026-10-25):** successful explicit re-sign-in re-registers an already registered Mac with its existing identity key and stores the fresh device token. Backend `POST /v1/devices` retains the device ID/pairings when that identity row exists; a deleted row creates a new ID and has no old pairings. Background rejection never re-registers or undoes revocation. Account-session reads and ordinary relay reconnects do not renew registration.
   - **Not added:** idle watchdogs, ping-based guessing beyond the relay's existing keepalive (7.2.5), interrupting agents, or buttons.
   - P18's "reopen on end" stays the rule for the **local** backend stream; this item covers only the remote relay.

### 7.4 Phone screens: design status (planner-owned, `penkra-app` design preview)

**The phone uses only existing Mac RPCs through the tunnel (7.2.7). No phone-only server API.**

| Screen / control | Status | Mac data it wires to (R5) |
|---|---|---|
| Sign in | ✅ M3 | Better Auth (done) |
| Choose your Mac, approval sheet (6-digit code) | ✅ pass 1 | `/v1/devices`, relay presence, pairing (7.2.6) |
| Home: spaces, folders, threads, status marks, active row, search, Show more, rename/archive menu, Mac switcher | ✅ passes 1–3 | `orchestration.subscribeShell`, `cleanCore.listThreads`/`subscribeSidebar`, `cleanCore.updateThread` (rename/archive) |
| Chat: P4 outline (user, Worked for + steps, final answer, live rows, Working, separators, events, Steered) | ✅ passes 1–3 | `listThreadItemsPage`, `listTurnItems`, `subscribeThread` (7.2.9 #4) |
| Question panel (numbered choices, 1 of N, Next/Submit, typed answer) | ✅ pass 3 | `cleanCore.answerThreadQuestion` |
| Queued panel (Steer, Edit, Remove) | ✅ pass 1 | queue steer/edit/cancel RPCs |
| Composer: photos (library, camera), voice (waveform, stop → text, send) | ✅ pass 3 | attachments as today; voice: on-device `SFSpeechRecognizer` or the Mac transcription RPC (R5 reports which) |
| Composer: model menu by provider + effort | ✅ pass 4 | `provider.getConnections`, P25 catalog models |
| Composer: **Connection control** + usage | ✅ pass 4 | `provider.getConnections`, P14 usage push; selection = the send's `connectionId` |
| Composer: `/` `$` `@` menus + load-failed line | ✅ pass 4 | P25 `provider.getCatalog`; chats from the thread list; files from the existing project search RPC |
| Composer: Saved prompts (Save for later = phone Cmd+S) | ✅ pass 4 | P24 `savePrompt`/`restoreSavedPrompt`/`deleteSavedPrompt` |
| New thread ("What should we do in …?") | ✅ pass 1 | `cleanCore.createAndSendThread` |
| Settings (account, Mac, sign out) | ✅ pass 1 | — |
| Mac asleep/offline: banner + read-only | ✅ pass 1 (banner) | relay presence |
| Photo viewer (zoom, fling to close, Share); long-press Copy; older history boundary row | ✅ pass 5 | images from `GET /attachments/*` (7.2.7); `listThreadItemsPage` older pages |
| Update Penkra (phone older / Mac older) | ✅ pass 5 | `bootstrap.negotiate` no common revision |
| Notifications: ask after first pairing, Settings → Notifications, banner tap → thread | ✅ pass 5 | 7.2.8 (APNs, NSE, deep link) |
| Desktop **Allow iPhone?** dialog | ✅ `AllowIphoneDialog` (`apps/web/src/components/remote-access/`, `7d070d235`) | `remote.pairingRequested` → `request`; `onAnswer` → `remote.answerPairing`. Mount once at the app root. |
| Desktop **Settings → iPhone** | ✅ `SettingsIphonePage` (`settings/pages/iphone/`, `7d070d235`) | R4 adds the nav entry (`SettingsPageId` `"iphone"`, icon Tabler `IconDeviceMobile`, label "iPhone", subtitle "Use this Mac's threads from your iPhone.") and wires access on/off, the paired list and Remove (with the desktop confirm: "Remove “<name>”? It will need to be approved again.") |

**Security checks** (each a test in R1–R5): another account's phone cannot list, open or pair; an unpaired phone key is refused by KK; a replayed handshake or frame fails; a removed phone is cut off at once; the relay log contains no payload bytes; the sealed push decrypts only on its phone.

**Planner design items** (not implementer work):
- desktop "Allow iPhone?" prompt
- desktop Settings → iPhone
- phone "Mac asleep" read-only state and "Update Penkra" (protocol mismatch) screen
- notification permission prompt timing

## 8. Decided by the operator, outside 0.14.4 (record only; do not implement here)

- **Keep awake (2026-10-11):** a "Power → Keep awake" row in Settings General (Always / While agents run, default / Never); no Live pill. Mock: `/tmp/ka/*.png`. Not scheduled.
- **OpenCode 2 (2026-10-13):** next release after 0.14.4 includes upgrading the bundled OpenCode runtime from 1.19.0 (last v1) to OpenCode 2 (2.0.28 at time of writing; installed via `opencode upgrade --major`, not npm `latest`). v2 is a new shared-background-service architecture, so it needs its own adapter audit. v2 only auto-resizes oversized images (`media.image`); it does not cap image count, so Penkra's image-transform plugin is still required on v2.
  V2 drops experimental.chat.messages.transform; port the image budget to the V2 session context hook.
- **App tab presentation (2026-10-14, queued after the image-budget build):** (1) `tabs.list` (`apps/desktop/src/appCommandPipeServer.ts:472`) returns `visible: state==="active"`; replace it with `presentation: { state: "active" | "background" }` (agents never see windows, rule 2.11; a tab whose folder has no open window answers commands with `FOLDER_NOT_OPEN`; update SERVER.md), and update the pipe-server tests plus the `penkra tabs list` help. (2) **Superseded by P3 (2026-10-17):** a minimized or app-hidden window is not a candidate, so the agent receives `FOLDER_NOT_OPEN`, whose text never mentions windows. Evidence: the prod desktop.log shows window 2 hidden 05:58:21–06:01:04Z, and App thread's failures at 06:00:10Z and 06:00:27Z.
  (3) `tabs activate` can hang to the 30 s command limit. `AppTabActivation.request` has no end condition except `presented()`, and `presented()` fires only on a present IPC while the tab is visible. QA repro is pending in `docs/qa/tab-activation-hang.md`. Design the fix after the repro.
  Operator rules (2026-10-14):
  - (a) If the thread's folder is selected in any Penkra window, its tabs are usable, even when that window is in another full-screen Space, minimized or covered. Only "folder not selected in any window" blocks.
  - (b) No agent tab command may wait for a later presentation or queue input to fire later. Each command either runs now or returns an immediate, specific error the agent can act on. That covers the activate 30 s hang and the ~12 s hidden-window typing delay.

## Migration lineage: tracker table absent (low priority, not scheduled)
- Found 2026-10-14 on Dev slot 1: schema at >=172 (projection_folders present, projection_threads.project_id renamed to folder_id) but no effect_sql_migrations table. reconcileMigrationLineage (persistence/Migrations.ts ~547-552) returns early when the tracker is absent, before the projection_folders guard (~559-569), so the Migrator replays from 1 and fails at 005_Projections (no such column: project_id).
- Fix when scheduled: if the tracker is absent but projection_folders exists, create the tracker and seed canonical 1..151 via the existing guard; keep MigrationBackup's untracked classification consistent. Origin of the missing tracker is unknown.
- Dev slot 1 was reset to a fresh DB by operator decision instead (whole old dev dir preserved as ~/Penkra_Dev/.penkra/dev.set-aside-20261014; fresh dev dir created 2026-10-14).

## Local SeaweedFS: empty volumes multiply and burn CPU (not scheduled; reported by WorkApp Strategy, 2026-10-31)
- Found 2026-10-31 on this Mac: `penkra-local-seaweedfs` (chrislusf/seaweedfs:3.96, penkra-backend/docker-compose.local.yml) ran at 200-295% CPU while holding 154 MB in 380 volumes, 359 of them empty (360 in the default collection, 11 penkra-local-private, 9 penkra-local-releases). The log shows hundreds of "master see new volume" lines and repeated "volume grow request failed: only 1 volumes left, not enough for 2". Running as `weed server` with the default `-volume.max=0` (auto, from free disk) and `-master.volumeSizeLimitMB=1024`, the master keeps growing volumes; every volume adds heartbeat and maintenance work, so CPU scales with volume count, not data.
- Done on the operator's approval (2026-10-31): empty volumes deleted with `weed shell` `volume.deleteEmpty -quietFor=1h -force`. No data volume was touched.
- Fix when scheduled: cap volume growth in the local compose (for example a small `-volume.max` and a smaller `-master.volumeSizeLimitMB` suited to local data) so volumes do not multiply again; check after a week of normal use that the count stays small and CPU stays near idle.
- Follow-up 2026-10-31 17:40Z: after the deletion (380 -> 21 volumes, 0 empty, 154 MB unchanged) CPU stayed at ~210%. Logs are quiet (0 lines/min), no outside connections, no disk IO; several weed threads at 4-6% each of the VM's 8 cores. So volume count was not the main cause: something inside the single `weed server` process (master + volume + filer + s3 in one) spins at idle. Running since 2026-10-30 17:20Z, 0 restarts. pprof is not exposed (404), so the hot loop is not identified. Next: run with `-debug -debug.port` (or `-cpuprofile`) to find it, and check SeaweedFS releases after 3.96 for an idle-CPU fix.
- Resolved 2026-10-31 17:41Z: after a restart (operator approved) CPU fell from ~210% to 0.01% with the same 21 volumes and 154 MB. The idle spin builds up over uptime. Their fix should cover this: profile a long-running instance, or check a newer SeaweedFS release.

## Desktop renderer at ~100% CPU for over a day (not scheduled; reported by WorkApp Strategy, 2026-10-31)
- Found 2026-10-31 17:50Z on this Mac: one `Penkra Helper (Renderer)` (pid 48566, up 33 h) holds ~100% CPU, and the GPU process (pid 15686) holds 45-60%, while the windows are only showing threads. A second renderer is at ~14%. Not profiled. Next: open DevTools Performance on that renderer to find the hot loop (a long thread such as WorkApp's Strategy thread, with thousands of items, is the likely suspect), and check whether it falls after a reload.
