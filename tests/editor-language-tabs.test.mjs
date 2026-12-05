import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("the language tab strip is translated and names the manage action", () => {
  const strip = read("app/master-resume/locale-tab-strip.tsx");
  assert.equal(/>\s*edit\s*</.test(strip), false, "no bare English 'edit' trigger");
  assert.equal(strip.includes('aria-label="Resume language versions"'), false, "tablist label comes from the dictionary");
  assert.match(strip, /labels\.manage/);
  assert.match(strip, /aria-label=\{labels\.manageLabel\}/);
});

test("the default language is marked and the unsaved dot has a text alternative", () => {
  const strip = read("app/master-resume/locale-tab-strip.tsx");
  assert.match(strip, /locale-tab-strip__default/);
  assert.match(strip, /className="sr-only">\{labels\.unsaved\}/);
});

test("the inline editor preview has no second language switcher or CV chrome", () => {
  const preview = read("app/master-resume/resume-live-preview.tsx");
  const inline = preview.slice(preview.indexOf('className="resume-editor-preview-frame"'), preview.indexOf("{isExpanded ?"));
  assert.match(inline, /showChrome=\{false\}/);
  const modal = preview.slice(preview.indexOf("{isExpanded ?"));
  assert.match(modal, /draftBadge: text\["Preview, not published"\]/);
});
