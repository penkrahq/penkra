/**
 * HTTP client for the OpenCode 2.x "HttpApi" (`/api/...`) that presents the
 * subset of the 1.x SDK surface Penkra's OpenCode code paths call, with
 * 1.x-shaped results (`{ data }`). 2.x publishes no JS SDK, so this is the
 * single place that knows 2.x wire shapes.
 */
import { mapOpenCodeV2Messages } from "./messageMapper.ts";
import { translateOpenCodeV2Frame, makeOpenCodeV2TranslatorState } from "./eventTranslator.ts";

export interface OpenCodeV2ClientOptions {
  readonly baseUrl: string;
  readonly password: string;
  readonly username?: string;
  readonly directory?: string;
  readonly fetch?: typeof fetch;
}

type V1Rule = { permission: string; pattern: string; action: "allow" | "deny" | "ask" };
type V2Rule = { action: string; resource: string; effect: "allow" | "deny" | "ask" };

export const toV2Rules = (rules: ReadonlyArray<V1Rule> | undefined): V2Rule[] | undefined =>
  rules?.map((r) => ({ action: r.permission, resource: r.pattern, effect: r.action }));
export const fromV2Rules = (rules: ReadonlyArray<V2Rule> | undefined): V1Rule[] | undefined =>
  rules?.map((r) => ({ permission: r.action, pattern: r.resource, action: r.effect }));

export class OpenCodeV2HttpError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: unknown,
  ) {
    super(
      `OpenCode ${status} ${path}: ${
        typeof body === "object" && body !== null && "message" in body
          ? String((body as any).message)
          : JSON.stringify(body)
      }`,
    );
  }
}

const newMessageId = () =>
  `msg_${Date.now().toString(16).padStart(12, "0")}${Math.random().toString(36).slice(2, 16)}`;

export function createOpenCodeV2Client(options: OpenCodeV2ClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const authorization = `Basic ${Buffer.from(`${options.username ?? "opencode"}:${options.password}`).toString("base64")}`;
  const modelBySession = new Map<string, string>();
  /** Pending interactions learned from the event stream (reply routes are session-scoped). */
  const permissionSession = new Map<string, string>();
  const formSession = new Map<string, { sessionID: string; fields: ReadonlyArray<any> }>();
  const translatorState = makeOpenCodeV2TranslatorState();
  const agentBySession = new Map<string, string>();

  /**
   * OpenCode 2 migrates a 1.x data directory in place at startup. Sessions written by
   * 1.x are readable only once it reports `completed`, so every call waits for it once.
   */
  let migrationReady: Promise<void> | undefined;
  const awaitMigration = () =>
    (migrationReady ??= (async () => {
      const deadline = Date.now() + 120_000;
      for (;;) {
        const response = await doFetch(
          new URL("/api/experimental/migration/v1", options.baseUrl).toString(),
          { headers: { authorization } },
        );
        if (response.status === 404) return;
        if (!response.ok)
          throw new OpenCodeV2HttpError(
            response.status,
            "/api/experimental/migration/v1",
            await response.text(),
          );
        const state = (await response.json()) as { status?: string; error?: string };
        if (state.status === "completed") return;
        if (state.status !== "required" && state.status !== "running") {
          throw new Error(
            `OpenCode data migration ${state.status ?? "failed"}${state.error ? `: ${state.error}` : ""}.`,
          );
        }
        if (Date.now() > deadline)
          throw new Error("OpenCode data migration did not finish in time.");
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    })().catch((error) => {
      migrationReady = undefined;
      throw error;
    }));

  const call = async (
    method: string,
    path: string,
    init: {
      body?: unknown;
      query?: Record<string, string | undefined>;
      signal?: AbortSignal;
      directory?: string;
    } = {},
  ) => {
    await awaitMigration();
    const url = new URL(path, options.baseUrl);
    const directory = init.directory ?? options.directory;
    if (directory) url.searchParams.set("location[directory]", directory);
    for (const [k, v] of Object.entries(init.query ?? {}))
      if (v !== undefined) url.searchParams.set(k, v);
    const response = await doFetch(url.toString(), {
      method,
      headers: {
        authorization,
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      ...(init.signal ? { signal: init.signal } : {}),
    });
    const text = await response.text();
    let parsed: any;
    try {
      parsed = text.length > 0 ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }
    if (!response.ok) throw new OpenCodeV2HttpError(response.status, path, parsed);
    return parsed;
  };
  const data = async (method: string, path: string, init?: Parameters<typeof call>[2]) =>
    (await call(method, path, init))?.data;

  /** `throwOnError:false` shape: never throws on HTTP failure, reports `response.status`. */
  const settle = async <T>(run: () => Promise<T>) => {
    try {
      return { ...(await run()), response: { status: 200, ok: true } };
    } catch (error) {
      if (error instanceof OpenCodeV2HttpError) {
        return {
          data: undefined,
          error: error.body,
          response: { status: error.status, ok: false },
        };
      }
      throw error;
    }
  };

  const sessionV1 = (s: any) =>
    s && { ...s, permission: fromV2Rules(s.permissions), directory: s.location?.directory };

  /**
   * The catalog is empty until the location has been loaded and its plugins have
   * settled ("The snapshot may precede initial plugin settlement"). Touch the
   * location, then poll until two consecutive snapshots agree.
   */
  const settledCatalog = async () => {
    await call("GET", "/api/location");
    let previous = "";
    let latest: { providers: any[]; models: any[] } = { providers: [], models: [] };
    for (let attempt = 0; attempt < 40; attempt++) {
      const [providers, models] = await Promise.all([
        data("GET", "/api/provider"),
        data("GET", "/api/model"),
      ]);
      latest = { providers: providers ?? [], models: models ?? [] };
      const signature = JSON.stringify([
        latest.providers.map((p: any) => p.id),
        latest.models.map((m: any) => `${m.providerID}/${m.id}`),
      ]);
      if (latest.models.length > 0 && signature === previous) return latest;
      previous = signature;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return latest;
  };

  const variantsRecord = (variants: ReadonlyArray<any> | undefined) =>
    Object.fromEntries((variants ?? []).map((v) => [v.id, { ...(v.settings ?? {}) }]));

  const providerListV1 = async () => {
    const { providers, models } = await settledCatalog();
    const byProvider = new Map<string, any[]>();
    for (const model of models) {
      byProvider.set(model.providerID, [...(byProvider.get(model.providerID) ?? []), model]);
    }
    const all = providers.map((provider: any) => ({
      id: provider.id,
      name: provider.name,
      source: provider.settings?.apiKey ? "config" : "env",
      env: [],
      options: provider.settings ?? {},
      models: Object.fromEntries(
        (byProvider.get(provider.id) ?? []).map((model: any) => [
          model.id,
          {
            id: model.id,
            providerID: model.providerID,
            name: model.name ?? model.id,
            family: model.family,
            status: model.status ?? "active",
            release_date: model.time?.released
              ? new Date(model.time.released).toISOString().slice(0, 10)
              : "",
            capabilities: {
              reasoning: (model.variants ?? []).length > 0,
              toolcall: model.capabilities?.tools !== false,
              attachment: (model.capabilities?.input ?? []).some((i: string) => i !== "text"),
            },
            limit: {
              context: model.limit?.context ?? 0,
              output: model.limit?.output ?? 0,
              ...(model.limit?.input ? { input: model.limit.input } : {}),
            },
            cost: model.cost?.[0]
              ? {
                  input: model.cost[0].input ?? 0,
                  output: model.cost[0].output ?? 0,
                  cache: {
                    read: model.cost[0].cache?.read ?? 0,
                    write: model.cost[0].cache?.write ?? 0,
                  },
                }
              : { input: 0, output: 0, cache: { read: 0, write: 0 } },
            options: model.settings ?? {},
            variants: variantsRecord(model.variants),
          },
        ]),
      ),
    }));
    return {
      data: {
        all,
        connected: all
          .filter(
            (p) => p.id && providers.find((x: any) => x.id === p.id)?.activation !== "disabled",
          )
          .map((p) => p.id),
        default: {},
      },
    };
  };

  const syncSelection = async (
    sessionID: string,
    input: { model?: any; agent?: string; variant?: string },
  ) => {
    if (input.model) {
      const key = `${input.model.providerID}/${input.model.modelID ?? input.model.id}/${input.variant ?? ""}`;
      if (modelBySession.get(sessionID) !== key) {
        await call("POST", `/api/session/${sessionID}/model`, {
          body: {
            model: {
              providerID: input.model.providerID,
              id: input.model.modelID ?? input.model.id,
              ...(input.variant ? { variant: input.variant } : {}),
            },
          },
        });
        modelBySession.set(sessionID, key);
      }
    }
    if (input.agent && agentBySession.get(sessionID) !== input.agent) {
      await call("POST", `/api/session/${sessionID}/agent`, { body: { agent: input.agent } });
      agentBySession.set(sessionID, input.agent);
    }
  };

  const promptBody = (input: any) => {
    const parts: ReadonlyArray<any> = input.parts ?? [];
    return {
      ...(input.messageID ? { id: input.messageID } : {}),
      text: parts
        .filter((p) => p.type === "text")
        .map((p) => p.text)
        .join("\n\n"),
      files: parts
        .filter((p) => p.type === "file")
        .map((p) => ({ uri: p.url, name: p.filename, ...(p.mime ? {} : {}) })),
      ...(input.delivery ? { delivery: input.delivery } : {}),
    };
  };

  return {
    session: {
      async create(input: any) {
        const session = await data("POST", "/api/session", {
          body: {
            ...(input.title ? { title: input.title } : {}),
            ...(input.parentID ? { parentID: input.parentID } : {}),
            ...(input.model
              ? {
                  model: {
                    providerID: input.model.providerID,
                    id: input.model.id ?? input.model.modelID,
                    ...(input.model.variant ? { variant: input.model.variant } : {}),
                  },
                }
              : {}),
            ...(input.agent ? { agent: input.agent } : {}),
            ...(input.permission ? { permissions: toV2Rules(input.permission) } : {}),
            ...(input.directory ? { location: { directory: input.directory } } : {}),
          },
        });
        if (input.model) {
          modelBySession.set(
            session.id,
            `${input.model.providerID}/${input.model.id ?? input.model.modelID}/${input.model.variant ?? ""}`,
          );
        }
        return { data: sessionV1(session) };
      },
      async get(
        input: { sessionID: string },
        opts?: { throwOnError?: boolean; signal?: AbortSignal },
      ) {
        const run = async () => ({
          data: sessionV1(
            await data(
              "GET",
              `/api/session/${input.sessionID}`,
              opts?.signal ? { signal: opts.signal } : {},
            ),
          ),
        });
        return opts?.throwOnError === false ? settle(run) : run();
      },
      /** Whole-conversation export (messages stay in v2 shape; tool output is inline). */
      async export(input: { sessionID: string }, opts?: { signal?: AbortSignal }) {
        return {
          data: await data(
            "GET",
            `/api/experimental/session/${input.sessionID}/export`,
            opts?.signal ? { signal: opts.signal } : {},
          ),
        };
      },
      async import(
        input: { info: unknown; messages: unknown; directory: string },
        opts?: { signal?: AbortSignal },
      ) {
        await call("POST", "/api/experimental/session/import", {
          body: {
            info: input.info,
            messages: input.messages,
            location: { directory: input.directory },
          },
          ...(opts?.signal ? { signal: opts.signal } : {}),
        });
        return { data: true };
      },
      async update(input: { sessionID: string; title?: string; permission?: V1Rule[] }) {
        await call("PATCH", `/api/session/${input.sessionID}`, {
          body: {
            ...(input.title ? { title: input.title } : {}),
            ...(input.permission ? { permissions: toV2Rules(input.permission) } : {}),
          },
        });
        return { data: true };
      },
      async delete(
        input: { sessionID: string },
        opts?: { throwOnError?: boolean; signal?: AbortSignal },
      ) {
        const run = async () => {
          await call(
            "DELETE",
            `/api/session/${input.sessionID}`,
            opts?.signal ? { signal: opts.signal } : {},
          );
          return { data: true };
        };
        return opts?.throwOnError === false ? settle(run) : run();
      },
      async abort(input: { sessionID: string }) {
        const r = await call("POST", `/api/session/${input.sessionID}/interrupt`);
        return { data: r?.interrupted ?? true };
      },
      async promptAsync(input: any) {
        await syncSelection(input.sessionID, input);
        const inbox = await data("POST", `/api/session/${input.sessionID}/prompt`, {
          body: promptBody(input),
        });
        return { data: inbox };
      },
      /**
       * Blocking prompt (text generation): deliver, wait for the run to finish, and return the
       * reply in the 1.x `{ info, parts }` shape. Failures surface as `info.error`.
       */
      async prompt(input: any) {
        await syncSelection(input.sessionID, input);
        const inbox = await data("POST", `/api/session/${input.sessionID}/prompt`, {
          body: promptBody(input),
        });
        const deadline = Date.now() + (input.timeoutMs ?? 10 * 60_000);
        for (;;) {
          const active = (await data("GET", "/api/session/active")) ?? {};
          const all: any[] = [];
          let cursor: string | undefined;
          do {
            const r = await call("GET", `/api/session/${input.sessionID}/message`, {
              query: cursor ? { cursor } : { order: "asc" },
            });
            all.push(...(r?.data ?? []));
            cursor = r?.cursor?.next ?? undefined;
          } while (cursor);
          const after = all.slice(all.findIndex((m) => m.id === inbox.id) + 1);
          const marker = after.find((m) => m.type === "idle");
          if (all.some((m) => m.id === inbox.id) && marker && !active[input.sessionID]) {
            const assistant = [...after].reverse().find((m) => m.type === "assistant");
            const error =
              marker.outcome === "failed" ? (marker.error ?? assistant?.error) : assistant?.error;
            const entries = mapOpenCodeV2Messages(input.sessionID, assistant ? [assistant] : []);
            return {
              data: {
                info: {
                  ...(entries[0]?.info ?? { id: inbox.id, role: "assistant" }),
                  ...(error
                    ? { error: { name: error.type ?? "Error", data: { message: error.message } } }
                    : {}),
                },
                parts: entries[0]?.parts ?? [],
              },
            };
          }
          if (Date.now() > deadline)
            throw new Error("OpenCode prompt did not finish before the deadline.");
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      },
      async children(input: { sessionID: string }) {
        const r = await call("GET", "/api/session", { query: { parentID: input.sessionID } });
        return { data: (r?.data ?? []).map(sessionV1) };
      },
      async status() {
        const active = await data("GET", "/api/session/active");
        return {
          data: Object.fromEntries(Object.keys(active ?? {}).map((id) => [id, { type: "busy" }])),
        };
      },
      async messages(input: { sessionID: string }) {
        const all: any[] = [];
        let cursor: string | undefined;
        do {
          const r = await call("GET", `/api/session/${input.sessionID}/message`, {
            query: cursor ? { cursor } : { order: "asc" },
          });
          all.push(...(r?.data ?? []));
          cursor = r?.cursor?.next ?? undefined;
        } while (cursor);
        return { data: mapOpenCodeV2Messages(input.sessionID, all) };
      },
      /** Compacts and waits for the summary (1.x `summarize` was blocking). */
      async summarize(input: { sessionID: string; providerID?: string; modelID?: string }) {
        await syncSelection(input.sessionID, {
          model:
            input.providerID && input.modelID
              ? { providerID: input.providerID, modelID: input.modelID }
              : undefined,
        });
        const before = new Set<string>();
        const read = async () => {
          const r = await call("GET", `/api/session/${input.sessionID}/message`, {
            query: { order: "desc", type: "compaction" },
          });
          return (r?.data ?? []) as any[];
        };
        for (const m of await read()) before.add(m.id);
        await call("POST", `/api/session/${input.sessionID}/compact`, {
          body: { delivery: "steer" },
        });
        const deadline = Date.now() + 10 * 60_000;
        for (;;) {
          const fresh = (await read()).filter((m) => !before.has(m.id));
          const failed = fresh.find((m) => m.status === "failed");
          if (failed) throw new Error(failed.error?.message ?? "OpenCode compaction failed.");
          if (fresh.some((m) => m.status === "completed")) return { data: true };
          if (Date.now() > deadline)
            throw new Error("OpenCode compaction did not finish before the deadline.");
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      },
      async revert(input: { sessionID: string; messageID?: string }) {
        if (input.messageID) {
          await call("POST", `/api/session/${input.sessionID}/revert/stage`, {
            body: { messageID: input.messageID },
          });
          await call("POST", `/api/session/${input.sessionID}/revert/commit`);
        }
        return { data: true };
      },
    },
    permission: {
      async list() {
        const r = await call("GET", "/api/permission/request");
        return {
          data: (r?.data ?? []).map((p: any) => ({
            id: p.id,
            sessionID: p.sessionID,
            permission: p.action,
            patterns: p.resources ?? [],
            always: p.save ?? [],
            metadata: p.metadata ?? {},
          })),
        };
      },
      async reply(input: {
        requestID: string;
        reply: "once" | "always" | "reject";
        message?: string;
        sessionID?: string;
      }) {
        let sessionID = input.sessionID ?? permissionSession.get(input.requestID);
        if (!sessionID) {
          const r = await call("GET", "/api/permission/request");
          sessionID = (r?.data ?? []).find((p: any) => p.id === input.requestID)?.sessionID;
        }
        if (!sessionID)
          throw new OpenCodeV2HttpError(404, "permission", {
            message: `Unknown permission request ${input.requestID}`,
          });
        // OpenCode 2 aborts the whole run on a bare reject; a reject with a message returns
        // the message to the model as the tool error and lets the run continue (1.x behavior).
        const message =
          input.message ??
          (input.reply === "reject"
            ? "This action was declined by the current permission mode. Continue without it."
            : undefined);
        await call("POST", `/api/session/${sessionID}/permission/${input.requestID}/reply`, {
          body: { decision: input.reply, ...(message ? { message } : {}) },
        });
        permissionSession.delete(input.requestID);
        return { data: true };
      },
    },
    question: {
      async list() {
        const r = await call("GET", "/api/form");
        const asked = (r?.data ?? []).flatMap((form: any) =>
          translateOpenCodeV2Frame(translatorState, { type: "form.created", data: { form } }).map(
            (e) => e.properties,
          ),
        );
        return { data: asked };
      },
      async reply(input: {
        requestID: string;
        answers: ReadonlyArray<ReadonlyArray<string>>;
        sessionID?: string;
      }) {
        let known = formSession.get(input.requestID);
        if (!known) {
          const r = await call("GET", "/api/form");
          const form = (r?.data ?? []).find((f: any) => f.id === input.requestID);
          if (form) known = { sessionID: form.sessionID, fields: form.fields ?? [] };
        }
        if (!known)
          throw new OpenCodeV2HttpError(404, "form", {
            message: `Unknown question ${input.requestID}`,
          });
        const answer: Record<string, unknown> = {};
        known.fields.forEach((field: any, index: number) => {
          const values = input.answers[index] ?? [];
          answer[field.key] = field.type === "array" ? [...values] : (values[0] ?? "");
        });
        await call("POST", `/api/session/${known.sessionID}/form/${input.requestID}/reply`, {
          body: { answer },
        });
        formSession.delete(input.requestID);
        return { data: true };
      },
    },
    provider: { list: providerListV1 },
    command: {
      async list() {
        await call("GET", "/api/location");
        return { data: (await data("GET", "/api/command")) ?? [] };
      },
    },
    app: {
      async agents() {
        await call("GET", "/api/location");
        const agents: any[] = (await data("GET", "/api/agent")) ?? [];
        return {
          data: agents.map((agent) => ({
            name: agent.id,
            displayName: agent.name,
            description: agent.description,
            mode: agent.mode,
            hidden: agent.hidden,
            ...(agent.model
              ? { model: { providerID: agent.model.providerID, modelID: agent.model.id } }
              : {}),
          })),
        };
      },
    },
    integration: {
      /** Provider ids that hold stored credentials (replaces reading 1.x auth.json). */
      async connectedProviderIDs(): Promise<string[]> {
        const integrations: any[] = (await data("GET", "/api/integration")) ?? [];
        return integrations
          .filter((i) => (i.connections ?? []).length > 0)
          .map((i) => String(i.id));
      },
    },
    path: {
      async get() {
        const [info, loc] = await Promise.all([
          call("GET", "/api/info"),
          call("GET", "/api/location"),
        ]);
        return {
          data: {
            ...(info?.paths ?? {}),
            directory: loc?.directory,
            worktree: loc?.project?.canonical ?? loc?.directory,
          },
        };
      },
    },
    project: {
      async current() {
        const loc = await call("GET", "/api/location");
        return {
          data: { id: loc?.project?.id, worktree: loc?.project?.canonical ?? loc?.directory },
        };
      },
    },
    event: {
      /** Subscribes to `/api/event` and yields adapter-vocabulary events. */
      async subscribe(_: unknown, init?: { signal?: AbortSignal }) {
        await awaitMigration();
        const response = await doFetch(new URL("/api/event", options.baseUrl).toString(), {
          headers: { authorization },
          ...(init?.signal ? { signal: init.signal } : {}),
        });
        if (!response.ok || !response.body)
          throw new OpenCodeV2HttpError(response.status, "/api/event", await response.text());
        const state = translatorState;
        async function* stream() {
          const reader = response.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          for (;;) {
            const { value, done } = await reader.read();
            if (done) return;
            buffer += decoder.decode(value, { stream: true });
            let index: number;
            while ((index = buffer.indexOf("\n\n")) >= 0) {
              const chunk = buffer.slice(0, index);
              buffer = buffer.slice(index + 2);
              const payload = chunk
                .split("\n")
                .filter((l) => l.startsWith("data:"))
                .map((l) => l.slice(5).trim())
                .join("");
              if (!payload) continue;
              let frame: any;
              try {
                frame = JSON.parse(payload);
              } catch {
                continue;
              }
              for (const event of translateOpenCodeV2Frame(state, frame)) {
                if (event.type === "permission.asked")
                  permissionSession.set(event.properties.id, event.properties.sessionID);
                if (event.type === "question.asked")
                  formSession.set(event.properties.id, {
                    sessionID: event.properties.sessionID,
                    fields: (frame.data?.form?.fields as any[]) ?? [],
                  });
                yield event;
              }
            }
          }
        }
        return { stream: stream() };
      },
    },
    /** Generates one reply from the session context and waits for it (text generation). */
    async generate(input: { sessionID: string; prompt: string }) {
      return data("POST", `/api/session/${input.sessionID}/generate`, {
        body: { prompt: input.prompt },
      });
    },
    newMessageId,
  };
}

export type OpenCodeV2Client = ReturnType<typeof createOpenCodeV2Client>;
