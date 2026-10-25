# Sent mixed-media grouping — 2026-10-25

The reported screenshot showed a video gallery followed by a separate photo
thumbnail. The gallery itself already accepts mixed media, but its sent-message
caller passed only `type=file` attachments; `type=image` rendered separately.
This is an incomplete integration, not evidence of a decoder or upload failure.

The actual `MessagesTimeline` reproduction (photo, MP4, PDF) failed before the
change: no shared gallery existed and the photo retained its separate thumbnail.
The caller now passes its image/file attachments in original order when a video
is present, using the existing media classifier and gallery. Photo-only messages
retain their existing thumbnails. Non-video files retain their Open action.
There is no new viewer, styling, classification heuristic, or persisted shape.

Verification:

- Timeline and media SSR files: 61 passed; the added regression failed first.
- Media browser file: six passed, including actual MP4/WebM playback and seeking,
  mixed gallery navigation, old-player pause, file Open routing, and the actual
  sent-message timeline with photo/video thumbnails in one gallery and a PDF
  outside it. The timeline's video reached decoded ready state after selection.
- The [captured timeline](sent-media-group-20261025/timeline.png) was inspected
  visually. This is a browser fixture, not the installed Production app.
- `bun fmt`, `bun lint` (870 warnings, zero errors), and `bun typecheck`
  (11 successful tasks) passed. No unrelated planner documents were staged.

Production was not restarted for this source verification. Its existing runtime
is healthy; its logs show Strategy accepted a fresh turn at 15:18:25 MDT and a
native steer at 15:24:32 MDT. The unlocked app rendered live Working/Thinking
output in another chat. Navigation to Strategy was refused during concurrent
user interaction; no repeated click or folder change was forced over that work.
These observations do not prove a new failed-stop race occurred in Production.

## Local package

The local arm64 0.14.6 package built successfully from `92e8ce1e8` without a
version bump, push or publication. It includes the locked required Apps 0.2.10
digest `a541ff967066e9e57b7b829093f4b8798342fe9a34476ac8e750199838931c16`.
The mounted candidate passed `codesign --verify --deep --strict`, with Developer
ID team `Q3DX82J2GK` and Production bundle identifier `com.penkra.app`.

- app.asar SHA-256: `c67fd5e47613215cf2e01b2f9ca14b0944145930954f0fd235ddcdc2124e050b`
- DMG SHA-256: `6ba710b44cafb186d78cd3b6bc2f5d6276e8a8ee9a5a82486d3e9203972fddad`
- Build start 15:29:55 MDT; artifact completion 15:38:57 MDT.

The operator was asked whether to restart active chats or install later. No
answer had arrived at package verification, so the running app was left alone.
Only the signed DMG is retained in `.penkra/scratch/p31-local-production/`, with
its required retention README; disposable browser captures were removed after
preserving the inspected timeline image above. Installation remains separate
from this source/package verification.

A single health request timed out during packaging; a subsequent request returned
healthy 0.14.6 status on the same runtime. Fresh logs also showed normal message
admission. This does not establish the cause of the transient timeout.
