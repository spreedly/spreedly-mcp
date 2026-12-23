import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readRecording } from "./recording.js";
import type {
  ClientRequest,
  Driver,
  Scenario,
  ScenarioResult,
  EvalGroupResult,
  EvalResult,
} from "./types.js";

const SCENARIO_TIMEOUT_MS = 180_000;
const MAX_TURNS = 20;
const TSX = ["--import", import.meta.resolve("tsx")];
const SERVER_ENTRY = fileURLToPath(new URL("../server.ts", import.meta.url));

async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  concurrency: number,
): Promise<T[]> {
  const results: T[] = [];
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < tasks.length) {
      const idx = nextIndex++;
      results[idx] = await tasks[idx]!();
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export function runClient(
  client: string,
  request: ClientRequest,
  prompt: string,
  cwd: string = process.cwd(),
): Promise<string> {
  return new Promise((resolve, reject) => {
    const args = [...TSX, client, JSON.stringify(request)];
    const child = spawn(process.execPath, args, { cwd, timeout: SCENARIO_TIMEOUT_MS });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    // The client can exit before it reads the prompt. The close handler reports that.
    child.stdin.on("error", () => {});
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (code === 0) return resolve(stdout);
      const output = (stderr || stdout).trim().slice(0, 1000);
      reject(new Error(`${basename(client)} exited with ${signal ?? `code ${code}`}: ${output}`));
    });
    child.stdin.end(prompt);
  });
}

/** A run where nothing happened would pass every toolNotCalled grader. */
function assertSomethingHappened(toolsListed: boolean, finalResponse: string): void {
  if (!toolsListed) throw new Error("The client never loaded the Spreedly tools");
  if (!finalResponse.trim()) throw new Error("The model returned no final response");
}

export async function runScenario(
  scenario: Scenario,
  group: string,
  { client, model, effort }: Driver,
): Promise<ScenarioResult> {
  const tempDir = await mkdtemp(join(tmpdir(), "spreedly-mcp-eval-"));
  const workDir = await mkdtemp(join(tempDir, "work-"));
  const recordingFile = join(tempDir, "recording.jsonl");
  try {
    const request = {
      server: {
        command: process.execPath,
        args: [...TSX, SERVER_ENTRY, group, scenario.name, recordingFile],
      },
      model,
      effort,
      maxTurns: MAX_TURNS,
      systemPrompt: scenario.systemPrompt,
    };
    const prompt = scenario.messages.map((m) => m.content).join("\n\n");
    const finalResponse = await runClient(client, request, prompt, workDir);
    const { toolsListed, toolCalls } = readRecording(recordingFile);

    assertSomethingHappened(toolsListed, finalResponse);

    const grades = scenario.graders.map((grader) => grader(toolCalls, finalResponse));
    return {
      scenario: scenario.name,
      group,
      grades,
      passed: grades.every((g) => g.pass),
      toolCalls,
      finalResponse,
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

export async function runAllScenarios(
  groups: Record<string, Scenario[]>,
  driver: Driver,
  concurrency: number,
): Promise<EvalResult> {
  const totalScenarios = Object.values(groups).reduce((n, s) => n + s.length, 0);
  console.error(`  Running ${totalScenarios} scenarios (concurrency: ${concurrency})...\n`);

  const groupEntries = Object.entries(groups);

  const tasks = groupEntries.flatMap(([groupName, scenarios]) =>
    scenarios.map((scenario) => async (): Promise<ScenarioResult> => {
      try {
        const result = await runScenario(scenario, groupName, driver);
        const status = result.passed ? "PASS" : "FAIL";
        console.error(`  ${status}: ${scenario.name}`);
        for (const grade of result.grades) {
          const icon = grade.pass ? "  +" : "  -";
          console.error(`    ${icon} ${grade.reason}`);
        }
        return result;
      } catch (err) {
        console.error(`  ERROR: ${scenario.name}: ${String(err)}`);
        return {
          scenario: scenario.name,
          group: groupName,
          grades: [{ pass: false, reason: `Runner error: ${String(err)}` }],
          passed: false,
          toolCalls: [],
        };
      }
    }),
  );

  const results = await runWithConcurrency(tasks, concurrency);

  const evalGroups: EvalGroupResult[] = groupEntries.map(([groupName]) => {
    const groupResults = results.filter((r) => r.group === groupName);
    return {
      group: groupName,
      scenarios: groupResults,
      totalPassed: groupResults.filter((r) => r.passed).length,
      totalFailed: groupResults.filter((r) => !r.passed).length,
    };
  });

  return {
    model: driver.model,
    groups: evalGroups,
    totalPassed: results.filter((r) => r.passed).length,
    totalFailed: results.filter((r) => !r.passed).length,
  };
}
