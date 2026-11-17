import { describe, expect, it } from "vitest";

import { mergeSystemMessages } from "./localModelService.ts";

describe("mergeSystemMessages", () => {
  it("folds every system message into one leading message", () => {
    expect(
      mergeSystemMessages([
        { role: "system", content: "a" },
        { role: "user", content: "hi" },
        { role: "system", content: [{ type: "text", text: "b" }] },
        { role: "assistant", content: "yo" },
      ]),
    ).toEqual([
      { role: "system", content: "a\n\nb" },
      { role: "user", content: "hi" },
      { role: "assistant", content: "yo" },
    ]);
  });

  it("leaves conversations without system messages alone", () => {
    const messages = [{ role: "user", content: "hi" }];
    expect(mergeSystemMessages(messages)).toEqual(messages);
  });
});
