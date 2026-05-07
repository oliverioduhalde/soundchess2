"use client";

import type { CSSProperties } from "react";

import type { AnalysisMetric, PositionAnalysis } from "@/lib/soundchess/analysis";

function leadLabel(metric: AnalysisMetric) {
  if (metric.leader === "equal") {
    return "Balanced";
  }

  return metric.leader === "w" ? "White pull" : "Black pull";
}

function trackStyle(metric: AnalysisMetric) {
  const thumbPosition = metric.blackPercent;
  const fillStart = Math.min(50, thumbPosition);
  const fillWidth = Math.abs(thumbPosition - 50);

  return {
    "--fader-thumb": `${thumbPosition}%`,
    "--fader-fill-start": `${fillStart}%`,
    "--fader-fill-width": `${fillWidth}%`,
  } as CSSProperties;
}

function AnalysisFader({
  metric,
  compact = false,
}: {
  metric: AnalysisMetric;
  compact?: boolean;
}) {
  return (
    <article className={`analysis-fader ${compact ? "summary" : ""}`}>
      <div className="analysis-fader-head">
        <strong>{metric.label}</strong>
        <span>
          {metric.whitePercent}% W / {metric.blackPercent}% B
        </span>
      </div>

      <div className="analysis-track" style={trackStyle(metric)}>
        <span className="analysis-track-fill" />
        <span className="analysis-track-center" />
        <span className="analysis-track-thumb" />
      </div>

      <div className="analysis-fader-foot">
        <span>{leadLabel(metric)}</span>
        {!compact && <p>{metric.description}</p>}
      </div>
    </article>
  );
}

export default function AnalysisPanel({
  analysis,
}: {
  analysis: PositionAnalysis;
}) {
  return (
    <section className="hud-panel analysis-panel">
      <p className="eyebrow">Analysis Field</p>
      <div className="analysis-meta">
        <strong>{analysis.phase}</strong>
        <span>{analysis.leadSummary}</span>
      </div>

      <div className="analysis-overview">
        {analysis.overview.map((metric) => (
          <AnalysisFader key={metric.id} metric={metric} compact />
        ))}
      </div>

      <div className="analysis-divider" />

      <div className="analysis-details">
        {analysis.aspects.map((metric) => (
          <AnalysisFader key={metric.id} metric={metric} />
        ))}
      </div>
    </section>
  );
}
