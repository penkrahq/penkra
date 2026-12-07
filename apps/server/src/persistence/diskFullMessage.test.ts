import { describe, expect, it } from "vitest";

import { isDiskFullError } from "./NodeSqliteClient.ts";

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
});
