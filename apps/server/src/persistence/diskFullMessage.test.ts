import { describe, expect, it } from "vitest";

import { DISK_FULL_MESSAGE, isDiskFullError } from "./NodeSqliteClient.ts";

describe("disk-full database errors", () => {
  it("recognises the ways SQLite and the OS report a full disk", () => {
    for (const text of [
      "database or disk is full",
      "SQLITE_FULL",
      "ENOSPC: no space left on device, write",
    ]) {
      expect(isDiskFullError(new Error(text))).toBe(true);
    }
  });
  it("leaves other errors alone", () => {
    expect(isDiskFullError(new Error("UNIQUE constraint failed"))).toBe(false);
  });
  it("tells the user what to do and that nothing is lost", () => {
    expect(DISK_FULL_MESSAGE).toMatch(/free up space/i);
    expect(DISK_FULL_MESSAGE).not.toMatch(/Failed to execute/);
  });
});
