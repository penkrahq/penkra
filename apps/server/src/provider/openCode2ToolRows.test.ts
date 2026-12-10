import { describe, expect, it } from "vitest";
import { openCodeSearchToolDetail, openCodeTodoWriteTasks } from "./Layers/OpenCodeAdapter.ts";

describe("OpenCode 2.x tool rows", () => {
  it("turns a todowrite call into the thread task list", () => {
    // Shape captured from opencode 2.5.1 `run --format json` with experimental.todo.
    const payload = openCodeTodoWriteTasks({
      toolName: "todowrite",
      input: {
        todos: [
          { content: "check date", status: "completed" },
          { content: "write summary", status: "in_progress" },
        ],
      },
    });
    expect(payload?.tasks).toEqual([
      { task: "check date", status: "completed" },
      { task: "write summary", status: "inProgress" },
    ]);
    expect(openCodeTodoWriteTasks({ toolName: "read", input: { todos: [] } })).toBeNull();
  });

  it("labels glob and grep rows with what they searched for", () => {
    expect(openCodeSearchToolDetail({ input: { pattern: "*.md" } })).toBe("*.md");
    expect(openCodeSearchToolDetail({ input: { pattern: "beta", path: "src" } })).toBe(
      "beta in src",
    );
    expect(openCodeSearchToolDetail({ input: { path: "notes.txt" } })).toBeUndefined();
  });
});
