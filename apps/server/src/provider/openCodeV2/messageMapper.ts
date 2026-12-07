/**
 * Maps OpenCode 2.x `Session.Message.Info` entries to the `{ info, parts }`
 * entries (1.x shape) that the adapter's snapshot, reconciliation, rollback
 * and compaction code reads. Messages with no 1.x equivalent (model/agent
 * switches, idle markers, shell, skill, system) are omitted.
 */
export interface V1MessageEntry {
  readonly info: Record<string, any> & { id: string; role: "user" | "assistant" };
  readonly parts: ReadonlyArray<Record<string, any>>;
}

const toolStatus = (status: string) =>
  status === "completed"
    ? "completed"
    : status === "failed" || status === "error"
      ? "error"
      : status === "running"
        ? "running"
        : "pending";

const contentText = (content: unknown): string =>
  Array.isArray(content)
    ? content
        .filter((c) => c && c.type === "text")
        .map((c) => String(c.text ?? ""))
        .join("\n")
    : "";

/** `messages` must be in ascending (oldest-first) order. */
export function mapOpenCodeV2Messages(
  sessionID: string,
  messages: ReadonlyArray<Record<string, any>>,
): V1MessageEntry[] {
  const out: V1MessageEntry[] = [];
  let lastUserId: string | undefined;
  for (const m of messages) {
    if (m.type === "user") {
      lastUserId = m.id;
      out.push({
        info: { id: m.id, sessionID, role: "user", time: { created: m.time?.created ?? 0 } },
        parts: [
          { id: `${m.id}:text`, sessionID, messageID: m.id, type: "text", text: m.text ?? "" },
        ],
      });
    } else if (m.type === "assistant") {
      const parts: Record<string, any>[] = [];
      (m.content ?? []).forEach((c: Record<string, any>, index: number) => {
        const id = `${m.id}:${index}`;
        if (c.type === "text") {
          parts.push({
            id,
            sessionID,
            messageID: m.id,
            type: "text",
            text: c.text ?? "",
            time: { start: m.time?.created, end: m.time?.completed },
          });
        } else if (c.type === "reasoning") {
          parts.push({
            id,
            sessionID,
            messageID: m.id,
            type: "reasoning",
            text: c.text ?? "",
            time: { start: m.time?.created, end: m.time?.completed },
          });
        } else if (c.type === "tool") {
          parts.push({
            id,
            sessionID,
            messageID: m.id,
            type: "tool",
            callID: c.id,
            tool: c.name,
            state: {
              status: toolStatus(c.state?.status ?? "pending"),
              input: c.state?.input ?? {},
              output: contentText(c.state?.content),
              metadata: c.state?.metadata ?? {},
              time: { start: c.time?.ran ?? c.time?.created, end: c.time?.completed },
              ...(c.state?.error ? { error: c.state.error.message ?? String(c.state.error) } : {}),
            },
          });
        }
      });
      out.push({
        info: {
          id: m.id,
          sessionID,
          role: "assistant",
          ...(lastUserId ? { parentID: lastUserId } : {}),
          modelID: m.model?.id,
          providerID: m.model?.providerID,
          agent: m.agent,
          finish: m.finish,
          cost: m.cost,
          tokens: m.tokens,
          time: {
            created: m.time?.created ?? 0,
            ...(m.time?.completed !== undefined ? { completed: m.time.completed } : {}),
          },
          ...(m.error
            ? { error: { name: m.error.type ?? "Error", data: { message: m.error.message } } }
            : {}),
        },
        parts,
      });
    } else if (m.type === "compaction") {
      const completed = m.status === "completed";
      out.push({
        info: {
          id: m.id,
          sessionID,
          role: "assistant",
          summary: true,
          ...(lastUserId ? { parentID: lastUserId } : {}),
          time: {
            created: m.time?.created ?? 0,
            ...(completed ? { completed: m.time?.completed ?? m.time?.created ?? 0 } : {}),
          },
          ...(m.status === "failed"
            ? {
                error: {
                  name: m.error?.type ?? "CompactionError",
                  data: { message: m.error?.message ?? "Compaction failed" },
                },
              }
            : {}),
        },
        parts: m.summary
          ? [{ id: `${m.id}:text`, sessionID, messageID: m.id, type: "text", text: m.summary }]
          : [],
      });
    }
  }
  return out;
}
