// FILE: ComposerVoiceRecorder.tsx
// Purpose: Shows a thread's running or finishing voice note. It alone follows the live levels,
//          so 30 updates a second redraw the recorder and never the chat around it.
// Layer: Chat composer presentation

import type { ThreadId } from "@penkra/contracts";

import { formatVoiceRecordingDuration } from "../../lib/voiceRecorder";
import { useVoiceSessionStore } from "../../voiceSessionCoordinator";
import { VoiceRecorderShared } from "../middle-panel/voice-recorder-shared/VoiceRecorderShared";

const NO_LEVELS: readonly number[] = [];

export function ComposerVoiceRecorder(props: {
  threadId: ThreadId;
  disabled: boolean;
  isTranscribing: boolean;
  onStop: () => void;
}) {
  const note = useVoiceSessionStore((state) =>
    state.capture?.threadId === props.threadId
      ? state.capture
      : state.transcriptions.find((other) => other.threadId === props.threadId),
  );
  return (
    <VoiceRecorderShared
      disabled={props.disabled}
      isTranscribing={props.isTranscribing}
      durationLabel={formatVoiceRecordingDuration(note?.durationMs ?? 0)}
      waveformLevels={note?.waveformLevels ?? NO_LEVELS}
      onStop={props.onStop}
    />
  );
}
