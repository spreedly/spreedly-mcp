import { appendFileSync, existsSync, readFileSync } from "node:fs";
import type { ToolCallRecord } from "./types.js";

type RecordedEvent = { type: "tools_listed" } | ({ type: "tool_call" } & ToolCallRecord);

export function recordEvent(file: string, event: RecordedEvent): void {
  appendFileSync(file, JSON.stringify(event) + "\n");
}

export function readRecording(file: string): {
  toolsListed: boolean;
  toolCalls: ToolCallRecord[];
} {
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").filter(Boolean) : [];
  const events = lines.map((line) => JSON.parse(line) as RecordedEvent);
  return {
    toolsListed: events.some((event) => event.type === "tools_listed"),
    toolCalls: events.flatMap((event) =>
      event.type === "tool_call" ? [{ tool: event.tool, arguments: event.arguments }] : [],
    ),
  };
}
