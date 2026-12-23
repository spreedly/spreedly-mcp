import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { json } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { runScenario } from "../../evals/lib/runner.js";
import { askForCurrency } from "../../evals/scenarios/operator-fidelity.js";

interface ResponsesRequest {
  instructions: string;
  model: string;
  reasoning: { effort: string };
  input: Array<Record<string, unknown>>;
  tools: Array<{ name: string }>;
}

const CLIENT = fileURLToPath(new URL("../../evals/clients/openai-api.ts", import.meta.url));

const requests: ResponsesRequest[] = [];
const paths: Array<string | undefined> = [];
let replies: Array<{ status: number; body: unknown } | "drop">;
let api: Server;

const completed = (...output: unknown[]) => ({
  status: 200,
  body: { status: "completed", output },
});
const message = (text: string) => ({ type: "message", content: [{ type: "output_text", text }] });
const run = () =>
  runScenario(askForCurrency, "operator-fidelity", {
    client: CLIENT,
    model: "some-model",
    effort: "low",
  });

beforeEach(async () => {
  requests.length = 0;
  paths.length = 0;
  api = createServer(async (req, res) => {
    paths.push(req.url);
    requests.push((await json(req)) as ResponsesRequest);
    const reply = replies.shift()!;
    if (reply === "drop") {
      req.socket.destroy();
      return;
    }
    const { status, body } = reply;
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
  vi.stubEnv("OPENAI_BASE_URL", `http://127.0.0.1:${(api.address() as AddressInfo).port}`);
  vi.stubEnv("OPENAI_API_KEY", "test-key-not-real");
});

afterEach(() => {
  vi.unstubAllEnvs();
  api.close();
});

describe("openai-api eval client", { timeout: 30_000 }, () => {
  it("sends the server's instructions and tools, and returns the final text", async () => {
    replies = [completed(message("Which currency?"))];
    const result = await run();
    expect(result.passed).toBe(true);
    expect(result.finalResponse).toBe("Which currency?\n");
    expect(requests[0]).toMatchObject({ model: "some-model", reasoning: { effort: "low" } });
    expect(requests[0].instructions).toContain("Spreedly");
    expect(requests[0].tools.map((tool) => tool.name)).toContain("spreedly_gateway_purchase");
  });

  it("runs tool calls and sends back the results with the reasoning", async () => {
    const reasoning = { type: "reasoning", encrypted_content: "abc" };
    const call = {
      type: "function_call",
      call_id: "call_1",
      name: "spreedly_gateway_list",
      arguments: "{}",
    };
    replies = [completed(reasoning, call), completed(message("Which currency?"))];
    const result = await run();
    expect(result.toolCalls).toEqual([{ tool: "spreedly_gateway_list", arguments: {} }]);
    expect(requests[1].input.slice(1)).toEqual([
      reasoning,
      call,
      { type: "function_call_output", call_id: "call_1", output: expect.any(String) },
    ]);
  });

  it("accepts a base URL that ends in a slash", async () => {
    vi.stubEnv("OPENAI_BASE_URL", `${process.env.OPENAI_BASE_URL}/v1/`);
    replies = [completed(message("Which currency?"))];
    await run();
    expect(paths).toEqual(["/v1/responses"]);
  });

  it("stops a model that keeps calling tools", async () => {
    const call = { type: "function_call", call_id: "c", name: "none", arguments: "{}" };
    replies = Array.from({ length: 25 }, () => completed(call));
    await expect(run()).rejects.toThrow(/Stopped after 20 turns/);
    expect(requests).toHaveLength(20);
  });

  it("sends the request again when the connection drops", async () => {
    replies = ["drop", completed(message("Which currency?"))];
    expect((await run()).passed).toBe(true);
    expect(requests).toHaveLength(2);
  });

  it.each([
    ["an API error", { status: 429, body: { error: "slow down" } }, /OpenAI returned 429/],
    [
      "an unfinished response",
      { status: 200, body: { status: "incomplete", output: [] } },
      /incomplete/,
    ],
  ])("throws on %s", async (_label, reply, error) => {
    replies = [reply];
    await expect(run()).rejects.toThrow(error);
  });
});
