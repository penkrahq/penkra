// FILE: threadGrounding.ts
// Purpose: What a long-running Thread needs to stay grounded through compaction, for every
// provider: the folder's standing rules, and a refresh message after each compaction. A
// compaction summary keeps what the model chose to keep; these come from Penkra's own records.

import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ThreadId } from "@penkra/contracts";
import { Effect } from "effect";
import * as SqlClient from "effect/sql/SqlClient";

/** Standing rules travel with every request, so they must stay short. */
export const FOLDER_RULES_MAX_CHARS = 24_000;
const RECENT_MESSAGES = 10;
const RECENT_MESSAGE_MAX_CHARS = 3_000;

export function folderRulesPath(stateDir: string, folderId: string): string {
  if (!/^[A-Za-z0-9._-]+$/u.test(folderId) || folderId.startsWith(".")) {
    throw new Error(`Invalid folder id "${folderId}".`);
  }
  return path.join(stateDir, "folder-rules", `${folderId}.md`);
}

export async function readFolderRules(stateDir: string, folderId: string): Promise<string | null> {
  try {
    const text = (await readFile(folderRulesPath(stateDir, folderId), "utf8")).trim();
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

/** Replaces the folder's rules; empty text removes them. */
export async function writeFolderRules(
  stateDir: string,
  folderId: string,
  text: string,
): Promise<void> {
  const file = folderRulesPath(stateDir, folderId);
  const trimmed = text.trim();
  if (trimmed.length > FOLDER_RULES_MAX_CHARS) {
    throw new Error(
      `Folder rules are ${trimmed.length} characters; the limit is ${FOLDER_RULES_MAX_CHARS}. Keep standing rules short and point to longer documents by path.`,
    );
  }
  if (trimmed.length === 0) {
    await rm(file, { force: true });
    return;
  }
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${trimmed}\n`, { mode: 0o600 });
  await rename(temporary, file);
}

/** The block every provider receives in its standing instructions. */
export function formatFolderRules(rules: string | null): string | null {
  return rules
    ? [
        "<penkra_folder_rules>",
        "The user's standing rules for this folder. They apply to every Thread in it and outrank anything a compaction summary says.",
        "",
        rules,
        "</penkra_folder_rules>",
      ].join("\n")
    : null;
}

export interface RecentMessage {
  readonly role: "user" | "assistant";
  readonly at: string;
  readonly text: string;
}

export function formatContextRefresh(input: {
  readonly threadId: string;
  readonly rules: string | null;
  readonly hostPolicy?: string | null;
  readonly recentMessages?: ReadonlyArray<RecentMessage>;
}): string {
  const recent = input.recentMessages ?? [];
  const lines = [
    "<penkra_context_refresh>",
    "This Thread's context was just compacted, so anything not in the summary is gone. Before you continue:",
    recent.length > 0
      ? "1. Read the recent messages below; they are Penkra's record, not the summary's."
      : `1. Read what was happening: run \`penkra threads read --thread-id ${input.threadId}\` (this Thread) through penkra_exec_command.`,
    "2. Check your task list if you keep one, and re-read any file your memory or the folder rules point to before acting on it.",
    "3. Penkra's own commands (other Threads, Apps, tabs) are reached through penkra_exec_command; `penkra --help` lists them.",
  ];
  if (input.hostPolicy) lines.push("", input.hostPolicy);
  const rules = formatFolderRules(input.rules);
  if (rules) lines.push("", rules);
  if (recent.length > 0) {
    lines.push("", `<recent_messages thread="${input.threadId}" order="oldest first">`);
    for (const message of recent) {
      const text =
        message.text.length > RECENT_MESSAGE_MAX_CHARS
          ? `${message.text.slice(0, RECENT_MESSAGE_MAX_CHARS)}… [cut; read the Thread for the rest]`
          : message.text;
      lines.push(`[${message.role} ${message.at}]`, text, "");
    }
    lines.push("</recent_messages>");
  }
  lines.push("</penkra_context_refresh>");
  return lines.join("\n");
}

/** The folder rules for the folder a Thread is in, or null. */
export const rulesForThread = (stateDir: string, threadId: ThreadId) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const [row] = yield* sql<{ folderId: string }>`
      SELECT folder_id AS "folderId" FROM threads WHERE id=${threadId}`;
    if (!row) return null;
    return yield* Effect.promise(() => readFolderRules(stateDir, row.folderId));
  }).pipe(Effect.orElseSucceed((): string | null => null));

/**
 * A refresh to put ahead of the next message when the Thread compacted since the previous
 * message was delivered, or null when it has not.
 */
export const refreshForNextMessage = (input: {
  readonly stateDir: string;
  readonly threadId: ThreadId;
  readonly currentMessageId: string;
  readonly hostPolicy: string | null;
}) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const [compaction] = yield* sql<{ seq: number }>`
      SELECT seq FROM thread_items
      WHERE thread_id=${input.threadId} AND kind='notice' AND json_valid(data)
        AND json_extract(data,'$.kind')='context-compaction'
      ORDER BY seq DESC LIMIT 1`;
    if (!compaction) return null;
    // A message delivered after the compaction already carried the refresh.
    const [laterUser] = yield* sql<{ seq: number }>`
      SELECT seq FROM thread_items
      WHERE thread_id=${input.threadId} AND kind='user' AND status='sent'
        AND seq>${compaction.seq} AND source_id<>${input.currentMessageId}
      LIMIT 1`;
    if (laterUser) return null;
    return yield* contextRefreshForThread(input);
  }).pipe(Effect.orElseSucceed((): string | null => null));

/** The refresh itself: rules, optional host policy, and Penkra's record of the last messages. */
export const contextRefreshForThread = (input: {
  readonly stateDir: string;
  readonly threadId: ThreadId;
  readonly currentMessageId?: string;
  readonly hostPolicy?: string | null;
}) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const rows = yield* sql<{ kind: string; text: string; createdAt: string }>`
      SELECT kind, text, created_at AS "createdAt" FROM thread_items
      WHERE thread_id=${input.threadId} AND source_id<>${input.currentMessageId ?? ""}
        AND ((kind='user' AND status='sent') OR (kind='text' AND status='done'))
        AND text IS NOT NULL AND length(trim(text))>0
      ORDER BY seq DESC LIMIT ${RECENT_MESSAGES}`;
    const rules = yield* rulesForThread(input.stateDir, input.threadId);
    return formatContextRefresh({
      threadId: input.threadId,
      rules,
      hostPolicy: input.hostPolicy ?? null,
      recentMessages: rows.toReversed().map((row) => ({
        role: row.kind === "user" ? ("user" as const) : ("assistant" as const),
        at: row.createdAt,
        text: row.text.trim(),
      })),
    });
  });
