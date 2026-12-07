// One verified native conversation import; the caller retains source ownership.
// OpenCode 2 exports a conversation as `{ info, messages }` over HTTP with tool output inline,
// so there are no side files (tool-output relocation, snapshots, plans) left to carry over.
import { isDeepStrictEqual } from "node:util";

export interface OpenCodeConversationExport {
  readonly info: Record<string, any> & { readonly id: string };
  readonly messages: ReadonlyArray<Record<string, any>>;
}

function safeComponent(value: string): boolean {
  return (
    value.length > 0 &&
    value !== "." &&
    value !== ".." &&
    !value.includes("/") &&
    !value.includes("\\")
  );
}

export function decodeOpenCodeConversationExport(
  value: unknown,
  sessionID: string,
): OpenCodeConversationExport {
  if (!value || typeof value !== "object" || !("info" in value) || !("messages" in value))
    throw new Error("OpenCode exported no conversation.");
  const exported = value as OpenCodeConversationExport;
  if (
    exported.info?.id !== sessionID ||
    !safeComponent(sessionID) ||
    !Array.isArray(exported.messages)
  )
    throw new Error("OpenCode exported a different or malformed conversation.");
  for (const message of exported.messages)
    if (
      !message ||
      typeof message.id !== "string" ||
      (message.sessionID !== undefined && message.sessionID !== sessionID)
    )
      throw new Error("OpenCode exported a message with a different native owner.");
  return exported;
}

/** Fields that legitimately differ between two stores: the owning project, location and clock. */
function conversationMetadata(info: OpenCodeConversationExport["info"]) {
  const {
    projectID: _project,
    location: _location,
    directory: _directory,
    permissions: _permissions,
    time,
    ...metadata
  } = info as Record<string, any>;
  const { updated: _updated, ...stableTime } = (time ?? {}) as Record<string, unknown>;
  return { ...metadata, time: stableTime };
}

export async function importOpenCodeConversation(input: {
  readonly conversation: OpenCodeConversationExport;
  readonly sourceDataRoot: string;
  readonly targetDataRoot: string;
  readonly directory: string;
  readonly signal: AbortSignal;
  readonly onStep?: (step: string) => void;
  readonly assertNoPeers: () => Promise<void>;
  readonly onCleanupError?: (path: string, cause: unknown) => void;
  readonly verifyPermissions?: () => Promise<void>;
  readonly deleteTarget: () => Promise<void>;
  readonly importConversation: (conversation: OpenCodeConversationExport) => Promise<void>;
  readonly exportConversation: (sessionID: string) => Promise<OpenCodeConversationExport>;
}): Promise<void> {
  const source = decodeOpenCodeConversationExport(input.conversation, input.conversation.info.id);
  if (input.sourceDataRoot === input.targetDataRoot)
    throw new Error("OpenCode conversation source and destination are identical.");
  let targetCleared = false;
  try {
    input.onStep?.("delete-target");
    await input.assertNoPeers();
    targetCleared = true;
    await input.deleteTarget();
    await input.assertNoPeers();
    input.signal.throwIfAborted();
    input.onStep?.("import");
    await input.importConversation(source);
    input.onStep?.("verify");
    const verified = decodeOpenCodeConversationExport(
      await input.exportConversation(source.info.id),
      source.info.id,
    );
    if (
      !isDeepStrictEqual(verified.messages, source.messages) ||
      !isDeepStrictEqual(conversationMetadata(verified.info), conversationMetadata(source.info))
    )
      throw new Error("OpenCode imported conversation does not match its source.");
    if (input.verifyPermissions) {
      input.onStep?.("permissions");
      await input.verifyPermissions();
    }
  } catch (cause) {
    if (targetCleared) {
      try {
        await input.assertNoPeers();
        await input.deleteTarget();
      } catch (cleanupCause) {
        input.onCleanupError?.(`session:${source.info.id}`, cleanupCause);
      }
    }
    throw cause;
  }
}
