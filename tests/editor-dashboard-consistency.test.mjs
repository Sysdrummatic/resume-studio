import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// /master-resume speaks the same visual language as /dashboard.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = read("app/master-resume/editor-redesign.css");
const editor = read("app/master-resume/editor-canvas-client.tsx");

test("page ground, entry radius and the active segment match the dashboard", () => {
  assert.match(css, /body:has\(section\.resume-editor-shell\.wide-shell-page\) \{\s*background: var\(--ocv-bg\);/);
  assert.match(css, /\.resume-human-editor__card,[^{]*\{\s*border-radius: var\(--ocv-radius-tile\);/);
  assert.match(css, /\.resume-editor-tabs__indicator \{\s*background: var\(--ocv-ink\);/);
});

test("editor buttons are the shared LiveCV buttons", () => {
  for (const file of ["editor-canvas-client", "import-cv-banner", "language-version-modal", "resume-live-preview"]) {
    assert.doesNotMatch(read(`app/master-resume/${file}.tsx`), /className=[^\n]*["\s]button button--/, file);
  }
  assert.match(editor, /ocv-btn ocv-btn--small ocv-btn--outline-danger/);
});

test("list fields have a visible label, not only a placeholder", () => {
  const lists = editor.slice(editor.indexOf('activeSectionId === "qr-codes"'), editor.indexOf('activeSectionId === "gdpr"'));
  const controls = lists.match(/<(input|textarea|BulletListTextarea)\b/g).length;
  const labels = lists.match(/<label>/g)?.length ?? 0;
  assert.equal(labels, controls);
});

test("editor text is never smaller than the meta size", () => {
  const legacy = read("app/globals.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const small = [...legacy.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selector]) => /resume-editor|resume-human-editor|locale-tab-strip/.test(selector))
    .filter(([, , body]) => /font-size: (?:[0-9]|1[0-2])(?:\.\d+)?px|font-size: 0\.(?:[0-7]\d*|80\d*)rem/.test(body))
    .map(([, selector]) => selector.trim());
  assert.deepEqual(small, []);
});

test("on phones the completeness bar sits under the Preview row", () => {
  assert.match(css, /\.resume-editor-meter \{[^}]*flex: 1 1 100%;[^}]*order: 1;/);
});

test("the editor opens with the dashboard's page head over the dotted floor", () => {
  assert.match(editor, /<header className="ocv-page-head resume-editor-page-head">\s*<h1 className="ocv-title">\{editorText\("Master Resume"\)\}<\/h1>\s*<p className="ocv-lead">/);
  assert.doesNotMatch(editor, /resume-editor-sidebar__header/);
  assert.match(css, /\.app-main:has\(section\.resume-editor-shell\)::before \{\s*content: "";/);
});

test("the preview keeps space above the CV hero", () => {
  // inside the sticky hero, so the space does not scroll away and the hero never moves
  // The CV is inside the sheet's iframe, so its breathing room lives in the CV stylesheet.
  assert.match(read("app/resume/resume.css"), /\.resume-editor-basic--plain:where\(\.resume-renderer--embedded\) \.hero \{\s*padding-top: 12mm;/);
  assert.doesNotMatch(css, /\.resume-editor-preview-frame \.resume-view-page \{[^}]*padding-top/);
});

test("breadcrumbs and page head sit at the dashboard's heights", () => {
  assert.match(css, /--editor-page-top: clamp\(28px, 5vh, 56px\);/);
  assert.match(css, /\.workspace-breadcrumbs \{\s*min-height: 0;\s*margin-top: var\(--editor-page-top\);\s*padding: 0;/);
  assert.match(css, /\.resume-editor-page-head \{\s*margin-block: 20px 28px;/);
});

test("docs breadcrumbs and page head follow the dashboard", () => {
  const docs = read("app/docs/docs.css");
  assert.match(docs, /\.docs-page \{\s*gap: 20px;/);
  assert.match(docs, /\.docs-page > \.workspace-breadcrumbs \{\s*min-height: 0;\s*padding: 0;/);
  assert.doesNotMatch(docs, /\.docs-hub__heading h1 \{/, "the hub title is a plain .ocv-title");
  assert.match(docs, /\.docs-hub__heading p \{[^}]*font-size: var\(--ocv-text-lead\);[^}]*margin-top: 10px;/);
});
