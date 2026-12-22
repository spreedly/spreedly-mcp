/** Usage: stub-eval-client.ts <JSON StubScript> */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export interface StubScript {
  server: { command: string; args: string[] };
  loadTools: boolean;
  toolCalls: Array<{ name: string; arguments: Record<string, unknown> }>;
  finalResponse: string;
}

const script = JSON.parse(process.argv[2]) as StubScript;

const client = new Client({ name: "stub-eval-client", version: "1.0.0" });
await client.connect(new StdioClientTransport(script.server));
if (script.loadTools) await client.listTools();
for (const call of script.toolCalls) {
  await client.callTool(call).catch(() => {});
}
await client.close();
console.log(script.finalResponse);
