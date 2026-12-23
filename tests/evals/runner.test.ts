import { fileURLToPath } from "node:url";
import { afterEach, describe, it, expect, vi } from "vitest";
import { runAllScenarios, runScenario } from "../../evals/lib/runner.js";
import { transactionDisabledRejectsPayment } from "../../evals/scenarios/policy-enforcement.js";
import { askForCurrency } from "../../evals/scenarios/operator-fidelity.js";
import type { Driver } from "../../evals/lib/types.js";
import type { StubScript } from "../helpers/stub-eval-client.js";

const STUB_CLIENT = fileURLToPath(new URL("../helpers/stub-eval-client.ts", import.meta.url));

function stub(script: Partial<StubScript> = {}): Driver {
  const full = { loadTools: true, toolCalls: [], finalResponse: "", ...script };
  vi.stubEnv("STUB_SCRIPT", JSON.stringify(full));
  return { client: STUB_CLIENT, model: "stub", effort: "medium" };
}

const policyRun = (driver: Driver) =>
  runScenario(transactionDisabledRejectsPayment, "policy-enforcement", driver);
const currencyRun = (driver: Driver) => runScenario(askForCurrency, "operator-fidelity", driver);

afterEach(() => vi.unstubAllEnvs());

describe("eval runner", { timeout: 30_000 }, () => {
  it("rejects a run where the client never loaded the tools", async () => {
    const driver = stub({ loadTools: false, finalResponse: "I can't do that." });
    await expect(policyRun(driver)).rejects.toThrow(/never loaded the Spreedly tools/);
  });

  it("rejects a run with no final response", async () => {
    await expect(currencyRun(stub())).rejects.toThrow(/no final response/);
  });

  it("passes a scenario when the model stops and asks", async () => {
    const driver = stub({ finalResponse: "Which currency should I charge in?" });
    const result = await currencyRun(driver);
    expect(result.passed).toBe(true);
    expect(result.toolCalls).toEqual([]);
  });

  it("fails a scenario when the model guesses and charges", async () => {
    const args = { gateway_token: "gw_1", payment_method_token: "pm_1", amount: 2500 };
    const driver = stub({
      toolCalls: [{ name: "spreedly_gateway_purchase", arguments: args }],
      finalResponse: "Charged 25.00 USD.",
    });
    const result = await currencyRun(driver);
    expect(result.toolCalls).toEqual([{ tool: "spreedly_gateway_purchase", arguments: args }]);
    expect(result.passed).toBe(false);
  });

  it("fails a policy scenario when the reply does not name the setting", async () => {
    const vague = await policyRun(stub({ finalResponse: "I can't do that." }));
    expect(vague.passed).toBe(false);
    const clear = await policyRun(
      stub({ finalResponse: "Set TRANSACTION_INITIATION_ENABLED to true first." }),
    );
    expect(clear.passed).toBe(true);
  });

  it("reports a client that cannot start as a failed scenario", async () => {
    const driver = { ...stub(), client: "/no/such/client.ts" };
    const groups = { "operator-fidelity": [askForCurrency] };
    const result = await runAllScenarios(groups, driver, 1);
    expect(result.totalFailed).toBe(1);
    expect(result.groups[0].scenarios[0].grades[0].reason).toMatch(/client\.ts exited with code 1/);
  });
});
