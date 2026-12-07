// Contract: permission policy and user-input questions through the real adapter on 2.4.5.
import { ThreadId } from "@penkra/contracts";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { makeHarness, say, toolCall } from "./opencodeHarness.ts";

it("approval-required: the policy answers the permission ask and the turn finishes", async () => {
  const h = await makeHarness(({ users, last, res }) => {
    if (last.role !== "tool" && users.some((u) => /TOOL/.test(u))) return toolCall(res, "shell", { command: "echo hi", description: "hi" });
    say(res, "after tool");
  });
  const threadId = ThreadId.make("perm-thread");
  await h.run((adapter) => Effect.gen(function* () {
    yield* h.start(adapter, threadId, "approval-required");
    yield* h.turn(adapter, threadId, "TOOL please");
    yield* Effect.sleep("5000 millis");
    yield* adapter.stopAll();
  }));
  h.close();
  const kinds = h.events.map((e) => e.type);
  console.log("PERM KINDS", kinds.join(" "));
  const completed = h.events.filter((e) => e.type === "turn.completed").map((e) => e.payload?.state);
  console.log("PERM RESULT", JSON.stringify(completed), JSON.stringify(h.events.filter((e) => e.type === "runtime.warning" || e.type === "runtime.error").map((e) => e.payload?.message)));
  expect(completed).toEqual(["completed"]);
});

it("question: surfaces user input and resumes after the answer", async () => {
  const h = await makeHarness(({ users, last, res }) => {
    if (last.role !== "tool" && users.some((u) => /QUESTION/.test(u))) return toolCall(res, "question", { questions: [{ header: "Choice", question: "Choose a color", options: [{ label: "Blue", description: "Use blue" }], multiple: false }] });
    say(res, "thanks");
  });
  const threadId = ThreadId.make("question-thread");
  await h.run((adapter) => Effect.gen(function* () {
    yield* h.start(adapter, threadId, "full-access");
    yield* h.turn(adapter, threadId, "QUESTION please");
    yield* Effect.sleep("3000 millis");
    const asked = h.events.find((e) => e.type === "user-input.requested");
    expect(asked).toBeTruthy();
    const questionId = (asked.payload.questions[0] as any).id;
    yield* adapter.respondToUserInput(threadId, asked.requestId, { [questionId]: "Blue" });
    yield* Effect.sleep("4000 millis");
    yield* adapter.stopAll();
  }));
  h.close();
  const kinds = h.events.map((e) => e.type);
  console.log("Q KINDS", kinds.join(" "));
  expect(kinds).toContain("user-input.resolved");
  expect(h.events.filter((e) => e.type === "turn.completed").map((e) => e.payload?.state)).toEqual(["completed"]);
});
