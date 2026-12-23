/** An eval client with no model. Plays back the StubScript in STUB_SCRIPT. */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ClientRequest } from "../../evals/lib/types.js";

export interface StubScript {
  loadTools: boolean;
  toolCalls: Array<{ name: string; arguments: Record<string, unknown> }>;
  finalResponse: string;
}

const { server } = JSON.parse(process.argv[2]) as ClientRequest;
const script = JSON.parse(process.env.STUB_SCRIPT!) as StubScript;

const client = new Client({ name: "stub-eval-client", version: "1.0.0" });
await client.connect(new StdioClientTransport(server));
if (script.loadTools) await client.listTools();
for (const call of script.toolCalls) {
  await client.callTool(call).catch(() => {});
}
await client.close();
console.log(script.finalResponse);
