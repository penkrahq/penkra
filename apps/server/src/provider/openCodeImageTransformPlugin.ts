// FILE: openCodeImageTransformPlugin.ts
// Purpose: The OpenCode plugin Penkra installs so a thread that accumulates
// many images stays usable: keep the newest four image occurrences and every
// image in the newest user message; older images become text notes. Tool
// attachments are removed and noted in the tool output, never made into text parts.
// Layer: Provider runtime utility
// Exports: OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE,
//          openCodeImageTransformPluginPath, ensureOpenCodeImageTransformPlugin
//
// OpenCode 2 loads a plugin from a directory listed in the `plugins` array of its
// config. Penkra writes this directory into its own home and injects the path
// through OPENCODE_CONFIG_CONTENT (see openCodeSharedMcpConfig.ts). The file is
// self-contained: it must not import from the Penkra server bundle.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export const OPENCODE_IMAGE_TRANSFORM_PLUGIN_FILE_NAME = "index.js";

/**
 * A standalone OpenCode plugin. `output.messages` is `{ info, parts }[]`. The
 * newest user message keeps every image. Remaining budget goes to the newest
 * top-level file parts and tool attachments. No other nested values are touched.
 */
export const OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE = `// The smallest observed provider cap is 4 (HerWebCraft: "At most 4 image(s)").
// Go routes the same model to upstreams capped at 20/64 without limit metadata,
// so use one global cap; measured back-references are mostly k-1/k-2.
const IMAGE_BUDGET = 4;
const IMAGE_MIME_PREFIX = "image/";

// OpenCode 2 model messages carry images as { type: "media", media: { mediaType, source }, filename }.
const isImagePart = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  value.type === "media" &&
  typeof value.media?.mediaType === "string" &&
  value.media.mediaType.startsWith(IMAGE_MIME_PREFIX);

const imageLabel = (part) => {
  if (typeof part.filename === "string" && part.filename.length > 0) return part.filename;
  const source = part.media?.source;
  if (source?.type === "url" && typeof source.url === "string" && source.url.startsWith("file:")) {
    try {
      return decodeURIComponent(new URL(source.url).pathname);
    } catch {
      // Fall through to the mime label.
    }
  }
  return part.media?.mediaType ?? "image";
};

const toTextPart = (part) => ({ type: "text", text: "[image: " + imageLabel(part) + "]" });

// Images inside tool results sit in a content array on the tool-result block.
const toolResultContents = (part) => {
  if (part?.type !== "tool-result") return [];
  const candidates = [part.content, part.result?.content, part.output?.content];
  return candidates.filter(Array.isArray);
};

export const transformImages = (messages) => {
  if (!Array.isArray(messages)) return messages;
  let newestUserIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === "user") {
      newestUserIndex = index;
      break;
    }
  }
  const occurrences = [];
  for (let messageIndex = 0; messageIndex < messages.length; messageIndex += 1) {
    const content = messages[messageIndex]?.content;
    if (!Array.isArray(content)) continue;
    for (let partIndex = 0; partIndex < content.length; partIndex += 1) {
      const part = content[partIndex];
      if (isImagePart(part)) occurrences.push({ messageIndex, list: content, partIndex, image: part });
      else {
        for (const list of toolResultContents(part)) {
          for (let nestedIndex = 0; nestedIndex < list.length; nestedIndex += 1) {
            if (isImagePart(list[nestedIndex])) {
              occurrences.push({ messageIndex, list, partIndex: nestedIndex, image: list[nestedIndex], nested: true });
            }
          }
        }
      }
    }
  }
  const kept = new Set(occurrences.filter((entry) => entry.messageIndex === newestUserIndex));
  for (let index = occurrences.length - 1; index >= 0 && kept.size < IMAGE_BUDGET; index -= 1) {
    kept.add(occurrences[index]);
  }
  for (const entry of occurrences) {
    if (!kept.has(entry)) entry.list[entry.partIndex] = toTextPart(entry.image);
  }
  return messages;
};

export default {
  id: "penkra-image-transform",
  async setup(ctx) {
    ctx.session.hook("context", async (event) => {
      transformImages(event.messages);
    });
  },
};
`;

export function openCodeImageTransformPluginPath(homeDir: string): string {
  return path.join(homeDir, ".penkra", "opencode-plugins", "penkra-image-transform");
}

/** Writes the directory plugin when missing or stale, and returns the directory. */
export async function ensureOpenCodeImageTransformPlugin(homeDir: string): Promise<string> {
  const directory = openCodeImageTransformPluginPath(homeDir);
  const files = [
    [OPENCODE_IMAGE_TRANSFORM_PLUGIN_FILE_NAME, OPENCODE_IMAGE_TRANSFORM_PLUGIN_SOURCE],
    ["package.json", JSON.stringify({ name: "penkra-image-transform", type: "module", main: OPENCODE_IMAGE_TRANSFORM_PLUGIN_FILE_NAME, exports: { ".": `./${OPENCODE_IMAGE_TRANSFORM_PLUGIN_FILE_NAME}` } })],
  ] as const;
  await mkdir(directory, { recursive: true });
  for (const [name, source] of files) {
    const target = path.join(directory, name);
    const existing = await readFile(target, "utf8").catch(() => null);
    if (existing !== source) await writeFile(target, source, "utf8");
  }
  return directory;
}
