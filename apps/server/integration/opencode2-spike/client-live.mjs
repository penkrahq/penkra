// Live check of the OpenCode 2 compat client against a real 2.4.5 binary.
// usage: bun client-live.mjs <dir with bin/ home/ work/>
import http from "node:http";
import { spawn } from "node:child_process";
import { createOpenCodeV2Client } from "../../src/provider/openCodeV2/client.ts";
const D = process.argv[2];
const chunk = (delta, fin, usage) =>
  `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: fin ?? null }], ...(usage ? { usage } : {}) })}\n\n`;
const usage = { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 };
const requests = [];
const model = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", async () => {
    const j = JSON.parse(b || "{}");
    requests.push(j);
    const last = (j.messages || []).at(-1) || {};
    const users = (j.messages || [])
      .filter((m) => m.role === "user")
      .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
    res.writeHead(200, { "content-type": "text/event-stream" });
    if (JSON.stringify(j).includes("## Next Move")) {
      const summary =
        "## Objective\n- test\n## Requirements\n- (none)\n## Decisions\n- (none)\n## Work State\n### Completed\n- (none)\n### Active\n- (none)\n### Blocked\n- (none)\n## Next Move\n1. (none)\n## Relevant Files\n- (none)\n## Important Context\n- (none)";
      res.write(chunk({ role: "assistant", content: "" }));
      res.write(chunk({ content: summary }));
      res.write(chunk({}, "stop", usage));
      return res.end("data: [DONE]\n\n");
    }
    if (
      last.role !== "tool" &&
      users.some((u) => /TOOL/.test(u)) &&
      !users.some((u) => /STEERED/.test(u))
    ) {
      res.write(chunk({ role: "assistant", content: "" }));
      res.write(
        chunk({
          tool_calls: [
            {
              index: 0,
              id: "call_1",
              type: "function",
              function: {
                name: "shell",
                arguments: JSON.stringify({ command: "sleep 2; echo hello", description: "slow" }),
              },
            },
          ],
        }),
      );
      res.write(chunk({}, "tool_calls", usage));
      return res.end("data: [DONE]\n\n");
    }
    res.write(chunk({ role: "assistant", content: "" }));
    res.write(chunk({ content: users.some((u) => /STEERED/.test(u)) ? "saw steer" : "done" }));
    res.write(chunk({}, "stop", usage));
    res.end("data: [DONE]\n\n");
  });
});
await new Promise((r) => model.listen(0, "127.0.0.1", r));
const up = `http://127.0.0.1:${model.address().port}`;
const env = {
  ...process.env,
  HOME: D + "/home",
  XDG_CONFIG_HOME: D + "/home/.config",
  XDG_DATA_HOME: D + "/home/.local/share",
  XDG_STATE_HOME: D + "/home/.local/state",
  XDG_CACHE_HOME: D + "/home/.cache",
  OPENCODE_SERVER_PASSWORD: "pw",
  OPENCODE_CONFIG_CONTENT: JSON.stringify({
    model: "contract/contract",
    provider: {
      contract: {
        npm: "@ai-sdk/openai-compatible",
        name: "Contract",
        options: { baseURL: up + "/v1", apiKey: "x" },
        models: { contract: { name: "contract", limit: { context: 32000, output: 4096 } } },
      },
    },
    permission: { "*": "allow" },
  }),
};
const port = 5000 + Math.floor(Math.random() * 1000);
const srv = spawn(
  D + "/bin/opencode",
  ["serve", "--hostname", "127.0.0.1", "--port", String(port)],
  { cwd: D + "/work", env },
);
let out = "";
srv.stdout.on("data", (d) => (out += d));
srv.stderr.on("data", (d) => (out += d));
for (let i = 0; i < 100 && !/listening/.test(out); i++)
  await new Promise((r) => setTimeout(r, 100));
const fail = (m) => {
  console.error("FAIL", m);
  srv.kill();
  model.close();
  process.exit(1);
};
const client = createOpenCodeV2Client({
  baseUrl: `http://127.0.0.1:${port}`,
  password: "pw",
  directory: D + "/work",
});
const sub = await client.event.subscribe(undefined, {});
const seen = [];
(async () => {
  for await (const e of sub.stream) seen.push(e);
})();
await new Promise((r) => setTimeout(r, 300));
const created = await client.session.create({
  title: "live",
  model: { providerID: "contract", id: "contract" },
  permission: [{ permission: "*", pattern: "*", action: "allow" }],
});
const sessionID = created.data.id;
const got = await client.session.get({ sessionID });
if (!got.data.permission?.length) fail("permissions not mapped back " + JSON.stringify(got.data));
const first = client.newMessageId();
await client.session.promptAsync({
  sessionID,
  messageID: first,
  parts: [{ type: "text", text: "TOOL please" }],
});
await new Promise((r) => setTimeout(r, 700));
const status = await client.session.status();
if (status.data[sessionID]?.type !== "busy") fail("expected busy " + JSON.stringify(status));
const steerId = client.newMessageId();
await client.session.promptAsync({
  sessionID,
  messageID: steerId,
  delivery: "steer",
  parts: [{ type: "text", text: "STEERED now" }],
});
await new Promise((r) => setTimeout(r, 6000));
const types = seen.map((e) => e.type);
const idles = types.filter((t) => t === "session.idle").length;
const busy = seen.filter(
  (e) => e.type === "session.status" && e.properties.status.type === "busy",
).length;
const observed = seen.filter((e) => e.type === "message.updated").map((e) => e.properties.info.id);
const text = seen.filter((e) => e.type === "session.next.text.ended").map((e) => e.properties.text);
console.log(
  JSON.stringify({
    idles,
    busy,
    observed: observed.map((i) => (i === first ? "first" : i === steerId ? "steer" : i)),
    text,
    modelRequests: requests.length,
  }),
);
if (!observed.includes(first) || !observed.includes(steerId)) fail("prompt ids not observed");
if (idles !== 1) fail("expected ONE run (steered inside it), saw idles=" + idles);
if (!text.includes("saw steer")) fail("model did not see steered message");
const msgs = await client.session.messages({ sessionID });
console.log("messages", msgs.data.map((m) => m.info.role + ":" + m.info.type).join(","));
import("../../src/provider/opencodeRuntime.ts").then(() => {});
const { buildOpenCodePermissionRules } = await import("../../src/provider/opencodeRuntime.ts");
const { openCodeSessionRulesEnforce } = await import("../../src/provider/opencodeRuntime.ts").catch(
  () => ({}),
);
for (const mode of ["full-access", "approval-required"]) {
  const expected = buildOpenCodePermissionRules(mode);
  const s2 = await client.session.create({ title: "rules " + mode });
  await client.session.update({ sessionID: s2.data.id, permission: expected });
  const back = await client.session.get({ sessionID: s2.data.id });
  console.log(
    mode,
    "expected",
    expected.length,
    "actual",
    back.data.permission?.length,
    JSON.stringify(back.data.permission?.slice(-3)),
  );
  const norm = (r) => JSON.stringify(r.map((x) => [x.permission, x.pattern, x.action]));
  if (
    norm(expected) !== norm(back.data.permission ?? []) &&
    !norm(back.data.permission ?? []).includes(norm(expected).slice(1, -1))
  )
    fail("rules not round-tripped for " + mode);
}
const gen = await client.session.create({
  title: "gen",
  model: { providerID: "contract", id: "contract" },
  permission: [{ permission: "*", pattern: "*", action: "deny" }],
});
const reply = await client.session.prompt({
  sessionID: gen.data.id,
  model: { providerID: "contract", modelID: "contract" },
  parts: [{ type: "text", text: "say something" }],
});
console.log(
  "prompt reply",
  JSON.stringify(reply.data.parts.map((p) => p.text)),
  "err",
  JSON.stringify(reply.data.info.error ?? null),
);
if (!reply.data.parts.some((p) => p.type === "text" && p.text.length > 0))
  fail("blocking prompt returned no text");
const compacted = await client.session.summarize({
  sessionID,
  providerID: "contract",
  modelID: "contract",
});
const afterCompaction = await client.session.messages({ sessionID });
console.log(
  "compaction",
  compacted.data,
  JSON.stringify(
    afterCompaction.data
      .filter((e) => e.info.summary)
      .map((e) => [e.info.id.slice(0, 8), e.parts.map((p) => p.text)]),
  ),
);
if (compacted.data !== true || !afterCompaction.data.some((e) => e.info.summary === true))
  fail("compaction summary not visible");
const rv = await client.session.create({
  title: "rv",
  model: { providerID: "contract", id: "contract" },
  permission: [{ permission: "*", pattern: "*", action: "deny" }],
});
for (const t of ["one", "two", "three"])
  await client.session.prompt({
    sessionID: rv.data.id,
    model: { providerID: "contract", modelID: "contract" },
    parts: [{ type: "text", text: t }],
  });
const full = await client.session.messages({ sessionID: rv.data.id });
const assistants = full.data.filter((e) => e.info.role === "assistant");
await client.session.revert({ sessionID: rv.data.id, messageID: assistants[1].info.id });
const trimmed = await client.session.messages({ sessionID: rv.data.id });
console.log(
  "revert",
  full.data.map((e) => e.info.role[0]).join(""),
  "->",
  trimmed.data.map((e) => e.info.role[0]).join(""),
);
const list = await client.provider.list();
const contract = list.data.all.find((p) => p.id === "contract");
if (!contract?.models?.contract?.limit?.context)
  fail("provider.list missing contract model " + JSON.stringify(list.data.all.map((p) => p.id)));
if (!list.data.connected.includes("contract")) fail("contract not connected");
const agents = await client.app.agents();
if (!agents.data.some((a) => a.name === "build")) fail("agents missing build");
const commands = await client.command.list();
if (!commands.data.some((c) => c.name === "init")) fail("commands missing init");
console.log(
  "catalog",
  list.data.all.map((p) => p.id).join(","),
  "agents",
  agents.data.length,
  "commands",
  commands.data.length,
  "creds",
  JSON.stringify(await client.integration.connectedProviderIDs()),
);
console.log("LIVE OK");
srv.kill();
model.close();
process.exit(0);
