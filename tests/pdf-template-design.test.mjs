import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

register("./helpers/ts-extension-resolve.mjs", import.meta.url);
const { defaultResumeDocument } = await import("../app/lib/resume-schema.ts");
const { CvPdfDocument } = await import("../app/lib/pdf/CvPdfDocument.tsx");
const { loadPdfFonts } = await import("../app/lib/pdf/engine-react-pdf.ts");
const { applyResumeStyleToTheme } = await import("../app/lib/resume-style.ts");
const { cvBasicDotTheme } = await import("../app/lib/pdf/theme.ts");
const { estimatePillListHeight, planCard } = await import("../app/lib/pdf/pagination.ts");

await loadPdfFonts();

const TEMPLATES = ["signal-grid", "atelier-noir", "terminal-stack"];

/** Text items with their baseline, in points from the bottom edge of their page. */
async function textItems(buffer) {
  const pdf = await getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const content = await (await pdf.getPage(number)).getTextContent();
    pages.push(content.items.filter((item) => item.str.trim()).map((item) => ({ text: item.str, y: item.transform[5] })));
  }
  return pages;
}

const themeFor = (template, accentColor) => applyResumeStyleToTheme(cvBasicDotTheme, { template, accentColor });

test("skills and languages stack one per line, as the templates' .meter-list grid does", () => {
  for (const template of TEMPLATES) assert.equal(themeFor(template).variant.meterList, "column", template);
});

test("Terminal Stack chips follow a custom accent", () => {
  const theme = themeFor("terminal-stack", "#ff00ff");
  assert.equal(theme.components.pillTextColor, undefined);
  assert.equal(theme.colors.accentDark, "#bf00bf");
});

test("sizes and spacing are the template CSS scaled, not Basic's", () => {
  const theme = themeFor("terminal-stack");
  assert.equal(theme.typography.sizes.lg, 13 * 0.625);
  assert.equal(theme.typography.sizes.lgSidebar, 12 * 0.625);
  assert.equal(theme.layout.sectionGap, 34 * 0.625);
  assert.equal(theme.layout.columnGap, (44 + 28) * 0.625, "grid gap plus the sidebar's padding-left");
  assert.equal(theme.components.logoSize, 72 * 0.625);
});

test("stacked entries are ruled apart, and the header band reaches the top of the sheet", () => {
  for (const template of TEMPLATES) assert.ok(themeFor(template).components.timelineDividerWidth > 0, template);
  for (const template of ["atelier-noir", "terminal-stack"]) assert.ok(themeFor(template).header.bleed, template);
});

// Borders on the chips were not measured, so a card was judged to fit, could not
// split, and its tail was drawn below the sheet. The longest list still judged to
// fit is where an under-estimate shows; two-line chips vary where that lands.
for (const template of TEMPLATES) {
  test(`${template}: the longest tech stack kept whole has every chip on the sheet`, async () => {
    const theme = themeFor(template);
    const fits = (items) => !planCard(theme, estimatePillListHeight(theme, items), true).wrap;

    for (let long = 0; long < 6; long += 1) {
      const techStack = Array.from({ length: long }, (_, index) => `A technology with a much longer name ${index}`);
      while (fits([...techStack, `Technology ${techStack.length}`])) techStack.push(`Technology ${techStack.length}`);
      const resume = defaultResumeDocument("Jane Doe");
      resume.tech_stack = techStack;
      const buffer = await renderToBuffer(React.createElement(CvPdfDocument, { resume, theme }));
      const pages = await textItems(buffer);
      const text = pages.flat().filter((item) => item.y > 0).map((item) => item.text).join(" ");

      assert.ok(text.includes(`Technology ${techStack.length - 1}`), `${long} long chips: the last chip is off the sheet`);
      assert.ok(pages.every((page) => page.length > 0), `${long} long chips: the export has an empty page`);
    }
  });
}
