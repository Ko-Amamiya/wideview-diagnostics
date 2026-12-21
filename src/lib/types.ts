export type StageStatus = "healthy" | "warning" | "failed" | "paused" | "pending";
export type Severity = "info" | "warning" | "error" | "critical";

export interface PipelineStage {
  id: string;
  name: string;
  status: StageStatus;
  dependsOn: string[];
  owner: string;
  durationMs?: number;
  checks: {
    passed: number;
    total: number;
  };
}

export interface DiagnosticEvent {
  id: string;
  stageId: string;
  timestamp: string;
  severity: Severity;
  code: string;
  message: string;
  evidence?: string;
}

export interface PipelineRun {
  id: string;
  name: string;
  environment: string;
  startedAt: string;
  stages: PipelineStage[];
  events: DiagnosticEvent[];
  safeguards: {
    checksumVerified: boolean;
    rollbackReady: boolean;
    backupVerified: boolean;
    approvalRequired: boolean;
  };
}

export interface RootCause {
  stageId: string;
  code: string;
  summary: string;
  evidence: string;
  confidence: number;
}

export interface DiagnosticResult {
  healthScore: number;
  risk: "low" | "moderate" | "high" | "critical";
  decision: "proceed" | "pause" | "block";
  rootCause: RootCause | null;
  blastRadius: string[];
  symptoms: string[];
  actions: string[];
  guardReasons: string[];
}
