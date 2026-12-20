import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const dictionary = (locale) => yaml.load(read(`app/i18n/locales/${locale}/editor.yaml`));
const findKey = (node, key) => {
  if (!node || typeof node !== "object") return undefined;
  if (typeof node[key] === "string") return node[key];
  for (const child of Object.values(node)) {
    const found = findKey(child, key);
    if (found !== undefined) return found;
  }
  return undefined;
};

const PUBLISHED_NOTE = "Published LiveCVs keep their previous content until you publish them again.";

test("a save says that published LiveCVs do not change and links to the dashboard", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const publish = editor.slice(editor.indexOf("async function publishResume"), editor.indexOf("async function rollbackToRevision"));
  assert.match(publish, new RegExp(PUBLISHED_NOTE.replace(/[.]/g, "\\.")));
  assert.match(publish, /href: "\/dashboard"/);
  for (const locale of ["en", "pl"]) {
    assert.ok(findKey(dictionary(locale), PUBLISHED_NOTE), `${locale} has the published-LiveCV note`);
  }
});

test("save failures are translated, not hard-coded English", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  assert.equal(editor.includes("`Save failed: "), false);
  assert.equal(/label: "Learn more"/.test(editor), false);
  for (const locale of ["en", "pl"]) {
    assert.ok(findKey(dictionary(locale), "Learn more"), `${locale} translates Learn more`);
  }
});

test("language parity is visible in the Form view when the versions differ", () => {
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  assert.match(editor, /editorTab === "yaml" \|\| !parityStatus\.ok/);
  assert.match(editor, /aria-describedby=\{!parityStatus\.ok \? "resume-editor-parity-status" : undefined\}/);
  assert.match(editor, /id="resume-editor-parity-status"/);
});

test("Polish labels keep Experience Base sections and revisions apart from LiveCV versions", () => {
  const pl = dictionary("pl");
  assert.equal(/LiveCV/.test(findKey(pl, "Resume section")), false);
  assert.equal(/LiveCV/.test(findKey(pl, "Resume sections")), false);
  assert.equal(/Wersja/.test(findKey(pl, "Revision #{number}")), false);
});
