// Live check of the OpenCode 2 compat client against a real 2.4.5 binary.
// usage: bun client-live.mjs <dir with bin/ home/ work/>
import http from "node:http";
import { spawn } from "node:child_process";
import { ensureOpenCodeGatewayPlugin } from "../../src/provider/openCodeGatewayPlugin.ts";
import {
  PENKRA_EXEC_COMMAND_NAME,
  PENKRA_EXEC_COMMAND_DESCRIPTION,
} from "../../src/agentGateway/hostToolContract.ts";
import { createOpenCodeV2Client } from "../../src/provider/openCodeV2/client.ts";
const D = process.argv[2];
const gateway = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    const j = JSON.parse(b);
    globalThis.gatewayCalls = [
      ...(globalThis.gatewayCalls ?? []),
      {
        method: j.method,
        auth: req.headers.authorization,
        session: req.headers["x-penkra-native-session-id"],
      },
    ];
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: j.id,
        result:
          j.method === "initialize"
            ? { instructions: "PENKRA-INSTR hello" }
            : {
                content: [
                  { type: "text", text: "gateway ran " + j.params.arguments.command },
                  {
                    type: "image",
                    data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
                    mimeType: "image/png",
                  },
                ],
              },
      }),
    );
  });
});
await new Promise((r) => gateway.listen(0, "127.0.0.1", r));
const { ensureOpenCodeImageTransformPlugin } =
  await import("../../src/provider/openCodeImageTransformPlugin.ts");
const imageDir = await ensureOpenCodeImageTransformPlugin(D + "/imghome");
const pluginDir = await ensureOpenCodeGatewayPlugin(D + "/profile", [
  { name: PENKRA_EXEC_COMMAND_NAME, description: PENKRA_EXEC_COMMAND_DESCRIPTION, inputSchema: {} },
]);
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
    const sys = (j.messages || [])
      .filter((m) => m.role === "system")
      .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
    globalThis.roles = (j.messages || []).map((m) => m.role).join(",");
    if (JSON.stringify(j).includes("PENKRA-INSTR")) globalThis.sawInstr = true;
    globalThis.sysHead = JSON.stringify(j.system ?? j.instructions ?? null)?.slice(0, 200);
    globalThis.toolNames = (j.tools || []).map((t) => t.function?.name);
    const users = (j.messages || [])
      .filter((m) => m.role === "user")
      .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)));
    res.writeHead(200, { "content-type": "text/event-stream" });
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
                name: "penkra_exec_command",
                arguments: JSON.stringify({ command: "tabs list" }),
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
  PENKRA_GATEWAY_URL: `http://127.0.0.1:${gateway.address().port}/`,
  PENKRA_GATEWAY_PROCESS_TOKEN: "tok",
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
    plugins: [pluginDir, imageDir],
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
const created = await client.session.create({
  title: "plug",
  model: { providerID: "contract", id: "contract" },
});
await client.session.promptAsync({
  sessionID: created.data.id,
  parts: [{ type: "text", text: "TOOL please" }],
});
await new Promise((r) => setTimeout(r, 5000));
const msgs = await client.session.messages({ sessionID: created.data.id });
const pl = await fetch(`http://127.0.0.1:${port}/api/plugin`, {
  headers: { authorization: "Basic " + Buffer.from("opencode:pw").toString("base64") },
}).then((r) => r.json());
console.log(
  "plugins",
  JSON.stringify(pl.data.filter((p) => /penkra/.test(p.id)).map((p) => [p.id, p.state.status])),
);
console.log("gatewayCalls", JSON.stringify(globalThis.gatewayCalls));
console.log("roles", globalThis.roles, "sys", globalThis.sysHead);
console.log(
  "tools offered:",
  JSON.stringify(globalThis.toolNames),
  "sawInstr",
  !!globalThis.sawInstr,
);
console.log(
  JSON.stringify(
    msgs.data
      .flatMap((m) => m.parts)
      .filter((p) => p.type === "tool")
      .map((p) => [p.tool, p.state.status, p.state.output]),
  ),
);
console.log(
  out
    .split("\n")
    .filter((l) => /EXEC|SETUP|EDITOR|plugin/i.test(l))
    .slice(0, 12)
    .join("\n"),
);
srv.kill();
model.close();
process.exit(0);
