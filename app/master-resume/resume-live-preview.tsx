"use client";

import { useState, type KeyboardEvent } from "react";
import type { ResumeDocument, ResumeLocale } from "../lib/resume-schema";
import type { ResumeLanguageOption } from "../components/resume-language-switcher";
import { A4Sheet } from "../components/resume-renderer/A4Sheet";
import { useDesktopSheet } from "../components/resume-renderer/a4-sheet-context";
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
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const [actualSize, setActualSize] = useState(true);
  // Below the sheet breakpoint the CV reflows, so there is no sheet to zoom.
  const showsSheet = useDesktopSheet();
  const text = dictionary.editor.text;
  const visibleResume = translation ? omitBlankLinkedTranslationSlots(resume) : resume;

  function handleFrameKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    event.preventDefault();
    onExpand();
  }

  if (styleCode === "empty") {
    return <pre className="resume-editor-raw-preview">{yamlContent}</pre>;
  }

  return (
    <>
      <div
        className="resume-editor-preview-frame"
        role="button"
        tabIndex={0}
        onClick={onExpand}
        onKeyDown={handleFrameKeyDown}
        aria-label={text["Open enlarged CV preview"]}
      >
        <A4Sheet mode="flow" inlineEditor title={text["Open enlarged CV preview"]}>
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
        </A4Sheet>
      </div>

      {isExpanded ? (
        <div className="resume-editor-preview-modal" role="dialog" aria-modal="true" aria-label={text["Enlarged CV preview"]}>
          <button type="button" className="resume-editor-preview-modal__backdrop" onClick={onClose} aria-label={text["Close preview"]}></button>
          <div className="resume-editor-preview-modal__body">
            <div className="resume-editor-preview-modal__actions">
              {showsSheet && (
                <button type="button" className="ocv-btn ocv-btn--small resume-editor-preview-modal__zoom" onClick={() => setActualSize(!actualSize)}>
                  {actualSize ? text["Fit to width"] : text["Actual size"]}
                </button>
              )}
              <button type="button" className="ocv-btn ocv-btn--small" onClick={onClose}>
                {text["Close"]}
              </button>
            </div>
            <div ref={setToolbarHost} data-resume-toolbar />
            <div className="resume-editor-preview-modal__sheet">
              <A4Sheet mode="flow" actualSize={actualSize} title={text["Enlarged CV preview"]} toolbarHost={toolbarHost}>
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
                  embedded
                />
              </A4Sheet>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
