import type { EvalResult } from "./types.js";

export function formatResults(
  summary: EvalResult,
  { client, model, effort }: { client: string; model: string; effort: string },
): string {
  const lines: string[] = [];
  lines.push("=".repeat(60));
  lines.push(`EVAL RESULTS -- Client: ${client} | Model: ${model} (${effort} effort)`);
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
