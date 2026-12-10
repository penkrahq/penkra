// FILE: openCodeImageTransformPlugin.ts
// Purpose: The OpenCode plugin Penkra installs so a thread that accumulates
// many images stays usable: keep the newest four image occurrences and every
// image in the newest user message; older images become text notes.
// Layer: Provider runtime utility
//
// OpenCode 2.x loads default-exported `{ id, setup }` plugins from
// `$XDG_CONFIG_HOME/opencode/plugins/`. The `context` session hook sees the
// outgoing request: `messages[].content[]` holds `media` parts (attached images)
// and `tool-result` parts whose `result` may be `{ type: "content", value: [...] }`
// with `{ type: "file", mime, uri, name }` entries (tool images). The file is
// self-contained: it must not import from the Penkra server bundle.

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

export const OPENCODE_IMAGE_TRANSFORM_PLUGIN_FILE_NAME = "penkra-image-transform.js";

export const OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE = `// The smallest observed provider cap is 4 (HerWebCraft: "At most 4 image(s)").
// Go routes the same model to upstreams capped at 20/64 without limit metadata,
// so use one global cap; measured back-references are mostly k-1/k-2.
const IMAGE_BUDGET = 4;
const isImageMime = (mime) => typeof mime === "string" && mime.startsWith("image/");
const mediaMime = (part) => part?.media?.mediaType ?? part?.mediaType;
const isImageMedia = (part) => part?.type === "media" && isImageMime(mediaMime(part));
const isImageFile = (entry) => entry?.type === "file" && isImageMime(entry.mime);
const label = (name, mime) => "[image: " + (typeof name === "string" && name ? name : mime || "image") + "]";

export function limitImages(messages) {
  if (!Array.isArray(messages)) return;
  let newestUser = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1)
    if (messages[index]?.role === "user") { newestUser = index; break; }
  const occurrences = [];
  messages.forEach((message, messageIndex) => {
    if (!Array.isArray(message?.content)) return;
    message.content.forEach((part, partIndex) => {
      if (isImageMedia(part)) occurrences.push({ messageIndex, message, partIndex, part });
      else if (part?.type === "tool-result" && part.result?.type === "content" && Array.isArray(part.result.value))
        part.result.value.forEach((entry, entryIndex) => {
          if (isImageFile(entry)) occurrences.push({ messageIndex, tool: part, entryIndex, entry });
        });
    });
  });
  const kept = new Set(occurrences.filter((o) => o.messageIndex === newestUser));
  for (let index = occurrences.length - 1; index >= 0 && kept.size < IMAGE_BUDGET; index -= 1)
    kept.add(occurrences[index]);
  const removedByTool = new Map();
  for (const o of occurrences) {
    if (kept.has(o)) continue;
    if (!o.tool) {
      o.message.content[o.partIndex] = { type: "text", text: label(o.part.filename, mediaMime(o.part)) };
      continue;
    }
    let removed = removedByTool.get(o.tool);
    if (!removed) removedByTool.set(o.tool, (removed = new Map()));
    removed.set(o.entryIndex, label(o.entry.name, o.entry.mime));
  }
  for (const [tool, removed] of removedByTool)
    tool.result = {
      ...tool.result,
      value: tool.result.value.map((entry, index) =>
        removed.has(index) ? { type: "text", text: removed.get(index) } : entry,
      ),
    };
}

export default {
  id: "penkra-image-transform",
  setup: async (ctx) => {
    // Turns and compaction build their requests separately; cap both.
    await ctx.session.hook("context", (request) => limitImages(request.messages));
    await ctx.session.hook("compaction", (request) => limitImages(request.messages));
  },
};
`;

/** Where OpenCode 2.x discovers the plugin for one Penkra-managed profile. */
export function openCodeImageTransformPluginPath(profileRoot: string): string {
  return path.join(profileRoot, "xdg-config", "opencode", "plugins", OPENCODE_IMAGE_TRANSFORM_PLUGIN_FILE_NAME);
}

/** Writes the plugin file when missing or stale, and returns its path. */
export async function ensureOpenCodeImageTransformPlugin(profileRoot: string): Promise<string> {
  const pluginPath = openCodeImageTransformPluginPath(profileRoot);
  const existing = await readFile(pluginPath, "utf8").catch(() => null);
  if (existing === OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE) return pluginPath;
  await mkdir(path.dirname(pluginPath), { recursive: true, mode: 0o700 });
  const temporary = `${pluginPath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE, { mode: 0o600 });
    await rename(temporary, pluginPath);
  } finally {
    await rm(temporary, { force: true });
  }
  return pluginPath;
}
