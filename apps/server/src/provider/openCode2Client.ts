// FILE: openCode2Client.ts
// Purpose: The OpenCode 2.x client Penkra talks to, bound to one working directory, and the
// conversion from 2.x providers/models into the inventory Penkra's discovery reads.
// Layer: Provider runtime utility

import { pathToFileURL } from "node:url";

import { OpenCode, type OpenCodeClient } from "@opencode/client/promise";
import type { ModelInfo, ProviderInfo, SessionTransferData } from "@opencode/client/promise";

/** A whole session as 2.x exports and imports it. */
export type OpenCode2Transfer = SessionTransferData;

import type { OpenCodeModelInventory } from "./OpenCodeDiscovery.ts";

export type OpenCode2Api = OpenCodeClient;

/** Every 2.x call names its working directory; this pairs the API with that directory. */
export interface OpenCode2Client {
  readonly api: OpenCode2Api;
  readonly location: { readonly directory: string };
  readonly baseUrl: string;
}

export function makeOpenCode2Client(input: {
  readonly baseUrl: string;
  readonly directory: string;
  readonly username: string;
  readonly password: string | undefined;
}): OpenCode2Client {
  const api = OpenCode.make({
    baseUrl: input.baseUrl,
    ...(input.password
      ? {
          headers: {
            authorization: `Basic ${Buffer.from(`${input.username}:${input.password}`, "utf8").toString("base64")}`,
          },
        }
      : {}),
  });
  return { api, location: { directory: input.directory }, baseUrl: input.baseUrl };
}

type InventoryProvider = OpenCodeModelInventory["providerList"]["all"][number];
type InventoryModel = InventoryProvider["models"][string];

function inventoryModel(model: ModelInfo): InventoryModel {
  const cost = model.cost[0];
  return {
    id: model.modelID,
    name: model.name,
    status: model.status,
    limit: {
      context: model.limit.context,
      output: model.limit.output,
    },
    ...(model.variants.length > 0
      ? {
          variants: Object.fromEntries(
            model.variants.map((variant) => [variant.id, { ...variant.settings }]),
          ),
        }
      : {}),
    // 2.x lists reasoning effort as variants; a model with variants can reason.
    capabilities: { reasoning: model.variants.length > 0 },
    ...(cost
      ? {
          cost: {
            input: cost.input,
            output: cost.output,
            cache: { read: cost.cache.read, write: cost.cache.write },
          },
          isFree:
            model.cost.length > 0 &&
            model.cost.every(
              (entry) =>
                entry.input === 0 &&
                entry.output === 0 &&
                entry.cache.read === 0 &&
                entry.cache.write === 0,
            ),
        }
      : {}),
  };
}

/** Builds the 1.x-shaped inventory discovery reads from the 2.x provider and model lists. */
export function openCode2Inventory(input: {
  readonly providers: ReadonlyArray<ProviderInfo>;
  readonly models: ReadonlyArray<ModelInfo>;
}): OpenCodeModelInventory["providerList"] {
  const enabled = input.providers.filter((provider) => provider.activation !== "disabled");
  return {
    connected: enabled.map((provider) => provider.id),
    all: enabled.map((provider) => ({
      id: provider.id,
      name: provider.name,
      models: Object.fromEntries(
        input.models
          .filter(
            (model) =>
              model.providerID === provider.id &&
              model.enabled &&
              (model.type === undefined || model.type === "chat"),
          )
          .map((model) => [model.modelID, inventoryModel(model)]),
      ),
    })),
  };
}

/** A file to attach to a prompt, by absolute path. */
export interface OpenCode2PromptFile {
  readonly path: string;
  readonly name?: string;
}

export function openCode2PromptFiles(files: ReadonlyArray<OpenCode2PromptFile>) {
  return files.map((file) => ({
    uri: pathToFileURL(file.path).href,
    ...(file.name ? { name: file.name } : {}),
  }));
}

/**
 * Sends one prompt and waits for the turn to end. 2.x marks the end of every execution with
 * an `idle` entry in the session context; the reply is the assistant text after the prompt.
 */
export async function runOpenCode2Prompt(
  client: OpenCode2Client,
  input: {
    readonly sessionID: string;
    readonly text: string;
    readonly files?: ReadonlyArray<OpenCode2PromptFile>;
    readonly signal?: AbortSignal;
    readonly pollMs?: number;
  },
): Promise<string> {
  const startedAt = Date.now();
  await client.api.session.prompt({
    sessionID: input.sessionID,
    text: input.text,
    ...(input.files && input.files.length > 0 ? { files: openCode2PromptFiles(input.files) } : {}),
  });
  for (;;) {
    input.signal?.throwIfAborted();
    await new Promise((resolve) => setTimeout(resolve, input.pollMs ?? 250));
    // The context is rebuilt by compaction, so the session's busy/idle times say when it ended.
    const session = await client.api.session.get({ sessionID: input.sessionID });
    if (openCode2SessionBusy(session) || (session.time.idle ?? 0) < startedAt) continue;
    const context = await client.api.session.context({ sessionID: input.sessionID });
    const idle = context.findLast((entry) => entry.type === "idle") ?? {
      type: "idle" as const,
      outcome: session.outcome ?? "succeeded",
    };
    const assistant = context.filter(
      (entry): entry is Extract<typeof entry, { type: "assistant" }> => entry.type === "assistant",
    );
    const failed = assistant.findLast((entry) => entry.error !== undefined);
    if (idle.type === "idle" && idle.outcome !== "succeeded") {
      throw new Error(
        failed?.error
          ? `OpenCode turn failed: ${JSON.stringify(failed.error)}`
          : `OpenCode turn ended: ${idle.outcome}`,
      );
    }
    const last = assistant.at(-1);
    return (last?.content ?? [])
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("")
      .trim();
  }
}

/** 1.x rule `{permission, pattern, action}` is 2.x `{action, resource, effect}`. */
export function toOpenCode2Permissions(
  rules: ReadonlyArray<{
    readonly permission: string;
    readonly pattern: string;
    readonly action: "allow" | "deny" | "ask";
  }>,
) {
  return rules.map((rule) => ({
    action: rule.permission,
    resource: rule.pattern,
    effect: rule.action,
  }));
}

/** True when every expected rule is present, in order, at the end of the session's rules. */
export function openCode2PermissionsApplied(
  actual: ReadonlyArray<{ action: string; resource: string; effect: string }> | undefined,
  expected: ReadonlyArray<{ action: string; resource: string; effect: string }>,
): boolean {
  if (!actual || actual.length < expected.length) return false;
  const tail = actual.slice(actual.length - expected.length);
  return expected.every(
    (rule, index) =>
      tail[index]!.action === rule.action &&
      tail[index]!.resource === rule.resource &&
      tail[index]!.effect === rule.effect,
  );
}

/** True when the user message `promptId` is in the context and an `idle` entry follows it. */
export function openCode2PromptCompleted(
  context: ReadonlyArray<{ readonly type: string; readonly id?: string }>,
  promptId: string,
): boolean {
  const index = context.findIndex((entry) => entry.type === "user" && entry.id === promptId);
  if (index >= 0) return context.slice(index + 1).some((entry) => entry.type === "idle");
  // Compaction rebuilds the context without the prompt; an ended compaction ends the turn.
  return context[0]?.type === "compaction" && context.some((entry) => entry.type === "idle");
}

/** The 2.x session context as 1.x-shaped `{info, parts}` messages: user and assistant text only. */
export function openCode2ContextMessages(
  context: ReadonlyArray<{ readonly type: string; readonly id: string }>,
) {
  return context.flatMap<{
    readonly info: { readonly id: string; readonly role: "user" | "assistant" };
    readonly parts: ReadonlyArray<{
      readonly id: string;
      readonly type: "text";
      readonly text: string;
    }>;
  }>((entry) => {
    if (entry.type === "user" && "text" in entry && typeof entry.text === "string")
      return [
        {
          info: { id: entry.id, role: "user" as const },
          parts: [{ id: `${entry.id}:text`, type: "text" as const, text: entry.text }],
        },
      ];
    if (entry.type === "assistant" && "content" in entry && Array.isArray(entry.content))
      return [
        {
          info: { id: entry.id, role: "assistant" as const },
          parts: (
            entry.content as ReadonlyArray<{ readonly type: string; readonly text?: string }>
          ).flatMap((part, index) =>
            part.type === "text" && part.text
              ? [{ id: `${entry.id}:${index}`, type: "text" as const, text: part.text }]
              : [],
          ),
        },
      ];
    return [];
  });
}

/** 2.x has no status call; a session is busy when it went busy after it last went idle. */
export function openCode2SessionBusy(session: {
  readonly time: { readonly busy?: number; readonly idle?: number };
}): boolean {
  const { busy, idle } = session.time;
  return busy !== undefined && (idle === undefined || busy > idle);
}

/** True when a 2.x client call failed because the thing asked for does not exist. */
export function isOpenCode2NotFound(cause: unknown): boolean {
  if (!cause || typeof cause !== "object") return false;
  const record = cause as { status?: unknown; response?: { status?: unknown }; _tag?: unknown };
  return (
    record.status === 404 ||
    record.response?.status === 404 ||
    (typeof record._tag === "string" && record._tag.toLowerCase().includes("notfound"))
  );
}
