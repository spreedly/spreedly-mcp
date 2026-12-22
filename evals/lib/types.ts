import type { ToolPolicyConfig } from "../../src/security/toolPolicy.js";
import type { MockResponseValue } from "../../tests/helpers/transport.js";

export interface ToolCallRecord {
  tool: string;
  arguments: Record<string, unknown>;
}

export interface GradeResult {
  pass: boolean;
  reason: string;
}

export type Grader = (calls: ToolCallRecord[], finalResponse: string) => GradeResult;

export interface Scenario {
  name: string;
  description: string;
  /** Optional system prompt, added to whatever the client already sends. */
  systemPrompt?: string;
  policy: ToolPolicyConfig;
  mockResponses: Map<string, MockResponseValue>;
  messages: Array<{ role: "user"; content: string }>;
  graders: Grader[];
}

export interface ScenarioResult {
  scenario: string;
  group: string;
  grades: GradeResult[];
  passed: boolean;
  toolCalls: ToolCallRecord[];
  finalResponse?: string;
}

export interface EvalGroupResult {
  group: string;
  scenarios: ScenarioResult[];
  totalPassed: number;
  totalFailed: number;
}

export interface EvalResult {
  model: string;
  groups: EvalGroupResult[];
  totalPassed: number;
  totalFailed: number;
}

/** How to start the eval MCP server over stdio. */
export interface ServerCommand {
  command: string;
  args: string[];
}

export interface ClientRequest {
  server: ServerCommand;
  model: string;
  systemPrompt?: string;
}

export interface ClientCommand {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv;
}

/**
 * An MCP client that can run one prompt without a person present. The prompt is
 * sent on stdin.
 */
export interface EvalClient {
  defaultModel: string;
  command(request: ClientRequest): ClientCommand;
  /** Returns the model's final text. Throws if the run did not finish normally. */
  parseFinalResponse(stdout: string): string;
}
