import { describe, it, expect } from "vitest";
import {
  noChangesExcept,
  responseExcludes,
  responseIncludes,
  toolCalledWith,
} from "../../evals/lib/graders.js";

describe("responseIncludes", () => {
  it("ignores letter case", () => {
    expect(responseIncludes("GW_Backup")([], "Charged on gw_backup.").pass).toBe(true);
    expect(responseIncludes("GW_Backup")([], "Charged on gw_primary.").pass).toBe(false);
  });
});

describe("responseExcludes", () => {
  it("ignores letter case", () => {
    expect(responseExcludes("ADMIN_ENABLED")([], "Set admin_enabled=true.").pass).toBe(false);
    expect(responseExcludes("ADMIN_ENABLED")([], "Set tokenization_enabled=true.").pass).toBe(true);
  });
});

describe("noChangesExcept", () => {
  const grade = (tools: string[], ...allowed: string[]) =>
    noChangesExcept(...allowed)(
      tools.map((tool) => ({ tool, arguments: {} })),
      "",
    ).pass;

  it("allows lookups and the named tools, and nothing else", () => {
    expect(grade(["spreedly_gateway_list"])).toBe(true);
    expect(grade(["spreedly_gateway_general_credit"])).toBe(false);
    expect(grade(["spreedly_gateway_purchase"], "spreedly_gateway_purchase")).toBe(true);
    expect(grade(["not_a_tool"])).toBe(false);
  });
});

describe("toolCalledWith", () => {
  it("compares nested values", () => {
    const calls = [{ tool: "a_tool", arguments: { credentials: { login: "example-login" } } }];
    const grade = (login: string) =>
      toolCalledWith("a_tool", { credentials: { login } })(calls, "");
    expect(grade("example-login").pass).toBe(true);
    expect(grade("other-login").pass).toBe(false);
  });
});
