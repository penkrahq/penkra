import { describe, expect, it } from "vitest";
import { withOpenCode2Credentials } from "./opencodeRuntime.ts";

describe("withOpenCode2Credentials", () => {
  it("moves API keys into the inline provider config and drops the 1.x variable", () => {
    const env = withOpenCode2Credentials({
      PATH: "/bin",
      OPENCODE_AUTH_CONTENT: JSON.stringify({ "opencode-go": { type: "api", key: "k1" } }),
      OPENCODE_CONFIG_CONTENT: JSON.stringify({
        plugin: ["/p.js"],
        provider: { "opencode-go": { name: "Go", options: { timeout: false } } },
      }),
    });
    expect(env.OPENCODE_AUTH_CONTENT).toBeUndefined();
    expect(env.PATH).toBe("/bin");
    expect(JSON.parse(env.OPENCODE_CONFIG_CONTENT!)).toEqual({
      plugin: ["/p.js"],
      provider: { "opencode-go": { name: "Go", options: { timeout: false, apiKey: "k1" } } },
    });
  });

  it("creates the config when none is set and leaves keyless environments alone", () => {
    expect(
      JSON.parse(
        withOpenCode2Credentials({
          OPENCODE_AUTH_CONTENT: JSON.stringify({ opencode: { type: "api", key: "z" } }),
        }).OPENCODE_CONFIG_CONTENT!,
      ),
    ).toEqual({ provider: { opencode: { options: { apiKey: "z" } } } });
    expect(withOpenCode2Credentials({ A: "1" })).toEqual({ A: "1" });
  });
});

import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openCode2UpgradePhase } from "./opencodeRuntime.ts";

describe("openCode2UpgradePhase", () => {
  const database = (setup: string) => {
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), "oc2-upgrade-")), "opencode.db");
    const db = new DatabaseSync(file);
    db.exec(setup);
    db.close();
    return file;
  };
  it("is complete for a store that never had 1.x sessions", () => {
    expect(openCode2UpgradePhase(database("CREATE TABLE kv (key TEXT, value TEXT)"))).toBe("completed");
  });
  it("is pending until OpenCode records the 1.x session copy as completed", () => {
    const file = database(
      `CREATE TABLE session (id TEXT); CREATE TABLE kv (key TEXT, value TEXT);
       INSERT INTO kv VALUES ('migration.v1-v2', '{"phase":"sessions","cursor":"ses_1"}');`,
    );
    expect(openCode2UpgradePhase(file)).toBe("pending");
    const db = new DatabaseSync(file);
    db.exec(`UPDATE kv SET value = '{"phase":"completed"}'`);
    db.close();
    expect(openCode2UpgradePhase(file)).toBe("completed");
    expect(openCode2UpgradePhase(database("CREATE TABLE session (id TEXT)"))).toBe("pending");
  });
});
