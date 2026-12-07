/**
 * HTTP client for the OpenCode 2.x "HttpApi" (`/api/...`) that presents the
 * subset of the 1.x SDK surface Penkra's OpenCode code paths call, with
 * 1.x-shaped results (`{ data }`). 2.x publishes no JS SDK, so this is the
 * single place that knows 2.x wire shapes.
 */
import { translateOpenCodeV2Frame, makeOpenCodeV2TranslatorState } from "./eventTranslator.ts";

export interface OpenCodeV2ClientOptions {
  readonly baseUrl: string;
  readonly password: string;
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
        typeof body === "object" && body !== null && "message" in body ? String((body as any).message) : JSON.stringify(body)
      }`,
    );
  }
}

const newMessageId = () => `msg_${Date.now().toString(16).padStart(12, "0")}${Math.random().toString(36).slice(2, 16)}`;

export function createOpenCodeV2Client(options: OpenCodeV2ClientOptions) {
  const doFetch = options.fetch ?? fetch;
  const authorization = `Basic ${Buffer.from(`opencode:${options.password}`).toString("base64")}`;
  const modelBySession = new Map<string, string>();
  const agentBySession = new Map<string, string>();

  const call = async (
    method: string,
    path: string,
    init: { body?: unknown; query?: Record<string, string | undefined>; signal?: AbortSignal; directory?: string } = {},
  ) => {
    const url = new URL(path, options.baseUrl);
    const directory = init.directory ?? options.directory;
    if (directory) url.searchParams.set("location[directory]", directory);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, v);
    const response = await doFetch(url.toString(), {
      method,
      headers: { authorization, ...(init.body !== undefined ? { "content-type": "application/json" } : {}) },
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

  const sessionV1 = (s: any) =>
    s && { ...s, permission: fromV2Rules(s.permissions), directory: s.location?.directory };

  const syncSelection = async (sessionID: string, input: { model?: any; agent?: string; variant?: string }) => {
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
      text: parts.filter((p) => p.type === "text").map((p) => p.text).join("\n\n"),
      files: parts
        .filter((p) => p.type === "file")
        .map((p) => ({ uri: p.url, name: p.filename, ...(p.mime ? {} : {}) })),
      ...(input.delivery ? { delivery: input.delivery } : {}),
    };
  };

  const messageV1 = (m: any) => ({ info: { ...m, role: m.type === "user" ? "user" : m.type === "assistant" ? "assistant" : m.type, sessionID: m.sessionID }, parts: [] as any[], raw: m });

  return {
    session: {
      async create(input: any) {
        const session = await data("POST", "/api/session", {
          body: {
            ...(input.title ? { title: input.title } : {}),
            ...(input.parentID ? { parentID: input.parentID } : {}),
            ...(input.model
              ? { model: { providerID: input.model.providerID, id: input.model.id ?? input.model.modelID, ...(input.model.variant ? { variant: input.model.variant } : {}) } }
              : {}),
            ...(input.agent ? { agent: input.agent } : {}),
            ...(input.permission ? { permissions: toV2Rules(input.permission) } : {}),
            ...(input.directory ? { location: { directory: input.directory } } : {}),
          },
        });
        if (input.model) {
          modelBySession.set(session.id, `${input.model.providerID}/${input.model.id ?? input.model.modelID}/${input.model.variant ?? ""}`);
        }
        return { data: sessionV1(session) };
      },
      async get(input: { sessionID: string }) {
        return { data: sessionV1(await data("GET", `/api/session/${input.sessionID}`)) };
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
      async delete(input: { sessionID: string }) {
        await call("DELETE", `/api/session/${input.sessionID}`);
        return { data: true };
      },
      async abort(input: { sessionID: string }) {
        const r = await call("POST", `/api/session/${input.sessionID}/interrupt`);
        return { data: r?.interrupted ?? true };
      },
      async promptAsync(input: any) {
        await syncSelection(input.sessionID, input);
        const inbox = await data("POST", `/api/session/${input.sessionID}/prompt`, { body: promptBody(input) });
        return { data: inbox };
      },
      async children(input: { sessionID: string }) {
        const r = await call("GET", "/api/session", { query: { parentID: input.sessionID } });
        return { data: (r?.data ?? []).map(sessionV1) };
      },
      async status() {
        const active = await data("GET", "/api/session/active");
        return { data: Object.fromEntries(Object.keys(active ?? {}).map((id) => [id, { type: "busy" }])) };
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
        return { data: all.map(messageV1) };
      },
      async summarize(input: { sessionID: string; providerID?: string; modelID?: string }) {
        await syncSelection(input.sessionID, {
          model: input.providerID && input.modelID ? { providerID: input.providerID, modelID: input.modelID } : undefined,
        });
        await call("POST", `/api/session/${input.sessionID}/compact`, { body: { delivery: "steer" } });
        return { data: true };
      },
      async revert(input: { sessionID: string; messageID?: string }) {
        if (input.messageID) {
          await call("POST", `/api/session/${input.sessionID}/revert/stage`, { body: { messageID: input.messageID } });
          await call("POST", `/api/session/${input.sessionID}/revert/commit`);
        }
        return { data: true };
      },
    },
    permission: {
      async list() {
        const r = await call("GET", "/api/permission/request");
        return { data: (r?.data ?? []).map((p: any) => ({ id: p.id, sessionID: p.sessionID, permission: p.action, patterns: p.resources ?? [], always: p.save ?? [], metadata: p.metadata ?? {} })) };
      },
      async reply(input: { requestID: string; reply: "once" | "always" | "reject"; message?: string; sessionID?: string }) {
        let sessionID = input.sessionID;
        if (!sessionID) {
          const r = await call("GET", "/api/permission/request");
          sessionID = (r?.data ?? []).find((p: any) => p.id === input.requestID)?.sessionID;
        }
        if (!sessionID) throw new OpenCodeV2HttpError(404, "permission", { message: `Unknown permission request ${input.requestID}` });
        await call("POST", `/api/session/${sessionID}/permission/${input.requestID}/reply`, {
          body: { decision: input.reply, ...(input.message ? { message: input.message } : {}) },
        });
        return { data: true };
      },
    },
    question: {
      async list() {
        const r = await call("GET", "/api/form");
        const state = makeOpenCodeV2TranslatorState();
        const asked = (r?.data ?? []).flatMap((form: any) =>
          translateOpenCodeV2Frame(state, { type: "form.created", data: { form } }).map((e) => e.properties),
        );
        return { data: asked };
      },
      async reply(input: { requestID: string; answers: ReadonlyArray<ReadonlyArray<string>>; sessionID?: string }) {
        const r = await call("GET", "/api/form");
        const form = (r?.data ?? []).find((f: any) => f.id === input.requestID);
        if (!form) throw new OpenCodeV2HttpError(404, "form", { message: `Unknown question ${input.requestID}` });
        const answer: Record<string, unknown> = {};
        (form.fields ?? []).forEach((field: any, index: number) => {
          const values = input.answers[index] ?? [];
          answer[field.key] = field.type === "array" ? [...values] : (values[0] ?? "");
        });
        await call("POST", `/api/session/${form.sessionID}/form/${form.id}/reply`, { body: { answer } });
        return { data: true };
      },
    },
    path: {
      async get() {
        const [info, loc] = await Promise.all([call("GET", "/api/info"), call("GET", "/api/location")]);
        return { data: { ...(info?.paths ?? {}), directory: loc?.directory, worktree: loc?.project?.canonical ?? loc?.directory } };
      },
    },
    project: {
      async current() {
        const loc = await call("GET", "/api/location");
        return { data: { id: loc?.project?.id, worktree: loc?.project?.canonical ?? loc?.directory } };
      },
    },
    event: {
      /** Subscribes to `/api/event` and yields adapter-vocabulary events. */
      async subscribe(_: unknown, init?: { signal?: AbortSignal }) {
        const response = await doFetch(new URL("/api/event", options.baseUrl).toString(), {
          headers: { authorization },
          ...(init?.signal ? { signal: init.signal } : {}),
        });
        if (!response.ok || !response.body) throw new OpenCodeV2HttpError(response.status, "/api/event", await response.text());
        const state = makeOpenCodeV2TranslatorState();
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
              const payload = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
              if (!payload) continue;
              let frame: any;
              try {
                frame = JSON.parse(payload);
              } catch {
                continue;
              }
              yield* translateOpenCodeV2Frame(state, frame);
            }
          }
        }
        return { stream: stream() };
      },
    },
    /** Generates one reply from the session context and waits for it (text generation). */
    async generate(input: { sessionID: string; prompt: string }) {
      return data("POST", `/api/session/${input.sessionID}/generate`, { body: { prompt: input.prompt } });
    },
    newMessageId,
  };
}

export type OpenCodeV2Client = ReturnType<typeof createOpenCodeV2Client>;
