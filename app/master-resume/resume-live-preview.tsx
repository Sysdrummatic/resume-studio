"use client";

import { useEffect, useRef, useState, type RefObject, type KeyboardEvent } from "react";
import type { ResumeDocument, ResumeLocale } from "../lib/resume-schema";
import type { ResumeLanguageOption } from "../components/resume-language-switcher";
import { BasicResumeDocument } from "../components/resume-renderer/BasicResumeDocument";
import { useAppI18n } from "../components/app-i18n-provider";
import { omitBlankLinkedTranslationSlots } from "../lib/preset-selection";

import { DEFAULT_RESUME_STYLE, type ResumeStyleSettings, type ResumeVisualTemplate } from "../lib/resume-style";

export type ResumeEditorStyle = ResumeVisualTemplate | "empty";

type Props = {
  locale: ResumeLocale;
  resume: ResumeDocument;
  translation?: boolean;
  languages?: ResumeLanguageOption[];
  onLanguageSelect?: (locale: string) => void;
  styleCode: ResumeEditorStyle;
  yamlContent: string;
  isExpanded: boolean;
  aiGenerated?: boolean;
  draftPdfEnabled?: boolean;
  cvStyle?: ResumeStyleSettings;
  onExpand: () => void;
  onClose: () => void;
};

// The inline preview renders the plain CV sheet, which is A4: 210mm = 794px at 96dpi.
const BASIC_PREVIEW_WIDTH = 794;

export default function ResumeLivePreview({
  locale,
  resume,
  translation = false,
  languages,
  onLanguageSelect,
  styleCode,
  yamlContent,
  isExpanded,
  aiGenerated = false,
  draftPdfEnabled = true,
  cvStyle = DEFAULT_RESUME_STYLE,
  onExpand,
  onClose,
}: Props) {
  const { dictionary } = useAppI18n();
  const text = dictionary.editor.text;
  const frameRef = useRef<HTMLDivElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const visibleResume = translation ? omitBlankLinkedTranslationSlots(resume) : resume;

  function handleFrameKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    event.preventDefault();
    onExpand();
  }

  useEffect(() => {
    if (styleCode === "empty") {
      return;
    }
    const frame = frameRef.current;
    if (!frame) return;

    function updateScale() {
      if (!frame) return;
      const next = frame.clientWidth / BASIC_PREVIEW_WIDTH;
      // `clientWidth` excludes the scrollbar, and zooming changes the content's
      // height — so a naive update can oscillate: bigger zoom shows a
      // scrollbar, the narrower box shrinks the zoom, the scrollbar goes away,
      // and round it goes. `scrollbar-gutter: stable` on the frame removes the
      // width flip; ignoring sub-pixel deltas stops any residual feedback from
      // becoming a render loop.
      setScale((current) => (Math.abs(current - next) < 0.001 ? current : next));
    }

    updateScale();
    const resizeObserver = new ResizeObserver(updateScale);
    resizeObserver.observe(frame);
    return () => resizeObserver.disconnect();
  }, [styleCode]);

  if (styleCode === "empty") {
    return <pre className="resume-editor-raw-preview">{yamlContent}</pre>;
  }

  return (
    <>
      <div
        className="resume-editor-preview-frame"
        ref={frameRef}
        role="button"
        tabIndex={0}
        onClick={onExpand}
        onKeyDown={handleFrameKeyDown}
        aria-label={text["Open enlarged CV preview"]}
      >
        <div style={{ zoom: scale, width: `${BASIC_PREVIEW_WIDTH}px` }}>
          <BasicResumeDocument
            locale={locale}
            resume={visibleResume}
            languages={languages}
            onLanguageSelect={onLanguageSelect}
            status="draft"
            aiGenerated={aiGenerated}
            showChrome={false}
            mode="editor"
            draftPdfEnabled={draftPdfEnabled}
            cvStyle={cvStyle}
            template={styleCode}
            embedded
          />
        </div>
      </div>

      {isExpanded ? (
        <div className="resume-editor-preview-modal" role="dialog" aria-modal="true" aria-label={text["Enlarged CV preview"]}>
          <button type="button" className="resume-editor-preview-modal__backdrop" onClick={onClose} aria-label={text["Close preview"]}></button>
          <div ref={modalBodyRef} className="resume-editor-preview-modal__body">
            <button type="button" className="ocv-btn ocv-btn--small resume-editor-preview-modal__close" onClick={onClose}>
              {text["Close"]}
            </button>
            <BasicResumeDocument
              locale={locale}
              resume={visibleResume}
              languages={languages}
              onLanguageSelect={onLanguageSelect}
              status="draft"
            aiGenerated={aiGenerated}
            showChrome
            labels={{ draftBadge: text["Preview, not published"] }}
            mode="public"
            draftPdfEnabled={draftPdfEnabled}
            cvStyle={cvStyle}
            template={styleCode}
            scrollContainerRef={modalBodyRef as RefObject<HTMLElement>}
          />
          </div>
        </div>
      ) : null}
    </>
  );
}
