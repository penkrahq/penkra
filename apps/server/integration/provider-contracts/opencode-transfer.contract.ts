// Contract: copy a native conversation between two profiles through the real adapter on 2.4.5.
import { mkdirSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ThreadId } from "@penkra/contracts";
import { Effect } from "effect";
import { expect, it } from "vitest";
import { makeHarness, say } from "./opencodeHarness.ts";

it("copyNativeConversation round-trips a conversation into another profile, then deletes it", async () => {
  const h = await makeHarness(({ res }) => say(res, "copied reply"));
  const threadId = ThreadId.make("xfer-thread");
  const targetRoot = mkdtempSync(path.join(os.tmpdir(), "oc2-target-"));
  const target = path.join(targetRoot, "profile");
  mkdirSync(target, { recursive: true });
  let sessionId = "";
  await h.run((adapter) =>
    Effect.gen(function* () {
      const session = yield* h.start(adapter, threadId, "full-access");
      sessionId = (session.resumeCursor as any).openCodeSessionId;
      yield* h.turn(adapter, threadId, "hello transfer");
      yield* Effect.sleep("3000 millis");
      yield* adapter.stopAll();
      console.log("XFER session", sessionId, JSON.stringify(session.resumeCursor));
      const launch = (yield* Effect.promise(async () => h.managedLaunch)) as any;
      const targetLaunch = {
        ...launch,
        profileRoot: target,
        nativeStateRoot: undefined,
        childEnvironment: (base: NodeJS.ProcessEnv) => ({
          ...launch.childEnvironment(base),
          XDG_DATA_HOME: path.join(target, "xdg-data"),
          XDG_STATE_HOME: path.join(target, "xdg-state"),
          OPENCODE_DB: path.join(target, "opencode.db"),
        }),
      };
      const copied = yield* adapter.copyNativeConversation({
        providerSessionId: sessionId,
        sourceProfileRoot: launch.profileRoot,
        managedLaunch: targetLaunch,
        runtimeMode: "full-access",
        assertNoPeers: async () => {},
      });
      expect(copied).toBe(sessionId);
      yield* adapter.deleteNativeConversation({
        providerSessionId: sessionId,
        profileRoot: target,
        binaryPath: launch.binaryPath,
      });
    }),
  );
  h.close();
});
