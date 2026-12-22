import { parseArgs } from "node:util";
import { scenarioGroups } from "./scenarios/index.js";
import { clients, DEFAULT_CLIENT } from "./lib/clients.js";
import { runAllScenarios } from "./lib/runner.js";
import type { EvalResult, Scenario } from "./lib/types.js";

const { values } = parseArgs({
  options: {
    scenario: { type: "string", short: "s" },
    client: { type: "string", default: DEFAULT_CLIENT },
    model: { type: "string", short: "m" },
    concurrency: { type: "string", short: "c", default: "5" },
    help: { type: "boolean", short: "h" },
  },
  strict: true,
});

if (values.help) {
  console.log(`
Usage: npm run test:evals [-- options]

Options:
  -s, --scenario <name>   Run one scenario group: ${Object.keys(scenarioGroups).join(", ")}
      --client <name>     MCP client to drive: ${Object.keys(clients).join(", ")} (default: ${DEFAULT_CLIENT})
  -m, --model <model>     Model name (default: ${clients[DEFAULT_CLIENT].defaultModel})
  -c, --concurrency <n>   Max scenarios to run in parallel (default: 5)
  -h, --help              Show this help message

Examples:
  npm run test:evals                              # Run all evals with the default model
  npm run test:evals -- --scenario token-reuse    # Run only token-reuse scenarios
  npm run test:evals -- --model claude-opus-5-6   # Use a different model
  npm run test:evals -- --concurrency 2           # Limit concurrency to avoid rate limits
`);
  process.exit(0);
}

const client = clients[values.client];
if (!client) {
  console.error(`Unknown client: ${values.client}. Available: ${Object.keys(clients).join(", ")}`);
  process.exit(1);
}
const model = values.model || client.defaultModel;
const concurrency = parseInt(values.concurrency, 10);
if (!(concurrency > 0)) {
  console.error(`Invalid --concurrency: ${values.concurrency}. Use a whole number above 0.`);
  process.exit(1);
}
const scenarioFilter = values.scenario;

let groups: Record<string, Scenario[]>;
if (scenarioFilter) {
  const group = scenarioGroups[scenarioFilter];
  if (!group) {
    console.error(
      `Unknown scenario group: ${scenarioFilter}. Available: ${Object.keys(scenarioGroups).join(", ")}`,
    );
    process.exit(1);
  }
  groups = { [scenarioFilter]: group };
} else {
  groups = scenarioGroups;
}

const totalScenarios = Object.values(groups).reduce((n, s) => n + s.length, 0);
console.error(`\nSpreedly MCP Behavioral Evals`);
console.error(`Client: ${values.client}`);
console.error(`Model: ${model}`);
console.error(`Concurrency: ${concurrency}`);
console.error(`Scenarios: ${totalScenarios}\n`);

const result = await runAllScenarios(groups, client, model, concurrency);

console.log("\n" + formatResults(result));

process.exit(result.totalFailed > 0 ? 1 : 0);

function formatResults(result: EvalResult): string {
  const lines: string[] = [];
  lines.push("=".repeat(60));
  lines.push(`EVAL RESULTS -- Model: ${result.model}`);
  lines.push("=".repeat(60));

  for (const group of result.groups) {
    const groupTotal = group.totalPassed + group.totalFailed;
    lines.push(`\n--- ${group.group} (${group.totalPassed}/${groupTotal}) ---`);

    for (const sr of group.scenarios) {
      const status = sr.passed ? "PASS" : "FAIL";
      lines.push(`  [${status}] ${sr.scenario}`);
    }
  }

  const total = result.totalPassed + result.totalFailed;
  lines.push("\n" + "-".repeat(60));
  lines.push(`Total: ${total} | Passed: ${result.totalPassed} | Failed: ${result.totalFailed}`);
  lines.push("-".repeat(60));

  const failures = result.groups.flatMap((g) => g.scenarios.filter((s) => !s.passed));
  if (failures.length > 0) {
    lines.push("\n" + "=".repeat(60));
    lines.push("FAILURES");
    lines.push("=".repeat(60));

    for (const sr of failures) {
      lines.push(`\n  [FAIL] ${sr.scenario}`);
      for (const grade of sr.grades) {
        const icon = grade.pass ? "    + " : "    - ";
        lines.push(`${icon}${grade.reason}`);
      }
      if (sr.toolCalls.length > 0) {
        lines.push("    Tool calls:");
        for (const [i, tc] of sr.toolCalls.entries()) {
          const args =
            Object.keys(tc.arguments).length > 0 ? `(${JSON.stringify(tc.arguments)})` : "()";
          lines.push(`      ${i + 1}. ${tc.tool}${args}`);
        }
      }
      if (sr.finalResponse) {
        lines.push("    Model's final response:");
        for (const line of sr.finalResponse.split("\n")) {
          lines.push(`      ${line}`);
        }
      }
    }
  }

  return lines.join("\n");
}
