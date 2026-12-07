import { defineConfig } from "vitest/config";
export default defineConfig({ test: { include: ["integration/opencode2-spike/adapter-e2e*.test.ts"], testTimeout: 90_000, hookTimeout: 30_000 } });
