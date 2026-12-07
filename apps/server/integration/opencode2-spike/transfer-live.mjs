// Export a conversation from profile A and import it into profile B using the v2 HTTP routes.
import http from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
const BIN = process.argv[2],
  ROOT = process.argv[3];
rmSync(ROOT, { recursive: true, force: true });
const chunk = (delta, fin, usage) =>
  `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: fin ?? null }], ...(usage ? { usage } : {}) })}\n\n`;
const usage = { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 };
const model = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    const j = JSON.parse(b);
    const last = j.messages.at(-1);
    res.writeHead(200, { "content-type": "text/event-stream" });
    if (last.role !== "tool" && JSON.stringify(j.messages).includes("TOOL")) {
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
                arguments: JSON.stringify({
                  command: "echo " + "x".repeat(60000),
                  description: "big",
                }),
              },
            },
          ],
        }),
      );
      res.write(chunk({}, "tool_calls", usage));
      return res.end("data: [DONE]\n\n");
    }
    res.write(chunk({ role: "assistant", content: "" }));
    res.write(chunk({ content: "reply" }));
    res.write(chunk({}, "stop", usage));
    res.end("data: [DONE]\n\n");
  });
});
await new Promise((r) => model.listen(0, "127.0.0.1", r));
const up = `http://127.0.0.1:${model.address().port}`;
const profile = (name) => {
  mkdirSync(`${ROOT}/${name}/work`, { recursive: true });
  return {
    name,
    env: {
      ...process.env,
      HOME: `${ROOT}/${name}/home`,
      XDG_CONFIG_HOME: `${ROOT}/${name}/cfg`,
      XDG_DATA_HOME: `${ROOT}/${name}/data`,
      XDG_STATE_HOME: `${ROOT}/${name}/state`,
      XDG_CACHE_HOME: `${ROOT}/${name}/cache`,
      OPENCODE_DB: `${ROOT}/${name}/opencode.db`,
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
    },
    cwd: `${ROOT}/${name}/work`,
  };
};
const A = profile("a"),
  B = profile("b");
const start = async (p, port) => {
  const s = spawn(BIN, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: p.cwd,
    env: p.env,
  });
  let out = "";
  s.stdout.on("data", (d) => (out += d));
  s.stderr.on("data", (d) => (out += d));
  for (let i = 0; i < 100 && !/listening/.test(out); i++)
    await new Promise((r) => setTimeout(r, 100));
  return s;
};
const auth = "Basic " + Buffer.from("opencode:pw").toString("base64");
const api = async (port, m, p, body) => {
  const r = await fetch(`http://127.0.0.1:${port}${p}`, {
    method: m,
    headers: { authorization: auth, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = t;
  }
  return { status: r.status, body: j };
};
const sa = await start(A, 4801);
const sb = await start(B, 4802);
const created = await api(4801, "POST", "/api/session", {
  title: "transfer",
  model: { providerID: "contract", id: "contract" },
});
const sid = created.body.data.id;
await api(4801, "POST", `/api/session/${sid}/prompt`, { text: "TOOL big" });
await new Promise((r) => setTimeout(r, 5000));
const exp = await api(4801, "GET", `/api/experimental/session/${sid}/export`);
console.log(
  "export",
  exp.status,
  JSON.stringify(Object.keys(exp.body.data ?? {})),
  "info keys",
  JSON.stringify(Object.keys(exp.body.data?.info ?? {})),
);
console.log(
  "messages",
  exp.body.data.messages.length,
  "first message keys",
  JSON.stringify(Object.keys(exp.body.data.messages[0] ?? {})),
  "size",
  JSON.stringify(exp.body).length,
);
const imp = await api(4802, "POST", "/api/experimental/session/import", {
  info: exp.body.data.info,
  messages: exp.body.data.messages,
  location: { directory: B.cwd },
});
console.log("import", imp.status, JSON.stringify(imp.body).slice(0, 300));
const back = await api(4802, "GET", `/api/experimental/session/${sid}/export`);
const strip = (d) => JSON.stringify(d.messages);
console.log(
  "roundtrip messages equal:",
  strip(exp.body.data) === strip(back.body.data),
  "info equal:",
  JSON.stringify(exp.body.data.info) === JSON.stringify(back.body.data.info),
);
if (strip(exp.body.data) !== strip(back.body.data)) {
  console.log("A", strip(exp.body.data).slice(0, 600));
  console.log("B", strip(back.body.data).slice(0, 600));
}
console.log("info A", JSON.stringify(exp.body.data.info).slice(0, 500));
console.log("info B", JSON.stringify(back.body.data.info).slice(0, 500));
sa.kill();
sb.kill();
model.close();
process.exit(0);
