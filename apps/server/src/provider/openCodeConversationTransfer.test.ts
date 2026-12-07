import { describe, expect, it } from "vitest";
import {
  importOpenCodeConversation,
  type OpenCodeConversationExport,
} from "./openCodeConversationTransfer.ts";

const source: OpenCodeConversationExport = {
  info: {
    id: "ses_1",
    projectID: "a",
    location: { directory: "/w" },
    time: { created: 1, updated: 2 },
    title: "t",
  },
  messages: [{ id: "m1", type: "user", text: "hi" }],
};

const run = (overrides: Partial<Parameters<typeof importOpenCodeConversation>[0]> = {}) => {
  const calls: string[] = [];
  let stored: OpenCodeConversationExport | undefined;
  return {
    calls,
    result: importOpenCodeConversation({
      conversation: source,
      sourceDataRoot: "/src",
      targetDataRoot: "/dst",
      directory: "/w",
      signal: new AbortController().signal,
      assertNoPeers: async () => {},
      deleteTarget: async () => {
        calls.push("delete");
        stored = undefined;
      },
      importConversation: async (c) => {
        calls.push("import");
        stored = {
          info: { ...c.info, projectID: "b", time: { created: 1, updated: 99 } },
          messages: c.messages,
        };
      },
      exportConversation: async () => stored!,
      ...overrides,
    }),
  };
};

describe("importOpenCodeConversation", () => {
  it("imports and verifies, ignoring project and update-time differences", async () => {
    const { calls, result } = run();
    await result;
    expect(calls).toEqual(["delete", "import"]);
  });

  it("rolls the target back when the imported messages differ", async () => {
    const { calls, result } = run({
      exportConversation: async () => ({ info: source.info, messages: [] }),
    });
    await expect(result).rejects.toThrow(/does not match/);
    expect(calls).toEqual(["delete", "import", "delete"]);
  });

  it("refuses identical source and target stores", async () => {
    const { result } = run({ targetDataRoot: "/src" });
    await expect(result).rejects.toThrow(/identical/);
  });
});
