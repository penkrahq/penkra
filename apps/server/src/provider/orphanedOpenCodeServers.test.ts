import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  findOrphanedOpenCodeServers,
  stopOrphanedOpenCodeServers,
} from "./orphanedOpenCodeServers";

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const waitUntil = async (done: () => boolean) => {
  for (let i = 0; i < 100 && !done(); i++) await new Promise((r) => setTimeout(r, 100));
  return done();
};

describe("orphaned OpenCode servers", () => {
  it("picks only parentless servers of this state directory", () => {
    const bin = "/h/userdata/provider-runtimes/opencode/versions/1.19.6/opencode";
    const table = [
      ` 10     1 ${bin} serve --hostname 127.0.0.1 --port 0`,
      ` 11   500 ${bin} serve --hostname 127.0.0.1 --port 0`,
      ` 12     1 ${bin} export ses_1`,
      ` 13     1 /h/dev/provider-runtimes/opencode/versions/1.19.6/opencode serve --port 0`,
      ` 14     1 /opt/homebrew/bin/opencode serve`,
      ` 15     1 tail -f ${bin} serve`,
    ].join("\n");
    expect(findOrphanedOpenCodeServers(table, "/h/userdata")).toEqual([10]);
  });

  it.skipIf(process.platform === "win32")(
    "stops a real server and its child after their owner was killed",
    async () => {
      const stateDir = realpathSync(mkdtempSync(path.join(tmpdir(), "penkra-orphan-")));
      try {
        const dir = path.join(stateDir, "provider-runtimes", "opencode", "versions", "1");
        mkdirSync(dir, { recursive: true });
        const bin = path.join(dir, "opencode");
        // `ps` reports the path a process was started by, so a link stands in for the runtime.
        symlinkSync("/bin/bash", bin);
        writeFileSync(path.join(stateDir, "serve"), "sleep 300 & echo $$ $!; wait\n");
        const owner = spawn("/bin/sh", ["-c", `"${bin}" serve & wait`], {
          cwd: stateDir,
          stdio: ["ignore", "pipe", "ignore"],
        });
        const [server, helper] = await new Promise<number[]>((resolve) =>
          owner.stdout.once("data", (d) => resolve(String(d).trim().split(" ").map(Number))),
        );
        expect(await stopOrphanedOpenCodeServers({ stateDir })).toEqual([]);
        owner.kill("SIGKILL");
        await new Promise((r) => owner.once("exit", r));
        expect(await stopOrphanedOpenCodeServers({ stateDir })).toEqual([server]);
        expect(await waitUntil(() => !alive(server!) && !alive(helper!))).toBe(true);
      } finally {
        rmSync(stateDir, { recursive: true, force: true });
      }
    },
  );

  it.skipIf(process.platform === "win32")(
    "stops a tracked server when its owner exits without running finalizers",
    async () => {
      const module = fileURLToPath(new URL("./orphanedOpenCodeServers.ts", import.meta.url));
      const script = `
        import { spawn } from "node:child_process";
        const { trackOpenCodeServer } = await import(${JSON.stringify(module)});
        const child = spawn("sleep", ["300"], { stdio: "ignore" });
        trackOpenCodeServer(child.pid);
        console.log(child.pid);
        process.exit(1);`;
      const result = spawnSync("bun", ["-e", script], { encoding: "utf8" });
      const pid = Number(result.stdout.trim());
      expect(pid, result.stderr).toBeGreaterThan(0);
      expect(await waitUntil(() => !alive(pid))).toBe(true);
    },
  );
});
