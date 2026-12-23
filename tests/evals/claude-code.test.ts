import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { runClient } from "../../evals/lib/runner.js";

const CLIENT = fileURLToPath(new URL("../../evals/clients/claude-code.ts", import.meta.url));
const request = {
  server: { command: "node", args: ["server.js"] },
  model: "some-model",
  effort: "low",
  maxTurns: 20,
};

let binDir: string;

async function fakeClaude(script: string): Promise<void> {
  const file = join(binDir, "claude");
  await writeFile(file, `#!${process.execPath}\n${script}`);
  await chmod(file, 0o755);
}

const printResult = (result: string) =>
  `console.log(JSON.stringify({ subtype: "success", is_error: false, result: ${result} }))`;

beforeEach(async () => {
  binDir = await mkdtemp(join(tmpdir(), "fake-claude-"));
  vi.stubEnv("PATH", `${binDir}${delimiter}${process.env.PATH}`);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(binDir, { recursive: true });
});

describe("claude-code eval client", { timeout: 30_000 }, () => {
  it("drops variables that would change what is measured", async () => {
    vi.stubEnv("CLAUDECODE", "1");
    vi.stubEnv("CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH", "50000");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key-not-real");
    await fakeClaude(printResult("JSON.stringify(process.env)"));
    const env = JSON.parse(await runClient(CLIENT, request, "Hi"));
    expect(env).not.toHaveProperty("CLAUDECODE");
    expect(env).not.toHaveProperty("CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH");
    expect(env.ANTHROPIC_API_KEY).toBe("test-key-not-real");
  });

  it("passes on the model, effort, turn limit, system prompt, and prompt", async () => {
    await fakeClaude(
      printResult('process.argv.slice(2).join(" ") + "|" + require("node:fs").readFileSync(0)'),
    );
    const output = await runClient(CLIENT, { ...request, systemPrompt: "Be brief." }, "Hi");
    expect(output).toContain("--model some-model --effort low --max-turns 20");
    expect(output).toContain("--append-system-prompt Be brief.|Hi");
    expect(await runClient(CLIENT, request, "Hi")).not.toContain("--append-system-prompt");
  });

  it.each([
    ["an error result", { subtype: "success", is_error: true, result: "Limit" }, /Limit/],
    ["an unfinished run", { subtype: "error_max_turns" }, /error_max_turns/],
    ["a success without a result", { subtype: "success", is_error: false }, /no result/],
    ["output that is not JSON", "Please log in", /Please log in/],
  ])("throws on %s", async (_label, output, error) => {
    const text = typeof output === "string" ? output : JSON.stringify(output);
    await fakeClaude(`console.log(${JSON.stringify(text)})`);
    await expect(runClient(CLIENT, request, "Hi")).rejects.toThrow(error);
  });

  it("throws when Claude Code exits with an error after a success result", async () => {
    await fakeClaude(`${printResult('"Done"')}; process.exitCode = 3;`);
    await expect(runClient(CLIENT, request, "Hi")).rejects.toThrow(/exited with code 3/);
  });
});
