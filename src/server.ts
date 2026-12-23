import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { SpreedlyTransport } from "./transport/types.js";
import { allTools } from "./domains/index.js";
import { wrapHandler } from "./security/middleware.js";
import { filterTools, getToolDescription, type ToolPolicyConfig } from "./security/toolPolicy.js";
import { SERVER_INSTRUCTIONS } from "./instructions.js";
import { version } from "../package.json";

const SERVER_NAME = "spreedly-mcp";
const SERVER_VERSION: string = version;

export function createServer(
  transport: SpreedlyTransport,
  policy: ToolPolicyConfig,
  options: { environmentKey: string; silent?: boolean },
): McpServer {
  const { environmentKey, silent } = options ?? {};
  if (typeof environmentKey !== "string" || environmentKey.length === 0) {
    throw new Error(
      "createServer requires options.environmentKey to be a non-empty string " +
        `(got ${typeof environmentKey === "string" ? `"" (empty)` : String(environmentKey)}).`,
    );
  }

  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: SERVER_VERSION,
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    },
  );

  const enabledTools = filterTools(allTools, policy);

  for (const tool of enabledTools) {
    const description = getToolDescription(tool);
    const wrapped = wrapHandler(
      tool.name,
      tool.handler,
      (raw) => {
        if (Object.keys(tool.schema).length === 0) return raw as Record<string, unknown>;
        const schema = z.object(tool.schema).strict();
        return schema.parse(raw);
      },
      { silent, parseError: tool.parseError },
    );

    server.registerTool(
      tool.name,
      {
        description,
        inputSchema: tool.schema,
        ...(tool.annotations && { annotations: tool.annotations }),
      },
      async (params: Record<string, unknown>) => {
        return wrapped(params, { transport, environmentKey });
      },
    );
  }

  return server;
}

export { SERVER_NAME, SERVER_VERSION, SERVER_INSTRUCTIONS };
