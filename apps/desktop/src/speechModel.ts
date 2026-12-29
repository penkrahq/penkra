// FILE: speechModel.ts
// Purpose: Downloads and verifies the on-device speech model (the one Hex uses), once per computer.
// Layer: Desktop voice input

import { createHash } from "node:crypto";
import * as FS from "node:fs";
import * as Path from "node:path";

const MODEL = {
  fileName: "parakeet-unified-en-0.6b-Q8_0.gguf",
  url: "https://huggingface.co/handy-computer/parakeet-unified-en-0.6b-gguf/resolve/7e948f21b7bdbac698d3318db9d350f1096f3b6c/parakeet-unified-en-0.6b-Q8_0.gguf",
  bytes: 731_357_568,
  sha256: "4b50b6dd862bf6e346929aaf4f5eaacec003bfa3f56462d6c874b41ef2f38795",
} as const;
/** A connection that stops sending without closing must fail, not wait forever. */
const STALL_TIMEOUT_MS = 60_000;

export interface SpeechModelOptions {
  readonly directory: string;
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;
}

export class SpeechModel {
  readonly #options: SpeechModelOptions;
  readonly #path: string;
  #pending: Promise<string> | null = null;

  constructor(options: SpeechModelOptions) {
    this.#options = options;
    this.#path = Path.join(options.directory, MODEL.fileName);
  }

  /** The verified model's path. Concurrent callers share one download. */
  ensure(): Promise<string> {
    this.#pending ??= this.#ensure().finally(() => {
      this.#pending = null;
    });
    return this.#pending;
  }

  async #ensure(): Promise<string> {
    // Only a verified download is ever renamed to this path.
    if (!FS.existsSync(this.#path)) await this.#download();
    return this.#path;
  }

  async #download(): Promise<void> {
    await FS.promises.mkdir(this.#options.directory, { recursive: true });
    const partialPath = `${this.#path}.partial`;
    const hash = createHash("sha256");
    let received = 0;
    if (FS.existsSync(partialPath)) {
      for await (const chunk of FS.createReadStream(partialPath)) {
        hash.update(chunk as Buffer);
        received += (chunk as Buffer).byteLength;
      }
    }

    if (received < MODEL.bytes) {
      const abort = new AbortController();
      let stall = setTimeout(() => abort.abort(), STALL_TIMEOUT_MS);
      const file = await FS.promises.open(partialPath, "a");
      try {
        const response = await this.#options.fetch(MODEL.url, {
          headers: received > 0 ? { Range: `bytes=${received}-` } : {},
          signal: abort.signal,
        });
        if (response.status !== (received > 0 ? 206 : 200) || !response.body) {
          throw new Error(`The speech model download answered ${response.status}.`);
        }
        const reader = response.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          clearTimeout(stall);
          stall = setTimeout(() => abort.abort(), STALL_TIMEOUT_MS);
          await file.writeFile(value);
          hash.update(value);
          received += value.byteLength;
        }
      } finally {
        clearTimeout(stall);
        await file.close();
      }
      if (received < MODEL.bytes) throw new Error("The speech model download was cut off.");
    }

    if (hash.digest("hex") !== MODEL.sha256) {
      await FS.promises.rm(partialPath, { force: true });
      throw new Error("The downloaded speech model was damaged.");
    }
    await FS.promises.rename(partialPath, this.#path);
  }
}
