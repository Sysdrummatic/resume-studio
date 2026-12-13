"use client";

import React from "react";
import type { ResumeDocument, ResumeLocale } from "../../../lib/resume-schema";
import type { ResumeLanguageOption } from "../../resume-language-switcher";
import { A4Sheet } from "../../resume-renderer/A4Sheet";
import { BasicResumeDocument } from "../../resume-renderer/BasicResumeDocument";

export interface ResumePreviewFrameProps {
  resume: ResumeDocument;
  locale: ResumeLocale;
  languages?: ResumeLanguageOption[];
  activeLocale?: string;
  onLanguageSelect?: (locale: string) => void;
}

/** The Personal Hub preview: the CV as an A4 sheet, scaled to the frame, scrolling when it is taller. */
export const ResumePreviewFrame: React.FC<ResumePreviewFrameProps> = ({
  resume,
  locale,
  languages,
  activeLocale,
  onLanguageSelect,
}) => {
  const [toolbarHost, setToolbarHost] = React.useState<HTMLDivElement | null>(null);

  return (
    <div>
      <div ref={setToolbarHost} data-resume-toolbar />
      <div className="resume-preview-frame">
        <div className="resume-preview-frame__scroller">
          <A4Sheet mode="flow" toolbarHost={toolbarHost}>
            <BasicResumeDocument
              resume={resume}
              locale={(activeLocale as ResumeLocale) || locale}
              status="public"
              mode="public"
              showChrome={true}
              languages={languages}
              onLanguageSelect={onLanguageSelect}
              embedded
            />
          </A4Sheet>
        </div>
      </div>
    </div>
  );
};
