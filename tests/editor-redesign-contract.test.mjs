import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("editor restyle and motion live in one stylesheet with a reduced-motion fallback", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const css = read("app/master-resume/editor-redesign.css");

  assert.match(editor, /import "\.\/editor-redesign\.css"/);
  assert.match(css, /\.resume-human-editor\s*\{[^}]*animation:[^;]*120ms/);
  assert.match(css, /resume-editor-wash/);
  assert.match(css, /resume-editor-preview-flash|\.is-changed/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.equal(/\bstyle=\{\{[^}]*(transition|animation)/.test(editor), false);
});

test("editor bar shows save state and the completeness meter", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const toolbar = editor.slice(
    editor.indexOf('className="resume-editor-toolbar"'),
    editor.indexOf('className="resume-editor-workspace"')
  );
  assert.equal(toolbar.includes("resume-editor-save-state"), true);
  assert.equal(toolbar.includes("completion.percent"), true);
  assert.equal(editor.includes("Saving…"), true);
  assert.equal(editor.includes("Saved"), true);
});

test("editor dialogs use the Modal primitive and no browser confirm remains", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const save = read("app/master-resume/save-version-modal.tsx");
  const review = read("app/master-resume/import-review-modal.tsx");
  const confirm = read("app/master-resume/confirm-modal.tsx");

  assert.equal(editor.includes("window.confirm"), false);
  assert.equal(editor.includes("ConfirmModal") || editor.includes("useConfirm"), true);
  for (const source of [save, review, confirm]) {
    assert.match(source, /design-system\/primitives/);
    assert.equal(source.includes("dashboard-modal"), false);
  }
});

test("failed saves still block: the save modal stays open until publish resolves", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  assert.match(editor, /publishResume\(\)\.then\(\(\) => setIsSaveVersionModalOpen\(false\)\)/);
});

test("a double click on Remove cannot apply the same removal twice", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const css = read("app/master-resume/editor-redesign.css");
  const fn = editor.slice(editor.indexOf("async function removeArrayItem"), editor.indexOf("async function updateHighlights"));
  assert.match(fn, /if \(removingRef\.current\) return;/);
  assert.match(fn, /finally \{\s*removingRef\.current = false;/);
  assert.match(css, /\.is-removing \{[^}]*pointer-events: none/);
});

test("live preview behaviour crosses into the A4 sheet's document", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const css = read("app/master-resume/editor-redesign.css");
  const sheet = read("app/components/resume-renderer/A4Sheet.tsx");

  assert.match(editor, /"\.resume-editor-preview-frame iframe"\)\?\.contentDocument/);
  assert.match(css, /body\[data-a4-sheet\][^{]*\.is-changed/);
  assert.match(sheet, /doc\.onmousedown = \(\) => document\.dispatchEvent\(new MouseEvent\("mousedown"\)\)/);
});

test("enlarged preview scrolls the sheet, not its controls", () => {
  const preview = read("app/master-resume/resume-live-preview.tsx");
  const css = read("app/globals.css");

  assert.match(preview, /data-resume-toolbar \/>\s*<div className="resume-editor-preview-modal__sheet">\s*<A4Sheet/);
  assert.match(css, /\.resume-editor-preview-modal__sheet\s*\{[^}]*overflow:\s*auto/);
  assert.match(css, /\.resume-editor-preview-modal__body\s*\{[^}]*overflow:\s*hidden/);
});

test("the A4 sheet keeps its document's behaviour under the frame's control", () => {
  const sheet = read("app/components/resume-renderer/A4Sheet.tsx");
  const css = read("app/globals.css");

  // A theme change rewrites the sheet's <html> attributes, so overflow cannot live in its style.
  assert.match(sheet, /html\{overflow:hidden!important\}/);
  assert.match(sheet, /doc\.onkeydown/);
  assert.match(sheet, /new Event\("cancel", \{ cancelable: true \}\)/);
  assert.match(sheet, /aria-hidden=\{decorative \|\| undefined\}/);
  // Aspect ratio plus a fixed height would widen the sheet's container past its column.
  assert.match(sheet, /height: sheetHeight \* scale, aspectRatio: "auto"/);
  assert.match(css, /\.resume-editor-preview-frame iframe\s*\{[^}]*pointer-events:\s*none/);
});
