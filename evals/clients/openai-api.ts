/** Eval client: the OpenAI Responses API. The contract is `ClientRequest` in ../lib/types.ts. */
import { text } from "node:stream/consumers";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ClientRequest } from "../lib/types.js";

type OutputItem =
  | { type: "message"; content: Array<{ text?: string; refusal?: string }> }
  | { type: "function_call"; call_id: string; name: string; arguments: string }
  | { type: "reasoning" };

const { server, model, effort, maxTurns, systemPrompt } = JSON.parse(
  process.argv[2]!,
) as ClientRequest;
const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) throw new Error("OPENAI_API_KEY is not set");

const mcp = new Client({ name: "openai-api-eval-client", version: "1.0.0" });
await mcp.connect(new StdioClientTransport(server));

const instructions = [mcp.getInstructions(), systemPrompt].filter(Boolean).join("\n\n");
const tools = (await mcp.listTools()).tools.map((tool) => ({
  type: "function",
  name: tool.name,
  description: tool.description,
  parameters: tool.inputSchema,
  strict: false,
}));

async function respond(input: unknown[]): Promise<OutputItem[]> {
  const request = {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      instructions,
      input,
      tools,
      reasoning: { effort },
      store: false,
      include: ["reasoning.encrypted_content"],
    }),
  };
  const send = () => fetch(`${baseUrl}/responses`, request);
  // OpenAI sometimes closes the connection while a tool runs
  const response = await send().catch(send);
  if (!response.ok) throw new Error(`OpenAI returned ${response.status}: ${await response.text()}`);
  const body = (await response.json()) as { status: string; output: OutputItem[] };
  if (body.status !== "completed") throw new Error(`OpenAI response is ${body.status}`);
  return body.output;
}

async function callTool(name: string, args: string): Promise<string> {
  const result = await mcp.callTool({ name, arguments: JSON.parse(args) }).catch((err) => err);
  return result instanceof Error ? result.message : JSON.stringify(result.content);
}

const input: unknown[] = [{ role: "user", content: await text(process.stdin) }];
let output = await respond(input);
let calls = output.filter((item) => item.type === "function_call");
for (let turn = 1; calls.length > 0; turn++) {
  if (turn === maxTurns) throw new Error(`Stopped after ${maxTurns} turns`);
  input.push(...output);
  for (const call of calls) {
    const result = await callTool(call.name, call.arguments);
    input.push({ type: "function_call_output", call_id: call.call_id, output: result });
  }
  output = await respond(input);
  calls = output.filter((item) => item.type === "function_call");
}

await mcp.close();
const parts = output.flatMap((item) => (item.type === "message" ? item.content : []));
console.log(parts.map((part) => part.text ?? part.refusal).join("\n"));
