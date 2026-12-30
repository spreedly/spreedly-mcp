import { readdirSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { scenarioGroups } from "./scenarios/index.js";
import { formatResults } from "./lib/format.js";
import { runAllScenarios } from "./lib/runner.js";
import type { Scenario } from "./lib/types.js";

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

console.log("\n" + formatResults(result, { client, model, effort }));

process.exit(result.totalFailed > 0 ? 1 : 0);
