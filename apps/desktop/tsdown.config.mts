// FILE: tsdown.config.ts
// Purpose: Builds Electron main/preload code and controls diagnostic source maps.
// Layer: Desktop build config
// Depends on: tsdown.

import { readFileSync } from "node:fs";
import { defineConfig } from "tsdown";

const sourcemapEnv = process.env.PENKRA_DESKTOP_SOURCEMAP?.trim().toLowerCase();
const buildSourcemap = sourcemapEnv === "1" || sourcemapEnv === "true";
const registryTrustedKeys =
  process.env.PENKRA_REGISTRY_TRUSTED_KEYS?.trim() ||
  readFileSync(new URL("./registry-trust-keys.json", import.meta.url), "utf8").trim();
if (
  !registryTrustedKeys ||
  !Array.isArray(JSON.parse(registryTrustedKeys)) ||
  JSON.parse(registryTrustedKeys).length === 0
)
  throw new Error("Registry trust keys must be a non-empty array.");
const shared = {
  format: "cjs" as const,
  outDir: "dist-electron",
  sourcemap: buildSourcemap,
  outExtensions: () => ({ js: ".js" }),
};

export default defineConfig([
  {
    ...shared,
    entry: ["src/entry.ts", "src/main.ts", "src/appTestHost.ts"],
    clean: true,
    // Electron exposes this builtin only at runtime; keeping it external avoids
    // asking Rolldown to resolve a package that intentionally does not exist.
    external: ["original-fs"],
    define: {
      __PENKRA_REGISTRY_TRUSTED_KEYS__: JSON.stringify(registryTrustedKeys),
    },
    noExternal: (id) => id.startsWith("@penkra/"),
  },
  {
    ...shared,
    entry: ["src/appNodeControllerRunner.ts"],
    platform: "node",
    // This file runs under ELECTRON_RUN_AS_NODE, where Electron APIs do not
    // exist. A self-contained build prevents shared desktop chunks from
    // pulling `electron` into the controller process at module evaluation.
    outputOptions: { codeSplitting: false },
    noExternal: (id) => id.startsWith("@penkra/"),
  },
  {
    ...shared,
    entry: ["src/speechEngineRunner.ts"],
    // The engine's library can only be imported as an ES module.
    format: "esm",
    outExtensions: () => ({ js: ".mjs" }),
    platform: "node",
    outputOptions: { codeSplitting: false },
  },
  {
    ...shared,
    entry: ["src/preload.ts"],
    // Electron sandboxed preloads cannot require build-time sibling chunks.
    // Keep every preload self-contained even when more shared imports are added.
    outputOptions: { codeSplitting: false },
  },
  {
    ...shared,
    entry: ["src/appPreload.ts"],
    outputOptions: { codeSplitting: false },
    noExternal: (id) => id.startsWith("@penkra/"),
  },
  {
    ...shared,
    entry: ["src/simulatorLicenseReviewPreload.ts"],
    outputOptions: { codeSplitting: false },
  },
]);
