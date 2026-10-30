# P41 implementation review, 2026-10-29

While a separate process was editing and building the shared phone checkout, a read-only review identified an acceptance case for its in-progress `frozenLastID` approach. `Store.renderItems` gives an in-progress final answer `live-<turnID>` and the settled answer `final-<turnID>`. The current uncommitted view computes the visible prefix by looking up the frozen last ID and falls back to all rows when that ID is absent. If the frozen boundary is a live final that changes identity while the reader is away from newest, the fallback can reveal buffered rows instead of retaining the boundary. This is a code-derived risk, not a reproduced UI failure; the source was still being edited, and no change to the other process's files was made. Exercise this transition alongside the P41 pill and pagination checks before accepting the implementation.

A small independent evaluation of the current prefix calculation used a frozen `live-turn` boundary and current IDs `older`, `final-turn`, `new-message`. The missing boundary selected the fallback full count of three and reported zero pending. This demonstrates that the calculation cannot retain that buffer for those inputs; it is not a live Store/SwiftUI reproduction and does not establish that the precise event ordering occurred in use. The other process's working files were not edited.

## Identity correction and checks

`penkra-app` commit `c0cbf82` assigns the same `final-<turnID>` identity to a turn's answer both while running and after it settles. This removes the specific identity transition identified above. The iOS simulator Debug build and build-for-testing succeeded, and the retained Xcode test plan passed 37 tests with no failures or skips. On a separate iOS 26.3.1 simulator, the 30-row design preview opened once with Row 30 fully visible above the composer; its accessibility tree listed available rows 10–30 chronologically. The preview's model name is static fixture text; no provider call was made.

This does not reproduce or prove the live pending-pill behavior, the paired 100-line cold launches, or VoiceOver spoken order. The iOS simulator Accessibility screen inspected for this run did not offer a visible VoiceOver control. The paired simulator's launch request is still pending in CoreSimulator.

The same isolated iOS 26.3.1 simulator subsequently cold-launched the 30-row design preview twice more. On each opening of the fixture, Row 30 was fully visible above the composer, for three observed cold launches total. This covers the preview fixture's opening position, not the separate paired 100-line thread or pending-message checks.

## Paired 100-line cold launches

The paired simulator had been launched with an unsigned diagnostic bundle and design preview enabled. After disabling preview for the launch, the phone reported it could not read the saved account session. A normal Xcode Debug build produced simulated application and Keychain access-group entitlements, unlike the diagnostic executable. Installing that build over the existing app restored the saved local account and paired Dev thread list without deleting credentials. The launch used the scheme's local account and relay URLs.

On the iOS 26.3.1 paired simulator, the existing “Write a numbered list of 100” thread was opened after each of three separate app process launches. Device Hub showed the latest `QUEUED` response fully above the composer on all three; the last portion of the 100-line answer and subsequent messages were visible. No provider was invoked during these openings. This checks opening position on that live paired thread; the pending-message pill and VoiceOver spoken order remain unverified.

## Live pending messages

With the paired phone scrolled into the 100-line Dev thread, the Mac sent one test prompt using GPT-6 Luna Low and received `TIMELINE-OK`. Device Hub showed the earlier animal list and a `2 new` pill for the user prompt and assistant response, with both new rows held out of the rendered accessibility tree. Tapping the pill removed it and revealed the prompt and `TIMELINE-OK` fully above the composer. This verifies buffering and the tap-to-newest path for that live exchange; a same-scale before/after measurement of the history viewport was not captured, so exact position preservation remains unproven. VoiceOver spoken order remains unverified.

A second live exchange used the same Device Hub window and scale before and after delivery, with no phone input between captures. The `100. Earthworm` line was at approximately y=1186 before and y=1072 afterward: the viewport moved upward by about 114 screenshot pixels, although a `2 new` pill appeared and the new rows were buffered. This fails P41's no-movement criterion for this run. The Mac sent a short `VIEWPORT-OK` prompt on GPT-6 Luna Low. Source inspection identifies one possible contributor: `timelineEntries` still adds and removes `working` and `thinking` entries based on live thread status even while `frozenLastID` holds message rows; the screenshots do not isolate that as the cause. The viewport failure needs a fix and repeat verification.

## Live viewport correction

`penkra-app` commit `283fa47` freezes the message boundary and running-indicator state when leaving newest, before an arriving row is laid out. The Debug simulator build and the retained Xcode plan passed (37 tests, zero failures). In the same paired 100-line thread, a GPT-6 Luna Low exchange arrived while scrolled into history. Device Hub screenshots at the same scale showed `100. Earthworm` at approximately y=1186 both before and after; the `2 new` pill appeared, and tapping it revealed `STABLE-OK` above the composer. This is one live position-preservation check, not proof for every event ordering or VoiceOver spoken order. A separate notification displayed `Swift.CancellationError` during this run; its source was not established.

The cancellation notification cannot be assigned to a particular operation from the visible message alone. `Store.report` displays any reported error, and RPC cancellation, intentional scope changes, and transfer cancellation can all produce `CancellationError`. The current code has several reporting paths, so suppressing every cancellation would risk hiding a real failed operation. The trigger needs a correlated reproduction before changing that handling.

## Follow-up: cancellation and simulator accessibility

After a normal cold launch of the paired simulator and reopening the same 100-line thread through Device Hub, the earlier `Swift.CancellationError` notification was absent. This does not identify the operation that produced it or establish that the error is fixed. On the separate iOS 26.3.1 verification simulator, opening Settings > Accessibility showed Vision options including Hover Text, Display & Text Size, Motion, and Spoken Content, but no VoiceOver control. Consequently this inspection does not verify spoken navigation order.
