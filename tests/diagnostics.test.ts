import assert from "node:assert/strict";
import test from "node:test";
import { diagnosePipeline, parsePipelineRun } from "../src/lib/diagnostics.ts";
import { healthyRun, sampleRun } from "../src/lib/sample.ts";

test("finds the earliest independent failure as the root cause", () => {
  const result = diagnosePipeline(sampleRun);
  assert.equal(result.rootCause?.stageId, "artifact");
  assert.equal(result.rootCause?.code, "ARTIFACT_HASH_MISMATCH");
  assert.deepEqual(result.blastRadius.sort(), ["integration", "release", "security"]);
});

test("blocks a run when the artifact checksum is unverified", () => {
  const result = diagnosePipeline(sampleRun);
  assert.equal(result.decision, "block");
  assert.ok(result.guardReasons.some((reason) => reason.includes("checksum")));
});

test("proceeds when every stage and safeguard is healthy", () => {
  const result = diagnosePipeline(healthyRun);
  assert.equal(result.decision, "proceed");
  assert.equal(result.risk, "low");
  assert.equal(result.rootCause, null);
  assert.equal(result.healthScore, 100);
});

test("rejects unknown dependencies before diagnosis", () => {
  const invalid = structuredClone(sampleRun);
  invalid.stages[0].dependsOn = ["missing-stage"];
  assert.throws(() => parsePipelineRun(JSON.stringify(invalid)), /Unknown dependency/);
});

test("separates downstream errors from the independent root", () => {
  const result = diagnosePipeline(sampleRun);
  assert.ok(result.symptoms.some((symptom) => symptom.startsWith("integration:")));
  assert.ok(!result.symptoms.some((symptom) => symptom.startsWith("artifact:")));
});
