// Does OpenCode 2.4.5 pick up a profile written by 1.19.3? (data-directory migration)
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
const OLD = process.argv[2],
  NEW = process.argv[3],
  ROOT = process.argv[4];
rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT + "/work", { recursive: true });
mkdirSync(ROOT + "/custom", { recursive: true });
const chunk = (delta, fin, usage) =>
  `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: fin ?? null }], ...(usage ? { usage } : {}) })}\n\n`;
const model = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(chunk({ role: "assistant", content: "" }));
    res.write(chunk({ content: "old reply" }));
    res.write(chunk({}, "stop", { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 }));
    res.end("data: [DONE]\n\n");
  });
});
await new Promise((r) => model.listen(0, "127.0.0.1", r));
const up = `http://127.0.0.1:${model.address().port}`;
const env = (extra = {}) => ({
  ...process.env,
  HOME: ROOT + "/home",
  XDG_CONFIG_HOME: ROOT + "/home/.config",
  XDG_DATA_HOME: ROOT + "/home/.local/share",
  XDG_STATE_HOME: ROOT + "/home/.local/state",
  XDG_CACHE_HOME: ROOT + "/home/.cache",
  OPENCODE_DB: ROOT + "/custom/opencode.db",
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
  ...extra,
});
const start = async (bin, port, extra) => {
  const s = spawn(bin, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: ROOT + "/work",
    env: env(extra),
  });
  let out = "";
  s.stdout.on("data", (d) => (out += d));
  s.stderr.on("data", (d) => (out += d));
  for (let i = 0; i < 100 && !/listening/.test(out); i++)
    await new Promise((r) => setTimeout(r, 100));
  return s;
};
// --- 1.19.3 writes a conversation
const oldSrv = await start(OLD, 4701, {});
const base1 = "http://127.0.0.1:4701";
const s1 = await (
  await fetch(base1 + "/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "old session" }),
  })
).json();
const reply = await (
  await fetch(`${base1}/session/${s1.id}/message`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: { providerID: "contract", modelID: "contract" },
      parts: [{ type: "text", text: "hello from 1.x" }],
    }),
  })
).json();
console.log("v1 wrote session", s1.id, "reply parts", reply.parts?.map((p) => p.type).join(","));
oldSrv.kill();
await new Promise((r) => setTimeout(r, 800));
// --- 2.4.5 on the same profile
const newSrv = await start(NEW, 4702, { OPENCODE_SERVER_PASSWORD: "pw" });
const auth = "Basic " + Buffer.from("opencode:pw").toString("base64");
const get = async (p) => {
  const r = await fetch("http://127.0.0.1:4702" + p, { headers: { authorization: auth } });
  return { status: r.status, body: await r.json().catch(() => null) };
};
for (let i = 0; i < 12; i++) {
  const m = await get("/api/experimental/migration/v1");
  console.log("migration", i, JSON.stringify(m.body));
  if (m.body && (m.body.status === "complete" || m.body.status === "completed" || m.body.done))
    break;
  await new Promise((r) => setTimeout(r, 1000));
}
const list = await get("/api/session");
console.log(
  "v2 sessions",
  JSON.stringify(list.body?.data ?? list.body?.items ?? list.body).slice(0, 400),
);
const found = (list.body?.data ?? []).find((s) => s.id === s1.id);
if (found) {
  const msgs = await get(`/api/session/${s1.id}/message?order=asc`);
  console.log(
    "v2 messages",
    JSON.stringify(msgs.body?.data?.map((m) => [m.type, m.text ?? m.content?.[0]?.text])),
  );
}
newSrv.kill();
model.close();
process.exit(0);
