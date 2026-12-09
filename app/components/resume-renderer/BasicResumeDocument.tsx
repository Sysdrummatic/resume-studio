"use client";

import type { ResumeDocument, ResumeLocale } from "../../lib/resume-schema";
import type { ResumeLanguageOption } from "../resume-language-switcher";
import ResumeRenderer from "./ResumeRenderer";
import { buildPublishedResumeExportUrls } from "../../lib/resume-export";
import type { ResumeRenderAction, ResumeRendererLabels } from "./build-resume-render-model";
import type { ResumeVisualTemplate } from "./ResumeRenderer";
import { buildPdfFilename } from "../../lib/pdf/filename";
import { normalizeResumeStyle, usesBrowserPrint, type ResumeStyleSettings } from "../../lib/resume-style";

type BasicResumeDocumentProps = {
  locale: ResumeLocale;
  resume: ResumeDocument;
  languages?: ResumeLanguageOption[];
  onLanguageSelect?: (locale: string) => void;
  status?: "public" | "draft";
  aiGenerated?: boolean;
  personSlug?: string;
  publicId?: string;
  showChrome?: boolean;
  mode?: "public" | "editor" | "preview";
  roleOverride?: string | null;
  /** DB-driven feature flag (platform_feature_flags.pdf_draft_enabled), resolved server-side. */
  draftPdfEnabled?: boolean;
  labels?: Partial<ResumeRendererLabels>;
  isBusy?: boolean;
  scrollContainerRef?: React.RefObject<HTMLElement>;
  embedded?: boolean;
  cvStyle?: ResumeStyleSettings;
  template?: ResumeVisualTemplate;
};

const LANGUAGE_LABELS: Record<string, string> = {
  en: "English",
  pl: "Polski",
};

// The browser names a printed PDF after the document title.
function printAsPdf(resume: ResumeDocument, publicId: string) {
  const title = document.title;
  window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
  document.title = buildPdfFilename(resume, publicId).replace(/\.pdf$/, "");
  window.print();
}

async function exportPreviewPdf(resume: ResumeDocument, locale: ResumeLocale, cvStyle?: ResumeStyleSettings) {
  const res = await fetch("/api/resume/export/pdf/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resume, locale, styleSettings: normalizeResumeStyle(cvStyle) }),
  });
  if (!res.ok) {
    throw new Error("Failed to generate preview PDF.");
  }

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `preview-${resume.brand_initials || "CV"}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

export function BasicResumeDocument({
  locale,
  resume,
  languages,
  onLanguageSelect,
  status = "draft",
  aiGenerated = false,
  personSlug,
  publicId,
  showChrome = true,
  mode = "preview",
  roleOverride,
  draftPdfEnabled = false,
  labels,
  isBusy = false,
  scrollContainerRef,
  embedded = false,
  cvStyle,
  template,
}: BasicResumeDocumentProps) {
  const normalizedCvStyle = normalizeResumeStyle(cvStyle);
  const languageOptions = languages?.length ? languages : [{ code: locale, label: LANGUAGE_LABELS[locale] || locale.toUpperCase() }];
  const exportUrls =
    personSlug && publicId
      ? buildPublishedResumeExportUrls(`/${encodeURIComponent(personSlug)}/${encodeURIComponent(publicId)}`, locale)
      : null;

  let pdfAction: ResumeRenderAction | undefined;
  const printsPdf = usesBrowserPrint(template || normalizedCvStyle.template);
  if (printsPdf && exportUrls && publicId) {
    // Outside the public page, window.print() would print the surrounding app.
    pdfAction = mode === "public" && !embedded && !scrollContainerRef
      ? { label: "PDF", onClick: () => printAsPdf(resume, publicId) }
      : { label: "PDF", href: `${exportUrls.publicUrl}?lang=${encodeURIComponent(locale)}&print=true` };
  } else if (exportUrls?.pdfUrl) {
    pdfAction = { label: "PDF", href: exportUrls.pdfUrl };
  } else if (draftPdfEnabled && !printsPdf) {
    pdfAction = { label: "PDF", onClick: () => { void exportPreviewPdf(resume, locale, normalizedCvStyle); } };
  } else {
    pdfAction = { label: "PDF", disabled: true, disabledReason: "Available after publish" };
  }

  let atsAction: ResumeRenderAction;
  let atsMenu: ResumeRenderAction[] | undefined;
  if (exportUrls) {
    atsAction = { label: "ATS Ready" };
    atsMenu = [
      { label: "CVasCode", href: exportUrls.cvacUrl, download: true },
      { label: ".txt", href: exportUrls.textUrl, download: true },
      { label: ".yaml", href: exportUrls.yamlUrl, download: true },
    ];
  } else {
    atsAction = {
      label: "ATS Ready",
      disabled: true,
      disabledReason: "Available after publish",
    };
  }

  return (
    <ResumeRenderer
      locale={locale}
      resume={resume}
      languages={languageOptions}
      activeLocale={locale}
      onLanguageSelect={onLanguageSelect}
      status={status}
      aiGenerated={aiGenerated}
      mode={mode}
      roleOverride={roleOverride}
      showChrome={showChrome}
      labels={labels}
      isBusy={isBusy}
      actions={{
        pdf: pdfAction,
        ats: atsAction,
        atsMenu,
      }}
      scrollContainerRef={scrollContainerRef}
      embedded={embedded}
      cvStyle={normalizedCvStyle}
      template={template}
    />
  );
}

export type { BasicResumeDocumentProps };
