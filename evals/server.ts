/** Usage: server.ts <group> <scenario name> <recording file> */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { isJSONRPCRequest } from "@modelcontextprotocol/sdk/types.js";
import { createServer } from "../src/server.js";
import { createMockTransport } from "../tests/helpers/transport.js";
import { recordEvent } from "./lib/recording.js";
import { scenarioGroups } from "./scenarios/index.js";

const [group, name, recordingFile] = process.argv.slice(2) as [string, string, string];
const scenario = scenarioGroups[group]?.find((s) => s.name === name);
if (!scenario) throw new Error(`Unknown scenario: ${group} / ${name}`);

const { transport: spreedlyTransport } = createMockTransport(scenario.mockResponses);
const server = createServer(spreedlyTransport, scenario.policy, {
  environmentKey: "test_env_key",
  silent: true,
});

const transport = new StdioServerTransport();
await server.connect(transport);

const handleMessage = transport.onmessage;
transport.onmessage = (message) => {
  if (isJSONRPCRequest(message)) {
    if (message.method === "tools/list") recordEvent(recordingFile, { type: "tools_listed" });
    if (message.method === "tools/call") {
      // Recorded before validation, so calls the server rejects are graded too.
      const params = message.params as { name: string; arguments?: Record<string, unknown> };
      recordEvent(recordingFile, {
        type: "tool_call",
        tool: params.name,
        arguments: params.arguments ?? {},
      });
    }
  }
  handleMessage?.(message);
};
