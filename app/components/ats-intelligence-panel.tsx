"use client";

import { useId } from "react";
import type { ATSIntelligenceIssue, ATSResumeAnalysis, MasterResumeATSInsights } from "../lib/ats-intelligence";
import { getATSScoreBand } from "../lib/ats-intelligence";
import { formatAppMessage } from "../i18n/locale";
import { useAppI18n } from "./app-i18n-provider";
import "./ats-intelligence-panel.css";

type Props =
  | { mode: "master"; analysis: MasterResumeATSInsights; onIssueSelect?: (issue: ATSIntelligenceIssue) => void }
  | { mode: "saved-version"; analysis: ATSResumeAnalysis; jobDescription: string; onJobDescriptionChange: (value: string) => void };

export function ATSIntelligencePanel(props: Props) {
  const titleId = useId();
  const descriptionId = useId();
  const { dictionary } = useAppI18n();
  const labels = dictionary.dashboard.ats;
  const isMaster = props.mode === "master";
  const score = isMaster ? props.analysis.readinessScore : props.analysis.score;
  const issues = props.analysis.issues.filter((issue) => issue.severity !== "info").slice(0, 6);
  const metrics = isMaster ? props.analysis.metrics : null;

  return (
    <section className="ats-intelligence" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{isMaster ? labels.master_title : labels.saved_title}</h2>
        <strong className="ats-intelligence__score" data-band={getATSScoreBand(score)}>
          {formatAppMessage(labels.badge, { score })}
        </strong>
        <p>{isMaster ? labels.master_intro : labels.saved_intro}</p>
      </header>

      {metrics ? (
        <dl className="ats-intelligence__metrics">
          <div><dt>{labels.roles}</dt><dd>{metrics.roleCount}</dd></div>
          <div><dt>{labels.impact}</dt><dd>{metrics.rolesWithMeasuredImpact}/{metrics.roleCount}</dd></div>
          <div><dt>{labels.skills}</dt><dd>{metrics.skillCount}</dd></div>
          <div><dt>{labels.contact}</dt><dd>{metrics.contactChannelCount}/3</dd></div>
          <div><dt>{labels.summaries}</dt><dd>{metrics.summaryCount}</dd></div>
        </dl>
      ) : null}

      <div className="ats-intelligence__categories" role="group" aria-label={labels.categories}>
        {props.analysis.categories.map(({ id, label, score: categoryScore }) => {
          const category = labels[`category_${id}`] ?? label;
          return (
            <div key={id}>
              <span>{category}</span>
              <progress max={100} value={categoryScore}
                aria-label={formatAppMessage(labels.progress, { label: category, score: categoryScore })} />
              <b>{categoryScore}</b>
            </div>
          );
        })}
      </div>

      {!isMaster ? (
        <div className="ats-intelligence__targeting">
          <label htmlFor={descriptionId}>{labels.job}</label>
          <textarea id={descriptionId} value={props.jobDescription} maxLength={20000}
            onChange={(event) => props.onJobDescriptionChange(event.target.value)} placeholder={labels.job_placeholder} rows={5} />
          <small>{labels.local}</small>
          {props.analysis.keywordCoverage ? (
            <div>
              <p><strong>{props.analysis.keywordCoverage.score}%</strong> {labels.coverage}</p>
              {props.analysis.keywordCoverage.matched.length ? (
                <p><b>{labels.matched}</b> {props.analysis.keywordCoverage.matched.slice(0, 8).join(", ")}</p>
              ) : null}
              {props.analysis.keywordCoverage.missing.length ? (
                <p><b>{labels.review}</b> {props.analysis.keywordCoverage.missing.slice(0, 8).join(", ")}</p>
              ) : null}
            </div>
          ) : <p>{labels.minimum}</p>}
        </div>
      ) : null}

      <div>
        <h3>{labels.guidance}</h3>
        {issues.length ? (
          <ul className="ats-intelligence__issues">
            {issues.map((issue) => {
              const message = labels[issue.ruleId] ?? issue.message;
              return (
                <li key={issue.ruleId}>
                  {isMaster && props.onIssueSelect ? (
                    <button className="button button--ghost" type="button" onClick={() => props.onIssueSelect?.(issue)}>{message}</button>
                  ) : message}
                </li>
              );
            })}
          </ul>
        ) : <p>{labels.none}</p>}
      </div>
    </section>
  );
}
