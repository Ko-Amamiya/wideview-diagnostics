import type {
  DiagnosticEvent,
  DiagnosticResult,
  PipelineRun,
  PipelineStage,
  RootCause,
  Severity,
} from "./types.ts";

const severityWeight: Record<Severity, number> = {
  info: 0,
  warning: 7,
  error: 18,
  critical: 35,
};

function assertValidRun(run: PipelineRun): void {
  const ids = new Set(run.stages.map((stage) => stage.id));
  if (ids.size !== run.stages.length) {
    throw new Error("Stage IDs must be unique.");
  }

  for (const stage of run.stages) {
    for (const dependency of stage.dependsOn) {
      if (!ids.has(dependency)) {
        throw new Error(`Unknown dependency '${dependency}' on stage '${stage.id}'.`);
      }
    }
  }

  for (const event of run.events) {
    if (!ids.has(event.stageId)) {
      throw new Error(`Event '${event.id}' references unknown stage '${event.stageId}'.`);
    }
    if (Number.isNaN(Date.parse(event.timestamp))) {
      throw new Error(`Event '${event.id}' has an invalid timestamp.`);
    }
  }
}

function descendants(stages: PipelineStage[], rootId: string): string[] {
  const found = new Set<string>();
  const queue = [rootId];

  while (queue.length) {
    const current = queue.shift()!;
    for (const stage of stages) {
      if (stage.dependsOn.includes(current) && !found.has(stage.id)) {
        found.add(stage.id);
        queue.push(stage.id);
      }
    }
  }

  return [...found];
}

function findRootEvent(run: PipelineRun): DiagnosticEvent | null {
  const failures = run.events
    .filter((event) => event.severity === "error" || event.severity === "critical")
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  if (!failures.length) return null;

  const failureByStage = new Map<string, DiagnosticEvent>();
  for (const event of failures) {
    if (!failureByStage.has(event.stageId)) failureByStage.set(event.stageId, event);
  }

  for (const event of failures) {
    const stage = run.stages.find((candidate) => candidate.id === event.stageId)!;
    const failedDependency = stage.dependsOn.some((dependency) =>
      failureByStage.has(dependency),
    );
    if (!failedDependency) return event;
  }

  return failures[0];
}

function confidenceFor(run: PipelineRun, event: DiagnosticEvent): number {
  const directEvidence = event.evidence ? 13 : 0;
  const downstream = descendants(run.stages, event.stageId).length;
  const correlated = run.events.filter(
    (candidate) =>
      candidate.stageId === event.stageId &&
      candidate.id !== event.id &&
      candidate.severity !== "info",
  ).length;
  return Math.min(99, 62 + directEvidence + downstream * 4 + correlated * 3);
}

function riskFor(score: number, criticalCount: number): DiagnosticResult["risk"] {
  if (criticalCount > 0 || score < 45) return "critical";
  if (score < 70) return "high";
  if (score < 90) return "moderate";
  return "low";
}

export function diagnosePipeline(run: PipelineRun): DiagnosticResult {
  assertValidRun(run);

  const failedStages = run.stages.filter((stage) => stage.status === "failed");
  const warningStages = run.stages.filter((stage) => stage.status === "warning");
  const criticalCount = run.events.filter((event) => event.severity === "critical").length;
  const eventPenalty = run.events.reduce(
    (sum, event) => sum + severityWeight[event.severity],
    0,
  );
  const checkTotal = run.stages.reduce((sum, stage) => sum + stage.checks.total, 0);
  const checkPassed = run.stages.reduce((sum, stage) => sum + stage.checks.passed, 0);
  const checkRatio = checkTotal === 0 ? 1 : checkPassed / checkTotal;
  const stagePenalty = failedStages.length * 12 + warningStages.length * 4;
  const healthScore = Math.max(
    0,
    Math.round(100 * checkRatio - eventPenalty * 0.45 - stagePenalty),
  );

  const rootEvent = findRootEvent(run);
  const blastRadius = rootEvent ? descendants(run.stages, rootEvent.stageId) : [];
  const rootCause: RootCause | null = rootEvent
    ? {
        stageId: rootEvent.stageId,
        code: rootEvent.code,
        summary: rootEvent.message,
        evidence: rootEvent.evidence ?? "The earliest independent failure in the event chain.",
        confidence: confidenceFor(run, rootEvent),
      }
    : null;

  const guardReasons: string[] = [];
  if (!run.safeguards.checksumVerified) guardReasons.push("Artifact checksum is unverified.");
  if (!run.safeguards.backupVerified) guardReasons.push("A recoverable backup has not been verified.");
  if (!run.safeguards.rollbackReady) guardReasons.push("Rollback is not ready.");
  if (criticalCount > 0) guardReasons.push("A critical diagnostic event is unresolved.");
  if (failedStages.length > 0) guardReasons.push("One or more pipeline stages are failed.");

  const decision: DiagnosticResult["decision"] =
    guardReasons.some((reason) =>
      reason.includes("critical") || reason.includes("checksum") || reason.includes("backup"),
    )
      ? "block"
      : guardReasons.length > 0 || run.safeguards.approvalRequired
        ? "pause"
        : "proceed";

  const symptoms = run.events
    .filter(
      (event) =>
        event.id !== rootEvent?.id &&
        (event.severity === "error" || event.severity === "critical"),
    )
    .map((event) => `${event.stageId}: ${event.message}`);

  const actions: string[] = [];
  if (rootCause) {
    actions.push(`Repair ${rootCause.stageId} first; do not patch downstream symptoms.`);
  }
  if (!run.safeguards.checksumVerified) actions.push("Rebuild and verify the artifact checksum.");
  if (!run.safeguards.backupVerified) actions.push("Create and restore-test a backup before changes.");
  if (!run.safeguards.rollbackReady) actions.push("Prepare an explicit rollback command and owner.");
  if (blastRadius.length) {
    actions.push(`Re-run affected stages in dependency order: ${blastRadius.join(" -> ")}.`);
  }
  if (!actions.length) actions.push("All gates passed. Proceed with normal monitoring.");

  return {
    healthScore,
    risk: riskFor(healthScore, criticalCount),
    decision,
    rootCause,
    blastRadius,
    symptoms,
    actions,
    guardReasons,
  };
}

export function parsePipelineRun(raw: string): PipelineRun {
  const parsed = JSON.parse(raw) as PipelineRun;
  assertValidRun(parsed);
  return parsed;
}
