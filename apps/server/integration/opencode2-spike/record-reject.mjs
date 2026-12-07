// Records the raw /api/event stream of a real opencode 2 server for one scripted scenario.
// usage: bun record.mjs <dir with bin/ home/ work/> <scenario> <out.json>
import http from "node:http";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [D, scenario, outFile] = process.argv.slice(2);
const chunk = (delta, fin, usage) =>
  `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: fin ?? null }], ...(usage ? { usage } : {}) })}\n\n`;
const usage = { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 };
const model = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    const j = JSON.parse(b || "{}");
    const last = (j.messages || []).at(-1) || {};
    const lastUser = [...(j.messages || [])].reverse().find((m) => m.role === "user");
    const text =
      typeof lastUser?.content === "string"
        ? lastUser.content
        : JSON.stringify(lastUser?.content ?? "");
    res.writeHead(200, { "content-type": "text/event-stream" });
    const call = (name, args) => {
      res.write(chunk({ role: "assistant", content: "" }));
      res.write(
        chunk({
          tool_calls: [
            {
              index: 0,
              id: "call_1",
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        }),
      );
      res.write(chunk({}, "tool_calls", usage));
      res.end("data: [DONE]\n\n");
    };
    if (last.role !== "tool" && /TOOL/.test(text))
      return call("bash", { command: "echo hello", description: "say hello" });
    if (last.role !== "tool" && /QUESTION/.test(text))
      return call("question", {
        questions: [
          {
            header: "Choice",
            question: "Choose a color",
            options: [{ label: "Blue", description: "Use blue" }],
            multiple: false,
          },
        ],
      });
    res.write(chunk({ role: "assistant", content: "" }));
    res.write(chunk({ content: "Hello " }));
    res.write(chunk({ content: "there" }));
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
    small_model: "contract/contract",
    provider: {
      contract: {
        npm: "@ai-sdk/openai-compatible",
        name: "Contract",
        options: { baseURL: up + "/v1", apiKey: "x" },
        models: { contract: { name: "contract", limit: { context: 32000, output: 4096 } } },
      },
    },
    permission: scenario === "permission" ? { "*": "ask" } : { "*": "allow" },
  }),
};
const port = 4000 + Math.floor(Math.random() * 1000);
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
const base = `http://127.0.0.1:${port}`;
const auth = "Basic " + Buffer.from("opencode:pw").toString("base64");
const api = async (m, p, body) => {
  const r = await fetch(base + p, {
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
const events = [];
const ev = await fetch(base + "/api/event", { headers: { authorization: auth } });
(async () => {
  const rd = ev.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await rd.read();
    if (done) break;
    buf += dec.decode(value);
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const c = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const d = c
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      try {
        events.push(JSON.parse(d));
      } catch {}
    }
  }
})();
await new Promise((r) => setTimeout(r, 400));
const s = await api("POST", "/api/session", {
  title: "rec",
  model: { providerID: "contract", id: "contract" },
});
const sid = s.body.data.id;
const steps = [];
const prompt = (text, extra) => api("POST", `/api/session/${sid}/prompt`, { text, ...extra });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rest = {};
if (scenario === "text") {
  steps.push(await prompt("hello"));
  await wait(2500);
}
if (scenario === "tool") {
  steps.push(await prompt("TOOL please"));
  await wait(4000);
}
if (scenario === "permission") {
  steps.push(await prompt("TOOL please"));
  await wait(2500);
  rest.pending = await api("GET", `/api/session/${sid}/permission`);
  const first = rest.pending.body?.data?.[0] ?? rest.pending.body?.[0];
  if (first)
    rest.reply = await api(
      "POST",
      `/api/session/${sid}/permission/${first.id}/reply`,
      process.env.REJECT_MSG
        ? { decision: "reject", message: process.env.REJECT_MSG }
        : { decision: "reject" },
    );
  await wait(4000);
}
if (scenario === "question") {
  steps.push(await prompt("QUESTION please"));
  await wait(2500);
  rest.forms = await api("GET", `/api/session/${sid}/form`);
  const f = rest.forms.body?.data?.[0] ?? rest.forms.body?.[0];
  if (f)
    rest.formReply = await api("POST", `/api/session/${sid}/form/${f.id}/reply`, { answer: {} });
  await wait(3000);
}
rest.session = await api("GET", `/api/session/${sid}`);
rest.messages = await api("GET", `/api/session/${sid}/message`);
rest.active = await api("GET", "/api/session/active");
writeFileSync(
  outFile,
  JSON.stringify(
    { scenario, steps, rest, events: events.filter((e) => !/heartbeat/.test(e.type)) },
    null,
    1,
  ),
);
console.log(
  scenario,
  "events",
  events.length,
  "types",
  [...new Set(events.map((e) => e.type))]
    .filter((t) => /session|permission|form/.test(t))
    .join(" "),
);
srv.kill();
model.close();
process.exit(0);
