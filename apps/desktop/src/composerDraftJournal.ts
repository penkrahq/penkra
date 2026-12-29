// FILE: composerDraftJournal.ts
// Purpose: Owns crash-durable composer binary assets and live voice journals.
// Layer: Electron main-process storage

import * as FS from "node:fs";
import * as Path from "node:path";

import type { DesktopComposerAssetDescriptor, DesktopVoiceRecording } from "@penkra/contracts";
import { resolveDesktopPlatformAdapter } from "./desktopPlatform";

const ROOT_DIRECTORY_NAME = "composer-drafts-v1";
const VOICE_INDEX_FILE_NAME = "voice-index.json";
const MAX_ASSET_BYTES = 256 * 1024 * 1024;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

interface VoiceIndexFile {
  version: 1;
  jobs: DesktopVoiceRecording[];
}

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

function parseVoiceIndex(value: unknown): VoiceIndexFile {
  const jobs = (value as Partial<VoiceIndexFile> | null)?.jobs;
  return {
    version: 1,
    jobs: (Array.isArray(jobs) ? jobs : []).filter(
      (job) =>
        typeof job?.id === "string" && SAFE_ID.test(job.id) && typeof job.threadId === "string",
    ),
  };
}

export class ComposerDraftJournal {
  readonly #rootPath: string;
  readonly #assetsPath: string;
  readonly #voicesPath: string;
  readonly #voiceIndexPath: string;
  #voiceMutation = Promise.resolve();
  /** Recordings a window of this run already owns. */
  readonly #ownedVoiceIds = new Set<string>();

  constructor(userDataPath: string) {
    this.#rootPath = Path.join(userDataPath, ROOT_DIRECTORY_NAME);
    this.#assetsPath = Path.join(this.#rootPath, "assets");
    this.#voicesPath = Path.join(this.#rootPath, "voice");
    this.#voiceIndexPath = Path.join(this.#rootPath, VOICE_INDEX_FILE_NAME);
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

  async createVoice(recording: DesktopVoiceRecording): Promise<void> {
    assertSafeId(recording.id, "voice recording id");
    this.#ownedVoiceIds.add(recording.id);
    await this.#mutateVoices(async (index) => {
      await writeFileAtomically(this.#voicePath(recording.id), new Uint8Array());
      index.jobs.push({ id: recording.id, threadId: recording.threadId });
    });
  }

  async appendVoice(input: { id: string; bytes: Uint8Array }): Promise<void> {
    assertSafeId(input.id, "voice recording id");
    const path = this.#voicePath(input.id);
    const { size } = await FS.promises.stat(path);
    if (size + input.bytes.byteLength > MAX_ASSET_BYTES) {
      throw new Error("The voice note is too long.");
    }
    await FS.promises.appendFile(path, input.bytes);
  }

  async claimLeftoverVoices(): Promise<DesktopVoiceRecording[]> {
    await this.#voiceMutation;
    const leftover = (await this.#readVoiceIndex()).jobs.filter(
      (job) => !this.#ownedVoiceIds.has(job.id),
    );
    for (const job of leftover) this.#ownedVoiceIds.add(job.id);
    return leftover;
  }

  async readVoice(id: string): Promise<Float32Array> {
    assertSafeId(id, "voice recording id");
    const bytes = await FS.promises.readFile(this.#voicePath(id));
    // Copied so the samples are aligned; a crash can leave part of a sample at the end.
    return new Float32Array(
      Uint8Array.from(bytes.subarray(0, bytes.byteLength - (bytes.byteLength % 4))).buffer,
    );
  }

  async deleteVoice(id: string): Promise<void> {
    assertSafeId(id, "voice recording id");
    await this.#mutateVoices(async (index) => {
      index.jobs = index.jobs.filter((candidate) => candidate.id !== id);
      await FS.promises.rm(this.#voicePath(id), { force: true });
    });
  }

  #voicePath(id: string): string {
    return Path.join(this.#voicesPath, `${id}.f32le`);
  }

  async #readVoiceIndex(): Promise<VoiceIndexFile> {
    try {
      return parseVoiceIndex(JSON.parse(await FS.promises.readFile(this.#voiceIndexPath, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, jobs: [] };
      if (error instanceof SyntaxError) return { version: 1, jobs: [] };
      throw error;
    }
  }

  #mutateVoices(operation: (index: VoiceIndexFile) => void | Promise<void>): Promise<void> {
    const mutation = this.#voiceMutation.then(async () => {
      const index = await this.#readVoiceIndex();
      await operation(index);
      await writeFileAtomically(this.#voiceIndexPath, `${JSON.stringify(index)}\n`);
    });
    this.#voiceMutation = mutation.catch(() => undefined);
    return mutation;
  }
}
