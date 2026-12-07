import { seedThreadFolderFixture } from "./threadFixtures.ts";
import { MessageId, ThreadId } from "@penkra/contracts";
import { assert, it } from "@effect/vitest";
import { Effect } from "effect";

import { sendMessage, type SendDriver } from "./sendMessage.ts";
import { enqueueMessage, readThreadQueue } from "./threadQueue.ts";
import { createThread, makeThreadPublisher, setThreadState } from "./threadStore.ts";
import { runMigrations } from "../persistence/Migrations.ts";
import * as NodeSqliteClient from "../persistence/NodeSqliteClient.ts";

const at = "2026-12-07T00:00:00.000Z";
const driver: SendDriver = {
  isRunning: () => Effect.succeed(true),
  claimAttachments: () => Effect.void,
  dispatch: () => Effect.void,
};
const fromAgent = (id: string) => ({
  messageId: MessageId.make(id),
  attachments: [],
  origin: { _tag: "agent" as const, senderThreadId: ThreadId.make("sender") },
  text: id,
  queuedAt: at,
});

const run = (options: {
  readonly provider: string;
  readonly supportsSteer: boolean;
  readonly queued: number;
  readonly autoSteer: boolean;
}) =>
  Effect.gen(function* () {
    yield* runMigrations();
    yield* seedThreadFolderFixture("core-test-folder", "space-1");
    yield* createThread({
      id: "target",
      spaceId: "space-1",
      folderId: "core-test-folder",
      title: "target",
      provider: options.provider,
      model: "m",
      runtimeMode: "full-access",
      createdBy: "user" as const,
      createdAt: at,
    });
    yield* setThreadState("target", "running", "turn-1", null, at);
    for (let i = 0; i < options.queued; i += 1) yield* enqueueMessage("target", fromAgent(`q${i}`));
    const { admission } = yield* sendMessage(makeThreadPublisher(), driver, {
      threadId: "target",
      message: fromAgent("new"),
      dispatchMode: "auto",
      autoSteer: options.autoSteer,
      supportsSteer: options.supportsSteer,
    });
    return { admission, queue: yield* readThreadQueue("target") };
  }).pipe(Effect.provide(NodeSqliteClient.layerMemory()));

it.effect("setting on, native steer, empty queue: the message steers", () =>
  Effect.gen(function* () {
    const r = yield* run({ provider: "codex", supportsSteer: true, queued: 0, autoSteer: true });
    assert.strictEqual(r.admission.plan, "steer");
  }),
);
it.effect("setting on, no native steer: the message interrupts and delivers, never queues", () =>
  Effect.gen(function* () {
    const r = yield* run({ provider: "opencode", supportsSteer: false, queued: 0, autoSteer: true });
    assert.strictEqual(r.admission.plan, "interrupt-deliver");
    assert.strictEqual(r.queue.length, 0);
  }),
);
it.effect("setting on, messages already waiting: the message still does not queue", () =>
  Effect.gen(function* () {
    const r = yield* run({ provider: "codex", supportsSteer: true, queued: 2, autoSteer: true });
    assert.strictEqual(r.admission.plan, "steer");
    assert.strictEqual(r.queue.length, 2);
  }),
);
it.effect("setting off: the message queues", () =>
  Effect.gen(function* () {
    const r = yield* run({ provider: "codex", supportsSteer: true, queued: 0, autoSteer: false });
    assert.strictEqual(r.admission.plan, "queue");
  }),
);
