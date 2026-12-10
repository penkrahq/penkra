// Real-binary contract for OpenCode 2.x: the facts the adapter depends on, driven by a
// deterministic OpenAI-compatible model server. Run by `providers:bump opencode`.
import assert from "node:assert/strict";
import http from "node:http";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { it } from "vitest";
import {
  makeOpenCode2Client,
  openCode2ContextMessages,
  runOpenCode2Prompt,
  type OpenCode2Client,
} from "../../src/provider/openCode2Client.ts";
import { contractFixture, listen } from "./support.ts";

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
  const model = http.createServer(async (req, res) => {
    let text = "";
    for await (const part of req) text += part;
    const body = JSON.parse(text) as { messages: { role: string; content: unknown }[] };
    const user = JSON.stringify(body.messages.findLast((m) => m.role === "user")?.content ?? "");
    const answered = body.messages.some((m) => m.role === "tool");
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
          models: { contract: { name: "contract", tool_call: true, limit: { context: 32000, output: 4096 } } },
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
    await client.api.session.interrupt({ sessionID: blocking.id });
    await waitFor((e) => e.type === "session.execution.interrupted" && e.data.sessionID === blocking.id);

    // A rejected model request fails the turn.
    const failing = await create();
    await assert.rejects(runOpenCode2Prompt(client, { sessionID: failing.id, text: "FAIL_CONTRACT" }));
    await waitFor((e) => e.type === "session.execution.failed" && e.data.sessionID === failing.id);
    assert.equal(await runOpenCode2Prompt(client, { sessionID: plain.id, text: "STILL_SERVING" }), "CONTRACT_DONE");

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
