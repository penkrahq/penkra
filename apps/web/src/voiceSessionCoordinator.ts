// FILE: voiceSessionCoordinator.ts
// Purpose: Owns the one voice recording and the notes being turned into text, across threads.
// Layer: Cross-cutting voice runtime

import type { ThreadId } from "@penkra/contracts";
import { create } from "zustand";

import { useComposerDraftStore } from "./composerDraftStore";
import { startVoiceRecorder, type VoiceRecorder } from "./lib/voiceRecorder";

interface VoiceNote {
  readonly id: string;
  readonly threadId: ThreadId;
  readonly durationMs: number;
  readonly waveformLevels: readonly number[];
}

interface VoiceCapture extends VoiceNote {
  readonly phase: "starting" | "recording" | "stopping";
}

/** A double-click on the mic must not also press the stop or send that replaces it. */
const MIN_RECORDING_MS = 250;

interface VoiceSessionState {
  readonly capture: VoiceCapture | null;
  readonly transcriptions: readonly VoiceNote[];
}

export const useVoiceSessionStore = create<VoiceSessionState>()(() => ({
  capture: null,
  transcriptions: [],
}));

export type VoiceNoteOutcome =
  | { readonly status: "added"; readonly prompt: string }
  | { readonly status: "no-speech" }
  /** There was no recording to finish. */
  | { readonly status: "nothing" }
  /** The recording is kept; `retry` runs it again. */
  | { readonly status: "model-unavailable"; readonly retry: () => Promise<VoiceNoteOutcome> };

let recorder: VoiceRecorder | null = null;
let recordingSince = 0;

function updateCapture(id: string, change: Partial<VoiceCapture>): void {
  useVoiceSessionStore.setState((state) =>
    state.capture?.id === id ? { capture: { ...state.capture, ...change } } : state,
  );
}

function deleteRecording(id: string): Promise<void> {
  return (
    window.desktopBridge?.composerDrafts?.deleteVoice(id).catch((error: unknown) => {
      console.warn("[voice] Could not delete a recording.", error);
    }) ?? Promise.resolve()
  );
}

/** Starts recording for a thread. Only one recording runs at a time. */
export async function startVoiceNote(threadId: ThreadId): Promise<void> {
  const voice = window.desktopBridge?.voice;
  if (!voice) throw new Error("Voice input is unavailable here.");
  const id = crypto.randomUUID();
  useVoiceSessionStore.setState({
    capture: { id, threadId, phase: "starting", durationMs: 0, waveformLevels: [] },
  });
  try {
    recorder = await startVoiceRecorder({
      id,
      threadId,
      // Frozen from the moment the user stops, though the last samples are still being saved.
      onLevels: (waveformLevels, durationMs) => {
        if (useVoiceSessionStore.getState().capture?.phase !== "stopping") {
          updateCapture(id, { waveformLevels, durationMs });
        }
      },
      // Keep what was said: the note waits for stop, with nothing more coming in.
      onEnded: () => console.warn("[voice] The microphone went away while recording."),
    });
  } catch (error) {
    useVoiceSessionStore.setState({ capture: null });
    throw error;
  }
  recordingSince = performance.now();
  updateCapture(id, { phase: "recording" });
  await voice.prepare();
}

/** Stops the recording and puts its text in the thread's composer. */
export async function finishVoiceNote(): Promise<VoiceNoteOutcome> {
  const capture = useVoiceSessionStore.getState().capture;
  const active = recorder;
  if (capture?.phase !== "recording" || !active) return { status: "nothing" };
  if (performance.now() - recordingSince < MIN_RECORDING_MS) return { status: "nothing" };
  recorder = null;
  updateCapture(capture.id, { phase: "stopping" });
  try {
    await active.stop();
  } catch (error) {
    useVoiceSessionStore.setState({ capture: null });
    await deleteRecording(capture.id);
    throw error;
  }
  const outcome = transcribe({
    id: capture.id,
    threadId: capture.threadId,
    durationMs: capture.durationMs,
    waveformLevels: capture.waveformLevels,
  });
  useVoiceSessionStore.setState({ capture: null });
  return outcome;
}

async function transcribe(note: VoiceNote): Promise<VoiceNoteOutcome> {
  useVoiceSessionStore.setState((state) => ({ transcriptions: [...state.transcriptions, note] }));
  const settle = () =>
    useVoiceSessionStore.setState((state) => ({
      transcriptions: state.transcriptions.filter((other) => other.id !== note.id),
    }));
  try {
    const result = await window.desktopBridge!.voice!.transcribe(note.id);
    if (result.status === "model-unavailable") {
      settle();
      return { status: "model-unavailable", retry: () => transcribe(note) };
    }
    const outcome: VoiceNoteOutcome = result.text
      ? {
          status: "added",
          prompt: useComposerDraftStore
            .getState()
            .appendVoiceTranscript(note.threadId, result.text),
        }
      : { status: "no-speech" };
    settle();
    await deleteRecording(note.id);
    return outcome;
  } catch (error) {
    settle();
    await deleteRecording(note.id);
    throw error;
  }
}

/** Finishes notes that a quit or crash interrupted. */
export async function resumeLeftoverVoiceNotes(
  onOutcome: (threadId: ThreadId, outcome: Promise<VoiceNoteOutcome>) => void,
): Promise<void> {
  const bridge = window.desktopBridge;
  if (!bridge?.voice || !bridge.composerDrafts) return;
  for (const note of await bridge.composerDrafts.claimLeftoverVoices()) {
    const threadId = note.threadId as ThreadId;
    onOutcome(threadId, transcribe({ id: note.id, threadId, durationMs: 0, waveformLevels: [] }));
  }
}
