import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  FOLDER_RULES_MAX_CHARS,
  folderRulesPath,
  formatContextRefresh,
  readFolderRules,
  writeFolderRules,
} from "./threadGrounding";

const dirs: string[] = [];
const stateDir = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "penkra-rules-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe("folder rules", () => {
  it("round-trips, removes on empty text, and refuses oversized rules", async () => {
    const dir = stateDir();
    expect(await readFolderRules(dir, "folder-1")).toBeNull();
    await writeFolderRules(dir, "folder-1", "  - Keep TODO.md current.\n");
    expect(await readFolderRules(dir, "folder-1")).toBe("- Keep TODO.md current.");
    await expect(
      writeFolderRules(dir, "folder-1", "x".repeat(FOLDER_RULES_MAX_CHARS + 1)),
    ).rejects.toThrow(/limit/);
    expect(await readFolderRules(dir, "folder-1")).toBe("- Keep TODO.md current.");
    await writeFolderRules(dir, "folder-1", "  ");
    expect(await readFolderRules(dir, "folder-1")).toBeNull();
  });

  it("never resolves outside the rules directory", () => {
    expect(() => folderRulesPath("/s", "../etc")).toThrow();
    expect(() => folderRulesPath("/s", "a/b")).toThrow();
    expect(folderRulesPath("/s", "5a6e4c63-5045")).toBe("/s/folder-rules/5a6e4c63-5045.md");
  });
});

describe("context refresh", () => {
  it("points at the Thread when it has no messages to carry", () => {
    const text = formatContextRefresh({ threadId: "t-1", rules: null });
    expect(text).toContain("penkra threads read --thread-id t-1");
    expect(text).not.toContain("<penkra_folder_rules>");
  });

  it("carries rules, host policy and recent messages, oldest first, cut when long", () => {
    const text = formatContextRefresh({
      threadId: "t-1",
      rules: "- Plain words.",
      hostPolicy: "# Penkra",
      recentMessages: [
        { role: "user", at: "2026-12-10T08:00:00Z", text: "first" },
        { role: "assistant", at: "2026-12-10T08:01:00Z", text: "y".repeat(5_000) },
      ],
    });
    expect(text).toContain("- Plain words.");
    expect(text).toContain("# Penkra");
    expect(text.indexOf("first")).toBeLessThan(text.indexOf("yyyy"));
    expect(text).toContain("[cut; read the Thread for the rest]");
    expect(text).not.toContain("penkra threads read --thread-id");
  });
});
