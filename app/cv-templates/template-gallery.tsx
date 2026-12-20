"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Maximize2 } from "lucide-react";
import { useAppI18n } from "../components/app-i18n-provider";
import { Button, Modal } from "../components/design-system/primitives";
import { A4Sheet } from "../components/resume-renderer/A4Sheet";
import { ResumeColumnsControl } from "../components/resume-columns-control";
import { DEFAULT_RESUME_STYLE, RESUME_TEMPLATES } from "../lib/resume-style";
import type { SampleResumeData } from "../lib/sample-resume";
import ResumeViewClient from "../resume/resume-view-client";
import styles from "./templates.module.css";

type Props = {
  data: SampleResumeData;
  /** Admin-only template details. The server decides from the session role; never from the client. */
  showAdminDetails?: boolean;
};

export default function TemplateGallery({ data, showAdminDetails = false }: Props) {
  const { locale, dictionary } = useAppI18n();
  const text = dictionary.settings.text;
  const editor = dictionary.editor.text;
  const [index, setIndex] = useState(0);
  const [columns, setColumns] = useState(DEFAULT_RESUME_STYLE.columns);
  const [open, setOpen] = useState(false);
  const [actualSize, setActualSize] = useState(false);
  const current = RESUME_TEMPLATES[index];
  const count = RESUME_TEMPLATES.length;
  const sample = { data, initialLocale: locale, showChrome: false, embedded: true, columns };

  return (
    <>
      <ResumeColumnsControl value={columns} onChange={setColumns} />
      <ul className={styles.gallery}>
        {RESUME_TEMPLATES.map((template, position) => (
          <li key={template.id} className={styles.item}>
            <div className={styles.paper} inert>
              <A4Sheet decorative title={template.name}>
                <ResumeViewClient {...sample} template={template.id} />
              </A4Sheet>
            </div>
            <button
              type="button"
              className={styles.open}
              aria-haspopup="dialog"
              onClick={() => {
                setIndex(position);
                setActualSize(false);
                setOpen(true);
              }}
            >
              {template.name}
              <Maximize2 size={16} aria-hidden="true" />
            </button>
            {showAdminDetails && (
              <p className="ocv-meta">
                <code>{template.id}</code> · {template.pdfMode}
              </p>
            )}
          </li>
        ))}
      </ul>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        size="wide"
        title={<span aria-live="polite">{current.name}</span>}
        closeLabel={editor["Close preview"]}
        footer={
          <div className={styles.controls}>
            <ResumeColumnsControl value={columns} onChange={setColumns} />
            <Button className={styles.zoom} size="small" onClick={() => setActualSize(!actualSize)}>
              {actualSize ? editor["Fit to width"] : editor["Actual size"]}
            </Button>
            <button type="button" className="ocv-icon-btn" aria-label={text["Previous template"]}
              onClick={() => setIndex((index + count - 1) % count)}>
              <ArrowLeft aria-hidden="true" />
            </button>
            <span className="ocv-meta">{index + 1} / {count}</span>
            <button type="button" className="ocv-icon-btn" aria-label={text["Next template"]}
              onClick={() => setIndex((index + 1) % count)}>
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
        }
      >
        {open && (
          <div key={current.id} className={styles.preview}>
            <A4Sheet mode="flow" title={current.name} actualSize={actualSize}>
              <ResumeViewClient {...sample} template={current.id} />
            </A4Sheet>
          </div>
        )}
      </Modal>
    </>
  );
}
