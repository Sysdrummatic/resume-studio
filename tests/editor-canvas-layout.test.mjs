import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function read(relativePath) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

test("editor canvas is a three-column grid with a full-height sidebar", () => {
  const styles = read("app/globals.css");

  assert.equal(styles.includes(".resume-editor-layout"), true);
  assert.match(styles, /\.resume-editor-sidebar\s*\{[\s\S]*?grid-row:\s*1\s*\/\s*3/);
  assert.match(styles, /\.resume-editor-toolbar\s*\{[\s\S]*?grid-column:\s*2\s*\/\s*4/);
  // Breakpoint ladder from the mockup:
  //   768px+  sidebar returns as a column (two columns)
  //   1280px+ preview joins the grid as a third column (moved from the
  //           mockup's 1440px in the 2026-12-03 design review)
  //   1600px+ preview column widens
  // and below 1280px the preview is a slide-over instead.
  assert.equal(styles.includes("@media (min-width: 768px)"), true);
  assert.equal(styles.includes("@media (min-width: 1280px)"), true);
  assert.equal(styles.includes("@media (min-width: 1600px)"), true);
  assert.equal(styles.includes("@media (max-width: 1279px)"), true);
  assert.equal(styles.includes("@media (max-width: 767px)"), true);

  const layout = styles.slice(styles.indexOf("@media (min-width: 768px)"));
  // Two columns before the preview column appears, three after.
  assert.match(layout, /grid-template-columns:\s*246px minmax\(0, 1fr\);/);
  assert.match(
    layout,
    /grid-template-columns:\s*246px minmax\(0, 1fr\) min\(540px, calc\(100% - 720px\)\);/
  );
  assert.match(
    layout,
    /grid-template-columns:\s*246px minmax\(0, 1fr\) min\(630px, calc\(100% - 720px\)\);/
  );
});

test("section navigation groups sections and numbers only the basics", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const nav = read("app/master-resume/editor-section-nav.tsx");

  assert.equal(editor.includes('label: "Basics"'), true);
  assert.equal(editor.includes('label: "Optional"'), true);
  // The Publishing tab (and its "Document" nav group) was removed: Master CV is
  // never published or indexed directly, only a CV Version is.
  assert.equal(editor.includes('label: "Document"'), false);
  assert.equal(editor.includes("numbered: true"), true);
  // One source of truth drives the sidebar, the workspace heading and the YAML jumps.
  assert.equal(
    editor.includes("const EDITOR_SECTIONS: EditorSection[] = EDITOR_SECTION_GROUPS.flatMap"),
    true
  );
  assert.equal(nav.includes("SECTION_ICON_PATHS"), true);
  assert.equal(nav.includes("resume-editor-nav__indicator"), true);
});

test("toolbar carries language, mode toggle and the primary save action", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");

  const toolbar = editor.slice(
    editor.indexOf('className="resume-editor-toolbar"'),
    editor.indexOf('className="resume-editor-workspace"')
  );
  assert.equal(toolbar.includes("LocaleTabStrip"), true);
  assert.equal(toolbar.includes("resume-editor-draft-indicator"), true);
  assert.equal(toolbar.includes("Human-friendly Editor"), true);
  assert.equal(toolbar.includes("YAML Editor"), true);
  assert.equal(toolbar.includes("Save MasterCV"), true);
  // Master CV is never published or indexed directly, so the Publishing tab
  // (and its toggles) was removed entirely, not just relocated.
  assert.equal(toolbar.includes("Allow indexing"), false);
});

test("only one entry card is open at a time", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");

  assert.equal(editor.includes("function isEntryOpen"), true);
  assert.equal(editor.includes("function handleEntryToggle"), true);
  for (const field of ["summary", "experience", "education"]) {
    assert.equal(editor.includes(`open={isEntryOpen("${field}", index)}`), true);
    assert.equal(
      editor.includes(`handleEntryToggle("${field}", index, event.currentTarget.open)`),
      true
    );
  }
  // The close echo React fires on the previously-open sibling must not clear the
  // freshly opened card, so the reset has to be a functional update.
  assert.match(editor, /setOpenEntryKey\(\(current\) =>/);
});

test("Desktop CV previews scale a fixed A4 sheet", () => {
  const sheet = read("app/components/resume-renderer/A4Sheet.tsx");
  const preview = read("app/master-resume/resume-live-preview.tsx");

  // The sheet is an iframe with its own desktop-width viewport, so the stylesheet's
  // viewport breakpoints never see the browser window; the scale only follows the host width.
  assert.match(read("app/resume/resume.css"), /\.a4-sheet__frame\s*\{[^}]*width:\s*1024px/);
  assert.match(sheet, /Math\.abs\(current - next\) < 0\.001/);
  assert.match(sheet, /<iframe/);

  // Same geometry as the PDF export, so text wraps where the PDF wraps.
  assert.match(sheet, /A4_WIDTH_PT \/ PX_TO_PT/);
  // Height follows the content wrapper (the iframe document is never shorter than the iframe),
  // init is a ref callback (not setState in an effect), and only decorative sheets leave the tab order.
  assert.equal(sheet.includes("documentElement.scrollHeight"), false);
  assert.match(sheet, /content\.offsetHeight/);
  assert.match(sheet, /tabIndex=\{decorative \? -1 : undefined\}/);
  assert.match(sheet, /ref=\{attach\}/);
  // Controls are not scaled with the sheet: the renderer portals them into a toolbar in the app
  // document, which is also the document their outside-click and Escape listeners watch.
  assert.match(sheet, /value=\{toolbarHost\}/);
  assert.match(read("app/components/resume-renderer/ResumeRenderer.tsx"), /createPortal\([\s\S]*?sheetToolbar/);
  assert.match(sheet, /min-height:0!important/);
  // The controls sit outside the template root, so CV templates cannot style them.
  assert.match(read("app/components/resume-renderer/ResumeRenderer.tsx"), /className="resume-toolbar"[\s\S]*?className=\{rootClassName\}/);

  assert.equal(preview.includes("<A4Sheet"), true);
  assert.equal(preview.includes("zoom:"), false);
});

test("add actions sit at the end of each list", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");

  for (const label of [
    "+ Add summary",
    "+ Add position",
    "+ Add education",
    "+ Add skill",
    "+ Add language",
    "+ Add course"
  ]) {
    assert.equal(editor.includes(label), true, `missing add action: ${label}`);
  }
  assert.equal(editor.includes('className="resume-human-editor__add"'), true);
});

test("GDPR clause has a one-click starting point for both PL and EN wording", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");

  assert.equal(editor.includes("const STANDARD_GDPR_CLAUSE ="), true);
  assert.equal(editor.includes("const STANDARD_GDPR_CLAUSE_EN ="), true);
  assert.equal(editor.includes("Use standard PL wording"), true);
  assert.equal(editor.includes("Use standard EN wording"), true);
  assert.equal(editor.includes("updateGdprClause(STANDARD_GDPR_CLAUSE_EN)"), true);
});

test("compact rows put the wide field before the narrow field", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");

  // .resume-human-editor__row--compact is `minmax(160px, 1fr) minmax(80px, 120px) auto`
  // (wide, narrow, remove button) — every field pair using it must follow that
  // order, or the first field renders wide when it should be narrow (ocv-0165:
  // the course row had Year before Course name, so Year got the wide column).
  const skillsRow = editor.slice(
    editor.indexOf("resume.skills.map"),
    editor.indexOf("+ Add skill")
  );
  assert.ok(
    skillsRow.indexOf('aria-label={editorText("Skill")}') <
      skillsRow.indexOf('aria-label={editorText("Level")}')
  );

  const coursesRow = editor.slice(
    editor.indexOf("resume.courses.map"),
    editor.indexOf("+ Add course")
  );
  assert.ok(
    coursesRow.indexOf('aria-label={editorText("Course name")}') <
      coursesRow.indexOf('aria-label={editorText("Year")}')
  );
});

test("a public LiveCV is the A4 sheet on wide screens and reflows on a phone and on paper", () => {
  const sheet = read("app/components/resume-renderer/PublicResumeSheet.tsx");
  const css = read("app/resume/resume.css");

  assert.match(read("app/[personSlug]/[publicId]/page.tsx"), /<PublicResumeSheet>\s*<BasicResumeDocument/);
  const viewport = read("app/components/resume-renderer/a4-sheet-context.ts");
  assert.match(viewport, /\(min-width: 768px\)/);
  assert.match(sheet, /<A4Sheet mode="flow"[^>]*linksLeaveSheet/);
  // The server render has no window: it must be the reflowing CV, with the text in the document.
  assert.match(viewport, /useSyncExternalStore\([\s\S]*?\(\) => false\)/);
  assert.match(css.slice(css.indexOf('@media print {')), /\.public-cv-sheet,[^{]*\{\s*display:\s*none/);
  assert.match(css, /@media screen\s*\{\s*\.public-cv-reflow--replaced/);
  assert.match(read("app/components/resume-renderer/A4Sheet.tsx"), /<base target="_top">/);
});
