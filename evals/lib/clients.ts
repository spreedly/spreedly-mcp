import type { EvalClient } from "./types.js";

const SERVER_NAME = "spreedly";

/**
 * Not passed on to Claude Code. CLAUDECODE stops it starting inside another
 * Claude Code session. The length override would hide the cut that users get in
 * long server instructions and tool descriptions.
 */
const DROPPED_ENV = ["CLAUDECODE", "CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH"];

const claude: EvalClient = {
  defaultModel: "claude-haiku-5-5",

  command({ server, model, systemPrompt }) {
    const env = { ...process.env };
    for (const name of DROPPED_ENV) delete env[name];

    const args = [
      "--print",
      ...["--output-format", "json"],
      ...["--model", model],
      ...["--effort", "medium"],
      "--no-session-persistence",
      ...["--setting-sources", ""],
      "--strict-mcp-config",
      ...["--mcp-config", JSON.stringify({ mcpServers: { [SERVER_NAME]: server } })],
      ...["--tools", ""],
      ...["--allowedTools", `mcp__${SERVER_NAME}__*`],
    ];
    if (systemPrompt) args.push("--append-system-prompt", systemPrompt);
    return { command: "claude", args, env };
  },

  parseFinalResponse(stdout) {
    let result: { subtype?: string; is_error?: boolean; result?: string };
    try {
      result = JSON.parse(stdout);
    } catch {
      throw new Error(`Claude Code did not return JSON: ${stdout.slice(0, 300)}`);
    }
    if (result.subtype !== "success" || result.is_error) {
      throw new Error(`Claude Code run failed (${result.subtype}): ${result.result ?? ""}`);
    }
    return result.result ?? "";
  },
};

export const clients: Record<string, EvalClient> = { claude };
export const DEFAULT_CLIENT = "claude";
