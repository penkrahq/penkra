// FILE: speechEngineRunner.ts
// Purpose: Loads the speech model with transcribe.cpp (Hex's engine) and transcribes recordings.
// Layer: Dedicated Node process, so a native fault or the model's memory never touches Penkra

import { TranscribeModel } from "transcribe-cpp";

import type { SpeechEngineReply, SpeechEngineRequest } from "./speechEngine";

const modelPath = process.argv[2];
if (!modelPath || !process.send) {
  throw new Error("The speech engine needs a model and a Node IPC channel.");
}
const reply = (message: SpeechEngineReply) => process.send!(message);

const model = TranscribeModel.load(modelPath);
// A failed load is reported by each request that needs it.
model.catch(() => undefined);

process.on("message", (request: SpeechEngineRequest) => {
  void model
    .then((loaded) => loaded.transcribe(request.samples))
    .then(
      (result) => reply({ id: request.id, text: result.text.trim() }),
      (error: unknown) =>
        reply({ id: request.id, error: error instanceof Error ? error.message : String(error) }),
    );
});
process.on("disconnect", () => process.exit(0));
