import { createRoot } from "react-dom/client";
import yaml from "js-yaml";
import "../../app/globals.css";
import "../../app/components/design-system/tokens.css";
import "../../app/components/design-system/primitives.css";
import "../../app/components/app-shell.css";
import "../../app/onboarding/onboarding.css";
import DashboardClient from "../../app/dashboard/dashboard-client";
import GuideCatalog from "../../app/components/guide-catalog";
import AppHeaderNavigation from "../../app/components/app-header-navigation";
import WorkspaceBreadcrumbs from "../../app/components/workspace-breadcrumbs";
import EditorCanvasClient from "../../app/master-resume/editor-canvas-client";
import { ResumePreviewFrame } from "../../app/components/design-system/molecules/ResumePreviewFrame";
import { BasicResumeDocument } from "../../app/components/resume-renderer/BasicResumeDocument";
import ResumeLivePreview from "../../app/master-resume/resume-live-preview";
import { normalizeResumeDocument } from "../../app/lib/resume-schema";
import { normalizeResumeStyle } from "../../app/lib/resume-style";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { AppI18nProvider } from "../../app/components/app-i18n-provider";
import type { AppI18nContextValue } from "../../app/i18n/types";

window.jsyaml = yaml;
const content = (locale: string) => ({
  first_name: "Ada",
  family_name: "Example",
  brand_initials: "AE",
  contact: [{ label: "Email", value: "ada@example.com" }],
  summary: [
    {
      position: locale === "pl" ? "Projektantka" : "Designer",
      description: "Selected profile",
      default: true
    },
    { position: "Private role", description: "UNSELECTED SUMMARY" }
  ],
  experience: [
    {
      company: "Example Studio",
      role: "Designer",
      period: "2020–2026",
      highlights: ["Selected experience"]
    },
    { company: "PRIVATE COMPANY", role: "Hidden", period: "", highlights: ["UNSELECTED EXPERIENCE"] }
  ],
  skills: [
    { name: "Research", level: 4 },
    { name: "PRIVATE SKILL", level: 3 }
  ],
  courses: [{ name: "Accessibility", year: 2025 }]
});
const documents = ["en", "pl"].map((locale) => ({
  id: `document-${locale}`,
  user_id: "owner",
  locale,
  title: "Master Resume",
  yaml_content: yaml.dump(content(locale)),
  updated_at: "2026-09-08T12:00:00Z",
  schema_version: 1,
  style_settings: {
    textSize: "large",
    density: "compact",
    sectionDividers: false,
    headerPhoto: false,
    liveLinkQr: false
  }
}));
const selection = {
  summary: [0],
  experience: [0],
  education: [],
  courses: [],
  skills: [0],
  interests: [],
  languages: [],
  tech_stack: []
};
const presets = [
  {
    id: "public",
    title: "Published designer",
    is_public: true,
    canonical_public_path: "/ada-example/public-cv"
  },
  { id: "private", title: "Private designer", is_public: false, canonical_public_path: null, style_settings: {} },
  {
    id: "test",
    title: "Onboarding test",
    is_public: false,
    canonical_public_path: null,
    onboarding_test_run_id: "isolated-test"
  }
].map((row) => ({
  ...row,
  user_id: "owner",
  document_id: "document-en",
  selection,
  allow_indexing: false,
  ai_generated: false,
  default_locale: "en",
  slug: null,
  published_at: row.is_public ? "2026-09-08T12:00:00Z" : null,
  created_at: "2026-09-08T12:00:00Z",
  updated_at: "2026-09-08T12:00:00Z"
}));
const query = new URLSearchParams(location.search);
const editorRoute = query.has("editor") || window.location.pathname === "/master-resume";
const sample = normalizeResumeDocument(content("en"), "Ada Example");
if (query.has("invalid-preset-source")) {
  documents[1].yaml_content = "experience: [invalid";
  presets[1].document_id = documents[1].id;
}
if (query.has("pl-default")) {
  const polishContent = content("pl");
  polishContent.summary = polishContent.summary.slice(0, 1);
  documents[1].yaml_content = yaml.dump(polishContent);
  presets[1].selection = { ...selection, summary: [1] };
}
if (query.has("linked-blank")) {
  for (const document of documents) {
    const resume = content(document.locale);
    const linkedExperience = resume.experience.map((row, index) => ({
      ...row, entry_id: index === 0 ? "selected-experience" : "private-experience"
    }));
    linkedExperience.push({
      company: "Beta Company", role: document.locale === "en" ? "Linked-only role" : "",
      period: "2018", highlights: [], entry_id: "linked-beta"
    });
    document.yaml_content = yaml.dump({ ...resume, experience: linkedExperience });
  }
  presets[0].selection = { ...selection, experience: [0, 2] };
}
const languageRows = documents.map((doc) => ({
  user_id: "owner",
  code: doc.locale,
  label: doc.locale === "pl" ? "Polski" : "English",
  short_label: doc.locale.toUpperCase(),
  is_default: doc.locale === (query.has("pl-default") ? "pl" : "en"),
  labels: {},
  sort_order: 0,
  created_at: doc.updated_at,
  updated_at: doc.updated_at,
  label_override: null,
  short_label_override: null
}));
Object.assign(window, { dashboardFixture: { documents, presets, languageRows } });
fetch(query.has("pl") || query.get("lang") === "pl" ? "/fixture-i18n.json?locale=pl" : "/fixture-i18n.json")
  .then((response) => response.json())
  .then((appI18n: AppI18nContextValue) =>
    createRoot(document.getElementById("root")!).render(
      <AppI18nProvider value={appI18n}>
        <SearchParamsContext.Provider value={query}>
          {query.has("header-help") ? (
            <PathnameContext.Provider value="/dashboard">
              <header className="app-header ocv-topbar">
                <div className="ocv-topbar__inner">
                  <a className="app-brand" href="/"><span className="app-brand__logo">OCV</span><span className="app-brand__name">OpenCiVera</span></a>
                  <AppHeaderNavigation
                    items={[{ href: "/dashboard", label: "Dashboard" }, { href: "/docs", label: "Docs" }]}
                    language={<div className="ocv-seg ocv-topbar__language"><button className="ocv-seg__option">PL</button><button className="ocv-seg__option">EN</button></div>}
                    theme={<button className="ocv-icon-btn" aria-label="Theme">☼</button>}
                    help={<GuideCatalog icon scope="dashboard" />}
                    account={<button className="ocv-avatar" aria-label="Account">A</button>}
                  />
                </div>
              </header>
            </PathnameContext.Provider>
          ) : <header className="app-header">
            <div className="app-shell app-header__inner">
              <a href="/">OpenCiVera</a>
              {!query.has("onboarding") && <GuideCatalog icon scope={editorRoute ? "editor" : "dashboard"} />}
              <nav>
                <a href="/dashboard">Dashboard</a> <a href="/master-resume">Master Resume</a>
              </nav>
            </div>
          </header>}
          <main className="app-shell app-main">
            {query.has("hub") ? (
              <div style={{ width: 300 }}><ResumePreviewFrame resume={sample} locale="en" /></div>
            ) : query.has("expanded") ? (
              <ResumeLivePreview resume={sample} locale="en" styleCode="sample-two-column" yamlContent=""
                isExpanded onExpand={() => {}} onClose={() => {}} cvStyle={normalizeResumeStyle({ textSize: "large" })} />
            ) : query.has("print") ? (
              <main className="container pb-8 public-resume-route cv-domain-page">
                <BasicResumeDocument resume={sample} locale="en" mode="public" status="public" />
              </main>
            ) : editorRoute ? (
              <EditorCanvasClient
                draftPdfEnabled={false}
                onboarding={query.has("onboarding") ? {
                  status: "paused", step: Number(query.get("onboarding")), locale: "en", method: "scratch",
                  ui_language: query.has("pl") ? "pl" : "en", imported: false, first_preset_id: null
                } : undefined}
              />
            ) : (
              <div className="dashboard-page ocv-page">
                <WorkspaceBreadcrumbs current="Dashboard" />
                <DashboardClient
                  masterResume={query.has("empty") ? null : documents[query.has("pl-default") ? 1 : 0]}
                  initialDocuments={query.has("empty") ? [] : documents.filter((doc) => !query.has("missing-source") || doc.locale !== "en")}
                  initialPresets={query.has("empty") ? [] : presets}
                  languageOptions={languageRows}
                  draftPdfEnabled={query.has("admin")}
                  dataTransferEnabled={!query.has("restricted")}
                />
              </div>
            )}
          </main>
        </SearchParamsContext.Provider>
      </AppI18nProvider>
    )
  );
