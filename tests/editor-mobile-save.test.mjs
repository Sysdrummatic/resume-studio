import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("on phones the save action stays at the bottom of the screen", () => {
  const css = read("app/master-resume/editor-redesign.css");
  const phone = css.slice(css.indexOf("/* Phone save bar"));
  assert.match(phone, /@media \(max-width: 767px\)/);
  assert.match(phone, /\.resume-editor-toolbar \.button--primary \{[^}]*position: fixed;[^}]*bottom: calc\([^)]*env\(safe-area-inset-bottom/);
  assert.match(phone, /\.resume-editor-workspace,[^{]*\{[^}]*padding-bottom:/);
});
