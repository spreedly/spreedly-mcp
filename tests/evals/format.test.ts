import { expect, it } from "vitest";
import { formatResults } from "../../evals/lib/format.js";

it("names the client, model and effort, and says why a scenario failed", () => {
  const scenario = { scenario: "Asks first", group: "example", toolCalls: [] };
  const report = formatResults(
    {
      groups: [
        {
          group: "example",
          scenarios: [
            { ...scenario, passed: false, grades: [{ pass: false, reason: "It did not ask" }] },
          ],
          totalPassed: 0,
          totalFailed: 1,
        },
      ],
      totalPassed: 0,
      totalFailed: 1,
    },
    { client: "some-client", model: "some-model", effort: "low" },
  );
  expect(report).toContain("Client: some-client | Model: some-model (low effort)");
  expect(report).toContain("[FAIL] Asks first");
  expect(report).toContain("It did not ask");
});
