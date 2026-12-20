"use client";

import { useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useAppI18n } from "../components/app-i18n-provider";
import { A4Sheet } from "../components/resume-renderer/A4Sheet";
import { ResumeColumnsControl } from "../components/resume-columns-control";
import { DEFAULT_RESUME_STYLE, RESUME_TEMPLATES, type ResumeStyleSettings, type ResumeVisualTemplate } from "../lib/resume-style";
import type { SampleResumeData } from "../lib/sample-resume";
import ResumeViewClient from "./resume-view-client";

type Props = {
  initialLocale: string;
  data: SampleResumeData;
};

const SHEET_QUERY = "(min-width: 768px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(SHEET_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** The server always renders the reflowing CV, so crawlers read it whatever the window is. */
function useSheetLayout() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(SHEET_QUERY).matches, () => false);
}

export default function ResumeTemplatePreview({ initialLocale, data }: Props) {
  const text = useAppI18n().dictionary.settings.text;
  const [template, setTemplate] = useState<ResumeVisualTemplate>();
  const [columns, setColumns] = useState<ResumeStyleSettings["columns"]>();
  const [index, setIndex] = useState(0);
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const sheet = useSheetLayout();
  const count = RESUME_TEMPLATES.length;
  const browsed = RESUME_TEMPLATES[index];
  const active = template ?? DEFAULT_RESUME_STYLE.template;

  return (
    <>
      <div className={sheet ? "public-cv-reflow public-cv-reflow--replaced" : "public-cv-reflow"}>
        <ResumeViewClient initialLocale={initialLocale} data={data} template={template} columns={columns} />
      </div>
      {sheet && (
        <div className="public-cv-sheet">
          <div ref={setToolbar} className="public-cv-sheet__toolbar" />
          <A4Sheet mode="flow" title="LiveCV" toolbarHost={toolbar}>
            <ResumeViewClient initialLocale={initialLocale} data={data} embedded template={template} columns={columns} />
          </A4Sheet>
        </div>
      )}
      <aside className="resume-template-carousel" aria-label={text["CV templates"]}>
        <p className="resume-template-carousel__title">{text["Choose a template"]}</p>
        <div className="resume-template-carousel__item">
          <div className="resume-template-carousel__paper" inert>
            <A4Sheet decorative title={browsed.name}>
              <ResumeViewClient initialLocale={initialLocale} data={data} showChrome={false} embedded template={browsed.id} columns={columns} />
            </A4Sheet>
          </div>
          <button
            type="button"
            className="resume-template-carousel__select"
            aria-pressed={browsed.id === active}
            onClick={() => setTemplate(browsed.id)}
          >
            {browsed.name}
          </button>
        </div>
        <div className="resume-template-carousel__controls">
          <button type="button" className="ocv-icon-btn" aria-label={text["Previous template"]}
            onClick={() => setIndex((index + count - 1) % count)}>
            <ArrowLeft aria-hidden="true" />
          </button>
          <span className="ocv-meta" aria-live="polite">{index + 1} / {count}</span>
          <button type="button" className="ocv-icon-btn" aria-label={text["Next template"]}
            onClick={() => setIndex((index + 1) % count)}>
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
        <ResumeColumnsControl className="resume-template-carousel__columns" value={columns ?? DEFAULT_RESUME_STYLE.columns} onChange={setColumns} />
      </aside>
    </>
  );
}
