import type { DiagnosticResult, PipelineRun } from "./types.ts";

export function toMarkdown(run: PipelineRun, result: DiagnosticResult): string {
  const root = result.rootCause
    ? `${result.rootCause.code} in ${result.rootCause.stageId} (${result.rootCause.confidence}% confidence)`
    : "No independent failure found";

  return [
    `# WideView Diagnostic Report`,
    ``,
    `- Run: ${run.name} (${run.id})`,
    `- Environment: ${run.environment}`,
    `- Health score: ${result.healthScore}/100`,
    `- Risk: ${result.risk}`,
    `- Safety decision: ${result.decision}`,
    `- Root cause: ${root}`,
    ``,
    `## Guard reasons`,
    ...(result.guardReasons.length ? result.guardReasons : ["No guard violations."]).map(
      (item) => `- ${item}`,
    ),
    ``,
    `## Blast radius`,
    ...(result.blastRadius.length ? result.blastRadius : ["None"]).map((item) => `- ${item}`),
    ``,
    `## Recommended actions`,
    ...result.actions.map((item, index) => `${index + 1}. ${item}`),
    ``,
    `Generated deterministically by WideView Diagnostics.`,
  ].join("\n");
}
