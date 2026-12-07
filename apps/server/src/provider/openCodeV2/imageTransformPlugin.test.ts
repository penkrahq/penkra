import { describe, expect, it } from "vitest";
import { OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE } from "../openCodeImageTransformPlugin.ts";

const load = async () =>
  (await import(`data:text/javascript;base64,${Buffer.from(OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE).toString("base64")}`)) as {
    transformImages: (messages: any[]) => any[];
    default: { id: string; setup: (ctx: any) => Promise<void> };
  };
const image = (name: string) => ({ type: "media", media: { mediaType: "image/png", source: { type: "base64", data: "AAAA" } }, filename: name });
const user = (...content: any[]) => ({ role: "user", content: [{ type: "text", text: "hi" }, ...content] });

describe("OpenCode 2 image transform plugin", () => {
  it("keeps the newest four images and every image in the newest user message", async () => {
    const { transformImages } = await load();
    const messages = [user(image("1.png"), image("2.png")), user(image("3.png"), image("4.png")), user(image("5.png"), image("6.png"), image("7.png"))];
    transformImages(messages);
    const kinds = messages.map((m) => m.content.filter((c: any) => c.type !== "text" || c.text !== "hi").map((c: any) => (c.type === "media" ? c.filename : c.text)));
    expect(kinds).toEqual([
      ["[image: 1.png]", "[image: 2.png]"],
      ["[image: 3.png]", "4.png"],
      ["5.png", "6.png", "7.png"],
    ]);
  });

  it("downgrades images in tool results beyond the budget", async () => {
    const { transformImages } = await load();
    const results = Array.from({ length: 6 }, (_, i) => ({ role: "tool", content: [{ type: "tool-result", id: `c${i}`, content: [image(`t${i}.png`)] }] }));
    transformImages(results);
    const left = results.map((m) => m.content[0]!.content[0]!.type);
    expect(left).toEqual(["text", "text", "media", "media", "media", "media"]);
  });

  it("registers a context hook on setup", async () => {
    const plugin = (await load()).default;
    let registered = "";
    await plugin.setup({ session: { hook: (name: string) => (registered = name) } });
    expect(plugin.id).toBe("penkra-image-transform");
    expect(registered).toBe("context");
  });
});
