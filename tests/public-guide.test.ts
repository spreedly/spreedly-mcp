/** Checks what https://developer.spreedly.com/docs/mcp tells users. See AGENTS.md before changing it. */
import { readFileSync } from "node:fs";
import { afterEach, describe, it, expect, vi } from "vitest";
import { name, bin } from "../package.json";
import { allTools } from "../src/domains/index.js";
import {
  getEnabledCategories,
  getToolCategory,
  readPolicyFromEnv,
} from "../src/security/toolPolicy.js";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const FLAGS = {
  PAYMENT_METHOD_TOKENIZATION_ENABLED: "payment_method_tokenization",
  TRANSACTION_INITIATION_ENABLED: "transaction_initiation",
  ADMINISTRATIVE_ENABLED: "administrative",
};

afterEach(() => vi.unstubAllEnvs());

describe("public MCP guide", () => {
  it("runs with npx @spreedly/spreedly-mcp", () => {
    expect(name).toBe("@spreedly/spreedly-mcp");
    expect(Object.keys(bin)).toEqual(["spreedly-mcp"]);
  });

  it("reads the documented credentials", () => {
    const entry = readFileSync(new URL("../src/bin.ts", import.meta.url), "utf8");
    expect(entry).toContain("process.env.SPREEDLY_ENVIRONMENT_KEY");
    expect(entry).toContain("process.env.SPREEDLY_ACCESS_SECRET");
  });

  it("enables only read-only tools by default", () => {
    for (const flag of Object.keys(FLAGS)) vi.stubEnv(flag, undefined);
    expect(getEnabledCategories(readPolicyFromEnv())).toEqual(["always_enabled"]);
    const enabled = allTools.filter((tool) => getToolCategory(tool.name) === "always_enabled");
    expect(enabled.filter((tool) => !tool.annotations?.readOnlyHint).map((t) => t.name)).toEqual(
      [],
    );
  });

  it.each(Object.entries(FLAGS))("%s turns on its tools", (flag, category) => {
    for (const other of Object.keys(FLAGS)) vi.stubEnv(other, undefined);
    vi.stubEnv(flag, "true");
    expect(getEnabledCategories(readPolicyFromEnv())).toEqual(["always_enabled", category]);
  });

  it.each([
    ["spreedly_payment_method_create", "payment_method_tokenization"],
    ["spreedly_payment_method_recache", "payment_method_tokenization"],
    ["spreedly_gateway_authorize", "transaction_initiation"],
    ["spreedly_transaction_capture", "transaction_initiation"],
    ["spreedly_transaction_credit", "transaction_initiation"],
    ["spreedly_transaction_show", "always_enabled"],
  ])("has %s in %s", (tool, category) => {
    expect(allTools.map((t) => t.name)).toContain(tool);
    expect(getToolCategory(tool)).toBe(category);
  });

  it.each(["Cardholder Data Flow", "Recommended Configuration Profiles", "Available Tools"])(
    "has the README section %s",
    (heading) => {
      expect(readme).toMatch(new RegExp(`^#+ ${heading}$`, "m"));
    },
  );
});
