// FILE: speechEngine.ts
// Purpose: Owns the speech engine process: starts it when needed and ends it once idle.
// Layer: Desktop voice input

import { fork, type ChildProcess } from "node:child_process";
import * as Path from "node:path";

import { packagedNodeArgs } from "./backendNodeOptions";
import { appControllerEnvironment } from "./electronAppControllerProcess";

export interface SpeechEngineRequest {
  readonly id: number;
  /** 16 kHz mono, what the model hears. */
  readonly samples: Float32Array;
}
export type SpeechEngineReply =
  | { readonly id: number; readonly text: string }
  | { readonly id: number; readonly error: string };

/** The loaded model holds hundreds of MB, so it goes once dictation has stopped for a while. */
const IDLE_EXIT_MS = 5 * 60_000;

export class SpeechEngine {
  readonly #packaged: boolean;
  readonly #pending = new Map<
    number,
    { resolve(text: string): void; reject(error: Error): void }
  >();
  #child: ChildProcess | null = null;
  #idleTimer: ReturnType<typeof setTimeout> | null = null;
  #nextId = 1;

  constructor(options: { readonly packaged: boolean }) {
    this.#packaged = options.packaged;
  }

  /** Start loading the model now, so it is ready when the recording ends. */
  start(modelPath: string): ChildProcess {
    this.#restartIdleTimer();
    if (this.#child) return this.#child;
    // Native libraries load from real files only, so packaged builds keep the runner and its
    // library outside the archive.
    const directory = __dirname.replace(`app.asar${Path.sep}`, `app.asar.unpacked${Path.sep}`);
    const child = fork(Path.join(directory, "speechEngineRunner.mjs"), [modelPath], {
      execPath: process.execPath,
      execArgv: packagedNodeArgs(this.#packaged),
      env: appControllerEnvironment(process.env),
      serialization: "advanced",
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    });
    this.#child = child;
    child.on("message", (reply: SpeechEngineReply) => {
      const pending = this.#pending.get(reply.id);
      if (!pending) return;
      this.#pending.delete(reply.id);
      this.#restartIdleTimer();
      if ("text" in reply) pending.resolve(reply.text);
      else pending.reject(new Error(reply.error));
    });
    const ended = (reason: string) => {
      if (this.#child !== child) return;
      this.#child = null;
      const pending = [...this.#pending.values()];
      this.#pending.clear();
      for (const request of pending) request.reject(new Error(`The speech engine ${reason}.`));
    };
    child.on("error", (error) => ended(`could not start: ${error.message}`));
    child.on("exit", (code, signal) => ended(`stopped (${signal ?? code})`));
    return child;
  }

  transcribe(modelPath: string, samples: Float32Array): Promise<string> {
    const child = this.start(modelPath);
    const id = this.#nextId++;
    return new Promise<string>((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      child.send({ id, samples } satisfies SpeechEngineRequest, (error) => {
        if (error && this.#pending.delete(id)) reject(error);
      });
    });
  }

  stop(): void {
    if (this.#idleTimer) clearTimeout(this.#idleTimer);
    this.#idleTimer = null;
    this.#child?.kill();
  }

  #restartIdleTimer(): void {
    if (this.#idleTimer) clearTimeout(this.#idleTimer);
    this.#idleTimer = setTimeout(() => {
      if (this.#pending.size > 0) this.#restartIdleTimer();
      else this.stop();
    }, IDLE_EXIT_MS);
    this.#idleTimer.unref();
  }
}
