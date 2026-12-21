"use client";

import { useMemo, useState } from "react";
import { diagnosePipeline, parsePipelineRun } from "@/src/lib/diagnostics";
import { toMarkdown } from "@/src/lib/report";
import { healthyRun, sampleRun } from "@/src/lib/sample";
import type { DiagnosticResult, PipelineRun, StageStatus } from "@/src/lib/types";

const statusLabels: Record<StageStatus, string> = {
  healthy: "Healthy",
  warning: "Warning",
  failed: "Failed",
  paused: "Paused",
  pending: "Pending",
};

function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Metric({ label, value, tone = "neutral" }: { label: string; value: string; tone?: string }) {
  return (
    <article className={`metric metric--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function DecisionBadge({ decision }: { decision: DiagnosticResult["decision"] }) {
  return <span className={`decision decision--${decision}`}>{decision.toUpperCase()}</span>;
}

export default function Home() {
  const [run, setRun] = useState<PipelineRun>(sampleRun);
  const [input, setInput] = useState(() => JSON.stringify(sampleRun, null, 2));
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const result = useMemo(() => diagnosePipeline(run), [run]);

  function loadExample(nextRun: PipelineRun): void {
    setRun(nextRun);
    setInput(JSON.stringify(nextRun, null, 2));
    setError("");
  }

  function scan(): void {
    setScanning(true);
    setError("");
    window.setTimeout(() => {
      try {
        setRun(parsePipelineRun(input));
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "The run could not be parsed.");
      } finally {
        setScanning(false);
      }
    }, 520);
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="WideView Diagnostics home">
          <span className="brand__mark" aria-hidden="true">W</span>
          <span>WideView <b>Diagnostics</b></span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="#map">System map</a>
          <a href="#evidence">Evidence</a>
          <a href="#input">Run data</a>
        </nav>
        <span className="live"><i /> Deterministic engine</span>
      </header>

      <section className="hero" id="top">
        <div className="hero__copy">
          <p className="eyebrow">ROOT CAUSE BEFORE PATCHES</p>
          <h1>See the whole system<br />before you act.</h1>
          <p className="hero__lede">
            WideView traces dependency failures, separates root causes from symptoms,
            maps the blast radius, and blocks unsafe recovery steps.
          </p>
          <div className="hero__actions">
            <button className="button button--primary" onClick={scan} disabled={scanning}>
              <span aria-hidden="true">{scanning ? "◌" : "◎"}</span>
              {scanning ? "Scanning every layer…" : "Take one breath & scan"}
            </button>
            <button
              className="button button--ghost"
              onClick={() => downloadText("wideview-report.md", toMarkdown(run, result))}
            >
              Export report
            </button>
          </div>
        </div>
        <aside className="hero__panel" aria-label="Current safety decision">
          <div className="panel__label">Safety gate</div>
          <DecisionBadge decision={result.decision} />
          <div className="score-ring" style={{ "--score": result.healthScore } as React.CSSProperties}>
            <div><strong>{result.healthScore}</strong><span>/ 100</span></div>
          </div>
          <p>{result.guardReasons[0] ?? "Every deployment guard has passed."}</p>
        </aside>
      </section>

      <section className="metrics" aria-label="Diagnostic summary">
        <Metric label="Risk" value={result.risk} tone={result.risk} />
        <Metric label="Root confidence" value={`${result.rootCause?.confidence ?? 100}%`} tone="blue" />
        <Metric label="Blast radius" value={`${result.blastRadius.length} stages`} tone="amber" />
        <Metric label="Unresolved guards" value={`${result.guardReasons.length}`} tone="red" />
      </section>

      <section className="workspace" id="map">
        <div className="section-heading">
          <div>
            <p className="eyebrow">LIVE DEPENDENCY VIEW</p>
            <h2>{run.name}</h2>
          </div>
          <div className="example-switcher" aria-label="Load example run">
            <button className={run.id === sampleRun.id ? "active" : ""} onClick={() => loadExample(sampleRun)}>Incident</button>
            <button className={run.id === healthyRun.id ? "active" : ""} onClick={() => loadExample(healthyRun)}>Healthy</button>
          </div>
        </div>

        <div className="pipeline" role="list" aria-label="Pipeline stages">
          {run.stages.map((stage, index) => {
            const affected = result.blastRadius.includes(stage.id);
            const root = result.rootCause?.stageId === stage.id;
            return (
              <div className="stage-wrap" key={stage.id} role="listitem">
                <article className={`stage stage--${stage.status} ${root ? "stage--root" : ""} ${affected ? "stage--affected" : ""}`}>
                  <div className="stage__top">
                    <span className="stage__index">{String(index + 1).padStart(2, "0")}</span>
                    <span className={`status-dot status-dot--${stage.status}`} />
                  </div>
                  <h3>{stage.name}</h3>
                  <p>{stage.owner}</p>
                  <div className="stage__checks">
                    <span>{stage.checks.passed}/{stage.checks.total} checks</span>
                    <span>{stage.durationMs ? `${stage.durationMs} ms` : "waiting"}</span>
                  </div>
                  <div className="check-bar"><i style={{ width: `${(stage.checks.passed / stage.checks.total) * 100}%` }} /></div>
                  {root && <b className="root-tag">ROOT CAUSE</b>}
                  {!root && affected && <b className="affected-tag">AFFECTED</b>}
                </article>
                {index < run.stages.length - 1 && <span className="connector" aria-hidden="true">→</span>}
              </div>
            );
          })}
        </div>
      </section>

      <section className="analysis-grid" id="evidence">
        <article className="card card--root">
          <p className="card__kicker">Most likely root cause</p>
          <div className="root-code">{result.rootCause?.code ?? "NO_FAILURE"}</div>
          <h2>{result.rootCause?.summary ?? "No independent failure found."}</h2>
          <p>{result.rootCause?.evidence ?? "The system is healthy and all safeguards are verified."}</p>
          <div className="confidence"><span>Confidence</span><b>{result.rootCause?.confidence ?? 100}%</b></div>
        </article>

        <article className="card">
          <p className="card__kicker">Why the gate stopped</p>
          <ul className="reason-list">
            {(result.guardReasons.length ? result.guardReasons : ["No guard violations."]).map((reason) => (
              <li key={reason}><span>{result.guardReasons.length ? "!" : "✓"}</span>{reason}</li>
            ))}
          </ul>
        </article>

        <article className="card card--wide">
          <p className="card__kicker">Recovery sequence</p>
          <ol className="action-list">
            {result.actions.map((action, index) => (
              <li key={action}><span>{index + 1}</span><p>{action}</p></li>
            ))}
          </ol>
        </article>
      </section>

      <section className="input-section" id="input">
        <div className="input-copy">
          <p className="eyebrow">REPRODUCIBLE INPUT</p>
          <h2>Bring your own pipeline run.</h2>
          <p>
            Paste a run in the documented JSON shape. The engine rejects unknown dependencies,
            invalid timestamps, and ambiguous stage IDs before diagnosis.
          </p>
          <div className="safety-note">
            <strong>Safe by design</strong>
            <span>No data leaves your browser. The sample analyzer is deterministic and has no external API calls.</span>
          </div>
        </div>
        <div className="editor-wrap">
          <div className="editor-bar"><span>pipeline-run.json</span><button onClick={() => setInput(JSON.stringify(run, null, 2))}>Reset</button></div>
          <textarea value={input} onChange={(event) => setInput(event.target.value)} spellCheck={false} aria-label="Pipeline run JSON" />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button button--primary editor-run" onClick={scan} disabled={scanning}>Validate and diagnose</button>
        </div>
      </section>

      <footer>
        <div className="brand"><span className="brand__mark" aria-hidden="true">W</span><span>WideView <b>Diagnostics</b></span></div>
        <p>Pause. See the full chain. Act with evidence.</p>
        <a href="https://github.com/yorurieru" target="_blank" rel="noreferrer">GitHub ↗</a>
      </footer>
    </main>
  );
}
