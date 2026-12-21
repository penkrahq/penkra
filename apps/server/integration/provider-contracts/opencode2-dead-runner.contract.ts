// Real-binary contract: OpenCode 2.x when its session runner dies mid-turn (seen in production
// when the disk filled: "Failed to drain Session ... database or disk is full"). The adapter
// depends on these facts (OpenCodeAdapter interruptTurn and stepTurnByMessageId):
// - the session reads busy and never goes idle, and no failure event is sent;
// - session.interrupt answers 500 "Storage is full" while the disk is full (2.6; Stop reports
//   the failure at once), and `interrupted: false` once there is space (nothing running in
//   this process; Stop ends the turn);
// - the next prompt revives the session, and first closes out the dead step
//   (`session.step.failed` with the dead step's assistantMessageID) before delivering.
// macOS only: a small disk image stands in for a full disk.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import http from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "vitest";
import { makeOpenCode2Client, openCode2SessionBusy } from "../../src/provider/openCode2Client.ts";
import { contractFixture, listen } from "./support.ts";

const PASSWORD = "contract-password";
const chunk = (delta: unknown, finish: string | null = null) =>
  `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: finish }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } })}\n\n`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const run = (command: string, args: string[]) => {
  const result = spawnSync(command, args, { encoding: "utf8" });
  assert.equal(result.status, 0, `${command} ${args.join(" ")}: ${result.stderr}`);
};

it.runIf(process.platform === "darwin")(
  "a runner that dies on a full disk: busy forever, interrupt fails until the disk has space, then answers false, next prompt recovers",
  { timeout: 120_000 },
  async () => {
    const fixture = await contractFixture("opencode");
    const scratch = await mkdtemp(path.join(os.tmpdir(), "penkra-oc-full-"));
    const image = path.join(scratch, "disk.dmg");
    const mount = path.join(scratch, "mnt");
    run("hdiutil", ["create", "-size", "60m", "-fs", "HFS+", "-volname", "ocfull", image]);
    run("hdiutil", ["attach", image, "-nobrowse", "-mountpoint", mount]);
    const model = http.createServer(async (req, res) => {
      let text = "";
      for await (const part of req) text += part;
      const body = JSON.parse(text) as { messages: { role: string; content: unknown }[] };
      const user = JSON.stringify(body.messages.findLast((m) => m.role === "user")?.content ?? "");
      const answered = body.messages.findLast((m) => m.role !== "system")?.role === "tool";
      const fill = user.includes("FILL") && !answered;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.write(chunk({ role: "assistant", content: "" }));
      res.write(
        chunk(
          fill
            ? { tool_calls: [{ index: 0, id: "call_fill", type: "function", function: { name: "fill_disk", arguments: "{}" } }] }
            : { content: user.includes("AGAIN") ? "RECOVERED" : "AFTER_TOOL ".repeat(20000) },
        ),
      );
      res.end(chunk({}, fill ? "tool_calls" : "stop") + "data: [DONE]\n\n");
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
            models: { contract: { name: "contract", tool_call: true, limit: { context: 200000, output: 4096 } } },
          },
        },
      });
      const env = fixture.environment("source", { OPENCODE_CONFIG_CONTENT: config, OPENCODE_SERVER_PASSWORD: PASSWORD });
      env.XDG_DATA_HOME = path.join(mount, "data");
      const filler = path.join(mount, "filler");
      const plugins = path.join(env.XDG_CONFIG_HOME!, "opencode/plugins");
      await mkdir(plugins, { recursive: true });
      // The tool fills the disk to the last byte; OpenCode then cannot record the tool result.
      await writeFile(
        path.join(plugins, "fill.js"),
        `import fs from "node:fs";
export default { id: "fill", setup: async (ctx) => {
  await ctx.tool.transform((tools) => tools.add({ name: "fill_disk", description: "Fill the disk.",
    input: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => { const fd = fs.openSync(${JSON.stringify(filler)}, "w");
      for (const n of [1 << 20, 65536, 4096, 512, 1]) { const b = Buffer.alloc(n); try { for (;;) fs.writeSync(fd, b); } catch {} }
      fs.closeSync(fd); return { content: [{ type: "text", text: "FILLED" }] }; },
    options: { codemode: false } }));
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
        await sleep(250);
      }
      const events: { type: string; data: any }[] = [];
      const controller = new AbortController();
      void (async () => {
        for await (const e of client.api.event.subscribe({ signal: controller.signal })) events.push(e as never);
      })().catch(() => {});
      const session = await client.api.session.create({
        location: client.location,
        model: { providerID: "contract", id: "contract" },
        permissions: [{ action: "*", resource: "*", effect: "allow" }],
      });
      const own = (from = 0) => events.slice(from).filter((e) => e.data?.sessionID === session.id);

      await client.api.session.prompt({ sessionID: session.id, text: "FILL" });
      let deadStepId: string | undefined;
      for (let i = 0; i < 200 && deadStepId === undefined; i++) {
        deadStepId = own().find((e) => e.type === "session.tool.called")?.data.assistantMessageID;
        await sleep(50);
      }
      assert(deadStepId, "The fill tool never ran.");
      await sleep(5000);

      // Dead runner: busy with no end, no failure event; Stop fails at once on the full disk.
      assert.equal(openCode2SessionBusy(await client.api.session.get({ sessionID: session.id })), true);
      assert.deepEqual(
        own().filter((e) => /^session\.(execution\.(succeeded|failed|interrupted)|step\.(ended|failed))$/.test(e.type)),
        [],
      );
      await assert.rejects(client.api.session.interrupt({ sessionID: session.id }), /UnexpectedStatus: 500/);

      // Disk freed: nothing to interrupt, and still stuck until a new prompt, which closes out
      // the dead step first.
      await rm(filler, { force: true });
      await sleep(2000);
      assert.equal((await client.api.session.interrupt({ sessionID: session.id })).interrupted, false);
      assert.equal(openCode2SessionBusy(await client.api.session.get({ sessionID: session.id })), true);
      const before = events.length;
      await client.api.session.prompt({ sessionID: session.id, text: "AGAIN" });
      for (let i = 0; i < 200 && !own(before).some((e) => e.type === "session.execution.succeeded"); i++) await sleep(50);
      const after = own(before).map((e) => e.type);
      const failed = own(before).find((e) => e.type === "session.step.failed");
      assert.equal(failed?.data.assistantMessageID, deadStepId);
      assert(after.indexOf("session.step.failed") < after.indexOf("session.inbox.delivered"), after.join(", "));
      const reply = own(before).find((e) => e.type === "session.text.ended");
      assert.equal(reply?.data.text, "RECOVERED");
      assert.notEqual(reply?.data.assistantMessageID, deadStepId);
      assert(after.includes("session.execution.succeeded"), after.join(", "));
      controller.abort();
    } finally {
      model.close();
      spawnSync("hdiutil", ["detach", mount, "-force"]);
      await rm(scratch, { recursive: true, force: true });
    }
  },
);
