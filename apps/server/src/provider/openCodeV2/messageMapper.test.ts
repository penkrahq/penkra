import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mapOpenCodeV2Messages } from "./messageMapper.ts";
import { openCodeUnconfirmedIdleHasCompletedReply } from "../Layers/OpenCodeAdapter.ts";

const recorded = (name: string) =>
  (JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as any).rest.messages.body.data
    .slice()
    .reverse(); // recorded newest-first; the client requests ascending order

describe("OpenCode 2 message mapper", () => {
  it("maps a tool turn to v1 user/assistant entries with tool and text parts", () => {
    const entries = mapOpenCodeV2Messages("ses_x", recorded("tool"));
    expect(entries.map((e) => e.info.role)).toEqual(["user", "assistant", "assistant"]);
    const toolMessage = entries[1]!;
    expect(toolMessage.info.parentID).toBe(entries[0]!.info.id);
    expect(toolMessage.parts[0]).toMatchObject({ type: "tool", tool: "bash", callID: "call_1", state: { status: "completed" } });
    expect(entries[2]!.parts[0]).toMatchObject({ type: "text", text: "Hello there" });
  });

  it("keeps idle reconciliation working: a completed reply after the prompt confirms the turn", () => {
    const entries = mapOpenCodeV2Messages("ses_x", recorded("tool"));
    expect(openCodeUnconfirmedIdleHasCompletedReply(entries as any, entries[0]!.info.id)).toBe(true);
  });
});
