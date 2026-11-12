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

### Closed and pruned (planner, 2026-11-11; grounded against the installed 0.14.11 source `c559e7531`, its logs and `docs/qa/`)
Removed after checking. Full text is in git history before `6e56ee2c1`.
- **P11:** the live header counts up ("Working for"), and the working header has no bar (`MessagesTimeline.tsx:1246-1258`).
- **P12:** `provider-stopped` separator, written by `providerStreamConsumer.ts:221-227`, migration `211_ProviderStoppedSeparators`, rendered in `TimelineWorkEntryRow.tsx:496`.
- **P13:** `connection-changed` and `model-changed` lines are written by `threadTurnSelection.ts:48-56` with the specified summaries, going forward only, as decided.
- **P16:** the `git grep` check is empty, and `desktop.log` has no "request capacity exceeded".
- **P23:** `appTabIdleRetention.ts` is in place, and the hourly `[app-tab-idle-sweep]` runs in Production (2026-11-11/12).
- **P24:** the preview file is gone, `moveIntoDraft` is shared by queue and saved restore, and the only diff from `55019316e` is the later `nativeAppOverlay={false}` fix.
- **P31:** `92e8ce1e8`. **P35:** accepted under Q55. **P42:** `68430fd06`, `docs/qa/find-streaming-20261029.md`, option (a). **P43:** `16e898001`.
- **P54:** `6e123c255`; three-provider evidence `a391ec460`; follow-up `e38684dd3`.
- **P55:** `a3da366d5` with Dev 2 evidence, in 0.14.11.
- **P32:** no Penkra crash reports in `~/Library/Logs/DiagnosticReports` (checked 2026-11-11), and the installed-window check passed (`docs/qa/hosted-popup-crash-20261025.md`).
- **P36:** `git branch` shows only `main`, and the retained suite (`bun run test`) passed 262 tests in 34 + 17 + 1 files, in 9 s, at load average 33 (2026-11-11).
- **P30:** `b04839a` fixes the final-inspection gate. The live Dev stop check passed (`docs/qa/p30-final-exit-proof-20261028.md`, 2026-10-29). The 2026-11-04 `captureComplete=false` variant belongs to P56.
- **P37:** no "No trusted Penkra registry" in the current `server.log` or `desktop.log`; Apps open in the installed 0.14.11.
- **P38:** Dev checks recorded on 2026-10-29 (in the item text), shipped in 0.14.7 and later.
- **P39:** live cancellation check passed (`docs/qa/p39-live-cancellation-20261029.md`), shipped after 2026-10-29.
- **P41:** live on the physical iPhone, opening at newest on three cold launches; boundary fix `283fa47` (`docs/qa/p41-implementation-review-20261029.md`).
- **P44:** the final Q63 fixture rehearsal passed on 2026-10-30 (`docs/qa/production-updater-rehearsal-20261029.md`). Every later local Production update (0.14.7, 0.14.8, 0.14.11) used the lifecycle-locked updater, with migration status `ok`.
- **P48:** Q90 Production check on 2026-11-01 (`docs/qa/message-origin-20261031.md`): 0.14.7 installed, desktop sends logged as `renderer`, agent messages show their sender link.
- **P49:** live check on Dev 2, 2026-10-31: one `tabs act` on a background Apps tab (`docs/qa/app-tabs-auto-activation-20261031.md`), shipped in 0.14.7 and later.
- **P51:** aligned exact rehearsal delivered on the new account, and the limit text was shown on the phone fixture (`docs/qa/p51-provider-switch-20261101.md`). Shipped in 0.14.7.
- **P52:** meter wired, published in public 0.14.7 (run 41354840493) (`docs/qa/p52-context-20261101.md`).
- **P53:** Dev 2 checks plus the API-key check on 0.14.8 (`docs/qa/model-picker-p53-20261102.md`).

Restored after grounding, with notes: P9, P17, P20, P21 and P22 (below). Also checked and kept open: P18, because `desktop.log` has "Running-work stream failed" on 2026-11-11 15:53 with no reopen line; P10, because the `penkra` CLI isn't on the planner's PATH, so `threads list` wasn't run; and P14 and P19, which need live checks.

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

**Grounding (planner, 2026-11-11):** the `git grep` check is empty in the installed 0.14.11 source (`c559e7531`). Still unproven: no `reasoning` rows remain after migration. That needs a database check, and the database isn't opened while an owner may run.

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

**Grounding (planner, 2026-11-11):** "Steered by agent" and "Steered from Terminal" labels are in 0.14.11. A fold-ordering defect was found and fixed (`docs/qa/local-production-20261022.md`). The operator's Strategy-pattern check is not recorded yet.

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

**Grounding (planner, 2026-11-11):** the `git grep` check is empty in 0.14.11. No `command=close panelFocused=true` line appears in the current desktop logs, so the live Cmd+W check is not recorded.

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

**Grounding (planner, 2026-11-11): not done.** `PanelTabShared.tsx` in 0.14.11 still keeps `hovered` state from `onPointerEnter`/`onPointerLeave` (lines 17, 31-32). The CSS `:hover`/`group-hover` fix was never made.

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

**Grounding (planner, 2026-11-11):** `appState` is persisted and read back in 0.14.11 (`main.ts:737`, `appCommandPipeServer.ts:571`). The Dev quit-and-relaunch check and the `penkra tabs list` check are not recorded.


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

**Grounding (planner, 2026-11-11):** not run. The `penkra` CLI isn't on the planner's PATH, and the decode check needs a Production copy.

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

**Grounding (planner, 2026-11-11):** no record of the two-window check. Needs a live check.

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

**Grounding (planner, 2026-11-11):** no record of the Dev 10-thread click-through or the one-day Production join. `docs/qa/provider-runtime-inventory.md` covers inventory only. Re-run the join on current logs.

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

**Grounding (planner, 2026-11-11):** no record of the 20-cold-launch check.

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

**Grounding (planner, 2026-11-11): open.** The `git grep` check isn't empty in 0.14.11: `refetchOnWindowFocus: "always"` remains at `apps/web/src/lib/projectReactQuery.ts:123,154,202,232`. Either remove those or narrow the check to provider queries if they're unrelated, and record which. The 10-thread log check isn't recorded.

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

**Grounding (planner, 2026-11-11):** the `.stopSession(` check passes in 0.14.11: only `ThreadRuntime.ts:350`, `CodexAdapter.ts` and the Codex manager it owns. The Production `server.log` from 2026-11-11 13:29 to 2026-11-12 01:26 has 250 session transitions, and every session end has a reason (5 × `app-quit`). Process exits: Claude 65 × 0, 4 × 143, 1 × 1; OpenCode 36 × null; Codex 6 × 0. `provider.process.lifecycle` exit lines carry no reason field, so "no exit except the listed reasons" can't be checked from logs. Add the reason to the exit line, then re-check.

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

**Grounding (planner, 2026-11-11): open.** `userdata` is 74 GB, down from 122 GB. `provider-runtimes` is still 15 GB, with 27 Claude versions on disk; the target is two per provider.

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

**Grounding (planner, 2026-11-11):** `docs/qa/usage-reconnect-review-20261029.md` explains the old "Reconnect" cause, but the copy and empty-state checks listed here aren't recorded as passing.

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


**Grounding (planner, 2026-11-11):** the Explorer too-large UI is verified in Dev (`docs/qa/p29-explorer-preview-20261029.md`). The blank-chat cause isn't fixed; tracing is in place (`docs/qa/p29-layout-trace-20261029.md`) and waits for a recurrence.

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

**Grounding (planner, 2026-11-11):** Dev and isolated-package checks passed (`docs/qa/browser-download-contract-20261027.md`). The record says that neither a Production package nor a real large download was tested.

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

**Grounding (planner, 2026-11-11):** backend live and the iPhone paired on 2026-10-30 to 11-02 (`docs/qa/physical-iphone-20261030.md`). The final physical acceptance is blocked under Q93: the app is at its sign-in screen on 2026-11-11 and must be signed in and paired again by the operator.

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

**Grounding (planner, 2026-11-11):** the `provider.binding.removed` marker is in the package (`docs/qa/p40-idle-routing-20261029.md`). The live Claude idle-stop and retirement checks are still outstanding.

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

**Grounding (planner, 2026-11-11):** built and checked on the physical iPhone through 2026-11-02 (`docs/qa/physical-iphone-20261030.md`). The locked-phone, sleep/wake and long-thread acceptance is pending under Q93.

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

**Grounding (planner, 2026-11-11):** shipped in Mac candidates from `cc2acb859` (`docs/qa/mac-candidate-20261031.md`). The iPhone screenshot-case acceptance is pending under Q93.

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

**Grounding (planner, 2026-11-11):** the history-reopen driver passed on the iPhone 13, including with the Mac locked, and five threads opened in 1.84–2.18 s (2026-11-02). The "Mac offline within 10 s" check and the rest are pending under Q93.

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

### P59. Phone thread: the jump arrow is wrong, the screen goes blank, and rows jump (operator, 2026-11-11, screen recording; phone, now)

**Seen (`ScreenRecording_11-11-2026 18-20-53_1.MP4`, iPhone, Strategy thread):**
- The ↓ button shows while the view sits at the newest row.
- After Send, the timeline is blank for about 2 s, then the new turn appears.
- Tapping ↓ from far up history leaves the timeline blank for about 9 s, then content appears mid-history and scrolls on.
- Rows sometimes jump.

**Cause (`penkra-app/PenkraMobile/App.swift:595-687`):** the timeline is a `ScrollView` + `LazyVStack`, which estimates the height of rows it hasn't laid out.
1. `.onScrollGeometryChange` on `contentSize.height` (`:631-636`) calls `position.scrollTo(edge: .bottom)` on every height change. Every lazy row that replaces its estimate changes the height, so the view keeps re-scrolling to an estimated bottom that moves: that's the jumps.
2. `jumpToNewest()` (`:684-687`) animates `scrollTo(edge: .bottom)` across thousands of points of unmeasured rows. The target offset comes from estimates, so the view lands where no rows have been built yet, and it stays blank until layout catches up: that's the blank screen after ↓ and after Send.
3. The arrow is driven by `readerAway`, a latch that clears only when the geometry check (`:637-643`) reports exactly at bottom within 1 pt. Estimated content height, the keyboard inset and the bottom padding keep it from reaching that, so the arrow stays at the bottom.

This is non-standard. SwiftUI's own bottom anchoring, or a cell-reusing list, does this without a feedback loop.

**Fix:**
1. **Delete the content-height follower** (`:631-636`). Use `.defaultScrollAnchor(.bottom, for: .sizeChanges)` (iOS 18) next to the existing `.initialOffset` and `.alignment` anchors. SwiftUI then keeps the view pinned to the bottom when content grows while at the bottom, and leaves it alone in history.
2. **Jump by row, not by edge.** `jumpToNewest` scrolls to the last entry's id with anchor `.bottom`, so SwiftUI lays out that row first. No animation when the jump is longer than about two screens. Animate only short jumps.
3. **The arrow comes from geometry only.** Show it when the distance from the bottom is more than 80 pt (`contentSize.height − (offset + container − bottom inset)`), and delete the `readerAway` latch. Keep "reopen where left" from `scrollMemory`.
4. **Stable row heights:** entries keep stable ids (already true), and collapsed or expanded state doesn't change a row's id.
5. **If 1–3 don't remove the blank frames on the 4,000-item Strategy thread,** replace the `ScrollView` with a `UICollectionView`-backed list (`List` or a `UIViewRepresentable` collection view with self-sizing cells). That's what chat apps use, because it reuses cells and measures before scrolling. Report the result in section Q before switching.

**Checks on the physical iPhone (Release), recorded in `docs/qa/`, on the long Strategy thread:**
- at the newest row, no arrow;
- scroll up one screen, then the arrow shows;
- tap ↓ from the top of loaded history: content is visible in every frame, with no blank frame over 100 ms in a screen recording;
- Send: the sent message is visible immediately;
- a running turn streaming for 1 minute while at bottom stays pinned without jumps;
- the same while reading history: the view doesn't move.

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
