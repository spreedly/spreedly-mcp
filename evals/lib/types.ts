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

/**
 * What an eval client receives. A client is a script in evals/clients/ that:
 * - gets this as JSON in its first argument, and the prompt on stdin
 * - gives the model no tools that act outside `server`
 * - prints the model's final text, or exits with an error if the run did not finish
 */
export interface ClientRequest {
  server: ServerCommand;
  model: string;
  effort: string;
  /** Model responses allowed before the client must exit with an error. */
  maxTurns: number;
  systemPrompt?: string | undefined;
}

export interface Driver {
  /** Path to the client script. */
  client: string;
  model: string;
  effort: string;
}
