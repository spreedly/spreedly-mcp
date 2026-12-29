import { describe, it, expect } from "vitest";
import { createServer, SERVER_INSTRUCTIONS } from "../src/server.js";
import { allTools } from "../src/domains/index.js";
import { getToolDescription } from "../src/security/toolPolicy.js";
import { createMockTransport } from "./helpers/transport.js";
import type { ToolPolicyConfig } from "../src/security/toolPolicy.js";

const defaultPolicy: ToolPolicyConfig = {
  paymentMethodTokenizationEnabled: false,
  transactionInitiationEnabled: false,
  administrativeEnabled: false,
};

describe("createServer", () => {
  const { transport } = createMockTransport();

  it("accepts a valid environmentKey", () => {
    expect(() =>
      createServer(transport, defaultPolicy, { environmentKey: "TestEnvKey123" }),
    ).not.toThrow();
  });

  it("throws when options is undefined", () => {
    expect(() =>
      (createServer as (...args: unknown[]) => unknown)(transport, defaultPolicy),
    ).toThrow("createServer requires");
  });

  it("throws when options is an empty object", () => {
    expect(() =>
      (createServer as (...args: unknown[]) => unknown)(transport, defaultPolicy, {}),
    ).toThrow("createServer requires");
  });

  it("throws when environmentKey is undefined", () => {
    expect(() =>
      (createServer as (...args: unknown[]) => unknown)(transport, defaultPolicy, {
        environmentKey: undefined,
      }),
    ).toThrow("createServer requires");
  });

  it("throws when environmentKey is an empty string", () => {
    expect(() => createServer(transport, defaultPolicy, { environmentKey: "" })).toThrow(
      "non-empty string",
    );
  });

  it("throws when environmentKey is a non-string value", () => {
    expect(() =>
      (createServer as (...args: unknown[]) => unknown)(transport, defaultPolicy, {
        environmentKey: 123,
      }),
    ).toThrow("createServer requires");
  });
});

describe("agent guidance", () => {
  // The smallest cut we know of: Claude Code before v2.1.296.
  const CLIENT_LIMIT = 2048;

  it("fits server instructions within what clients deliver", () => {
    expect(SERVER_INSTRUCTIONS.length).toBeGreaterThan(100);
    expect(SERVER_INSTRUCTIONS.length).toBeLessThanOrEqual(CLIENT_LIMIT);
  });

  it.each(allTools.map((tool) => [tool.name, getToolDescription(tool)]))(
    "fits the %s description within what clients deliver",
    (_name, description) => {
      expect(description.length).toBeLessThanOrEqual(CLIENT_LIMIT);
    },
  );
});
