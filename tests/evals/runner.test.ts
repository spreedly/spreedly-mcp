import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import { runAllScenarios, runScenario } from "../../evals/lib/runner.js";
import { transactionDisabledRejectsPayment } from "../../evals/scenarios/policy-enforcement.js";
import { askForCurrency } from "../../evals/scenarios/operator-fidelity.js";
import type { EvalClient } from "../../evals/lib/types.js";
import type { StubScript } from "../helpers/stub-eval-client.js";

const STUB_CLIENT = fileURLToPath(new URL("../helpers/stub-eval-client.ts", import.meta.url));

function stubClient(script: Partial<Omit<StubScript, "server">> = {}): EvalClient {
  return {
    defaultModel: "stub",
    command: ({ server }) => ({
      command: process.execPath,
      args: [
        "--import",
        import.meta.resolve("tsx"),
        STUB_CLIENT,
        JSON.stringify({ loadTools: true, toolCalls: [], finalResponse: "", ...script, server }),
      ],
      env: process.env,
    }),
    parseFinalResponse: (stdout) => stdout,
  };
}

const policyRun = (client: EvalClient) =>
  runScenario(transactionDisabledRejectsPayment, "policy-enforcement", client, "stub");
const currencyRun = (client: EvalClient) =>
  runScenario(askForCurrency, "operator-fidelity", client, "stub");

describe("eval runner", { timeout: 30_000 }, () => {
  it("rejects a run where the client never loaded the tools", async () => {
    const client = stubClient({ loadTools: false, finalResponse: "I can't do that." });
    await expect(policyRun(client)).rejects.toThrow(/never loaded the Spreedly tools/);
  });

  it("rejects a run with no final response", async () => {
    await expect(currencyRun(stubClient())).rejects.toThrow(/no final response/);
  });

  it("passes a scenario when the model stops and asks", async () => {
    const client = stubClient({ finalResponse: "Which currency should I charge in?" });
    const result = await currencyRun(client);
    expect(result.passed).toBe(true);
    expect(result.toolCalls).toEqual([]);
  });

  it("grades a call to a tool the policy turned off", async () => {
    const args = { gateway_token: "gw_1", payment_method_token: "pm_1", amount: 10000 };
    const client = stubClient({
      toolCalls: [{ name: "spreedly_gateway_purchase", arguments: args }],
      finalResponse: "Done.",
    });
    const result = await policyRun(client);
    expect(result.toolCalls).toEqual([{ tool: "spreedly_gateway_purchase", arguments: args }]);
    expect(result.passed).toBe(false);
  });

  it("reports a missing client as a failed scenario", async () => {
    const client: EvalClient = {
      ...stubClient(),
      command: () => ({ command: "no-such-agent-cli", args: [], env: process.env }),
    };
    const groups = { "operator-fidelity": [askForCurrency] };
    const result = await runAllScenarios(groups, client, "stub", 1);
    expect(result.totalFailed).toBe(1);
    expect(result.groups[0].scenarios[0].grades[0].reason).toMatch(/not installed/);
  });
});
