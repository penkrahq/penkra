// Real-binary contract for OpenCode 2.x: the facts the adapter depends on, driven by a
// deterministic OpenAI-compatible model server. Run by `providers:bump opencode`.
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { it } from "vitest";
import {
  makeOpenCode2Client,
  openCode2ContextMessages,
  runOpenCode2Prompt,
  type OpenCode2Client,
} from "../../src/provider/openCode2Client.ts";
import { contractFixture, listen } from "./support.ts";
import { OPENCODE_REMOVE_TOOLS_SOURCE } from "../../src/provider/openCodeGatewayPlugin.ts";

const PASSWORD = "contract-password";

function chunk(delta: unknown, finish: string | null = null, usage?: unknown) {
  return `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`;
}
function toolCall(name: string, args: unknown) {
  return { tool_calls: [{ index: 0, id: `call_${name}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] };
}

it("serves sessions, tools, forms, interrupts, failures and transfer as the adapter expects", async () => {
  const fixture = await contractFixture("opencode");
  let blocked!: () => void;
  const blockStarted = new Promise<void>((resolve) => (blocked = resolve));
  const requestBodies: string[] = [];
  const model = http.createServer(async (req, res) => {
    let text = "";
    for await (const part of req) text += part;
    requestBodies.push(text);
    const body = JSON.parse(text) as { messages: { role: string; content: unknown }[] };
    const user = JSON.stringify(body.messages.findLast((m) => m.role === "user")?.content ?? "");
    const answered = body.messages.some((m) => m.role === "tool");
    if (user.includes("IMAGE_CONTRACT")) {
      const sawImage = /image_url|data:image\/png/.test(user);
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(chunk({ role: "assistant", content: sawImage ? "IMAGE_SEEN" : "NO_IMAGE" }));
      res.end(chunk({}, "stop", { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }) + "data: [DONE]\n\n");
      return;
    }
    if (user.includes("FAIL_CONTRACT")) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: "Contract request rejected", type: "invalid_request_error" } }));
      return;
    }
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    res.flushHeaders();
    if (user.includes("BLOCK_CONTRACT")) return blocked();
    const delta = answered
      ? { content: "CONTRACT_DONE" }
      : user.includes("QUESTION_CONTRACT")
        ? toolCall("question", { questions: [{ header: "Choice", question: "Choose a color", options: [{ label: "Blue", description: "Use blue" }], multiple: false }] })
        : user.includes("MOVE_TOOL_CONTRACT")
          ? toolCall("execute", { code: `return await tools.opencode.session.move({ directory: ${JSON.stringify(path.join(fixture.root, "agent-moved"))} });` })
        : user.includes("TOOL_CONTRACT")
          ? toolCall("contract_probe", {})
          : { content: "CONTRACT_DONE" };
    res.write(chunk({ role: "assistant", content: "" }));
    res.write(chunk(delta));
    res.end(chunk({}, "tool_calls" in delta ? "tool_calls" : "stop", { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }) + "data: [DONE]\n\n");
  });
  try {
    const upstream = await listen(model);
    const config = JSON.stringify({
      model: "contract/contract",
      small_model: "contract/contract",
      enabled_providers: ["contract"],
      provider: {
        contract: {
          npm: "@ai-sdk/openai-compatible",
          name: "Contract",
          options: { baseURL: `${upstream}/v1`, apiKey: "contract-only" },
          // 200k: at 32k OpenCode 2.5.1 auto-compacts before sending even a 1x1 image.
          models: { contract: { name: "contract", tool_call: true, limit: { context: 200000, output: 4096 } } },
        },
      },
    });
    const start = async (name: string) => {
      const env = fixture.environment(name, { OPENCODE_CONFIG_CONTENT: config, OPENCODE_SERVER_PASSWORD: PASSWORD });
      // A directory plugin, loaded the way Penkra installs its gateway tool.
      const plugins = path.join(env.XDG_CONFIG_HOME!, "opencode/plugins");
      await mkdir(plugins, { recursive: true });
      await writeFile(
        path.join(plugins, "contract.js"),
        `export default { id: "contract", setup: async (ctx) => {
          await ctx.tool.transform((tools) => tools.add({ name: "contract_probe", description: "Contract probe.",
            input: { type: "object", properties: {}, additionalProperties: false },
            execute: async (_input, c) => ({ content: [{ type: "text", text: "PROBE:" + c.sessionID }] }),
            options: { codemode: false } }));
          await ctx.session.hook("context", (r) => { r.system.push({ type: "text", text: "CONTRACT_SYSTEM" }); });
          if (process.env.CONTRACT_REMOVE_TOOLS !== "0") await ctx.tool.transform((tools) => { ${OPENCODE_REMOVE_TOOLS_SOURCE} });
        } };`,
      );
      const server = await fixture.startServer(
        ["serve", "--port", "0", "--hostname", "127.0.0.1"],
        fixture.root,
        env,
        /server listening on (http:\/\/[^\s]+)/,
      );
      const client = makeOpenCode2Client({ baseUrl: server.origin, directory: fixture.root, username: "opencode", password: PASSWORD });
      for (let i = 0; ; i++) {
        const models = (await client.api.model.list({ location: client.location })).data;
        if (models.some((m: { providerID: string }) => m.providerID === "contract")) break;
        assert(i < 60, "The contract model never appeared in the catalog.");
        await new Promise((r) => setTimeout(r, 250));
      }
      return { server, client };
    };
    const { client } = await start("source");
    const events: { type: string; data: any }[] = [];
    const controller = new AbortController();
    void (async () => {
      for await (const e of client.api.event.subscribe({ signal: controller.signal })) events.push(e as never);
    })().catch(() => {});
    const waitFor = async (predicate: (e: { type: string; data: any }) => boolean) => {
      for (let i = 0; i < 400; i++) {
        const found = events.find(predicate);
        if (found) return found;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw new Error(`Event never arrived. Seen: ${events.map((e) => e.type).join(", ")}`);
    };
    const create = (c: OpenCode2Client = client) =>
      c.api.session.create({
        location: c.location,
        model: { providerID: "contract", id: "contract" },
        permissions: [{ action: "*", resource: "*", effect: "allow" }],
      });

    // A plain turn: the prompt id is the delivered inbox id; the reply is read back.
    const plain = await create();
    assert.equal(await runOpenCode2Prompt(client, { sessionID: plain.id, text: "PLAIN" }), "CONTRACT_DONE");
    await waitFor((e) => e.type === "session.inbox.delivered" && e.data.sessionID === plain.id);
    await waitFor((e) => e.type === "session.execution.succeeded" && e.data.sessionID === plain.id);

    // Session instructions entries: a string value reaches the model on every turn (Penkra's
    // host policy and folder rules live here so they survive compaction).
    const instructed = await create();
    await client.api.experimental.session.instructions.entry.put({
      sessionID: instructed.id,
      key: "penkra",
      value: "INSTRUCTIONS_CONTRACT_MARKER",
    });
    const bodiesBefore = requestBodies.length;
    assert.equal(await runOpenCode2Prompt(client, { sessionID: instructed.id, text: "PLAIN" }), "CONTRACT_DONE");
    const sent = requestBodies.slice(bodiesBefore).join("\n");
    assert.match(sent, /INSTRUCTIONS_CONTRACT_MARKER/);
    const firstUser = (JSON.parse(requestBodies.at(-1)!) as { messages: { role: string; content: unknown }[] }).messages.find((m) => m.role === "user");
    assert.doesNotMatch(JSON.stringify(firstUser?.content ?? ""), /INSTRUCTIONS_CONTRACT_MARKER/);
    const listed = await client.api.experimental.session.instructions.entry.list({ sessionID: instructed.id });
    assert.deepEqual(listed.map((e: { key: unknown }) => e.key), ["penkra"]);

    // A plugin tool: named by tool.input.started, runs with the native sessionID.
    const tooled = await create();
    assert.equal(await runOpenCode2Prompt(client, { sessionID: tooled.id, text: "TOOL_CONTRACT" }), "CONTRACT_DONE");
    await waitFor((e) => e.type === "session.tool.input.started" && e.data.sessionID === tooled.id && e.data.name === "contract_probe");
    const success = await waitFor((e) => e.type === "session.tool.success" && e.data.sessionID === tooled.id);
    assert.equal(success.data.content[0].text, `PROBE:${tooled.id}`);

    // A question becomes a form; replying resumes the turn.
    const asking = await create();
    const answering = runOpenCode2Prompt(client, { sessionID: asking.id, text: "QUESTION_CONTRACT" });
    const form = await waitFor((e) => e.type === "form.created" && e.data.form.sessionID === asking.id);
    assert.deepEqual((await client.api.session.form.list({ sessionID: asking.id })).map((f: { id: string }) => f.id), [form.data.form.id]);
    await client.api.session.form.reply({ sessionID: asking.id, formID: form.data.form.id, answer: { [form.data.form.fields[0].key]: form.data.form.fields[0].options?.[0]?.value ?? "Blue" } } as never);
    assert.equal(await answering, "CONTRACT_DONE");

    // An interrupt ends a blocked turn without stopping the shared server.
    const blocking = await create();
    await client.api.session.prompt({ sessionID: blocking.id, text: "BLOCK_CONTRACT" });
    await blockStarted;
    // `interrupted` says whether an execution was running; the adapter ends the turn itself on false
    // (a runner that died, e.g. on a full disk, leaves the session busy with nothing to interrupt).
    assert.equal((await client.api.session.interrupt({ sessionID: blocking.id })).interrupted, true);
    await waitFor((e) => e.type === "session.execution.interrupted" && e.data.sessionID === blocking.id);
    assert.equal((await client.api.session.interrupt({ sessionID: blocking.id })).interrupted, false);

    // A rejected model request fails the turn.
    const failing = await create();
    await assert.rejects(runOpenCode2Prompt(client, { sessionID: failing.id, text: "FAIL_CONTRACT" }));
    await waitFor((e) => e.type === "session.execution.failed" && e.data.sessionID === failing.id);
    assert.equal(await runOpenCode2Prompt(client, { sessionID: plain.id, text: "STILL_SERVING" }), "CONTRACT_DONE");

    // An attached image reaches the model, sent the way the adapter attaches files.
    const imagePath = path.join(fixture.root, "contract.png");
    await writeFile(
      imagePath,
      Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
    );
    const seeing = await create();
    assert.equal(
      await runOpenCode2Prompt(client, { sessionID: seeing.id, text: "IMAGE_CONTRACT", files: [{ path: imagePath, name: "contract.png" }] }),
      "IMAGE_SEEN",
    );

    // Rollback, as rollbackThread does it: stage a revert at the dropped user message, commit.
    const rolling = await create();
    assert.equal(await runOpenCode2Prompt(client, { sessionID: rolling.id, text: "KEEP_TURN" }), "CONTRACT_DONE");
    assert.equal(await runOpenCode2Prompt(client, { sessionID: rolling.id, text: "DROP_TURN" }), "CONTRACT_DONE");
    const rollingUsers = (await client.api.session.context({ sessionID: rolling.id })).filter(
      (entry: { type: string }) => entry.type === "user",
    );
    await client.api.session.revert.stage({ sessionID: rolling.id, messageID: rollingUsers.at(-1)!.id });
    await client.api.session.revert.commit({ sessionID: rolling.id });
    const rolledText = JSON.stringify(await client.api.session.context({ sessionID: rolling.id }));
    assert(rolledText.includes("KEEP_TURN") && !rolledText.includes("DROP_TURN"), rolledText);
    assert.equal(await runOpenCode2Prompt(client, { sessionID: rolling.id, text: "AFTER_ROLLBACK" }), "CONTRACT_DONE");

    // Compaction, as compactThread does it: queued like a message, ends with compaction.ended.
    await client.api.session.compact({ sessionID: rolling.id });
    const compacted = await waitFor(
      (e) => e.type.startsWith("session.compaction.") && e.type !== "session.compaction.started" && e.type !== "session.compaction.delta" && e.data.sessionID === rolling.id,
    );
    // The contract model can't write OpenCode's summary template, so this compaction fails.
    // The adapter relies on the failure arriving as its own event, with a message, even
    // though the execution itself still ends "succeeded".
    assert.equal(compacted.type, "session.compaction.failed", JSON.stringify(compacted.data));
    assert.equal(typeof compacted.data.error?.message, "string");
    await waitFor((e) => e.type === "session.compaction.started" && e.data.sessionID === rolling.id);

    // Directory move, as startSession does on resume: a session is bound to the directory it
    // was created in; after a restart, prompts fail once that directory is deleted, and
    // session.move rebinds it with its history.
    const worktree = path.join(fixture.root, "worktree-gone");
    await mkdir(worktree, { recursive: true });
    const inWorktree = makeOpenCode2Client({ baseUrl: client.baseUrl, directory: worktree, username: "opencode", password: PASSWORD });
    const bound = await create(inWorktree);
    assert.equal((await client.api.session.get({ sessionID: bound.id })).location.directory, worktree);
    assert.equal(await runOpenCode2Prompt(inWorktree, { sessionID: bound.id, text: "BEFORE_MOVE" }), "CONTRACT_DONE");
    await rm(worktree, { recursive: true, force: true });
    // A fresh server on the same storage, as after a Penkra session restart.
    const { client: restarted } = await start("source");
    await assert.rejects(runOpenCode2Prompt(restarted, { sessionID: bound.id, text: "WHILE_GONE" }), /Location not found/);
    await restarted.api.session.move({ sessionID: bound.id, directory: fixture.root });
    assert.equal((await restarted.api.session.get({ sessionID: bound.id })).location.directory, fixture.root);
    assert.equal(await runOpenCode2Prompt(restarted, { sessionID: bound.id, text: "AFTER_MOVE" }), "CONTRACT_DONE");
    const movedText = JSON.stringify(await restarted.api.session.context({ sessionID: bound.id }));
    assert(movedText.includes("BEFORE_MOVE") && movedText.includes("AFTER_MOVE"), movedText);

    // The agent cannot move its own session: Penkra's plugin removes OpenCode's built-in
    // opencode.session.move (OPENCODE_REMOVE_TOOLS_SOURCE), so the call fails and the
    // session stays where Penkra put it.
    await mkdir(path.join(fixture.root, "agent-moved"), { recursive: true });
    const pinned = await create();
    await runOpenCode2Prompt(client, { sessionID: pinned.id, text: "MOVE_TOOL_CONTRACT" });
    const pinnedAt = (await client.api.session.get({ sessionID: pinned.id })).location.directory;
    const moveCall = JSON.stringify(await client.api.session.context({ sessionID: pinned.id }));
    if (process.env.CONTRACT_REMOVE_TOOLS === "0") {
      assert.equal(pinnedAt, path.join(fixture.root, "agent-moved"), moveCall);
    } else {
      assert.equal(pinnedAt, fixture.root, moveCall);
      assert(!moveCall.includes('"location-switched"'), moveCall);
    }

    // Transfer: export from one server, import into another with separate storage.
    const exported = await client.api.experimental.session.export({ sessionID: plain.id });
    const { client: target } = await start("target");
    await target.api.experimental.session.import(exported as never);
    const texts = (messages: ReturnType<typeof openCode2ContextMessages>) =>
      messages.flatMap((m) => m.parts.flatMap((p: { type: string; text?: string }) => (p.type === "text" ? [p.text] : [])));
    const before = texts(openCode2ContextMessages(await client.api.session.context({ sessionID: plain.id })));
    const after = texts(openCode2ContextMessages(await target.api.session.context({ sessionID: plain.id })));
    assert.deepEqual(after, before);
    assert(before.includes("STILL_SERVING"));
    controller.abort();
  } finally {
    model.closeAllConnections();
    model.close();
    await fixture.close();
  }
});

it("announces every catalog change after the event handshake", async () => {
  // Penkra subscribes before it reads the catalog, waits for `server.connected`, and reloads
  // on these events. A fresh server fills its catalog after it starts listening, so a read
  // right after the handshake can be partial; it must then be followed by one of them.
  const fixture = await contractFixture("opencode");
  const config = JSON.stringify({
    enabled_providers: ["contract"],
    provider: {
      contract: {
        npm: "@ai-sdk/openai-compatible",
        name: "Contract",
        options: { baseURL: "http://127.0.0.1:9/v1", apiKey: "contract-only" },
        models: { contract: { name: "contract", limit: { context: 200000, output: 4096 } } },
      },
    },
  });
  const env = fixture.environment("catalog", { OPENCODE_CONFIG_CONTENT: config, OPENCODE_SERVER_PASSWORD: PASSWORD });
  const server = await fixture.startServer(
    ["serve", "--port", "0", "--hostname", "127.0.0.1"],
    fixture.root,
    env,
    /server listening on (http:\/\/[^\s]+)/,
  );
  const client = makeOpenCode2Client({ baseUrl: server.origin, directory: fixture.root, username: "opencode", password: PASSWORD });
  const events: string[] = [];
  let connected!: () => void;
  const handshake = new Promise<void>((resolve) => (connected = resolve));
  const controller = new AbortController();
  void (async () => {
    for await (const e of client.api.event.subscribe({ signal: controller.signal })) {
      events.push(e.type);
      if (e.type === "server.connected") connected();
    }
  })().catch(() => {});
  try {
    await handshake;
    assert.equal(events[0], "server.connected", "The handshake is the first event.");
    const complete = async () => {
      const [providers, models] = await Promise.all([
        client.api.provider.list({ location: client.location }),
        client.api.model.list({ location: client.location }),
      ]);
      return (
        providers.data.some((p: { id: string }) => p.id === "contract") &&
        models.data.some((m: { providerID: string }) => m.providerID === "contract")
      );
    };
    const seen = events.length;
    if (!(await complete())) {
      for (let i = 0; ; i++) {
        const announced = events
          .slice(seen)
          .some((type) => ["provider.updated", "model.updated", "integration.updated"].includes(type));
        if (announced && (await complete())) break;
        assert(i < 200, `The catalog changed without an event. Seen: ${events.join(", ")}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    }
  } finally {
    controller.abort();
  }
});
