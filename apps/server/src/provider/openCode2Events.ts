// FILE: openCode2Events.ts
// Purpose: Translates OpenCode 2.x events into the event shapes Penkra's OpenCode adapter
// handles. OpenCode 1.19 previewed most of the 2.x loop as `session.next.*` with the data in
// `properties`; 2.x renames those `session.*`, moves the data to `data`, and replaces message
// and part events with inbox, step, execution and compaction events.
// Layer: Provider runtime utility

import type { OpenCodeEvent } from "@opencode/client/promise";

/** A 1.x-shaped event: `{ type, properties }`, as the adapter's handler reads it. */
export interface LegacyOpenCodeEvent {
  readonly type: string;
  readonly properties: Record<string, unknown>;
}

export interface OpenCode2EventState {
  /** Tool names by call id: 2.x names the tool on `tool.input.started`, not on `tool.called`. */
  readonly toolNames: Map<string, string>;
  /** Tool input by call id, so completion can keep what the call was (command, path). */
  readonly toolInputs: Map<string, unknown>;
}

export function makeOpenCode2EventState(): OpenCode2EventState {
  return { toolNames: new Map(), toolInputs: new Map() };
}

const legacy = (type: string, properties: Record<string, unknown>): LegacyOpenCodeEvent => ({
  type,
  properties,
});

/** 2.x structured errors carry `{type, message}`; 1.x handlers read `{name, data:{message}}`. */
function legacyError(error: { readonly type: string; readonly message: string } | undefined) {
  if (!error) return undefined;
  return { name: error.type, message: error.message, data: { message: error.message } };
}

/** The 1.x tool result shape the adapter reads: a list of text parts (its output). */
function toolText(
  content: ReadonlyArray<{ readonly type: string; readonly text?: string }> | undefined,
) {
  return (content ?? []).flatMap((part) =>
    part.type === "text" && part.text ? [{ type: "text" as const, text: part.text }] : [],
  );
}

/**
 * The 1.x-shaped events for one 2.x event, in order. Events with no 1.x counterpart return an
 * empty list.
 */
export function translateOpenCode2Event(
  event: OpenCodeEvent,
  state: OpenCode2EventState,
): ReadonlyArray<LegacyOpenCodeEvent> {
  const timestamp =
    "created" in event && typeof event.created === "number" ? event.created : Date.now();
  switch (event.type) {
    case "session.inbox.delivered":
      // The user message Penkra sent (its id) reached the session.
      return [
        legacy("message.updated", {
          sessionID: event.data.sessionID,
          info: { id: event.data.inboxID, role: "user", sessionID: event.data.sessionID },
        }),
      ];

    case "session.execution.started":
      return [
        legacy("session.status", { sessionID: event.data.sessionID, status: { type: "busy" } }),
      ];

    case "session.execution.succeeded":
      return [legacy("session.idle", { sessionID: event.data.sessionID })];

    case "session.execution.failed":
      return [
        legacy("session.error", {
          sessionID: event.data.sessionID,
          error: legacyError(event.data.error),
        }),
      ];

    case "session.execution.interrupted":
      return [
        legacy("session.error", {
          sessionID: event.data.sessionID,
          error: { name: "MessageAbortedError", message: event.data.reason, data: {} },
        }),
        legacy("session.idle", { sessionID: event.data.sessionID }),
      ];

    case "session.text.delta":
      return [
        legacy("session.next.text.delta", {
          sessionID: event.data.sessionID,
          assistantMessageID: event.data.assistantMessageID,
          // One item per text block, so text between tool calls stays in place.
          textID: `${event.data.assistantMessageID}:text:${event.data.ordinal}`,
          delta: event.data.delta,
          timestamp,
        }),
      ];

    case "session.text.ended":
      return [
        legacy("session.next.text.ended", {
          sessionID: event.data.sessionID,
          assistantMessageID: event.data.assistantMessageID,
          // One item per text block, so text between tool calls stays in place.
          textID: `${event.data.assistantMessageID}:text:${event.data.ordinal}`,
          text: event.data.text,
          timestamp,
        }),
      ];

    case "session.reasoning.delta":
      return [
        legacy("session.next.reasoning.delta", {
          sessionID: event.data.sessionID,
          reasoningID: `${event.data.assistantMessageID}:reasoning:${event.data.ordinal}`,
          delta: event.data.delta,
          timestamp,
        }),
      ];

    case "session.reasoning.ended":
      return [
        legacy("session.next.reasoning.ended", {
          sessionID: event.data.sessionID,
          reasoningID: `${event.data.assistantMessageID}:reasoning:${event.data.ordinal}`,
          text: event.data.text,
          timestamp,
        }),
      ];

    case "session.tool.input.started":
      state.toolNames.set(event.data.id, event.data.name);
      return [];

    case "session.tool.called":
      state.toolInputs.set(event.data.id, event.data.input);
      return [
        legacy("session.next.tool.called", {
          sessionID: event.data.sessionID,
          callID: event.data.id,
          tool: state.toolNames.get(event.data.id) ?? "tool",
          input: event.data.input,
          timestamp,
        }),
      ];

    case "session.tool.progress": {
      const tool = openCode2ToolTitle(state.toolNames.get(event.data.id), event.data.metadata);
      return tool
        ? [
            legacy("session.next.tool.progress", {
              sessionID: event.data.sessionID,
              callID: event.data.id,
              tool,
              timestamp,
            }),
          ]
        : [];
    }

    case "session.tool.success": {
      const toolName = state.toolNames.get(event.data.id);
      const tool = openCode2ToolTitle(toolName, event.data.metadata);
      const input = state.toolInputs.get(event.data.id);
      state.toolNames.delete(event.data.id);
      state.toolInputs.delete(event.data.id);
      return [
        legacy("session.next.tool.success", {
          sessionID: event.data.sessionID,
          callID: event.data.id,
          ...(tool ? { tool } : {}),
          ...(toolName ? { toolName } : {}),
          ...(input !== undefined ? { input } : {}),
          content: toolText(event.data.content),
          structured: event.data.metadata,
          timestamp,
        }),
      ];
    }

    case "session.tool.failed": {
      const toolName = state.toolNames.get(event.data.id);
      const input = state.toolInputs.get(event.data.id);
      state.toolInputs.delete(event.data.id);
      const tool = openCode2ToolTitle(
        toolName,
        (event.data as { metadata?: unknown }).metadata,
      );
      state.toolNames.delete(event.data.id);
      return [
        legacy("session.next.tool.failed", {
          sessionID: event.data.sessionID,
          callID: event.data.id,
          ...(tool ? { tool } : {}),
          ...(toolName ? { toolName } : {}),
          ...(input !== undefined ? { input } : {}),
          error: legacyError(event.data.error),
          timestamp,
        }),
      ];
    }

    case "session.step.ended":
      return [
        legacy("session.next.step.ended", {
          sessionID: event.data.sessionID,
          assistantMessageID: event.data.assistantMessageID,
          finish: event.data.finish,
          cost: event.data.cost,
          tokens: event.data.tokens,
          timestamp,
        }),
      ];

    case "session.step.failed":
      return [
        legacy("session.next.step.failed", {
          sessionID: event.data.sessionID,
          error: legacyError(event.data.error),
          timestamp,
        }),
      ];

    case "session.retry.scheduled":
      return [
        legacy("session.next.retried", {
          sessionID: event.data.sessionID,
          error: legacyError(event.data.error),
          timestamp,
        }),
      ];

    case "session.shell.started":
      return [
        legacy("session.next.shell.started", {
          sessionID: event.data.sessionID,
          callID: event.data.shell.id,
          command: event.data.shell.command,
          timestamp,
        }),
      ];

    case "session.shell.ended":
      return [
        legacy("session.next.shell.ended", {
          sessionID: event.data.sessionID,
          callID: event.data.shell.id,
          output: event.data.output.output,
          timestamp,
        }),
      ];

    case "session.compaction.ended":
      return [legacy("session.compacted", { sessionID: event.data.sessionID })];

    // Automatic compactions show progress; a failed one must not read as compacted.
    case "session.compaction.started":
      return [legacy("session.next.compaction.started", { sessionID: event.data.sessionID })];

    case "session.compaction.failed":
      return [
        legacy("session.next.compaction.failed", {
          sessionID: event.data.sessionID,
          message: event.data.error?.message ?? "Context compaction failed",
        }),
      ];

    case "permission.asked":
      return [
        legacy("permission.asked", {
          id: event.data.id,
          sessionID: event.data.sessionID,
          permission: event.data.action,
          patterns: event.data.resources,
          metadata: event.data.metadata ?? {},
        }),
      ];

    case "permission.replied":
      return [
        legacy("permission.replied", {
          sessionID: event.data.sessionID,
          requestID: event.data.requestID,
          reply: event.data.reply,
        }),
      ];

    case "form.created":
      return [legacy("question.asked", openCode2FormQuestion(event.data.form))];

    case "form.replied":
      return [
        legacy("question.replied", {
          sessionID: event.data.sessionID,
          requestID: event.data.id,
          answers: Object.values(event.data.answer).map((value) =>
            Array.isArray(value) ? value : [String(value)],
          ),
        }),
      ];

    case "form.cancelled":
      return [
        legacy("question.rejected", { sessionID: event.data.sessionID, requestID: event.data.id }),
      ];

    default:
      return [];
  }
}

interface OpenCode2Form {
  readonly id: string;
  readonly sessionID: string;
  readonly title: string;
  readonly fields: ReadonlyArray<{
    readonly key: string;
    readonly type: string;
    readonly title?: string;
    readonly description?: string;
    readonly hidden?: boolean;
    readonly options?: ReadonlyArray<{
      readonly value: string;
      readonly label: string;
      readonly description?: string;
    }>;
  }>;
}

/**
 * A 2.x form as a 1.x question request. Each visible field is one question; its key is the
 * question header, so answers map back to field keys. Options keep their values so a chosen
 * label can be sent back as the value the form expects.
 */
export function openCode2FormQuestion(form: OpenCode2Form) {
  const fields = form.fields.filter((field) => field.hidden !== true);
  return {
    id: form.id,
    sessionID: form.sessionID,
    questions: fields.map((field) => ({
      header: field.key,
      question: field.title ?? field.description ?? form.title,
      options: (field.type === "boolean"
        ? [
            { value: "true", label: "Yes" },
            { value: "false", label: "No" },
          ]
        : (field.options ?? [])
      ).map((option) => ({
        label: option.label,
        description: option.description ?? "",
        value: option.value,
      })),
      multiple: field.type === "multiselect",
      fieldType: field.type,
    })),
  };
}

/** Answers in 1.x question order, back to a 2.x form answer keyed by field. */
export function openCode2FormAnswer(
  request: ReturnType<typeof openCode2FormQuestion>,
  answers: ReadonlyArray<ReadonlyArray<string>>,
): Record<string, string | number | boolean | ReadonlyArray<string>> {
  const answer: Record<string, string | number | boolean | ReadonlyArray<string>> = {};
  request.questions.forEach((question, index) => {
    const chosen = (answers[index] ?? []).map(
      (label) => question.options.find((option) => option.label === label)?.value ?? label,
    );
    if (chosen.length === 0) return;
    if (question.fieldType === "multiselect") answer[question.header] = chosen;
    else if (question.fieldType === "boolean") answer[question.header] = chosen[0] === "true";
    else if (question.fieldType === "number" || question.fieldType === "integer")
      answer[question.header] = Number(chosen[0]);
    else answer[question.header] = chosen[0]!;
  });
  return answer;
}

/**
 * Code Mode runs tools inside one `execute` call and reports them in
 * `metadata.toolCalls`; show those names instead of the wrapper's.
 */
export function openCode2ToolTitle(tool: string | undefined, metadata: unknown): string | undefined {
  const calls = (metadata as { toolCalls?: unknown } | undefined)?.toolCalls;
  if (!Array.isArray(calls)) return tool;
  const names = [
    ...new Set(
      calls.flatMap((call) =>
        typeof (call as { tool?: unknown })?.tool === "string" ? [(call as { tool: string }).tool] : [],
      ),
    ),
  ];
  return names.length > 0 ? names.join(", ") : tool;
}
