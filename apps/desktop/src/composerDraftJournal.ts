// FILE: composerDraftJournal.ts
// Purpose: Owns crash-durable composer binary assets.
// Layer: Electron main-process storage

import * as FS from "node:fs";
import * as Path from "node:path";

import type { DesktopComposerAssetDescriptor } from "@penkra/contracts";
import { resolveDesktopPlatformAdapter } from "./desktopPlatform";

const ROOT_DIRECTORY_NAME = "composer-drafts-v1";
const MAX_ASSET_BYTES = 256 * 1024 * 1024;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function assertSafeId(value: string, label: string): void {
  if (!SAFE_ID.test(value)) throw new Error(`Invalid ${label}.`);
}

async function syncDirectory(path: string): Promise<void> {
  if (!resolveDesktopPlatformAdapter().processLifecycle.syncDirectories) return;
  const handle = await FS.promises.open(path, "r").catch(() => null);
  if (!handle) return;
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function writeFileAtomically(path: string, contents: Uint8Array | string): Promise<void> {
  const directory = Path.dirname(path);
  const temporaryPath = `${path}.${process.pid}.${Date.now()}.tmp`;
  await FS.promises.mkdir(directory, { recursive: true, mode: 0o700 });
  let handle: FS.promises.FileHandle | null = null;
  try {
    handle = await FS.promises.open(temporaryPath, "wx", 0o600);
    await handle.writeFile(contents);
    await handle.sync();
    await handle.close();
    handle = null;
    await FS.promises.rename(temporaryPath, path);
    await syncDirectory(directory);
  } finally {
    await handle?.close().catch(() => undefined);
    await FS.promises.rm(temporaryPath, { force: true }).catch(() => undefined);
  }
}

export class ComposerDraftJournal {
  readonly #assetsPath: string;

  constructor(userDataPath: string) {
    this.#assetsPath = Path.join(userDataPath, ROOT_DIRECTORY_NAME, "assets");
  }

  async writeAsset(input: {
    id: string;
    draftId: string;
    name: string;
    mimeType: string;
    bytes: Uint8Array;
  }): Promise<DesktopComposerAssetDescriptor> {
    assertSafeId(input.id, "composer asset id");
    if (input.bytes.byteLength > MAX_ASSET_BYTES) throw new Error("Composer asset is too large.");
    const path = Path.join(this.#assetsPath, `${input.id}.bin`);
    await writeFileAtomically(path, input.bytes);
    return {
      id: input.id,
      draftId: input.draftId,
      name: input.name,
      mimeType: input.mimeType,
      sizeBytes: input.bytes.byteLength,
      committedBytes: input.bytes.byteLength,
    };
  }

  async readAsset(id: string): Promise<Uint8Array | null> {
    assertSafeId(id, "composer asset id");
    try {
      const bytes = await FS.promises.readFile(Path.join(this.#assetsPath, `${id}.bin`));
      if (bytes.byteLength > MAX_ASSET_BYTES) return null;
      return new Uint8Array(bytes);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async deleteAsset(id: string): Promise<void> {
    assertSafeId(id, "composer asset id");
    await FS.promises.rm(Path.join(this.#assetsPath, `${id}.bin`), { force: true });
  }
}
