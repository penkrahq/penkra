/**
 * Translates OpenCode 2.x `/api/event` frames into the event vocabulary the
 * OpenCode adapter already consumes (`message.updated`, `session.status`,
 * `session.idle`, `session.next.*`, `permission.*`, `question.*`).
 *
 * The adapter was written against the 1.x event stream; keeping its input
 * vocabulary stable means turn lifecycle, transcript mapping and permission
 * policy stay in one place. Every mapping here is pinned by recorded 2.4.5
 * streams in `fixtures/` (see `eventTranslator.test.ts`).
 */

export interface OpenCodeV2Frame {
  readonly id?: string;
  readonly type: string;
  readonly created?: number;
  readonly data?: Record<string, any>;
}

export interface TranslatedOpenCodeEvent {
  readonly type: string;
  readonly properties: Record<string, any>;
}

export interface OpenCodeV2TranslatorState {
  /** tool call id -> tool name, learned from `session.tool.input.started`. */
  readonly toolNames: Map<string, string>;
  /** form id -> question definitions, so replies can be mapped back to answers. */
  readonly questionForms: Map<string, ReadonlyArray<{ key: string }>>;
}

export const makeOpenCodeV2TranslatorState = (): OpenCodeV2TranslatorState => ({
  toolNames: new Map(),
  questionForms: new Map(),
});

const out = (type: string, properties: Record<string, any>): TranslatedOpenCodeEvent => ({
  type,
  properties,
});

const questionFromForm = (form: Record<string, any>) => {
  const fields: ReadonlyArray<Record<string, any>> = Array.isArray(form.fields) ? form.fields : [];
  return fields.map((field) => ({
    header: String(field.title ?? field.key ?? ""),
    question: String(field.description ?? field.title ?? ""),
    options: Array.isArray(field.options)
      ? field.options.map((option: Record<string, any>) => ({
          label: String(option.label ?? option.value ?? ""),
          description: String(option.description ?? ""),
        }))
      : [],
    ...(field.type === "array" ? { multiple: true } : {}),
    ...(field.custom === false ? { custom: false } : {}),
  }));
};

/** Returns the adapter-vocabulary events for one v2 frame (possibly none). */
export function translateOpenCodeV2Frame(
  state: OpenCodeV2TranslatorState,
  frame: OpenCodeV2Frame,
): ReadonlyArray<TranslatedOpenCodeEvent> {
  const d = frame.data ?? {};
  const timestamp = frame.created;
  switch (frame.type) {
    case "session.execution.started":
      return [out("session.status", { sessionID: d.sessionID, status: { type: "busy" } })];

    case "session.execution.succeeded":
      return [
        out("session.status", { sessionID: d.sessionID, status: { type: "idle" } }),
        out("session.idle", { sessionID: d.sessionID }),
      ];

    case "session.execution.interrupted":
      return [
        out("session.error", {
          sessionID: d.sessionID,
          error: { name: "MessageAbortedError", data: { message: d.reason ?? "Interrupted" } },
        }),
        out("session.status", { sessionID: d.sessionID, status: { type: "idle" } }),
        out("session.idle", { sessionID: d.sessionID }),
      ];

    case "session.execution.failed":
      return [
        out("session.error", {
          sessionID: d.sessionID,
          error: {
            name: String(d.error?.type ?? "UnknownError"),
            data: { message: d.error?.message ?? "" },
          },
        }),
      ];

    case "session.status":
      return [out("session.status", { sessionID: d.sessionID, status: d.status })];

    case "session.idle":
      return [];

    case "session.inbox.delivered":
      // The prompt reached the model loop: this is the v1 "user message observed" signal.
      return [
        out("message.updated", {
          sessionID: d.sessionID,
          info: {
            id: d.inboxID,
            sessionID: d.sessionID,
            role: "user",
            time: { created: timestamp ?? 0 },
          },
        }),
      ];

    case "session.text.delta":
      return [
        out("session.next.text.delta", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          delta: d.delta,
          timestamp,
        }),
      ];

    case "session.text.ended":
      return [
        out("session.next.text.ended", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          text: d.text,
          timestamp,
        }),
      ];

    case "session.reasoning.delta":
      return [
        out("session.next.reasoning.delta", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          reasoningID: `${d.assistantMessageID}:${d.ordinal}`,
          delta: d.delta,
          timestamp,
        }),
      ];

    case "session.reasoning.ended":
      return [
        out("session.next.reasoning.ended", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          reasoningID: `${d.assistantMessageID}:${d.ordinal}`,
          text: d.text,
          timestamp,
        }),
      ];

    case "session.tool.input.started":
      state.toolNames.set(String(d.id), String(d.name));
      return [];

    case "session.tool.called":
      return [
        out("session.next.tool.called", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          callID: d.id,
          tool: state.toolNames.get(String(d.id)) ?? "tool",
          input: d.input,
          provider: { executed: d.executed === true },
          timestamp,
        }),
      ];

    case "session.tool.progress":
    case "session.tool.success":
      return [
        out(
          frame.type === "session.tool.success"
            ? "session.next.tool.success"
            : "session.next.tool.progress",
          {
            sessionID: d.sessionID,
            assistantMessageID: d.assistantMessageID,
            callID: d.id,
            content: d.content ?? [],
            structured: d.structured ?? d.metadata ?? {},
            timestamp,
          },
        ),
      ];

    case "session.tool.failed":
      return [
        out("session.next.tool.failed", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          callID: d.id,
          error: { type: d.error?.type ?? "tool", message: d.error?.message ?? "Tool failed" },
          provider: { executed: d.executed === true },
          timestamp,
        }),
      ];

    case "session.shell.started":
      return [
        out("session.next.shell.started", {
          sessionID: d.sessionID,
          callID: d.shell?.id,
          command: d.shell?.command,
          timestamp,
        }),
      ];

    case "session.shell.ended":
      return [
        out("session.next.shell.ended", {
          sessionID: d.sessionID,
          callID: d.shell?.id,
          output: d.output?.output ?? "",
          timestamp,
        }),
      ];

    case "session.step.ended":
      return [
        out("session.next.step.ended", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          finish: d.finish,
          cost: d.cost,
          tokens: d.tokens,
          timestamp,
        }),
      ];

    case "session.step.failed":
      // An interrupt aborts the in-flight step first; the following
      // `session.execution.interrupted` is the single signal that settles the turn.
      if (d.error?.type === "aborted") return [];
      return [
        out("session.next.step.failed", {
          sessionID: d.sessionID,
          assistantMessageID: d.assistantMessageID,
          error: { type: d.error?.type ?? "step", message: d.error?.message ?? "" },
          timestamp,
        }),
      ];

    case "session.retry.scheduled":
      return [
        out("session.next.retried", {
          sessionID: d.sessionID,
          attempt: d.attempt,
          error: { type: d.error?.type ?? "retry", message: d.error?.message ?? "" },
          timestamp,
        }),
      ];

    case "session.compaction.ended":
      return [out("session.compacted", { sessionID: d.sessionID })];

    case "permission.asked":
      return [
        out("permission.asked", {
          id: d.id,
          sessionID: d.sessionID,
          permission: d.action,
          patterns: d.resources ?? [],
          always: d.save ?? [],
          metadata: {},
          tool:
            d.source?.type === "tool"
              ? { messageID: d.source.messageID, callID: d.source.id }
              : undefined,
        }),
      ];

    case "permission.replied":
      return [
        out("permission.replied", {
          sessionID: d.sessionID,
          requestID: d.id,
          reply: d.decision ?? d.reply,
        }),
      ];

    case "form.created": {
      const form = d.form ?? {};
      if (form.metadata?.kind !== "question") return [];
      state.questionForms.set(String(form.id), form.fields ?? []);
      return [
        out("question.asked", {
          id: form.id,
          sessionID: form.sessionID,
          questions: questionFromForm(form),
          tool: form.metadata?.tool
            ? { messageID: form.metadata.tool.messageID, callID: form.metadata.tool.id }
            : undefined,
        }),
      ];
    }

    case "form.replied": {
      const fields = state.questionForms.get(String(d.id));
      if (!fields) return [];
      state.questionForms.delete(String(d.id));
      const answer: Record<string, unknown> = d.answer ?? {};
      return [
        out("question.replied", {
          sessionID: d.sessionID,
          requestID: d.id,
          answers: fields.map((field) => {
            const value = answer[field.key];
            return Array.isArray(value)
              ? value.map(String)
              : value === undefined
                ? []
                : [String(value)];
          }),
        }),
      ];
    }

    case "form.cancelled": {
      if (!state.questionForms.delete(String(d.id))) return [];
      return [out("question.rejected", { sessionID: d.sessionID, requestID: d.id })];
    }

    default:
      return [];
  }
}
