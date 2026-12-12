// FILE: folderIcon.ts
// Purpose: Turn a local image file into the data URL a folder stores as its sidebar icon.
// Layer: Agent gateway utility

import { readFile } from "node:fs/promises";

import type { FolderIconDataUrl } from "@penkra/contracts";

/** Keeps the data URL inside FolderIconDataUrl's 100,000 characters. */
const MAX_ICON_BYTES = 70_000;

function imageType(bytes: Buffer): "png" | "jpeg" | "webp" | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    return "webp";
  return null;
}

export async function readFolderIcon(path: string): Promise<FolderIconDataUrl> {
  const bytes = await readFile(path);
  const type = imageType(bytes);
  if (!type) throw new Error("The icon must be a PNG, JPEG or WebP image.");
  if (bytes.length > MAX_ICON_BYTES)
    throw new Error("The icon is over 70 KB. Resize it to about 128 by 128 pixels.");
  return `data:image/${type};base64,${bytes.toString("base64")}`;
}
