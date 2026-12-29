// FILE: voiceRecorder.ts
// Purpose: Records the microphone straight to disk through the desktop, with live levels.
// Layer: Client voice utility

import captureWorkletUrl from "./voiceCaptureWorklet.js?url&no-inline";

/** What the speech model hears; the audio context converts the microphone to it. */
const SAMPLE_RATE_HZ = 16_000;
const MAX_WAVEFORM_SAMPLES = 160;
const WRITE_SAMPLES = SAMPLE_RATE_HZ / 4;

export interface VoiceRecorder {
  /** Stops the microphone and waits until every sample is on disk. */
  stop: () => Promise<void>;
}

export function formatVoiceRecordingDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  return `${minutes}:${(totalSeconds % 60).toString().padStart(2, "0")}`;
}

export async function startVoiceRecorder(options: {
  readonly id: string;
  readonly threadId: string;
  readonly onLevels: (levels: readonly number[], durationMs: number) => void;
  /** The microphone went away (unplugged, or access was withdrawn). */
  readonly onEnded: () => void;
}): Promise<VoiceRecorder> {
  const bridge = window.desktopBridge;
  if (!bridge?.media || !bridge.composerDrafts) {
    throw new Error("Voice input is unavailable here.");
  }
  if (!(await bridge.media.requestMicrophoneAccess())) {
    throw new DOMException("Microphone access was denied.", "NotAllowedError");
  }
  const drafts = bridge.composerDrafts;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });
  const context = new AudioContext({ sampleRate: SAMPLE_RATE_HZ });
  const closeMicrophone = async () => {
    for (const track of stream.getTracks()) track.stop();
    await context.close();
  };

  try {
    await context.audioWorklet.addModule(captureWorkletUrl);
    await context.resume();
    await drafts.createVoice({ id: options.id, threadId: options.threadId });
  } catch (error) {
    await closeMicrophone();
    throw error;
  }

  let unwritten: Float32Array[] = [];
  let unwrittenLength = 0;
  let recordedSamples = 0;
  let levels: number[] = [];
  let writes: Promise<void> = Promise.resolve();
  const write = () => {
    if (unwrittenLength === 0) return;
    const samples = new Float32Array(unwrittenLength);
    let offset = 0;
    for (const part of unwritten) {
      samples.set(part, offset);
      offset += part.length;
    }
    unwritten = [];
    unwrittenLength = 0;
    writes = writes.then(() =>
      drafts.appendVoice({ id: options.id, bytes: new Uint8Array(samples.buffer) }),
    );
    // stop() reports the failure; this only keeps it from being unhandled until then.
    writes.catch(() => undefined);
  };

  const source = context.createMediaStreamSource(stream);
  const capture = new AudioWorkletNode(context, "voice-capture", {
    channelCount: 1,
    channelCountMode: "explicit",
    numberOfOutputs: 0,
  });
  let confirmCaptured = () => {};
  const captured = new Promise<void>((resolve) => {
    confirmCaptured = resolve;
  });
  capture.port.onmessage = ({ data: samples }: MessageEvent<Float32Array | null>) => {
    if (samples === null) return confirmCaptured();
    if (samples.length === 0) return;
    unwritten.push(samples);
    unwrittenLength += samples.length;
    recordedSamples += samples.length;
    if (unwrittenLength >= WRITE_SAMPLES) write();
    const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
    levels = [...levels, Math.min(1, Math.sqrt(power) * 3.2)].slice(-MAX_WAVEFORM_SAMPLES);
    options.onLevels(levels, (recordedSamples / SAMPLE_RATE_HZ) * 1_000);
  };
  source.connect(capture);
  // Fires only when the device ends by itself, never for track.stop().
  for (const track of stream.getTracks()) track.addEventListener("ended", options.onEnded);

  return {
    stop: async () => {
      // The audio thread hands over what it still holds, then confirms with null.
      capture.port.postMessage("stop");
      await captured;
      await closeMicrophone();
      write();
      await writes;
    },
  };
}
