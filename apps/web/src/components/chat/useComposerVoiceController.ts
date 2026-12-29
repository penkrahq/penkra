// FILE: useComposerVoiceController.ts
// Purpose: Connects the active composer to the app-wide voice session and reports its outcomes.
// Layer: Chat composer hook

import type { ThreadId } from "@penkra/contracts";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import {
  finishVoiceNote,
  resumeLeftoverVoiceNotes,
  startVoiceNote,
  useVoiceSessionStore,
  type VoiceNoteOutcome,
} from "../../voiceSessionCoordinator";
import { toastManager } from "../ui/toast";
import { describeVoiceRecordingStartError, sanitizeVoiceErrorMessage } from "../ChatView.logic";

let leftoversResumed = false;
/** The composers on screen now, which may not be the ones a note was started from. */
const composers = new Set<(threadId: ThreadId, prompt: string) => void>();

export function useComposerVoiceController(options: {
  threadId: ThreadId;
  /** The spoken text is in the thread's draft; `send` is true when send ended the recording. */
  onTextAdded: (threadId: ThreadId, prompt: string, send: boolean) => void;
}) {
  const { threadId, onTextAdded } = options;
  const sendWhenReadyRef = useRef(false);
  useLayoutEffect(() => {
    const show = (noteThreadId: ThreadId, prompt: string) => {
      const send = noteThreadId === threadId && sendWhenReadyRef.current;
      if (send) sendWhenReadyRef.current = false;
      onTextAdded(noteThreadId, prompt, send);
    };
    composers.add(show);
    return () => {
      composers.delete(show);
    };
  }, [onTextAdded, threadId]);
  // Leaving the thread keeps the note's text but no longer sends it unseen.
  useLayoutEffect(
    () => () => {
      sendWhenReadyRef.current = false;
    },
    [threadId],
  );

  const isVoiceRecording = useVoiceSessionStore(
    (state) => state.capture?.threadId === threadId && state.capture.phase === "recording",
  );
  const isVoiceTranscribing = useVoiceSessionStore(
    (state) =>
      (state.capture?.threadId === threadId && state.capture.phase === "stopping") ||
      state.transcriptions.some((note) => note.threadId === threadId),
  );
  const report = useCallback((noteThreadId: ThreadId, note: Promise<VoiceNoteOutcome>): void => {
    note.then(
      (outcome) => {
        if (outcome.status === "added") {
          for (const show of composers) show(noteThreadId, outcome.prompt);
        } else if (outcome.status === "no-speech") {
          toastManager.add({ type: "warning", title: "No speech was heard." });
        } else if (outcome.status === "model-unavailable") {
          const { retry } = outcome;
          const toastId = toastManager.add({
            type: "error",
            title: "Couldn't download the speech model",
            description: "Your recording is kept. Check your internet connection.",
            timeout: 0,
            actionProps: {
              children: "Try again",
              onClick: () => {
                toastManager.close(toastId);
                report(noteThreadId, retry());
              },
            },
          });
        }
      },
      (error: unknown) => {
        toastManager.add({
          type: "error",
          title: "Couldn't transcribe voice note",
          description: sanitizeVoiceErrorMessage(error instanceof Error ? error.message : ""),
        });
      },
    );
  }, []);

  useEffect(() => {
    if (leftoversResumed) return;
    leftoversResumed = true;
    resumeLeftoverVoiceNotes(report).catch((error: unknown) =>
      console.error("[voice] Could not resume saved recordings.", error),
    );
  }, [report]);

  const startRecording = () => {
    const active = useVoiceSessionStore.getState().capture;
    if (active) {
      if (active.threadId !== threadId) {
        toastManager.add({ type: "info", title: "Voice recording is active in another thread" });
      }
      return;
    }
    startVoiceNote(threadId).catch((error: unknown) => {
      console.error("[voice] Could not start recording.", error);
      toastManager.add({
        type: "error",
        title: "Could not start recording",
        description: describeVoiceRecordingStartError(error),
      });
    });
  };

  return {
    canUseVoice: window.desktopBridge?.voice !== undefined,
    isVoiceRecording,
    isVoiceTranscribing,
    startRecording,
    finishRecording: (send: boolean) => {
      sendWhenReadyRef.current = send;
      report(threadId, finishVoiceNote());
    },
  };
}
