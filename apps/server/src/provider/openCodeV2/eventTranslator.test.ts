import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  makeOpenCodeV2TranslatorState,
  translateOpenCodeV2Frame,
  type OpenCodeV2Frame,
} from "./eventTranslator.ts";

const load = (name: string) =>
  (JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as { events: OpenCodeV2Frame[] }).events;
const run = (name: string) => {
  const state = makeOpenCodeV2TranslatorState();
  return load(name).flatMap((frame) => translateOpenCodeV2Frame(state, frame));
};
const types = (name: string) => run(name).map((e) => e.type);

describe("OpenCode 2 event translator (recorded 2.4.5 streams)", () => {
  it("plain text turn: delivered prompt, busy, text, step usage, idle", () => {
    expect(types("text")).toEqual([
      "session.status", // busy
      "message.updated", // inbox.delivered => user prompt observed
      "session.next.text.delta",
      "session.next.text.ended",
      "session.next.step.ended",
      "session.status", // idle
      "session.idle",
    ]);
    const delivered = run("text").find((e) => e.type === "message.updated")!;
    const enq = load("text").find((f) => f.type === "session.inbox.enqueued")!;
    expect(delivered.properties.info.id).toBe(enq.data!.inboxID);
    expect(run("text").find((e) => e.type === "session.next.step.ended")!.properties.tokens.input).toBe(7);
  });

  it("tool turn: names the tool from input.started and completes it", () => {
    const events = run("tool");
    const called = events.find((e) => e.type === "session.next.tool.called")!;
    expect(called.properties).toMatchObject({ callID: "call_1", tool: "bash", input: { command: "echo hello" } });
    expect(events.some((e) => e.type === "session.next.tool.success" && e.properties.callID === "call_1")).toBe(true);
    expect(events.at(-1)!.type).toBe("session.idle");
  });

  it("permission turn: ask maps to permission.asked with action and patterns", () => {
    const events = run("permission");
    const asked = events.find((e) => e.type === "permission.asked")!;
    expect(asked.properties).toMatchObject({ permission: "shell", patterns: ["echo hello"] });
    expect(events.some((e) => e.type === "permission.replied")).toBe(true);
  });

  it("question turn: form becomes question.asked and the reply maps back", () => {
    const events = run("question");
    const asked = events.find((e) => e.type === "question.asked")!;
    expect(asked.properties.questions).toEqual([
      { header: "Choice", question: "Choose a color", options: [{ label: "Blue", description: "Use blue" }] },
    ]);
    const replied = events.find((e) => e.type === "question.replied")!;
    expect(replied.properties.requestID).toBe(asked.properties.id);
    expect(replied.properties.answers).toEqual([[]]);
  });
});
