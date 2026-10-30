# Mobile pairing environment check (2026-10-28)

The existing numbered Penkra Dev 2 launcher was started and its local services reported ready. Its external browser sign-in completed with the seeded Local Developer account; Dev 2 displayed that account. This proves desktop local sign-in only, not device pairing.

The `Penkra Mobile Auth` simulator's existing `com.penkra.mobile` app presented an authorization prompt for `penkra.com` when launched normally. The prompt was cancelled before sign-in. The app's source defaults to Production account endpoints unless both debug-only loopback overrides are supplied. The separately installed `Penkra Dev` app on the `Penkra iPhone` simulator displayed a different older onboarding flow and is not evidence of the current mobile build.

At this observation, the numbered Dev launcher used the standard backend checkout on local port 3012 and local website port 3000. That backend checkout does not contain the mobile remote-device routes or relay package present in `penkra-backend-mobile-client-auth`; the isolated mobile E2E PostgreSQL container remained running on loopback port 5547, but the account-auth fixture on 3402, website on 3400, and relay on 3013 were not listening. The UI test fixture in `penkra-app/QA/account-auth-fixture.mts` is wired to those isolated endpoints and a disposable database, but its `prepare-sign-in` route expires fixture sessions and creates a new account. Do not invoke it or substitute the standard backend without understanding how the Mac and phone will share the same test account and relay.

Consequently this launch does not re-establish the original end-to-end pairing environment. Next, reconstruct and verify a single local account/relay topology and configure the debug phone and Dev Mac to target it before attempting consent or pairing. No phone access switch was enabled and no production sign-in or pairing was attempted.

The canonical numbered launcher currently overwrites `PENKRA_API_URL` with `http://localhost:3012` and `PENKRA_WEBSITE_ORIGIN` with `http://localhost:3000` (`scripts/penkra-dev-launcher.ts`). The desktop RemoteLink backend defaults to `wss://relay.penkra.com/v1` if `PENKRA_REMOTE_RELAY_URL` is absent (`apps/server/src/main.ts`). `AGENTS.md` forbids recreating numbered Apps with manually set environment variables or ad hoc ports. Thus starting the loopback 3402/3400/3013 fixture alone cannot make the existing canonical Dev 2 instance use it, and enabling phone access on the current configuration would not establish an isolated pairing test. A supported local-fixture routing mechanism and its isolation checks need to be specified and implemented before this topology can be exercised safely.

## Q51 local topology, 2026-10-29

The numbered Dev launcher has been reinstalled and instance 1 restarted. The supervised local relay listens only on `127.0.0.1:3013`, its `/v1` WebSocket upgrade probe returns 426 for an intentionally unsupported protocol version, and the workspace health log reports relay available. The relay process uses the same local Postgres URL as the account API; both the Dev Electron process and its server child have the local relay URL. The shared iOS Debug Run scheme contains the specified local account, website, and relay URLs, and its generic Simulator build succeeded. The native macOS path monitor is running as a child of the Dev instance.

This is topology evidence only. The Mac and Simulator have not yet been verified as two authenticated relay connections with matching `user_id`, and the Simulator Mac list has not been checked. The Mac was locked during this attempt, so no sign-in or pairing was performed.

## Local sign-in attempt, 2026-10-29

Dev instance 1 displayed the seeded Local Developer account (`developer@penkra.local`). Xcode built and ran the shared Debug scheme on the dedicated Penkra iPhone simulator, but that simulator retained design-preview mode and displayed sample data; its apparent online Mac is not pairing evidence. The scheme was then run on the existing Penkra Mobile Auth simulator, which displayed the real signed-out screen. Its authentication prompt named `localhost`, and continuing opened the local website sign-in form.

The simulator's embedded sign-in page did not expose its fields in the computer-use accessibility tree, and coordinate clicks returned `noWindowsAvailable` even after moving the window to a display. No phone credentials were entered, no pairing was attempted, and the two relay connections, matching user IDs, and online Mac list remain unverified. The Xcode run and local sign-in page were left open for continuation.

## Device Hub retry, 2026-10-29

Device Hub provided usable touch input after its window was raised. The local developer email and seeded test password were entered, but submission caused WebKit to report that the page had reloaded after a problem. The local website's launcher log shows a GET submission containing the seeded email and password in its query string, and the local Postgres session table shows no new session from this attempt. The password was the repository's disposable local seed, not a personal credential; it remains in the local launcher log. The embedded sign-in page remained blank on reload and on opening a new authentication session, while the website returned HTTP 200 from the host. No phone sign-in or pairing is established.

Website commit `93318ee` sets the auth form's fallback method to POST, preventing a pre-hydration browser submission from placing credentials in the URL. The live HTML contains `method="post"`; website typecheck, lint (zero errors), and all four retained tests pass. This limits the observed URL exposure but does not establish why the mobile page failed to hydrate or prove successful sign-in.

## Device Hub pairing, 2026-10-29

On the dedicated Penkra iPhone simulator, design preview was turned off and the shared Debug scheme was relaunched. The local sign-in page eventually loaded and the seeded Local Developer signed in successfully. Dev instance 1's Phone access was enabled. The local relay logged authenticated phone and Mac connections, and the local device records had the same account ID. After a phone restart, the Mac appeared online. A pairing request showed the same six-digit code on both devices and was allowed in Dev; the local pairing record was created. The phone then reported a decoding error: the Mac sends a length-prefixed JSON reply, while the phone expected raw JSON. A phone fix uses the shared tunnel codec; the four existing pairing tests pass with framed replies. On reopening the Mac, the encrypted connection reached RPC, exposing a separate obsolete `provider.listModels` request. The phone has been updated to use `provider.getCatalog`; a generic simulator build passes. Fresh approval and the corrected catalog still need live verification.

When the Mac came online after the phone's initial empty directory fetch, the phone did not add it until restart. The phone now refreshes the device directory on an unknown online presence event, with account, relay and presence-revision checks to discard stale responses. That discovery fix also needs live verification.

With the catalog correction, a subsequent live connection exposed another obsolete request, `orchestration.subscribeShell`. The phone now subscribes to `cleanCore.subscribeSidebar` and reads `cleanCore.getNavigation`, refreshing on navigation events. In Device Hub the simulator then displayed the Dev Mac's two spaces and seven threads; opening a thread showed its existing prompt, response, model and connection. The full mobile unit target passed 37 tests before and after the navigation change. Phone commits `df054a0` and `006ff64` contain these fixes.

The simulator pairing was removed from Dev and made again. One retry was interrupted when the Dev Mac relay disconnected; a subsequent attempt displayed matching codes, was allowed in Dev, advanced the phone to the notification choice, and loaded the Mac's threads. A short message sent from the simulator appeared in the Dev thread with the provider's response. The phone displayed a connection-closed notice during subsequent Dev Mac disconnects; relay logs show it opened a new authenticated session after the Mac returned. This verifies fresh approval with the framed result, existing-pair reconnect, navigation, thread read, catalog display and a send/reply. Unknown-Mac discovery and further planned interactions remain to be verified.

The retained desktop tunnel-path and pairing-protocol suites passed 17 cases, including forbidden paths and malformed pairing results.

On a subsequent Simulator run, the Dev thread `Image icon.png` displayed both existing image attachments as their actual logo thumbnails; opening a thumbnail displayed the image viewer. This verifies image download and display through the paired Mac tunnel on the Simulator.

## P38 live checks, 2026-10-29

In Dev General, both conversation switches initially displayed off. Enabling “Steer my messages” persisted in Dev settings and changed its shortcut description to queue instead. A GPT-6 Luna Low desktop turn accepted a plain follow-up as “Steering conversation”; the server recorded `nativeSteer: true` and `turn/steer`. During a separate 15-second shell turn, Command-Return sent a follow-up that began only after the first turn finished; the server recorded a new `turn/start`, not a steer.

On the paired simulator, a new GPT-6 Luna Low thread ran a 20-second shell command. A phone follow-up sent while it was running appeared as “Steered”; the server recorded `nativeSteer: true` and `turn/steer`. The phone’s action was labelled “Queue message” even though it could steer; phone commit `c9aa31c` changes that accessibility label to “Send”. Its build-for-testing succeeded and the kept 37 tests passed in 7.5 seconds wall time (0.441 seconds test duration).

Opening a different test thread containing a 100-item response left the simulator app unresponsive at roughly one CPU core; a debugger pause showed its main thread in SwiftUI layout. A restart and a shorter thread remained responsive. This is an observation, not a diagnosis of the layout cause.

The hang reproduced after a fresh launch. A two-second process sample showed the main thread spending most of its time in SwiftUI `LazySubviewPlacements` and `ForEachList` layout. An experimental single-view wrapper per item reduced CPU, but the long timeline was blank, so it was reverted; it is not a verified fix. The shorter conversation continued to render. Further work must preserve both visibility and scrolling of the long transcript.

With composer steering on and thread steering off, a Luna Low agent used `penkra threads send` without `--now` against a running Luna target and received queue position 1; the target delivered it after the active turn. With the thread switch on, the same agent-origin path returned plan `steer` and the server issued `turn/steer` against the running target. Both Dev switches were restored to off afterward.

With both switches off, plain desktop follow-ups submitted while a Luna Low shell turn was active were delivered as separate `turn/start` calls after the running turn ended, with `nativeSteer: false`. This confirms the default queue behavior in Dev.

The OpenCode picker currently says “Models unavailable”. Its local provider log explains the catalog failure: `EBADARCH` spawning `/usr/local/bin/git`, which is an Intel-only Git 2.46.1 on this ARM Mac; `/usr/bin/git` is universal. Thus no OpenCode live-send result is claimed. The server-side P38 admission check previously covered the unsupported-provider queue case with the actual send function, but that is not a replacement for the planned live OpenCode check.

A temporary `/opt/homebrew/bin/git` link to the working system Git was verified and then removed. Refreshing the Dev window still showed the cached “Models unavailable”; no new OpenCode catalog request appeared in the server log. The link alone therefore did not verify provider recovery.

On a subsequent standard Dev restart with that temporary link in place, the OpenCode catalog loaded eight free models. With composer auto-steer enabled, a Beam Free turn ran `sleep 30`; a plain follow-up entered while it was running was delivered only after the turn ended. The server recorded a separate OpenCode delivery with `nativeSteer: false`, and the UI showed its `QUEUED` reply. The link was removed and the Dev switch restored to off. This verifies P38's live OpenCode fallback, but the underlying incompatible Git installation remains unchanged.

The phone now requests a scroll to the newest row when the last item changes rather than whenever the item count changes, so an older-page prepend does not itself request a jump to the bottom (`penkra-app` commit `a8abf28`). An iPhone 17 design-preview conversation loaded its sample older rows, and they were reachable by scrolling. Its displayed Claude model is static preview data; no provider request was made. The simulator build passed and all 37 kept tests passed on a warm rerun in 9.7 seconds wall time (0.496 seconds test duration). A live multi-page thread check is still needed to verify the complete scrolling behavior.

On iPhone 17 with iOS 27, a temporary design-preview build replaced one assistant message with 100 plain numbered lines. The thread rendered the long message, and the Saved prompts sheet opened and dismissed while it was visible. This controlled fixture did not reproduce the hang observed on the paired iOS 26.3 simulator; it differs in OS version and message content, and does not establish the cause of that hang or prove live pagination. The source fixture was restored after the build. The Claude label remained static preview data; no provider request was sent.

On 2026-10-29 the paired iOS 26.3.1 simulator was used for additional read-only interaction checks. In the existing Dev test conversation, long-pressing the assistant text `QUEUED` exposed Copy; after selecting it, the simulator pasteboard contained `QUEUED`. In the existing `Image icon.png` Dev thread, opening an actual attachment displayed its image, double-tapping zoomed it, a second double-tap restored the fit, and Share presented the iOS share sheet with a photo preview. Dismissing that sheet and dragging down closed the viewer. No share destination was selected and no provider request was sent. This checks these interactions on the simulator, not pinch zoom or the physical iPhone 13.

On 2026-10-29, `devicectl` identified the physical iPhone 13 as paired, booted, running iOS 27.0.1, and in Developer Mode. After an initial app-list timeout and a disconnect error, Device Hub connected to its screen and a subsequent app inventory listed `com.penkra.mobile` and `com.penkra.app.dev`. The physical screen was locked, so no app launch, sign-in, pairing, or physical-device interaction was performed. Presence of an installed app does not establish its build, environment, pairing, or correctness. Physical validation remains open pending an unlocked device.

A paired-simulator photo-upload check was prepared with a copy of the repository's app icon added to the simulator photo library. A new Dev draft was explicitly set to GPT-6 Luna Low, and the iOS photo picker showed the fixture. The picker did not expose individual photos in the Device Hub accessibility tree, and coordinate clicks returned `noWindowsAvailable` in both compact and expanded Device Hub windows. No photo was selected, no upload was started, and no model request was sent; this is preparation, not upload evidence. The simulator photo picker remains open for continuation.

On 2026-10-30 the standard Dev launcher initially failed because the local
PostgreSQL container had stopped after a disk-full error. The host had space
again; starting the existing container completed PostgreSQL crash recovery,
and the canonical Dev launcher then reported running. The local backend and
website returned HTTP 200, and the relay listened on 3013. Device Hub opened
the paired simulator's existing image-test conversation and showed the fixture
in the photo picker. The picker again had no accessible photo controls and a
coordinate selection returned `noWindowsAvailable`; selecting the separate
Simulator app timed out. No upload or provider request occurred, so photo
upload remains unverified.
