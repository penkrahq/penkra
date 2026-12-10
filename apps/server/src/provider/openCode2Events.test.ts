import { describe, expect, it } from "vitest";
import type { OpenCodeEvent } from "@opencode/client/promise";

import {
  makeOpenCode2EventState,
  openCode2FormAnswer,
  openCode2FormQuestion,
  translateOpenCode2Event,
} from "./openCode2Events.ts";
import {
  openCode2ContextMessages,
  openCode2PermissionsApplied,
  openCode2PromptCompleted,
  openCode2SessionBusy,
  toOpenCode2Permissions,
} from "./openCode2Client.ts";

const event = (type: string, data: unknown) =>
  ({ id: "e", created: 1, type, data }) as unknown as OpenCodeEvent;

describe("translateOpenCode2Event", () => {
  it("names a tool from its input event", () => {
    const state = makeOpenCode2EventState();
    translateOpenCode2Event(
      event("session.tool.input.started", {
        sessionID: "s",
        assistantMessageID: "a",
        id: "c",
        name: "bash",
      }),
      state,
    );
    const [called] = translateOpenCode2Event(
      event("session.tool.called", {
        sessionID: "s",
        assistantMessageID: "a",
        id: "c",
        input: { cmd: "ls" },
        executed: true,
      }),
      state,
    );
    expect(called).toMatchObject({
      type: "session.next.tool.called",
      properties: { callID: "c", tool: "bash", input: { cmd: "ls" } },
    });
    const [done] = translateOpenCode2Event(
      event("session.tool.success", {
        sessionID: "s",
        assistantMessageID: "a",
        id: "c",
        content: [{ type: "text", text: "out" }],
        executed: true,
      }),
      state,
    );
    expect(done).toMatchObject({ properties: { tool: "bash", content: [{ type: "text", text: "out" }] } });
    expect(state.toolNames.size).toBe(0);
  });

  it("ends turns on execution events", () => {
    const state = makeOpenCode2EventState();
    expect(
      translateOpenCode2Event(event("session.execution.succeeded", { sessionID: "s" }), state),
    ).toEqual([{ type: "session.idle", properties: { sessionID: "s" } }]);
    const failed = translateOpenCode2Event(
      event("session.execution.failed", {
        sessionID: "s",
        error: { type: "APIError", message: "boom" },
      }),
      state,
    );
    expect(failed[0]).toMatchObject({
      type: "session.error",
      properties: { error: { name: "APIError", data: { message: "boom" } } },
    });
    expect(
      translateOpenCode2Event(
        event("session.execution.interrupted", { sessionID: "s", reason: "user" }),
        state,
      ).map((entry) => entry.type),
    ).toEqual(["session.error", "session.idle"]);
  });

  it("maps permissions and ignores unknown events", () => {
    const state = makeOpenCode2EventState();
    const [asked] = translateOpenCode2Event(
      event("permission.asked", { id: "p", sessionID: "s", action: "bash", resources: ["ls"] }),
      state,
    );
    expect(asked).toMatchObject({ properties: { id: "p", permission: "bash", patterns: ["ls"] } });
    expect(translateOpenCode2Event(event("vcs.branch.updated", {}), state)).toEqual([]);
  });
});

describe("forms", () => {
  const form = {
    id: "f",
    sessionID: "s",
    title: "Pick",
    fields: [
      { key: "color", type: "string", title: "Color?", options: [{ value: "r", label: "Red" }] },
      {
        key: "tags",
        type: "multiselect",
        options: [
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ],
      },
      { key: "ok", type: "boolean", title: "OK?" },
      { key: "secret", type: "string", hidden: true },
    ],
  };

  it("round-trips answers to field values", () => {
    const question = openCode2FormQuestion(form);
    expect(question.questions.map((entry) => entry.header)).toEqual(["color", "tags", "ok"]);
    expect(openCode2FormAnswer(question, [["Red"], ["A", "B"], ["Yes"]])).toEqual({
      color: "r",
      tags: ["a", "b"],
      ok: true,
    });
    expect(openCode2FormAnswer(question, [["Blue"], [], []])).toEqual({ color: "Blue" });
  });
});

describe("client helpers", () => {
  it("converts and checks permissions", () => {
    const expected = toOpenCode2Permissions([{ permission: "*", pattern: "*", action: "deny" }]);
    expect(expected).toEqual([{ action: "*", resource: "*", effect: "deny" }]);
    expect(
      openCode2PermissionsApplied(
        [{ action: "x", resource: "y", effect: "allow" }, ...expected],
        expected,
      ),
    ).toBe(true);
    expect(openCode2PermissionsApplied([], expected)).toBe(false);
  });

  it("reads completion, busy state and messages from the context", () => {
    const context = [
      { type: "user", id: "u1", text: "hi" },
      {
        type: "assistant",
        id: "a1",
        content: [
          { type: "reasoning", text: "x" },
          { type: "text", text: "hello" },
        ],
      },
      { type: "idle", id: "i1" },
    ];
    expect(openCode2PromptCompleted(context, "u1")).toBe(true);
    expect(openCode2PromptCompleted(context.slice(0, 2), "u1")).toBe(false);
    expect(
      openCode2PromptCompleted(
        [
          { type: "compaction", id: "c" },
          { type: "idle", id: "i" },
        ],
        "u1",
      ),
    ).toBe(true);
    expect(openCode2PromptCompleted([{ type: "compaction", id: "c" }], "u1")).toBe(false);
    expect(openCode2SessionBusy({ time: { busy: 2, idle: 1 } })).toBe(true);
    expect(openCode2SessionBusy({ time: { busy: 1, idle: 2 } })).toBe(false);
    expect(openCode2ContextMessages(context)).toEqual([
      { info: { id: "u1", role: "user" }, parts: [{ id: "u1:text", type: "text", text: "hi" }] },
      {
        info: { id: "a1", role: "assistant" },
        parts: [{ id: "a1:1", type: "text", text: "hello" }],
      },
    ]);
  });
});

describe("Code Mode tool titles", () => {
  it("names an execute call by the tools it ran", async () => {
    const { openCode2ToolTitle } = await import("./openCode2Events.ts");
    expect(
      openCode2ToolTitle("execute", {
        toolCalls: [{ tool: "penkra_computer.screenshot" }, { tool: "read" }, { tool: "read" }],
      }),
    ).toBe("penkra_computer.screenshot, read");
    expect(openCode2ToolTitle("execute", { toolCalls: [] })).toBe("execute");
    expect(openCode2ToolTitle("shell", undefined)).toBe("shell");
  });
});

describe("tool completion keeps the call", () => {
  it("carries the tool name and input from the call to its completion", async () => {
    const { makeOpenCode2EventState, translateOpenCode2Event } = await import("./openCode2Events.ts");
    const state = makeOpenCode2EventState();
    const base = { id: "e", created: 1, location: { directory: "/w" } };
    const data = { sessionID: "s", assistantMessageID: "m", id: "c1" };
    translateOpenCode2Event({ ...base, type: "session.tool.input.started", data: { ...data, name: "shell" } } as never, state);
    translateOpenCode2Event({ ...base, type: "session.tool.called", data: { ...data, input: { command: "date" }, executed: false } } as never, state);
    const [done] = translateOpenCode2Event(
      { ...base, type: "session.tool.success", data: { ...data, content: [{ type: "text", text: "ok" }], metadata: {} } } as never,
      state,
    ) as unknown as Array<{ properties: Record<string, unknown> }>;
    expect(done!.properties).toMatchObject({ tool: "shell", toolName: "shell", input: { command: "date" } });
    expect(state.toolInputs.size).toBe(0);
  });
});

describe("text blocks", () => {
  it("gives each text block its own id so text between tools keeps its place", () => {
    const state = makeOpenCode2EventState();
    const ids = [0, 1].flatMap((ordinal) =>
      (
        translateOpenCode2Event(
          event("session.text.delta", { sessionID: "s", assistantMessageID: "m", ordinal, delta: "x" }),
          state,
        ) as unknown as Array<{ properties: { textID?: string } }>
      ).map((translated) => translated.properties.textID),
    );
    const [ended] = translateOpenCode2Event(
      event("session.text.ended", { sessionID: "s", assistantMessageID: "m", ordinal: 1, text: "x" }),
      state,
    ) as unknown as Array<{ properties: { textID?: string } }>;
    expect(ids).toEqual(["m:text:0", "m:text:1"]);
    expect(ended!.properties.textID).toBe("m:text:1");
  });
});

describe("compaction lifecycle", () => {
  it("reports automatic compaction progress and failure", () => {
    const state = makeOpenCode2EventState();
    const [started] = translateOpenCode2Event(
      event("session.compaction.started", { sessionID: "s", reason: "auto" }),
      state,
    ) as unknown as Array<{ type: string }>;
    const [failed] = translateOpenCode2Event(
      event("session.compaction.failed", {
        sessionID: "s",
        error: { type: "compaction.failed", message: "Compaction summary did not match the required template" },
      }),
      state,
    ) as unknown as Array<{ type: string; properties: { message: string } }>;
    expect(started!.type).toBe("session.next.compaction.started");
    expect(failed!.type).toBe("session.next.compaction.failed");
    expect(failed!.properties.message).toBe("Compaction summary did not match the required template");
  });
});
