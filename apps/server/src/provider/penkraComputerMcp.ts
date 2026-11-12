// FILE: penkraComputerMcp.ts
// Purpose: The one Computer Use tool server every provider gets (P57). The desktop app ships the
// driver (open-computer-use, MIT) as a plain helper inside Penkra.app and passes its path in
// PENKRA_COMPUTER_HELPER. Providers are descendants of Penkra.app, so macOS holds the
// Accessibility and Screen Recording grants on Penkra itself, once, for every thread.

import { existsSync } from "node:fs";

/** `computer-use` is reserved by Claude Code, so Penkra's server has its own name. */
export const PENKRA_COMPUTER_MCP_NAME = "penkra-computer";

export interface PenkraComputerMcpServer {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

// Mirrors Settings → General → Computer Use; the settings layer sets it on load and on every change.
let computerUseEnabled = true;
export function setPenkraComputerUseEnabled(enabled: boolean): void {
  computerUseEnabled = enabled;
}

export function resolvePenkraComputerMcpServer(
  env: NodeJS.ProcessEnv = process.env,
): PenkraComputerMcpServer | null {
  if (process.platform !== "darwin") return null;
  if (!computerUseEnabled || env.PENKRA_COMPUTER_USE === "0") return null;
  const command = env.PENKRA_COMPUTER_HELPER?.trim();
  if (!command || !existsSync(command)) return null;
  return {
    command,
    args: ["mcp"],
    // Run in-process, never through the driver's own app agent, so the grants stay Penkra's.
    env: { OPEN_COMPUTER_USE_DISABLE_APP_AGENT_PROXY: "1" },
  };
}
