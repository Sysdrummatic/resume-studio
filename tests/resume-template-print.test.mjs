import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { RESUME_TEMPLATES, usesBrowserPrint } from "../app/lib/resume-style.ts";

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const BUILT_IN_PDF = ["sample-two-column", "signal-grid", "atelier-noir", "terminal-stack"];

test("the four original templates keep the generated PDF", () => {
  for (const id of BUILT_IN_PDF) assert.equal(usesBrowserPrint(id), false, id);
});

test("every print template has its own scoped stylesheet, imported once", () => {
  const index = read("app/resume/templates/index.css");
  for (const template of RESUME_TEMPLATES.filter((entry) => entry.pdfMode === "print")) {
    assert.ok(index.includes(`@import "./${template.id}.css";`), `${template.id} not imported`);
    assert.ok(read(`app/resume/templates/${template.id}.css`).includes(`.resume-template--${template.id}`));
  }
  assert.ok(read("app/components/resume-renderer/ResumeRenderer.tsx").includes('"../../resume/templates/index.css"'));
  assert.ok(read("app/resume/templates/_starter.css").includes(".resume-template--my-template"));
});

test("every template except the default base has its own file, imported once", () => {
  const index = read("app/resume/templates/index.css");
  for (const template of RESUME_TEMPLATES.filter((entry) => entry.id !== "sample-two-column")) {
    assert.equal(index.split(`@import "./${template.id}.css";`).length - 1, 1, template.id);
    assert.ok(read(`app/resume/templates/${template.id}.css`).includes(`.resume-template--${template.id}`));
    assert.ok(!read("app/resume/resume.css").includes(`.resume-template--${template.id}`), `${template.id} left in resume.css`);
  }
});

test("print templates keep their screen colours on paper", () => {
  const css = read("app/resume/resume.css");
  const print = css.slice(css.indexOf("@media print"));
  // The white/black print reset must skip them; :where() keeps specificity unchanged.
  assert.ok(print.includes("body:where(:not(:has(.resume-print-faithful)))"));
  assert.match(print, /\.resume-print-faithful \*\s*\{[^}]*print-color-adjust: exact/);
  assert.ok(read("app/components/resume-renderer/ResumeRenderer.tsx").includes("resume-print-faithful"));
});

test("the dashboard falls back to the manifest name when a template has no label key", () => {
  assert.ok(read("app/dashboard/dashboard-client.tsx").includes("option.labelKey ? labels[option.labelKey] : option.name"));
});

test("the printed layout is the desktop one on A4, whatever screen it was opened on", () => {
  const css = read("app/resume/resume.css");
  const queries = [...css.matchAll(/@media ([^{]+)\{/g)].map((match) => match[1].trim());
  for (const query of queries) {
    // Paper is narrower than a desktop window: narrow-screen rules must stay on screens,
    // and desktop rules must reach print.
    if (query.includes("max-width")) assert.ok(query.startsWith("screen and "), query);
    else if (query.includes("min-width")) assert.ok(query.endsWith(", print"), query);
  }
  const print = css.slice(css.indexOf("@media print {"));
  assert.match(print, /@page\s*\{[^}]*size: A4/);
  assert.match(print, /\.resume-print-faithful \.resume\s*\{[^}]*zoom: 0\.7964;\s*width: var\(--resume-max-width\)/);
});
