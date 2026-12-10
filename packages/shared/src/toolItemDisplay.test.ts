import { describe, expect, it } from "vitest";
import { toolItemDisplay } from "./toolItemDisplay";

const row = (data: unknown, status = "done") => ({
  threadId: "t" as never,
  seq: 1,
  sourceId: "s",
  turnId: null,
  kind: "tool" as const,
  status,
  text: "shell",
  data: JSON.stringify(data),
  createdAt: "2026-12-10T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
});

const shell = (extra: Record<string, unknown>) => ({
  tone: "tool",
  kind: "tool.completed",
  summary: "shell",
  payload: {
    itemType: "command_execution",
    status: "completed",
    title: "shell",
    data: { tool: "shell", toolName: "shell", input: { command: "echo one" }, ...extra },
    ...("detail" in extra ? { detail: extra.detail } : {}),
  },
});

describe("toolItemDisplay details", () => {
  it("carries the command, its output and exit code for the opened row", () => {
    const display = toolItemDisplay(row(shell({ detail: "one", exitCode: 0 })));
    expect(display?.details).toMatchObject({ command: "echo one", output: "one", exitCode: 0 });
  });

  it("bounds long output and says it was cut", () => {
    const display = toolItemDisplay(row(shell({ detail: "x".repeat(20_000) })));
    expect(display?.details?.output?.length).toBe(16_000);
    expect(display?.details?.truncated).toBe(true);
  });
});
