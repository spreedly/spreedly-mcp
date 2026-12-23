/** Eval client: Claude Code. The contract is `ClientRequest` in ../lib/types.ts. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import type { ClientRequest } from "../lib/types.js";

const SERVER_NAME = "spreedly";

const { server, model, effort, maxTurns, systemPrompt } = JSON.parse(
  process.argv[2]!,
) as ClientRequest;

const env = { ...process.env };
// CLAUDECODE stops Claude Code from starting inside another session
delete env.CLAUDECODE;
// Would hide the cut that users get in long server instructions and tool descriptions
delete env.CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH;

const args = [
  "--print",
  ["--output-format", "json"],
  ["--model", model],
  ["--effort", effort],
  ["--max-turns", String(maxTurns)],
  "--no-session-persistence",
  ["--setting-sources", ""],
  "--strict-mcp-config",
  ["--mcp-config", JSON.stringify({ mcpServers: { [SERVER_NAME]: server } })],
  // On by default for users: Claude sees tool names first and searches for the rest
  ["--tools", "ToolSearch"],
  ["--allowedTools", `mcp__${SERVER_NAME}__*`],
  systemPrompt ? ["--append-system-prompt", systemPrompt] : [],
].flat();

const claude = spawn("claude", args, { env, stdio: ["inherit", "pipe", "inherit"] });
process.on("SIGTERM", () => claude.kill());
const [stdout, [code, signal]] = await Promise.all([text(claude.stdout), once(claude, "close")]);

let run: { subtype?: string; is_error?: boolean; result?: string };
try {
  run = JSON.parse(stdout);
} catch {
  throw new Error(`Claude Code did not return JSON: ${stdout.slice(0, 300)}`);
}
if (run.subtype !== "success" || run.is_error || run.result === undefined) {
  throw new Error(`Claude Code run failed (${run.subtype}): ${run.result ?? "no result"}`);
}
if (code !== 0) throw new Error(`Claude Code exited with ${signal ?? `code ${code}`}`);
console.log(run.result);
