import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (file) => fs.readFileSync(file, "utf8");

test("/resume renders the sample CV through the template preview", () => {
  const page = read("app/resume/page.tsx");
  assert.match(page, /<ResumeTemplatePreview initialLocale=\{locale\} data=\{data\} \/>/);
  assert.doesNotMatch(page, /<ResumeViewClient/);
});

test("the carousel previews every template without saving anything", () => {
  const preview = read("app/resume/resume-template-preview.tsx");
  assert.match(preview, /RESUME_TEMPLATES\[index\]/);
  assert.match(preview, /<ResumeViewClient initialLocale=\{initialLocale\} data=\{data\} template=\{template\} columns=\{columns\} \/>/);
  assert.match(preview, /onClick=\{\(\) => setTemplate\(browsed\.id\)\}/);
  assert.match(preview, /aria-pressed=\{browsed\.id === active\}/);
  assert.doesNotMatch(preview, /fetch\(/, "a preview never persists the choice");
});

test("a column switch below the carousel restyles the sample and the thumbnail", () => {
  const preview = read("app/resume/resume-template-preview.tsx");
  assert.match(preview, /<\/div>\s*<ResumeColumnsControl className="resume-template-carousel__columns" value=\{columns \?\? DEFAULT_RESUME_STYLE\.columns\} onChange=\{setColumns\} \/>\s*<\/aside>/);
  assert.equal(preview.match(/columns=\{columns\}/g)?.length, 3, "reflow, sheet and thumbnail");
  assert.match(read("app/resume/resume-view-client.tsx"), /cvStyle=\{template \|\| columns \? normalizeResumeStyle\(\{ template, columns \}\) : undefined\}/);
});

test("from 768 px the CV is the preview sheet; the server and phones keep the reflowing CV", () => {
  const preview = read("app/resume/resume-template-preview.tsx");
  assert.match(preview, /const SHEET_QUERY = "\(min-width: 768px\)";/);
  assert.match(preview, /useSyncExternalStore\(subscribe, \(\) => window\.matchMedia\(SHEET_QUERY\)\.matches, \(\) => false\)/);
  assert.match(preview, /<A4Sheet mode="flow" title="LiveCV" toolbarHost=\{toolbar\}>\s*<ResumeViewClient initialLocale=\{initialLocale\} data=\{data\} embedded template=\{template\} columns=\{columns\} \/>/);
  assert.match(preview, /"public-cv-reflow public-cv-reflow--replaced"/);
  const css = read("app/globals.css");
  assert.match(css, /\.public-cv-sheet \{\s*width: min\(100%, 952\.448px\);/);
  assert.match(css, /@media print \{\s*\.public-cv-sheet,/);
});

test("the sheet width matches SHEET_PAGE_WIDTH_PX", async () => {
  const pt = 595.28;
  const pxToPt = 0.625;
  assert.match(read("app/components/resume-renderer/A4Sheet.tsx"), /SHEET_PAGE_WIDTH_PX = A4_WIDTH_PT \/ PX_TO_PT/);
  assert.equal((pt / pxToPt).toFixed(3), "952.448");
});

test("on wide screens the carousel is fixed, so the CV keeps its position", () => {
  const css = read("app/globals.css");
  const wide = css.match(/@media \(min-width: 1440px\) \{\s*\.resume-template-carousel \{([^}]*)\}/);
  assert.ok(wide, "wide-screen carousel rule");
  assert.match(wide[1], /position: fixed;/);
  assert.match(wide[1], /top: calc\(var\(--app-header-height, 64px\) \+ 51px \+ 1\.5rem\);/, "clears the sticky toolbar");
  assert.match(css, /@media print \{[^}]*\.resume-template-carousel[^}]*display: none;/);
});

test("the carousel is headed \"Choose a template\" in every project language", () => {
  assert.match(read("app/resume/resume-template-preview.tsx"), /<p className="resume-template-carousel__title">\{text\["Choose a template"\]\}<\/p>/);
  assert.match(read("app/i18n/locales/en/settings.yaml"), /"Choose a template": Choose a template/);
  assert.match(read("app/i18n/locales/pl/settings.yaml"), /"Choose a template": Wybierz szablon/);
});
