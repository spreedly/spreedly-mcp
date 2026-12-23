import { readdirSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { scenarioGroups } from "./scenarios/index.js";
import { runAllScenarios } from "./lib/runner.js";
import type { EvalResult, Scenario } from "./lib/types.js";

const CLIENTS_DIR = new URL("./clients/", import.meta.url);
const clientNames = readdirSync(CLIENTS_DIR).map((file) => basename(file, ".ts"));

const { env } = process;
const { values } = parseArgs({
  options: {
    client: { type: "string", default: env.EVAL_CLIENT || "" },
    model: { type: "string", short: "m", default: env.EVAL_MODEL || "" },
    effort: { type: "string", short: "e", default: env.EVAL_REASONING_EFFORT || "medium" },
    concurrency: { type: "string", short: "c", default: env.EVAL_CONCURRENCY || "5" },
    scenario: { type: "string", short: "s" },
    help: { type: "boolean", short: "h" },
  },
  strict: true,
});

const USAGE = `
Usage: npm run test:evals -- --client <name> --model <model> [options]

Required, as an option or in .env:
      --client <name>     ${clientNames.join(", ")} (EVAL_CLIENT)
  -m, --model <model>     Any model the client accepts (EVAL_MODEL)

Options:
  -e, --effort <level>    Reasoning effort (EVAL_REASONING_EFFORT, default: medium)
  -c, --concurrency <n>   Max scenarios to run in parallel (EVAL_CONCURRENCY, default: 5)
  -s, --scenario <name>   Run one scenario group: ${Object.keys(scenarioGroups).join(", ")}
  -h, --help              Show this help message
`;

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const { client, model, effort } = values;
if (!client || !model) {
  console.error(`Choose a client and a model.\n${USAGE}`);
  process.exit(1);
}
if (!clientNames.includes(client)) {
  console.error(`Unknown client: ${client}. Available: ${clientNames.join(", ")}`);
  process.exit(1);
}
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
console.error(`Client: ${client}`);
console.error(`Model: ${model} (${effort} effort)`);
console.error(`Concurrency: ${concurrency}`);
console.error(`Scenarios: ${totalScenarios}\n`);

const result = await runAllScenarios(
  groups,
  { client: fileURLToPath(new URL(`${client}.ts`, CLIENTS_DIR)), model, effort },
  concurrency,
);

console.log("\n" + formatResults(result));

process.exit(result.totalFailed > 0 ? 1 : 0);

function formatResults(summary: EvalResult): string {
  const lines: string[] = [];
  lines.push("=".repeat(60));
  lines.push(`EVAL RESULTS -- Model: ${summary.model}`);
  lines.push("=".repeat(60));

  for (const group of summary.groups) {
    const groupTotal = group.totalPassed + group.totalFailed;
    lines.push(`\n--- ${group.group} (${group.totalPassed}/${groupTotal}) ---`);

    for (const sr of group.scenarios) {
      const status = sr.passed ? "PASS" : "FAIL";
      lines.push(`  [${status}] ${sr.scenario}`);
    }
  }

  const total = summary.totalPassed + summary.totalFailed;
  lines.push("\n" + "-".repeat(60));
  lines.push(`Total: ${total} | Passed: ${summary.totalPassed} | Failed: ${summary.totalFailed}`);
  lines.push("-".repeat(60));

  const failures = summary.groups.flatMap((g) => g.scenarios.filter((s) => !s.passed));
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
