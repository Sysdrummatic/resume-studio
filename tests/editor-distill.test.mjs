import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const count = (source, needle) => source.split(needle).length - 1;

test("template and primary colour live only in the Style tab", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  assert.equal(editor.includes('className="resume-editor-preview-toolbar"'), false);
  assert.equal(count(editor, 'editorText("Primary color")'), 2, "one label and one accessible name, in the Style tab");
  assert.match(editor, /resume-editor-preview-caption/);
});

test("the toolbar completeness meter only shows where the sidebar is hidden", () => {
  const css = read("app/master-resume/editor-redesign.css");
  assert.match(css, /@media \(min-width: 768px\) \{\s*section\.resume-editor-shell \.resume-editor-meter \{\s*display: none;/);
});

test("the import panel shrinks to a button once every section has content", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const banner = read("app/master-resume/import-cv-banner.tsx");
  assert.match(editor, /editorTab === "human" \? <ImportCvBanner[^>]*compact=\{completion\.percent === 100\}/);
  assert.equal(/importControl=\{<ImportCvBanner[^>]*compact/.test(editor), false, "onboarding keeps the full import panel");
  assert.match(banner, /compact \?/);
});

test("versions in step show one chip instead of a disabled Match and a 0% badge", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  assert.match(editor, /editorText\("Language versions match"\)/);
  const panel = editor.slice(editor.indexOf('id="resume-editor-parity-status"'), editor.indexOf('className="resume-editor-yaml"'));
  assert.equal(panel.includes("disabled={parityStatus.ok"), false, "Match is not rendered disabled in the OK state");
});
