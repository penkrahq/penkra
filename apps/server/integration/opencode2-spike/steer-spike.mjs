import http from "node:http";
import { spawn } from "node:child_process";
const D = process.argv[2];
const log = [];
const t0 = Date.now();
const L = (...a) => console.log(String(Date.now() - t0).padStart(6), ...a);
// mock model: streams 12 words, 150ms apart; records every request's user messages
const seen = [];
const model = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    const j = JSON.parse(b || "{}");
    const users = (j.messages || [])
      .filter((m) => m.role === "user")
      .map((m) =>
        typeof m.content === "string" ? m.content : JSON.stringify(m.content).slice(0, 60),
      );
    seen.push(users);
    L("URL", req.method, req.url, "stream=", j.stream, "keys=", Object.keys(j).join(","));
    L("MODEL request users=", JSON.stringify(users));
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (delta, fin) =>
      res.write(
        `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta, finish_reason: fin ?? null }] })}\n\n`,
      );
    send({ role: "assistant", content: "" });
    let n = 0;
    const iv = setInterval(() => {
      if (n++ < 12) send({ content: "word" + n + " " });
      else {
        clearInterval(iv);
        res.write(
          `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: "contract", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 12, total_tokens: 17 } })}\n\n`,
        );
        res.end("data: [DONE]\n\n");
      }
    }, 150);
    res.on("close", () => clearInterval(iv));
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
    permission: { "*": "allow" },
  }),
};
const srv = spawn(
  D + "/bin/opencode",
  ["serve", "--print-logs", "--log-level", "debug", "--hostname", "127.0.0.1", "--port", "4597"],
  { cwd: D + "/work", env },
);
let out = "";
srv.stdout.on("data", (d) => (out += d));
srv.stderr.on("data", (d) => (out += d));
for (let i = 0; i < 60 && !/password/.test(out); i++) await new Promise((r) => setTimeout(r, 200));
const pw = /password (\S+)/.exec(out)[1];
const base = "http://127.0.0.1:4597";
const auth = "Basic " + Buffer.from("opencode:" + pw).toString("base64");
const api = async (m, p, b) => {
  const r = await fetch(base + p, {
    method: m,
    headers: { authorization: auth, "content-type": "application/json" },
    body: b ? JSON.stringify(b) : undefined,
  });
  const t = await r.text();
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = t.slice(0, 200);
  }
  return { s: r.status, j };
};
// event stream
const ev = await fetch(base + "/api/event", { headers: { authorization: auth } });
L("event stream", ev.status, ev.headers.get("content-type"));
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
      const chunk = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const d = chunk
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trim())
        .join("");
      try {
        const e = JSON.parse(d);
        const ty = e.type || e.payload?.type;
        if (/delta/.test(ty)) {
          globalThis.__d = (globalThis.__d || 0) + 1;
        } else if (!/heartbeat|server.connected|\.updated$/.test(ty))
          L("EVENT", ty, JSON.stringify(e.data ?? e.properties ?? {}).slice(0, 110));
      } catch {}
    }
  }
})();
await new Promise((r) => setTimeout(r, 500));
const mk = await api("POST", "/api/session", {
  title: "spike",
  model: { providerID: "contract", id: "contract" },
});
L("create", mk.s, JSON.stringify(mk.j).slice(0, 160));
const sid = mk.j.id || mk.j.data?.id;
const scenario = process.argv[3] || "steer";
const p1 = await api("POST", `/api/session/${sid}/prompt`, { text: "FIRST" });
L("prompt1", p1.s, JSON.stringify(p1.j).slice(0, 120));
await new Promise((r) => setTimeout(r, 600));
if (scenario === "steer" || scenario === "queue") {
  const p2 = await api("POST", `/api/session/${sid}/prompt`, {
    text: "SECOND",
    delivery: scenario,
  });
  L("prompt2 delivery=" + scenario, p2.s, JSON.stringify(p2.j).slice(0, 160));
}
if (scenario === "interrupt") {
  const i = await api("POST", `/api/session/${sid}/interrupt`);
  L("interrupt", i.s, JSON.stringify(i.j).slice(0, 160));
}
await new Promise((r) => setTimeout(r, 6000));
const inbox = await api("GET", `/api/session/${sid}/inbox`);
const lg = await fetch(base + `/api/experimental/session/${sid}/log?after=0`, {
  headers: { authorization: auth },
});
const lt = await lg.text();
L(
  "LOG",
  lg.status,
  lt
    .split("\n")
    .filter((x) => x.startsWith("data:"))
    .map((x) => {
      try {
        const e = JSON.parse(x.slice(5));
        return e.type || "?";
      } catch {
        return "?";
      }
    })
    .join(" ")
    .slice(0, 900),
);
L("deltas seen", globalThis.__d);
L("inbox", JSON.stringify(inbox.j).slice(0, 200));
L("model saw users per request:", JSON.stringify(seen));
L("SERVER OUT", out);
srv.kill();
model.close();
process.exit(0);
