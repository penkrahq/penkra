import assert from "node:assert/strict";
import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { EventEmitter, on } from "node:events";
import http from "node:http";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { PassThrough } from "node:stream";
import { query, type SDKMessage, type SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import { it } from "vitest";
import { contractFixture, listen } from "./support.ts";
import { Cause } from "effect";
import { isClaudeMissingResumeConversationCause } from "../../src/provider/claudeErrorClassifier.ts";
import { claudeContextWindowTokens } from "../../src/provider/claudeTokenUsage.ts";
import { parseClaudeAuthStatusFromOutput } from "../../src/provider/claudeAuthStatus.ts";

it("classifies the pinned CLI's signed-out auth JSON", async () => {
  const fixture = await contractFixture("claudeAgent");
  try {
    let failure: unknown;
    try {
      await fixture.command(
        ["auth", "status"],
        fixture.root,
        fixture.environment("source", {
          CLAUDE_CONFIG_DIR: path.join(fixture.root, "claude-config"),
        }),
      );
    } catch (error) {
      failure = error;
    }
    assert(
      failure instanceof Error && "code" in failure && "stdout" in failure && "stderr" in failure,
    );
    assert.equal(failure.code, 1);
    assert.equal(typeof failure.stdout, "string");
    assert.equal(typeof failure.stderr, "string");
    const stdout = failure.stdout as string;
    const stderr = failure.stderr as string;
    assert.equal(JSON.parse(stdout).loggedIn, false);
    assert.equal(
      parseClaudeAuthStatusFromOutput({ code: 1, stdout, stderr }).authStatus,
      "unauthenticated",
    );
    assert.equal(
      parseClaudeAuthStatusFromOutput({
        code: 1,
        stdout,
        stderr: "Unrelated tool authentication required",
      }).authStatus,
      "unauthenticated",
    );
  } finally {
    await fixture.close();
  }
});

it("offers only models whose context window Penkra knows, and honors that window", async () => {
  const fixture = await contractFixture("claudeAgent");
  const start = (model: string | undefined, config: string) =>
    query({
      prompt: (async function* (): AsyncGenerator<SDKUserMessage> {
        await new Promise(() => {});
      })(),
      options: {
        cwd: fixture.root,
        pathToClaudeCodeExecutable: fixture.binary,
        settingSources: [],
        ...(model
          ? {
              model,
              settings: {
                autoCompactEnabled: true,
                autoCompactWindow: claudeContextWindowTokens(model)!,
              },
            }
          : {}),
        env: fixture.environment("source", {
          ANTHROPIC_API_KEY: "contract-only",
          CLAUDE_CONFIG_DIR: path.join(fixture.root, config),
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        }),
      },
    });
  try {
    const listing = start(undefined, "models");
    const offered = await listing.supportedModels().finally(() => listing.close());
    const models = [...new Set(offered.map((row) => row.resolvedModel ?? row.value))];
    assert(models.length > 0);
    assert.deepEqual(
      models.filter((model) => claudeContextWindowTokens(model) === undefined),
      [],
      "Add these models' published context windows to claudeTokenUsage.ts",
    );
    await Promise.all(
      models.map(async (model) => {
        const session = start(model, `window-${model}`);
        const usage = await session.getContextUsage().finally(() => session.close());
        assert.equal(usage.rawMaxTokens, claudeContextWindowTokens(model), model);
      }),
    );
  } finally {
    await fixture.close();
  }
});

it("classifies the pinned SDK's real missing-resume error", async () => {
  const fixture = await contractFixture("claudeAgent");
  const sessionId = randomUUID();
  const runtime = query({
    prompt: "hello",
    options: {
      cwd: fixture.root,
      pathToClaudeCodeExecutable: fixture.binary,
      resume: sessionId,
      settingSources: [],
      env: fixture.environment("source", {
        ANTHROPIC_API_KEY: "contract-only",
        CLAUDE_CONFIG_DIR: path.join(fixture.root, "claude-config"),
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      }),
      spawnClaudeCodeProcess: (options) => {
        assert(options.env);
        return fixture.startProcess(options.args, fixture.root, options.env);
      },
    },
  });
  try {
    const messages: SDKMessage[] = [];
    let failure: unknown;
    try {
      for await (const message of runtime) messages.push(message);
    } catch (error) {
      failure = error;
    }
    const result = messages.find((message) => message.type === "result");
    assert(result?.type === "result" && result.subtype === "error_during_execution");
    assert.deepEqual(result.errors, [`No conversation found with session ID: ${sessionId}`]);
    assert(failure instanceof Error);
    assert.equal(
      failure.message,
      `Claude Code returned an error result: No conversation found with session ID: ${sessionId}`,
    );
    assert.equal(isClaudeMissingResumeConversationCause(Cause.fail(failure)), true);
  } finally {
    runtime.close();
    await fixture.close();
  }
});

it("resumes a session in a new directory after its first one is deleted, with its history", async () => {
  // A resume does not depend on the directory the session started in (e.g. a deleted worktree).
  // Checked with and without Penkra's per-thread CLAUDE_CODE_PROJECT_DIR_NAME on 2.1.346.
  const fixture = await contractFixture("claudeAgent");
  const requests: string[] = [];
  const model = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (req.url?.includes("count_tokens")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ input_tokens: 10 }));
      return;
    }
    requests.push(raw);
    const body = JSON.parse(raw) as { model: string };
    const event = (type: string, data: unknown) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    event("message_start", {
      type: "message_start",
      message: { id: `msg_move_${requests.length}`, type: "message", role: "assistant", content: [], model: body.model, stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } },
    });
    event("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
    event("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "CONTRACT_DONE" } });
    event("content_block_stop", { type: "content_block_stop", index: 0 });
    event("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } });
    event("message_stop", { type: "message_stop" });
    res.end();
  });
  try {
    const upstream = await listen(model);
    const env = {
      ...fixture.environment("source", {
        ANTHROPIC_BASE_URL: upstream,
        CLAUDE_CONFIG_DIR: path.join(fixture.root, "claude-config"),
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        CLAUDE_CODE_PROJECT_DIR_NAME: "thread_contract_move",
      }),
      ANTHROPIC_API_KEY: "contract-only",
    };
    const run = async (prompt: string, cwd: string, resume?: string) => {
      const runtime = query({
        prompt,
        options: {
          cwd,
          pathToClaudeCodeExecutable: fixture.binary,
          env,
          settingSources: [],
          model: "sonnet",
          tools: [],
          ...(resume ? { resume } : {}),
          spawnClaudeCodeProcess: (options) => fixture.startProcess(options.args, cwd, options.env!),
        },
      });
      try {
        let result: SDKMessage | undefined;
        for await (const message of runtime) if (message.type === "result") result = message;
        assert(result?.type === "result" && result.subtype === "success", JSON.stringify(result));
        return result.session_id;
      } finally {
        runtime.close();
      }
    };
    const worktree = path.join(fixture.root, "worktree-gone");
    await mkdir(worktree, { recursive: true });
    const sessionId = await run("BEFORE_MOVE", worktree);
    await rm(worktree, { recursive: true, force: true });
    assert.equal(await run("AFTER_MOVE", fixture.root, sessionId), sessionId);
    const last = requests.at(-1)!;
    assert(last.includes("BEFORE_MOVE") && last.includes("AFTER_MOVE"), last);
  } finally {
    model.closeAllConnections();
    model.close();
    await fixture.close();
  }
});

it("delivers to a session after the agent's own worktree (EnterWorktree) is deleted", async () => {
  const fixture = await contractFixture("claudeAgent");
  const requests: string[] = [];
  const model = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (req.url?.includes("count_tokens")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ input_tokens: 10 }));
      return;
    }
    requests.push(raw);
    const body = JSON.parse(raw) as { model: string; messages: { role: string; content: unknown }[] };
    const conversation = JSON.stringify(body.messages);
    const enter = conversation.includes("ENTER_WORKTREE") && !conversation.includes("tool_result") && !conversation.includes("AFTER_DELETE");
    const event = (type: string, data: unknown) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    event("message_start", {
      type: "message_start",
      message: { id: `msg_wt_${requests.length}`, type: "message", role: "assistant", content: [], model: body.model, stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } },
    });
    if (enter) {
      event("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_wt", name: "EnterWorktree", input: {} } });
      event("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify({ name: "contract-wt" }) } });
      event("content_block_stop", { type: "content_block_stop", index: 0 });
      event("message_delta", { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 5 } });
    } else {
      event("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
      event("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "CONTRACT_DONE" } });
      event("content_block_stop", { type: "content_block_stop", index: 0 });
      event("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } });
    }
    event("message_stop", { type: "message_stop" });
    res.end();
  });
  try {
    const upstream = await listen(model);
    const repo = path.join(fixture.root, "repo");
    await mkdir(repo, { recursive: true });
    const git = (...args: string[]) => {
      const r = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
      assert.equal(r.status, 0, r.stderr);
    };
    git("init", "-q", "-b", "main");
    git("-c", "user.email=c@c", "-c", "user.name=c", "commit", "-q", "--allow-empty", "-m", "init");
    const env = {
      ...fixture.environment("source", {
        ANTHROPIC_BASE_URL: upstream,
        CLAUDE_CONFIG_DIR: path.join(fixture.root, "claude-config"),
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        CLAUDE_CODE_PROJECT_DIR_NAME: "thread_contract_worktree",
      }),
      ANTHROPIC_API_KEY: "contract-only",
    };
    const run = async (prompt: string, resume?: string) => {
      const runtime = query({
        prompt,
        options: {
          cwd: repo,
          pathToClaudeCodeExecutable: fixture.binary,
          env,
          settingSources: [],
          model: "sonnet",
          tools: ["EnterWorktree", "Bash"],
          permissionMode: "bypassPermissions",
          allowDangerouslySkipPermissions: true,
          ...(resume ? { resume } : {}),
          spawnClaudeCodeProcess: (options) => fixture.startProcess(options.args, repo, options.env!),
        },
      });
      const seen: SDKMessage[] = [];
      try {
        for await (const message of runtime) seen.push(message);
      } finally {
        runtime.close();
      }
      const result = seen.find((m) => m.type === "result");
      assert(result?.type === "result" && result.subtype === "success", JSON.stringify(seen.slice(-3)));
      return { sessionId: result.session_id, seen };
    };
    const first = await run("ENTER_WORKTREE");
    const toolResult = JSON.stringify(first.seen.filter((m) => m.type === "user"));
    const worktrees = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: repo, encoding: "utf8" }).stdout;
    const entered = worktrees.split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9)).filter((d) => d !== repo && !d.endsWith("/repo"));
    assert.equal(entered.length, 1, `EnterWorktree made no worktree: ${toolResult} ${worktrees}`);
    await rm(entered[0]!, { recursive: true, force: true });
    git("worktree", "prune");
    // Restart: Penkra resumes in its own directory.
    const after = await run("AFTER_DELETE", first.sessionId);
    assert.equal(after.sessionId, first.sessionId);
    assert(requests.at(-1)!.includes("AFTER_DELETE") && requests.at(-1)!.includes("ENTER_WORKTREE"));

    // Still running: Penkra keeps one process per thread and streams later turns into it.
    const turns = new PassThrough({ objectMode: true });
    const say = (text: string) =>
      turns.write({ type: "user", session_id: "", parent_tool_use_id: null, message: { role: "user", content: [{ type: "text", text }] } } satisfies SDKUserMessage);
    const live = query({
      prompt: turns as unknown as AsyncIterable<SDKUserMessage>,
      options: {
        cwd: repo,
        pathToClaudeCodeExecutable: fixture.binary,
        env,
        settingSources: [],
        model: "sonnet",
        tools: ["EnterWorktree", "Bash"],
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
        spawnClaudeCodeProcess: (options) => fixture.startProcess(options.args, repo, options.env!),
      },
    });
    try {
      const results = live[Symbol.asyncIterator]();
      const nextResult = async () => {
        for (;;) {
          const { value, done } = await results.next();
          assert(!done, "The live session ended early.");
          if (value.type === "result") return value;
        }
      };
      say("ENTER_WORKTREE live");
      assert.equal((await nextResult()).subtype, "success");
      const liveTree = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: repo, encoding: "utf8" }).stdout
        .split("\n").filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9)).filter((d) => !d.endsWith("/repo"));
      assert.equal(liveTree.length, 1, "EnterWorktree made no worktree in the live session.");
      await rm(liveTree[0]!, { recursive: true, force: true });
      git("worktree", "prune");
      say("AFTER_DELETE live");
      const liveAfter = await nextResult();
      assert.equal(liveAfter.subtype, "success", JSON.stringify(liveAfter));
      assert(requests.at(-1)!.includes("AFTER_DELETE live"));
    } finally {
      turns.end();
      live.close();
    }
  } finally {
    model.closeAllConnections();
    model.close();
    await fixture.close();
  }
});

it("uses the pinned SDK/CLI for catalogs, turns, questions, interruption and a later turn", async () => {
  const fixture = await contractFixture("claudeAgent");
  const changes = new EventEmitter();
  const messages: SDKMessage[] = [];
  const requests: string[] = [];
  let failure: unknown;
  let closing = false;
  let ended = false;
  let counter = 0;
  let phase = "startup";
  let diagnostics = "";
  let rejectedRequests = 0;
  const nativeChildren: ChildProcessWithoutNullStreams[] = [];
  let blockSeen!: () => void;
  const blocked = new Promise<void>((resolve) => {
    blockSeen = resolve;
  });
  let questionSeen!: () => void;
  const questionAsked = new Promise<void>((resolve) => {
    questionSeen = resolve;
  });
  let answer!: () => void;
  const questionAnswer = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const model = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (req.url?.includes("count_tokens")) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ input_tokens: 10 }));
      return;
    }
    const body = JSON.parse(raw) as {
      model: string;
      messages: { role: string; content: unknown }[];
    };
    requests.push(raw);
    const content = body.messages.findLast((message) => message.role === "user")?.content;
    const command =
      typeof content === "string"
        ? content
        : Array.isArray(content)
          ? (content as { type: string; text?: string }[]).findLast((part) => part.type === "text")
              ?.text
          : undefined;
    if (command?.trim() === "FAIL_CONTRACT") {
      rejectedRequests++;
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          type: "error",
          error: { type: "invalid_request_error", message: "Contract request rejected" },
          request_id: "contract-request",
        }),
      );
      return;
    }
    if (command?.trim() === "BLOCK_CONTRACT") {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.flushHeaders();
      blockSeen();
      return;
    }
    const n = ++counter;
    const hasToolResult =
      Array.isArray(content) && content.some((part) => part?.type === "tool_result");
    const question = command?.includes("QUESTION_CONTRACT") && !hasToolResult;
    const background = command?.includes("BACKGROUND_CONTRACT") && !hasToolResult;
    const event = (type: string, data: unknown) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    event("message_start", {
      type: "message_start",
      message: {
        id: `msg_contract_${n}`,
        type: "message",
        role: "assistant",
        content: [],
        model: body.model,
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 0 },
      },
    });
    const toolInput = background
      ? {
          command: `${JSON.stringify(process.execPath)} -e ${JSON.stringify("require('node:fs').watch(process.argv[1],()=>{})")} ${JSON.stringify(fixture.root)}`,
          description: "Watch the isolated contract directory",
          run_in_background: false,
        }
      : {
          questions: [
            {
              header: "Color",
              question: "Choose a color",
              options: [
                { label: "Blue", description: "Use blue" },
                { label: "Red", description: "Use red" },
              ],
              multiSelect: false,
            },
          ],
        };
    event("content_block_start", {
      type: "content_block_start",
      index: 0,
      content_block:
        question || background
          ? {
              type: "tool_use",
              id: `toolu_${n}`,
              name: background ? "Bash" : "AskUserQuestion",
              input: {},
            }
          : { type: "text", text: "" },
    });
    event("content_block_delta", {
      type: "content_block_delta",
      index: 0,
      delta:
        question || background
          ? { type: "input_json_delta", partial_json: JSON.stringify(toolInput) }
          : { type: "text_delta", text: "CONTRACT_DONE" },
    });
    event("content_block_stop", { type: "content_block_stop", index: 0 });
    event("message_delta", {
      type: "message_delta",
      delta: { stop_reason: question || background ? "tool_use" : "end_turn", stop_sequence: null },
      usage: { output_tokens: 5 },
    });
    event("message_stop", { type: "message_stop" });
    res.end();
  });
  const input = new PassThrough({ objectMode: true });
  const abortController = new AbortController();
  const abort = () => abortController.abort(fixture.signal.reason);
  fixture.signal.addEventListener("abort", abort, { once: true });
  let runtime: ReturnType<typeof query> | undefined;
  let draining: Promise<void> | undefined;
  const waitFor = async (predicate: (message: SDKMessage) => boolean, after = 0) => {
    const found = messages.slice(after).find(predicate);
    if (found) return found;
    if (failure) throw failure;
    if (ended) throw new Error("Claude SDK stream ended before the expected native event.");
    for await (const _ of on(changes, "change", { signal: fixture.signal })) {
      const value = messages.slice(after).find(predicate);
      if (value) return value;
      if (failure) throw failure;
      if (ended) throw new Error("Claude SDK stream ended before the expected native event.");
    }
    throw new Error("Claude SDK observation ended.");
  };
  const send = (text: string) =>
    input.write({
      type: "user",
      message: { role: "user", content: text },
      parent_tool_use_id: null,
      session_id: "",
      uuid: randomUUID(),
    } satisfies SDKUserMessage);
  try {
    const upstream = await listen(model);
    const env = {
      ...fixture.environment("source", {
        ANTHROPIC_BASE_URL: upstream,
        CLAUDE_CONFIG_DIR: path.join(fixture.root, "claude-config"),
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      }),
      ANTHROPIC_API_KEY: "contract-only",
    };
    runtime = query({
      prompt: input,
      options: {
        cwd: fixture.root,
        pathToClaudeCodeExecutable: fixture.binary,
        env,
        settingSources: [],
        model: "sonnet",
        tools: ["AskUserQuestion", "Bash"],
        mcpServers: {
          contract: {
            command: process.execPath,
            args: [
              "--input-type=module",
              "-e",
              `
              import readline from "node:readline";
              for await (const line of readline.createInterface({ input: process.stdin })) {
                const request = JSON.parse(line);
                if (request.id === undefined) continue;
                const result = request.method === "initialize"
                  ? { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "contract", version: "1" } }
                  : request.method === "tools/list" ? { tools: [] } : {};
                process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }) + "\\n");
              }
            `,
            ],
          },
        },
        permissionMode: "default",
        persistSession: true,
        includePartialMessages: true,
        stderr: (line) => {
          diagnostics = (diagnostics + line).slice(-4000);
        },
        abortController,
        spawnClaudeCodeProcess: (options) => {
          assert(options.env);
          const child = fixture.startProcess(options.args, fixture.root, options.env);
          nativeChildren.push(child);
          return child;
        },
        canUseTool: async (name, toolInput) => {
          if (name === "Bash") return { behavior: "allow", updatedInput: toolInput };
          assert.equal(name, "AskUserQuestion");
          questionSeen();
          await questionAnswer;
          return {
            behavior: "allow",
            updatedInput: { ...toolInput, answers: { "Choose a color": "Blue" } },
          };
        },
      },
    });
    draining = (async () => {
      try {
        for await (const message of runtime!) {
          messages.push(message);
          changes.emit("change");
        }
      } catch (error) {
        if (!closing) failure = error;
      } finally {
        ended = true;
        changes.emit("change");
      }
    })();
    phase = "catalog.models";
    assert(Array.isArray(await runtime.supportedModels()));
    phase = "catalog.commands";
    assert(Array.isArray(await runtime.supportedCommands()));
    assert(Array.isArray(await runtime.supportedAgents()));
    phase = "first-turn";
    send("Reply hello.");
    const first = await waitFor((message) => message.type === "result");
    assert.equal(first.type === "result" ? first.is_error : true, false);

    phase = "native-controls";
    await runtime.setModel("sonnet");
    await runtime.setPermissionMode("default");
    await runtime.applyFlagSettings({ alwaysThinkingEnabled: false, autoCompactWindow: null });
    assert(await runtime.getContextUsage());
    const usage = await runtime.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({
      skipBehaviors: true,
    });
    assert.equal(typeof usage.session.total_cost_usd, "number");
    assert.equal(usage.rate_limits_available, false);
    assert.equal(usage.rate_limits, null);
    assert.equal(usage.behaviors, null);
    assert(
      (await runtime.mcpServerStatus()).some(
        (server) => server.name === "contract" && server.status === "connected",
      ),
    );
    await runtime.toggleMcpServer("contract", false);
    assert(
      (await runtime.mcpServerStatus()).some(
        (server) => server.name === "contract" && server.status === "disabled",
      ),
    );
    await runtime.toggleMcpServer("contract", true);
    assert.equal(typeof (await runtime.backgroundTasks()), "boolean");

    const questionOffset = messages.length;
    phase = "question";
    send("QUESTION_CONTRACT");
    await questionAsked;
    answer();
    const result = await waitFor((message) => message.type === "result", questionOffset);
    assert.equal(result.type === "result" ? result.is_error : true, false);

    const interruptOffset = messages.length;
    phase = "interrupt";
    send("BLOCK_CONTRACT");
    await blocked;
    const receipt = await runtime.interrupt();
    const interrupted = await waitFor((message) => message.type === "result", interruptOffset);
    assert(
      receipt !== undefined,
      "The pinned CLI must acknowledge the interrupt with its typed receipt.",
    );
    assert.equal(interrupted.type, "result");
    assert.equal(
      interrupted.type === "result" ? interrupted.terminal_reason : undefined,
      "aborted_streaming",
    );
    const laterOffset = messages.length;
    phase = "later-turn";
    send("Reply normally again.");
    const later = await waitFor((message) => message.type === "result", laterOffset);
    assert.equal(later.type === "result" ? later.is_error : true, false);
    phase = "request-failure";
    const failureOffset = messages.length;
    send("FAIL_CONTRACT");
    const rejected = await waitFor((message) => message.type === "result", failureOffset);
    assert.equal(rejected.type === "result" ? rejected.is_error : false, true);
    assert.equal(rejected.type === "result" ? rejected.subtype : "", "success");
    assert.equal(
      interrupted.type === "result" ? interrupted.subtype : "",
      "error_during_execution",
    );
    assert(rejectedRequests > 0);
    assert.equal(
      rejected.type === "result" && rejected.subtype === "success"
        ? rejected.api_error_status
        : undefined,
      400,
    );
    assert(
      messages
        .slice(failureOffset)
        .some((message) => message.type === "assistant" && message.error === "unknown"),
    );
    assert.equal(
      messages.slice(failureOffset).filter((message) => message.type === "result").length,
      1,
    );
    const recoveryOffset = messages.length;
    phase = "turn-after-failure";
    send("Reply once more.");
    const recovered = await waitFor((message) => message.type === "result", recoveryOffset);
    assert.equal(recovered.type === "result" ? recovered.is_error : true, false);
    phase = "background-task";
    const taskOffset = messages.length;
    send("BACKGROUND_CONTRACT");
    const task = await waitFor(
      (message) => message.type === "system" && message.subtype === "task_started",
      taskOffset,
    );
    assert(task.type === "system" && task.subtype === "task_started");
    assert.equal(task.is_backgrounded, false);
    assert(task.tool_use_id);
    assert.equal(await runtime.backgroundTasks(task.tool_use_id), true);
    await waitFor((message) => message.type === "result", taskOffset);
    await runtime.stopTask(task.task_id);
    const stopped = await waitFor(
      (message) =>
        message.type === "system" &&
        message.subtype === "task_notification" &&
        message.task_id === task.task_id,
      taskOffset,
    );
    assert(stopped.type === "system" && stopped.subtype === "task_notification");
    assert.equal(stopped.status, "stopped");
    assert.equal(nativeChildren.length, 1);
    assert.equal(nativeChildren[0]!.exitCode, null);
    assert(requests.length >= 4);
  } catch (error) {
    throw new Error(
      `Claude native contract failed during ${phase}; events=${messages.map((message) => (message.type === "result" ? `result:${message.subtype}` : message.type)).join(",")}; stderr=${diagnostics}`,
      { cause: error },
    );
  } finally {
    fixture.signal.removeEventListener("abort", abort);
    closing = true;
    answer();
    input.end();
    runtime?.close();
    model.closeAllConnections();
    model.close();
    await draining;
    await fixture.close();
  }
});
