import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  makeOpenCodeV2TranslatorState,
  translateOpenCodeV2Frame,
  type OpenCodeV2Frame,
} from "./eventTranslator.ts";

const load = (name: string) =>
  (
    JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8")) as {
      events: OpenCodeV2Frame[];
    }
  ).events;
const run = (name: string) => {
  const state = makeOpenCodeV2TranslatorState();
  return load(name).flatMap((frame) => translateOpenCodeV2Frame(state, frame));
};

// Consent: a recorded 2.4.5 permission ask must surface as `permission.asked` (never silently
// dropped), or the provider would wait forever / the policy would never see it.
describe("OpenCode 2 event translator", () => {
  it("surfaces a permission ask with its action and resources", () => {
    const events = run("permission");
    const asked = events.find((e) => e.type === "permission.asked")!;
    expect(asked.properties).toMatchObject({ permission: "shell", patterns: ["echo hello"] });
    expect(events.some((e) => e.type === "permission.replied")).toBe(true);
  });
});
