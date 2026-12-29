// FILE: voiceCaptureWorklet.js
// Purpose: Collects microphone samples on the audio thread, so a busy window loses none.
// Layer: Client voice utility (AudioWorklet module, loaded by voiceRecorder.ts)

/** 32 ms at 16 kHz, which is also how often the waveform moves. */
const BLOCK_SAMPLES = 512;

class VoiceCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(BLOCK_SAMPLES);
    this.length = 0;
    this.stopped = false;
    this.port.onmessage = () => {
      this.stopped = true;
      this.port.postMessage(this.block.slice(0, this.length));
      this.port.postMessage(null);
    };
  }

  process([input]) {
    if (this.stopped) return false;
    for (const sample of input?.[0] ?? []) {
      this.block[this.length++] = sample;
      if (this.length === BLOCK_SAMPLES) {
        this.port.postMessage(this.block.slice());
        this.length = 0;
      }
    }
    return true;
  }
}

registerProcessor("voice-capture", VoiceCaptureProcessor);
