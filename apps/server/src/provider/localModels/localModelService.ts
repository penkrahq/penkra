// FILE: localModelService.ts
// Purpose: The Local provider's on-device side, in one place:
//  - a loopback OpenAI-compatible proxy that OpenCode talks to (stable URL for
//    the server's lifetime, whichever model is loaded behind it);
//  - model downloads with progress for the picker;
//  - request rules the runtime needs: always cap max_tokens, restart the model
//    server once when it dies mid-request.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import os from "node:os";

import {
  LOCAL_MODEL_CATALOG,
  findLocalModel,
  localModelAvailability,
  type LocalModelEntry,
} from "./localModelCatalog.ts";
import {
  downloadLocalModel,
  isLocalModelDownloaded,
  localModelDirectory,
  type LocalModelDownloadProgress,
} from "./localModelDownloads.ts";
import { installLocalRuntime } from "./localModelRuntime.ts";
import { LocalModelSupervisor } from "./localModelSupervisor.ts";

export type LocalModelDownloadState =
  | { readonly kind: "idle" }
  | { readonly kind: "downloading"; readonly progress: LocalModelDownloadProgress }
  | { readonly kind: "failed"; readonly message: string };

export interface LocalModelListing {
  readonly entry: LocalModelEntry;
  readonly downloaded: boolean;
  readonly unavailableReason: string | null;
  readonly download: LocalModelDownloadState;
}

export interface LocalModelServiceOptions {
  readonly stateDir: string;
  readonly totalMemoryBytes?: number;
  readonly supervisor?: LocalModelSupervisor;
  readonly fetchImpl?: typeof fetch;
  readonly log?: (message: string) => void;
}

export class LocalModelService {
  readonly #stateDir: string;
  readonly #totalMemoryBytes: number;
  readonly #supervisor: LocalModelSupervisor;
  readonly #fetch: typeof fetch;
  readonly #log: (message: string) => void;
  readonly #downloads = new Map<string, { state: LocalModelDownloadState; abort: AbortController | null }>();
  readonly #listeners = new Set<() => void>();
  #server: Server | null = null;
  #baseUrl: Promise<string> | null = null;

  constructor(options: LocalModelServiceOptions) {
    this.#stateDir = options.stateDir;
    this.#totalMemoryBytes = options.totalMemoryBytes ?? os.totalmem();
    this.#log = options.log ?? (() => {});
    this.#supervisor = options.supervisor ?? new LocalModelSupervisor({ log: this.#log });
    this.#fetch = options.fetchImpl ?? fetch;
  }

  async list(): Promise<LocalModelListing[]> {
    return Promise.all(
      LOCAL_MODEL_CATALOG.map(async (entry) => {
        const availability = localModelAvailability(entry, this.#totalMemoryBytes);
        return {
          entry,
          downloaded: await isLocalModelDownloaded(this.#stateDir, entry),
          unavailableReason: availability.kind === "available" ? null : availability.reason,
          download: this.#downloads.get(entry.id)?.state ?? { kind: "idle" },
        };
      }),
    );
  }

  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Starts (or joins) a download. Resolves when the model is ready to run. */
  async download(modelId: string): Promise<void> {
    const entry = this.#requireRunnable(modelId);
    if (this.#downloads.get(modelId)?.state.kind === "downloading") return;
    const abort = new AbortController();
    const set = (state: LocalModelDownloadState) => {
      this.#downloads.set(modelId, { state, abort: state.kind === "downloading" ? abort : null });
      for (const listener of this.#listeners) listener();
    };
    set({ kind: "downloading", progress: { receivedBytes: 0, totalBytes: entry.downloadGb * 1024 ** 3 } });
    let lastEmit = 0;
    try {
      await installLocalRuntime({ stateDir: this.#stateDir, fetchImpl: this.#fetch });
      await downloadLocalModel({
        stateDir: this.#stateDir,
        entry,
        signal: abort.signal,
        fetchImpl: this.#fetch,
        onProgress: (progress) => {
          if (Date.now() - lastEmit < 250 && progress.receivedBytes < progress.totalBytes) return;
          lastEmit = Date.now();
          set({ kind: "downloading", progress });
        },
      });
      set({ kind: "idle" });
    } catch (cause) {
      const message = abort.signal.aborted ? "Download cancelled." : (cause as Error).message;
      set({ kind: "failed", message });
      throw cause;
    }
  }

  cancelDownload(modelId: string): void {
    this.#downloads.get(modelId)?.abort?.abort();
  }

  /** Loopback base URL ("http://127.0.0.1:port/v1") for OpenCode's provider config. */
  proxyBaseUrl(): Promise<string> {
    this.#baseUrl ??= new Promise((resolve, reject) => {
      const server = createServer((req, res) => void this.#handle(req, res));
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (typeof address !== "object" || !address) return reject(new Error("no address"));
        this.#server = server;
        resolve(`http://127.0.0.1:${address.port}/v1`);
      });
    });
    return this.#baseUrl;
  }

  async close(): Promise<void> {
    for (const { abort } of this.#downloads.values()) abort?.abort();
    await this.#supervisor.stop();
    await new Promise<void>((resolve) => (this.#server ? this.#server.close(() => resolve()) : resolve()));
  }

  #requireRunnable(modelId: string): LocalModelEntry {
    const entry = findLocalModel(modelId);
    if (!entry) throw new Error(`Unknown local model ${modelId}.`);
    const availability = localModelAvailability(entry, this.#totalMemoryBytes);
    if (availability.kind !== "available") throw new Error(availability.reason);
    return entry;
  }

  async #handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      if (req.method === "GET" && req.url === "/v1/models") {
        return json(res, 200, {
          object: "list",
          data: LOCAL_MODEL_CATALOG.map((m) => ({ id: m.id, object: "model", owned_by: "penkra" })),
        });
      }
      if (req.method !== "POST" || req.url !== "/v1/chat/completions") return json(res, 404, error("Not found."));
      const body = JSON.parse(await readBody(req)) as Record<string, unknown>;
      const entry = this.#requireRunnable(String(body.model));
      if (!(await isLocalModelDownloaded(this.#stateDir, entry))) {
        return json(res, 409, error(`${entry.label} isn't downloaded yet. Download it from the model picker.`));
      }
      const requested = typeof body.max_tokens === "number" ? body.max_tokens : entry.maxOutputTokens;
      const outgoing = JSON.stringify({
        ...body,
        ...(Array.isArray(body.messages) ? { messages: mergeSystemMessages(body.messages) } : {}),
        model: localModelDirectory(this.#stateDir, entry),
        // mlx_lm.server silently defaults to 512 output tokens.
        max_tokens: Math.min(requested, entry.maxOutputTokens),
      });
      const spec = {
        modelId: entry.id,
        pythonPath: (await installLocalRuntime({ stateDir: this.#stateDir, fetchImpl: this.#fetch })).pythonPath,
        modelPath: localModelDirectory(this.#stateDir, entry),
      };
      let upstream: Response | null = null;
      for (let attempt = 0; attempt < 2 && !upstream; attempt++) {
        const base = await this.#supervisor.ensure(spec);
        try {
          const r = await this.#fetch(`${base}/chat/completions`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: outgoing,
          });
          // A dead generation thread answers 404 to everything; restart once.
          if (r.status === 404 && attempt === 0) {
            this.#supervisor.reportFailure(entry.id);
            continue;
          }
          upstream = r;
        } catch (cause) {
          this.#supervisor.reportFailure(entry.id);
          if (attempt === 1) throw cause;
        }
      }
      if (!upstream) return json(res, 502, error(`${entry.label} stopped responding.`));
      res.writeHead(upstream.status, {
        "content-type": upstream.headers.get("content-type") ?? "application/json",
      });
      if (upstream.body) {
        for await (const chunk of upstream.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk);
      }
      res.end();
    } catch (cause) {
      this.#log(`local model proxy: ${(cause as Error).message}`);
      if (!res.headersSent) json(res, 500, error((cause as Error).message));
      else res.end();
    }
  }
}

function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
}

const error = (message: string) => ({ error: { message, type: "local_model_error" } });

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (c: string) => (data += c));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

type ChatMessage = { role?: unknown; content?: unknown };

/**
 * Qwen chat templates reject any system message that is not the very first
 * message; OpenCode sends several. Fold them all into one leading message.
 */
export function mergeSystemMessages(messages: ReadonlyArray<unknown>): unknown[] {
  const system: string[] = [];
  const rest: unknown[] = [];
  for (const message of messages) {
    const m = message as ChatMessage;
    if (m?.role !== "system") {
      rest.push(message);
      continue;
    }
    if (typeof m.content === "string") system.push(m.content);
    else if (Array.isArray(m.content))
      system.push(
        m.content
          .map((part) => (typeof part?.text === "string" ? part.text : ""))
          .filter(Boolean)
          .join("\n"),
      );
  }
  return system.length === 0 ? rest : [{ role: "system", content: system.join("\n\n") }, ...rest];
}
