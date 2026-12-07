// Scratch end-to-end: the real OpenCodeAdapter + OpenCodeRuntime driving the real 2.4.5 binary
// against a mock model. Not part of the kept suite (AGENTS: P36); evidence for the migration.
import * as NodeServices from "@effect/platform-node/NodeServices";
import { mkdtempSync, mkdirSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { ThreadId } from "@penkra/contracts";
import { Effect, Layer, Stream } from "effect";
import { expect, it } from "vitest";
import { ServerConfig } from "../../src/config.ts";
import * as NodeSqliteClient from "../../src/persistence/NodeSqliteClient.ts";
import { runMigrations } from "../../src/persistence/Migrations.ts";
import { makeAgentGatewaySessionRegistry } from "../../src/agentGateway/Layers/AgentGatewaySessionRegistry.ts";
import { AgentGatewayToolBridge } from "../../src/agentGateway/Services/AgentGatewayToolBridge.ts";
import { PENKRA_EXEC_COMMAND_NAME, PENKRA_EXEC_COMMAND_DESCRIPTION, PENKRA_EXEC_COMMAND_INPUT_SCHEMA } from "../../src/agentGateway/hostToolContract.ts";
import type { AgentGatewayCredentialsShape } from "../../src/agentGateway/Services/AgentGatewayCredentials.ts";
import { PENKRA_MCP_SERVER_INSTRUCTIONS_MARKER } from "../../src/agentGateway/harnessPolicy.ts";
import { OpenCodeAdapter } from "../../src/provider/Services/OpenCodeAdapter.ts";
import { makeOpenCodeAdapterLive } from "../../src/provider/Layers/OpenCodeAdapter.ts";

const BIN = process.env.OC2_BIN ?? path.join(os.homedir(), "Penkra/.penkra/scratch/oc2-bin/bin/opencode");
const chunk = (delta: unknown, fin?: string, usage?: unknown) => `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: fin ?? null }], ...(usage ? { usage } : {}) })}\n\n`;
const usage = { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 };

function gatewayCredentials(url: string): AgentGatewayCredentialsShape {
  const registry = makeAgentGatewaySessionRegistry();
  const owner = new Map<string, string>();
  const credentials: AgentGatewayCredentialsShape = {
    mcpEndpointUrl: url,
    processes: registry.processes,
    setListeningPort: () => undefined,
    issueSessionToken: (threadId, provider, generation) => { const t = registry.issue(threadId, provider, generation).token; owner.set(t, threadId); return t; },
    verifySessionToken: (t) => owner.get(t) ?? null,
    verifySession: registry.verify,
    bindWriteAuthority: registry.bindWriteAuthority,
    beginTurn: registry.beginTurn,
    endTurn: registry.endTurn,
    endSession: registry.endSession,
    verifyWriteAuthority: registry.verifyWriteAuthority,
    revokeSessionToken: (t) => { owner.delete(t); registry.revoke(t); },
    connectionForThread: (threadId, provider, generation) => ({ url: credentials.mcpEndpointUrl, bearerToken: credentials.issueSessionToken(threadId, provider, generation) }),
    stdioProxy: { command: process.execPath, args: [] },
  };
  return credentials;
}

it("drives a multi-step tool turn, steers it natively, and interrupts the next one", async () => {
  const gateway = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { const j = JSON.parse(b || "{}"); res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ jsonrpc: "2.0", id: j.id, result: j.method === "initialize" ? { instructions: PENKRA_MCP_SERVER_INSTRUCTIONS_MARKER + " fake" } : { content: [{ type: "text", text: "ok" }] } })); }); });
  await new Promise<void>((r) => gateway.listen(0, "127.0.0.1", r));
  const gatewayUrl = `http://127.0.0.1:${(gateway.address() as any).port}/gateway`;
  const upstream: string[][] = [];
  const model = http.createServer((req, res) => {
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
      const j = JSON.parse(b || "{}");
      const users = (j.messages ?? []).filter((m: any) => m.role === "user").map((m: any) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
      upstream.push(users);
      const last = (j.messages ?? []).at(-1) ?? {};
      res.writeHead(200, { "content-type": "text/event-stream" });
      if (users.at(-1)?.includes("HANG")) { res.write(chunk({ role: "assistant", content: "" })); res.write(chunk({ content: "thinking" })); return; }
      if (last.role !== "tool" && users.some((u: string) => /TOOL/.test(u)) && !users.some((u: string) => /STEERED/.test(u))) {
        res.write(chunk({ role: "assistant", content: "" }));
        res.write(chunk({ tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: "shell", arguments: JSON.stringify({ command: "sleep 2; echo hello", description: "slow" }) } }] }));
        res.write(chunk({}, "tool_calls", usage)); return res.end("data: [DONE]\n\n");
      }
      res.write(chunk({ role: "assistant", content: "" })); res.write(chunk({ content: users.some((u: string) => /STEERED/.test(u)) ? "saw steer" : "done" })); res.write(chunk({}, "stop", usage)); res.end("data: [DONE]\n\n");
    });
  });
  await new Promise<void>((r) => model.listen(0, "127.0.0.1", r));
  const up = `http://127.0.0.1:${(model.address() as any).port}`;
  const root = mkdtempSync(path.join(os.tmpdir(), "oc2-adapter-"));
  const work = path.join(root, "work"); mkdirSync(work);
  const profileRoot = path.join(root, "profile"); mkdirSync(profileRoot);
  const providerConfig = JSON.stringify({ model: "contract/contract", provider: { contract: { npm: "@ai-sdk/openai-compatible", name: "Contract", options: { baseURL: up + "/v1", apiKey: "x" }, models: { contract: { name: "contract", limit: { context: 32000, output: 4096 } } } } } });
  const threadId = ThreadId.make("e2e-thread");
  const managedLaunch = {
    binaryPath: BIN,
    profileRoot,
    nativeStateRoot: path.join(root, "native"),
    assertCurrentCredentials: Effect.void,
    isolationKey: "e2e",
    connectionId: null,
    childEnvironment: (base: NodeJS.ProcessEnv) => ({ ...base, HOME: path.join(root, "home"), XDG_CONFIG_HOME: path.join(profileRoot, "xdg-config"), XDG_DATA_HOME: path.join(profileRoot, "xdg-data"), XDG_STATE_HOME: path.join(profileRoot, "xdg-state"), XDG_CACHE_HOME: path.join(profileRoot, "xdg-cache"), OPENCODE_DB: path.join(profileRoot, "opencode.db") }),
  };
  const layer = makeOpenCodeAdapterLive({
    agentGatewayCredentials: gatewayCredentials(gatewayUrl),
    loadSharedMcpConfig: async () => providerConfig,
  }).pipe(
    Layer.provide(Layer.succeed(AgentGatewayToolBridge, {
      install: () => undefined,
      requireSurface: () => ({ definitions: [{ name: PENKRA_EXEC_COMMAND_NAME, description: PENKRA_EXEC_COMMAND_DESCRIPTION, inputSchema: PENKRA_EXEC_COMMAND_INPUT_SCHEMA }], invoke: async () => { throw new Error("unused"); } }),
    })),
    Layer.provideMerge(NodeSqliteClient.layerMemory()),
    Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "oc2-adapter-e2e-" })),
    Layer.provideMerge(NodeServices.layer),
  );
  const events: any[] = [];
  const result = await Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        yield* runMigrations();
        const adapter = yield* OpenCodeAdapter;
        yield* Stream.runForEach(adapter.streamEvents, (e) => Effect.sync(() => { events.push(e); })).pipe(Effect.forkScoped);
        yield* adapter.startSession({ provider: "opencode", threadId, runtimeMode: "full-access", cwd: work, managedLaunch, modelSelection: { provider: "opencode", model: "contract/contract" } } as any);
        const first = yield* adapter.sendTurn({ threadId, input: "TOOL please", attachments: [], modelSelection: { provider: "opencode", model: "contract/contract" } });
        yield* Effect.sleep("1200 millis");
        const steered = yield* adapter.steerTurn!({ threadId, input: "STEERED now", attachments: [], modelSelection: { provider: "opencode", model: "contract/contract" } } as any);
        yield* Effect.sleep("6000 millis");
        const second = yield* adapter.sendTurn({ threadId, input: "HANG forever", attachments: [], modelSelection: { provider: "opencode", model: "contract/contract" } });
        yield* Effect.sleep("1500 millis");
        yield* adapter.interruptTurn(threadId, second.turnId);
        yield* Effect.sleep("800 millis");
        yield* adapter.stopAll();
        return { first, steered, second };
      }),
    ).pipe(Effect.provide(layer)),
  );
  model.close(); gateway.close();
  const kinds = events.map((e) => e.type);
  console.log("EVENT KINDS", kinds.join(" "));
  for (const e of events.filter((x) => x.type === "runtime.error" || (x.type === "turn.completed" && x.payload?.state === "failed"))) console.log("ERR", JSON.stringify(e.payload).slice(0, 600));
  const completed = events.filter((e) => e.type === "turn.completed").map((e) => [String(e.turnId) === String(result.first.turnId) ? "first" : "second", e.payload?.state]);
  const aborted = events.filter((e) => e.type === "turn.aborted").map((e) => String(e.turnId) === String(result.second.turnId) ? "second" : "other");
  const text = events.filter((e) => e.type === "content.delta" || (e.type === "item.completed" && e.payload?.itemType === "assistant_message")).map((e) => e.payload?.delta ?? e.payload?.detail).filter(Boolean);
  console.log("RESULT", JSON.stringify({ completed, aborted, text, steeredTurn: String(result.steered.turnId) === String(result.first.turnId) }));
  expect(String(result.steered.turnId)).toBe(String(result.first.turnId));
  expect(kinds).toContain("turn.steered");
  expect(completed).toEqual([["first", "completed"]]);
  expect(text.join("")).toContain("saw steer");
  expect(aborted).toEqual(["second"]);
});
