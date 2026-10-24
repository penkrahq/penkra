# Voice recording send — 2026-10-23

The recording arrow and stop control both called `submitComposerVoiceRecording`,
which only stopped capture and delivered a transcription to the draft. There was
no message-send operation on the arrow path.

A full-app browser reproduction held transcription pending, clicked the arrow,
then delivered text. Before the change it observed zero `cleanCore.sendMessage`
requests instead of one. The first stop-control test used a nonexistent accessible
label (`Stop recording`); it was corrected to the existing `Cancel voice note`
label before verification. No production copy or microphone was used.

The arrow now records a thread-scoped send intent. Successful transcript delivery
updates the existing draft, and after transcription ends and the editor commits,
the composer uses its normal send/queue path. Stop does not set this intent.
Empty transcription cannot set it. Thread navigation clears the intent; a
transcript delivered elsewhere remains a draft rather than sending into another
thread. Existing transcription failure handling remains unchanged.

Verification:

- Four full-app browser cases pass: idle arrow send, arrow during an active turn,
  stop-to-edit, and empty transcription. The delayed arrow checks no send happens
  before transcription finishes and exactly one happens afterwards.
- Existing controller tests: 10 pass.
- Existing coordinator browser tests: 5 pass, including delivery ownership and
  transcription failure behavior.
- Workspace `bun run fmt`, `bun run lint` (0 errors; 869 existing warnings), and
  `bun run typecheck` pass.

This is a source change after published 0.14.6. No version was changed, public
release replaced, or running Production app restarted. Real microphone/device
testing has not been performed for this change.
