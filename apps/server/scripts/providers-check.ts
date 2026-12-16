import { Effect } from "effect";
import { resolveManagedProviderArtifact } from "../src/provider/managedProviderArtifact.ts";
import {
  PINNED_PROVIDER_KINDS,
  PINNED_PROVIDER_RUNTIMES,
} from "../src/provider/pinnedProviderRuntimes.ts";

// GitHub rate-limits anonymous API calls per IP; shared CI runners hit that limit.
const githubFetch = (url: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
  if (token && new URL(url).hostname === "api.github.com")
    headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers });
};

// This operator command is deliberately read-only. Startup uses the committed
// manifest, not the results of this query.
const results = await Promise.all(
  PINNED_PROVIDER_KINDS.map(async (provider) => {
    const pinned = PINNED_PROVIDER_RUNTIMES.providers[provider].version;
    try {
      const latest = await Effect.runPromise(
        resolveManagedProviderArtifact({ provider, version: "latest", fetch: githubFetch }),
      );
      return { provider, pinned, latest: latest.version, error: null };
    } catch (error) {
      return {
        provider,
        pinned,
        latest: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }),
);
for (const result of results) {
  console.log(
    `${result.provider}\tpinned=${result.pinned}\tlatest=${result.latest ?? "unavailable"}${result.error ? `\terror=${result.error}` : ""}`,
  );
}
if (results.some((result) => result.error !== null)) process.exitCode = 1;

// `--require-current [--skip codex,claudeAgent]`: the release gate. A provider
// behind its latest version fails unless the release names it as a conscious skip.
const args = process.argv.slice(2);
if (args.includes("--require-current")) {
  const skipIndex = args.indexOf("--skip");
  const skipped = new Set(
    skipIndex >= 0
      ? (args[skipIndex + 1] ?? "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean)
      : [],
  );
  for (const name of skipped) {
    if (!(PINNED_PROVIDER_KINDS as readonly string[]).includes(name)) {
      console.error(`Unknown provider in --skip: ${name}`);
      process.exitCode = 1;
    }
  }
  for (const result of results) {
    if (result.latest === null || result.latest === result.pinned) continue;
    if (skipped.has(result.provider)) {
      console.log(`${result.provider}: ${result.pinned} kept, ${result.latest} skipped for this release`);
      continue;
    }
    console.error(
      `${result.provider} is pinned to ${result.pinned} but ${result.latest} is out. ` +
        `Run \`bun run providers:bump ${result.provider} ${result.latest}\`, ` +
        `or name it in the release's skip_provider_updates input.`,
    );
    process.exitCode = 1;
  }
}
