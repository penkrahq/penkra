import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE } from "./openCodeImageTransformPlugin.ts";

async function load() {
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), "oc2-image-")), "plugin.mjs");
  await writeFile(file, OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE);
  return (await import(pathToFileURL(file).href)) as {
    limitImages: (messages: unknown[]) => void;
    default: { id: string; setup: (ctx: unknown) => Promise<void> };
  };
}
const toolImage = (name: string) => ({
  role: "tool",
  content: [
    {
      type: "tool-result",
      result: {
        type: "content",
        value: [{ type: "text", text: "shot" }, { type: "file", mime: "image/png", uri: "data:x", name }],
      },
    },
  ],
});
const userImage = (name: string) => ({
  role: "user",
  content: [{ type: "text", text: "see" }, { type: "media", filename: name, media: { type: "base64", data: "x", mediaType: "image/png" } }],
});
const images = (messages: any[]) =>
  messages.flatMap((m) =>
    m.content.flatMap((p: any) =>
      p.type === "media" ? [p.filename] : p.type === "tool-result" ? p.result.value.filter((v: any) => v.type === "file").map((v: any) => v.name) : [],
    ),
  );

describe("OpenCode image cap plugin", () => {
  it("keeps the newest four images and notes the rest", async () => {
    const { limitImages } = await load();
    const messages: any[] = [userImage("u1"), ...["t1", "t2", "t3", "t4", "t5"].map(toolImage), { role: "user", content: [{ type: "text", text: "next" }] }];
    limitImages(messages);
    expect(images(messages)).toEqual(["t2", "t3", "t4", "t5"]);
    expect(messages[0].content[1]).toEqual({ type: "text", text: "[image: u1]" });
    expect(messages[1].content[0].result.value[1]).toEqual({ type: "text", text: "[image: t1]" });
  });

  it("keeps every image in the newest user message", async () => {
    const { limitImages } = await load();
    const newest = { role: "user", content: ["a", "b", "c", "d", "e"].map((n) => userImage(n).content[1]) };
    const messages: any[] = [toolImage("old"), newest];
    limitImages(messages);
    expect(images(messages)).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("registers on both turn and compaction requests", async () => {
    const plugin = (await load()).default;
    const hooks: string[] = [];
    await plugin.setup({ session: { hook: async (name: string) => void hooks.push(name) } });
    expect(plugin.id).toBe("penkra-image-transform");
    expect(hooks).toEqual(["context", "compaction"]);
  });
});
