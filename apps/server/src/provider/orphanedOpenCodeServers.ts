// FILE: orphanedOpenCodeServers.ts
// Purpose: OpenCode servers must not outlive the Penkra server that started them. Unlike the
// other providers they do not read stdin, so nothing tells them their owner is gone, and each one
// keeps every MCP helper it started (Computer Use included) alive with it.

import { spawn } from "node:child_process";
import path from "node:path";

import { defaultProcessTreeKiller } from "../processTreeKiller.ts";

const liveServerPids = new Set<number>();
let exitHookInstalled = false;

/**
 * Covers exits that skip scope finalizers, such as the watchdog after the desktop app crashes.
 * Returns the function that forgets the server once it has exited.
 */
export function trackOpenCodeServer(pid: number): () => void {
  if (!exitHookInstalled) {
    exitHookInstalled = true;
    process.once("exit", () => {
      for (const livePid of liveServerPids) {
        try {
          process.kill(livePid, "SIGTERM");
        } catch {
          // Already gone.
        }
      }
    });
  }
  liveServerPids.add(pid);
  return () => liveServerPids.delete(pid);
}

/**
 * Servers started from this state directory's own OpenCode runtime whose parent is gone. The
 * database lifecycle lock allows one Penkra server per state directory, so they are never in use.
 */
export function findOrphanedOpenCodeServers(
  psOutput: string,
  stateDir: string,
): ReadonlyArray<number> {
  const runtimePrefix = path.join(stateDir, "provider-runtimes", "opencode") + path.sep;
  const pids: number[] = [];
  for (const line of psOutput.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/u.exec(line);
    if (!match || match[2] !== "1") continue;
    const command = match[3]!;
    if (command.startsWith(runtimePrefix) && / serve(?: |$)/u.test(command))
      pids.push(Number(match[1]));
  }
  return pids;
}

const PS_TIMEOUT_MS = 3_000;

function readProcessTable(): Promise<string> {
  return new Promise((resolve) => {
    const child = spawn("ps", ["-axww", "-o", "pid=,ppid=,command="], {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: PS_TIMEOUT_MS,
    });
    let text = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => (text += chunk));
    child.on("error", () => resolve(""));
    child.on("close", (code) => resolve(code === 0 ? text : ""));
  });
}

const FORCE_STOP_AFTER_MS = 1_500;

/** Stops what an earlier run left behind. Never fails: startup must not depend on it. */
export async function stopOrphanedOpenCodeServers(input: {
  readonly stateDir: string;
}): Promise<ReadonlyArray<number>> {
  // A Windows child has no reparenting to recognise an orphan by.
  if (process.platform === "win32") return [];
  try {
    const orphans = findOrphanedOpenCodeServers(await readProcessTable(), input.stateDir);
    await Promise.all(
      orphans.map(async (rootPid) => {
        const tree = await defaultProcessTreeKiller.capture(rootPid);
        const onError = () => undefined;
        await defaultProcessTreeKiller.signal({ rootPid, signal: "SIGTERM", tree, onError });
        setTimeout(() => {
          void (async () => {
            const stillOrphaned = findOrphanedOpenCodeServers(
              await readProcessTable(),
              input.stateDir,
            ).includes(rootPid);
            await defaultProcessTreeKiller.signal({
              rootPid,
              signal: "SIGKILL",
              tree,
              includeRootTree: stillOrphaned,
              onError,
            });
          })().catch(() => undefined);
        }, FORCE_STOP_AFTER_MS).unref();
      }),
    );
    return orphans;
  } catch {
    return [];
  }
}
