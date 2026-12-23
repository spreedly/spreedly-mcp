import { describe, expect, it } from "vitest";
import { z } from "zod";
import { allTools } from "../../src/domains/index.js";
import type { ToolDefinition } from "../../src/types/shared.js";
import { createMockTransport } from "../helpers/transport.js";

type JsonSchema = z.core.JSONSchema.BaseSchema;

function sample(schema: JsonSchema): unknown {
  const [option] = schema.anyOf ?? [];
  if (option) return sample(option);
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[0];
  if (schema.type === "object") {
    const fields = Object.entries(schema.properties ?? {});
    if (fields.length === 0) return { example: "value" };
    return Object.fromEntries(fields.map(([key, field]) => [key, sample(field as JsonSchema)]));
  }
  if (schema.type === "array") return [sample((schema.items ?? {}) as JsonSchema)];
  if (schema.type === "integer" || schema.type === "number") return 7;
  if (schema.type === "boolean") return true;
  return "value";
}

async function requestFor(tool: ToolDefinition, params: Record<string, unknown>): Promise<string> {
  const { transport, calls } = createMockTransport();
  // A missing path parameter throws before the request, which also counts as a difference
  await tool.handler(params, { transport }).catch(() => undefined);
  return JSON.stringify(calls);
}

describe("tool fields", () => {
  const tools = allTools.filter((tool) => Object.keys(tool.schema).length > 0);

  it.each(tools)("$name sends every field it accepts", async (tool) => {
    const schema = z.toJSONSchema(z.object(tool.schema), { io: "input", unrepresentable: "any" });
    const params = sample(schema) as Record<string, unknown>;
    const full = await requestFor(tool, params);
    const ignored = [];
    for (const key of Object.keys(params)) {
      const { [key]: _omitted, ...rest } = params;
      if ((await requestFor(tool, rest)) === full) ignored.push(key);
    }
    expect(ignored).toEqual([]);
  });

  it.each(tools)("$name rejects unknown fields at every level", (tool) => {
    const open: string[] = [];
    const visit = (schema: JsonSchema, path: string) => {
      if (schema.properties && schema.additionalProperties !== false) open.push(path);
      for (const [key, field] of Object.entries(schema.properties ?? {})) {
        visit(field as JsonSchema, `${path}.${key}`);
      }
      for (const option of schema.anyOf ?? []) visit(option, path);
      if (schema.items) visit(schema.items as JsonSchema, `${path}[]`);
    };
    const schema = z.object(tool.schema).strict();
    visit(z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }), "");
    // Open on purpose: the public docs show two shapes for it
    expect(open).toEqual("retry" in tool.schema ? [".retry.custom_errors"] : []);
  });
});
