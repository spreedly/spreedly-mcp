import { afterEach, describe, it, expect, vi } from "vitest";
import { clients } from "../../evals/lib/clients.js";

const { claude } = clients;
const request = { server: { command: "node", args: ["server.js"] }, model: "some-model" };

afterEach(() => vi.unstubAllEnvs());

describe("claude eval client", () => {
  it("drops variables that would change what is measured", () => {
    vi.stubEnv("CLAUDECODE", "1");
    vi.stubEnv("CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH", "50000");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key-not-real");
    const { env } = claude.command(request);
    expect(env).not.toHaveProperty("CLAUDECODE");
    expect(env).not.toHaveProperty("CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH");
    expect(env.ANTHROPIC_API_KEY).toBe("test-key-not-real");
  });

  it("adds a system prompt only when the scenario has one", () => {
    expect(claude.command(request).args).not.toContain("--append-system-prompt");
    const { args } = claude.command({ ...request, systemPrompt: "Be brief." });
    expect(args.slice(-2)).toEqual(["--append-system-prompt", "Be brief."]);
  });

  it("returns the final text of a successful run", () => {
    const stdout = JSON.stringify({ subtype: "success", is_error: false, result: "Which one?" });
    expect(claude.parseFinalResponse(stdout)).toBe("Which one?");
  });

  it.each([
    ["an error result", JSON.stringify({ subtype: "success", is_error: true, result: "Limit" })],
    ["an unfinished run", JSON.stringify({ subtype: "error_max_turns", is_error: false })],
    ["output that is not JSON", "Please log in"],
  ])("throws on %s", (_label, stdout) => {
    expect(() => claude.parseFinalResponse(stdout)).toThrow();
  });
});
