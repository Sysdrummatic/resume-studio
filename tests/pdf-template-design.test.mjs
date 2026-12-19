import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { register } from "node:module";
import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

register("./helpers/ts-extension-resolve.mjs", import.meta.url);
const { defaultResumeDocument } = await import("../app/lib/resume-schema.ts");
const { CvPdfDocument } = await import("../app/lib/pdf/CvPdfDocument.tsx");
const { loadPdfFonts } = await import("../app/lib/pdf/engine-react-pdf.ts");
const { RESUME_TEMPLATES, applyResumeStyleToTheme } = await import("../app/lib/resume-style.ts");
const { cvBasicDotTheme, REFERENCE_LAYOUT_PX } = await import("../app/lib/pdf/theme.ts");
const { measureText, sidebarTextWidth } = await import("../app/lib/pdf/metrics.ts");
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

test("the period sits as far from the entry top as in the template CSS", async () => {
  for (const template of TEMPLATES) {
    const css = await readFile(new URL(`../app/resume/templates/${template}.css`, import.meta.url), "utf8");
    const rule = css.match(/__period \{[^}]*\}/)[0];
    assert.match(rule, /align-items: flex-start/, template);
    const padding = Number(rule.match(/padding-top: (\d+)px/)[1]);
    assert.equal(themeFor(template).components.timelinePeriodPaddingTop, padding * 0.625, template);
  }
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

test("each template is set in its screen typefaces, embedded from public/fonts", () => {
  assert.equal(themeFor("signal-grid").typography.fontFamily, "Geist");
  assert.equal(themeFor("atelier-noir").typography.fontFamily, "Geist");
  assert.equal(themeFor("terminal-stack").typography.fontFamily, "GeistMono");
  assert.equal(themeFor("terminal-stack").typography.families.summary, "Geist");
  for (const template of ["signal-grid", "atelier-noir"]) assert.equal(themeFor(template).typography.families.mono, "GeistMono");
});

// A monospace measured with Space Grotesk's widths is judged shorter than it is,
// and a card kept whole on that estimate is drawn off the sheet.
test("text is measured with the face it is drawn in", () => {
  const prose = "iiiiiiiiii ".repeat(20);
  assert.ok(measureText(prose, 10, false, "GeistMono") > measureText(prose, 10, false, "SpaceGrotesk") * 1.3);
});

test("columns, the period column and the sidebar rule follow the template CSS", () => {
  const css = { "signal-grid": [48, 30, 1.68, 0.7, 98], "atelier-noir": [46, 28, 1.62, 0.72, 88], "terminal-stack": [44, 28, 1.7, 0.7, 116] };
  for (const [template, [gap, inset, main, side, period]] of Object.entries(css)) {
    const theme = themeFor(template);
    const free = REFERENCE_LAYOUT_PX - gap;
    const track = (free * side) / (main + side);
    assert.ok(Math.abs(sidebarTextWidth(theme) - (track - inset) * 0.625) < 0.5, `${template}: sidebar width`);
    assert.equal(theme.components.timelinePeriodWidth, period * 0.625);
    assert.equal(theme.layout.sidebarRule, inset * 0.625);
  }
});

// The templates are sized for their own stylesheets, not the parity test's reference box.
test("every text size matches its rule in the template stylesheet", async () => {
  const selectors = {
    summary: ".summary-text", md: ".timeline-item__content h3", subheading: ".timeline-item__subheading",
    period: ".timeline-item__period", meterLabel: ".meter-item__label", pill: ".pill-list li",
    lg: ".section-title h2", logo: ".logo-circle",
  };
  for (const template of TEMPLATES) {
    const css = await readFile(`app/resume/templates/${template}.css`, "utf8");
    for (const [token, selector] of Object.entries(selectors)) {
      const rule = css.match(new RegExp(`\\.resume-template--${template} ${selector.replace(/\./g, "\\.")} \\{([^}]*)\\}`));
      const size = Number(rule?.[1].match(/font-size:\s*(\d+)px/)?.[1]);
      assert.equal(themeFor(template).typography.sizes[token], size * 0.625, `${template} ${selector}`);
    }
  }
});

test("Basic keeps its own face, columns and stacked order", () => {
  const theme = themeFor("sample-two-column");
  assert.equal(theme.typography.fontFamily, "SpaceGrotesk");
  assert.equal(theme.components.timelinePeriodWidth, undefined);
  assert.equal(theme.layout.sidebarRule, undefined);
});

test("gaps and box sizes match the template stylesheet too", async () => {
  const declarations = [
    [".logo-circle", "width", (t) => t.components.logoSize],
    [".timeline", "gap", (t) => t.components.timelineGap],
    [".pill-list", "gap", (t) => t.components.pillGap],
    [".meter-list", "gap", (t) => t.components.meterListRowGap],
    [".contact-list", "gap", (t) => t.components.contactRowGap],
    [".meter__dot", "width", (t) => t.components.meterDotSize],
  ];
  for (const template of TEMPLATES) {
    const css = await readFile(`app/resume/templates/${template}.css`, "utf8");
    for (const [selector, property, token] of declarations) {
      const rule = css.match(new RegExp(`\\.resume-template--${template} ${selector.replace(/\./g, "\\.")} \\{([^}]*)\\}`));
      const value = Number(rule?.[1].match(new RegExp(`(?:^|\\s)${property}:\\s*(\\d+)px`))?.[1]);
      assert.equal(token(themeFor(template)), value * 0.625, `${template} ${selector} ${property}`);
    }
  }
});

test("the role under the name is coloured, weighted and spaced as the template draws it", async () => {
  for (const template of TEMPLATES) {
    const css = await readFile(`app/resume/templates/${template}.css`, "utf8");
    const rule = css.match(new RegExp(`\\.resume-template--${template} \\.hero__title p \\{([^}]*)\\}`))[1];
    const theme = themeFor(template, "#123456");
    const spacing = Number(rule.match(/letter-spacing:\s*([\d.]+)em/)[1]);
    assert.equal(theme.header.roleSpacing, spacing, `${template} letter spacing`);
    // 600 has no embedded face; it takes the bold one.
    const weight = Number(rule.match(/font-weight:\s*(\d+)/)[1]);
    assert.equal(theme.header.roleWeight ?? 500, weight === 600 ? 700 : weight, `${template} weight`);
    assert.equal(Boolean(theme.header.roleAccent), rule.includes("var(--accent-dark)"), `${template} colour`);
  }
});

test("a template bullet sits inside the list indent, so the text starts where the screen starts it", () => {
  for (const template of TEMPLATES) {
    assert.equal(themeFor(template).components.listMarkerInIndent, true, template);
  }
  assert.equal(themeFor("sample-two-column").components.listMarkerInIndent, undefined);
});

test("every template lists the QR codes right after the contact details, as the screen does", async () => {
  const resume = {
    ...defaultResumeDocument(),
    skills: [{ name: "Zzzskill", level: 3 }],
    qr_codes: [{ label: "Zzzqr", value: "https://example.com", size: 110 }],
  };
  for (const template of ["sample-two-column", ...TEMPLATES]) {
    const pages = await textItems(await renderToBuffer(React.createElement(CvPdfDocument, { resume, theme: themeFor(template) })));
    const items = pages.flat();
    const qr = items.find((item) => item.text.includes("Zzzqr"));
    const skill = items.find((item) => item.text.includes("Zzzskill"));
    assert.ok(qr.y > skill.y, template);
  }
});

test("Atelier Noir uses the same embeddable serif for Polish headings, entries and prose", async () => {
  const theme = themeFor("atelier-noir");
  const resume = defaultResumeDocument("Łucja Żółć");
  resume.summary = [{ position: "Redaktor", description: "Zażółć gęślą jaźń", default: true }];
  for (const role of ["display", "title", "summary", "entryTitle"]) {
    assert.equal(theme.typography.families[role], "Fraunces");
  }
  const bytes = await renderToBuffer(React.createElement(CvPdfDocument, { resume, theme }));
  assert.match(bytes.toString("latin1"), /Fraunces/);
  const pages = await textItems(bytes);
  assert.match(pages.flat().map(item => item.text).join(" "), /Zażółć gęślą jaźń/);
});

test("desktop sheets follow exported pages and line positions for every template", async () => {
  const { layoutSheets } = await import("../app/lib/pdf/sheet-layout.ts");
  const resume = defaultResumeDocument("Jan Żuk");
  resume.experience = Array.from({ length: 15 }, (_, i) => ({
    company: "Employer" + i, role: "Developer", period: "2019–2023",
    highlights: ["Worked with a team of developers on a CV editor.".repeat(3)]
  }));
  for (const { id: template, pdfMode } of RESUME_TEMPLATES) {
    if (pdfMode !== "generated") continue;
    const pages = await layoutSheets({ resume, locale: "pl", style: { template } });
    const output = await textItems(await renderToBuffer(React.createElement(CvPdfDocument, {
      resume, locale: "pl", theme: themeFor(template)
    })));
    assert.ok(pages.length > 1);
    assert.equal(pages.length, output.length);
    for (const entry of resume.experience) {
      const index = output.findIndex(page => page.some(item => item.text === entry.company));
      assert.ok(index >= 0);
      const line = pages[index].items.find(item => item.text === entry.company);
      const printed = output[index].find(item => item.text === entry.company);
      assert.ok(line && Math.abs(pages[index].height - line.y - printed.y) < 0.1, template + " " + entry.company);
    }
  }
});

test("sheet and export respect disabled header initials, QR codes and section rules", async () => {
  const { layoutSheets } = await import("../app/lib/pdf/sheet-layout.ts");
  const resume = defaultResumeDocument("Jan Żuk");
  resume.brand_initials = "JŻ";
  resume.qr_codes = [{ value: "https://example.org", label: "QR link", size: 96 }];
  const style = { template: "terminal-stack", headerPhoto: false, liveLinkQr: false, sectionDividers: false };
  const theme = applyResumeStyleToTheme(cvBasicDotTheme, style);
  const pages = await layoutSheets({ resume, locale: "pl", style });
  const printed = await textItems(await renderToBuffer(React.createElement(CvPdfDocument, { resume, locale: "pl", theme })));
  assert.ok(printed.flat().every(item => item.text !== "JŻ" && item.text !== "QR link"));
  assert.ok(pages.flatMap(page => page.items).every(item => item.kind !== "qr" && item.text !== "JŻ"));
  assert.equal(theme.components.sectionRuleWidth, 0);
});

function longEntryResume() {
  const resume = defaultResumeDocument("Jan Test");
  resume.education = resume.courses = resume.tech_stack = resume.languages = resume.interests = [];
  resume.contact = resume.skills = resume.summary = [];
  resume.experience = [{
    company: "Employer", role: "Developer", period: "2020",
    highlights: Array.from({ length: 67 }, (_, i) => "Line" + i + "\nsecond\nthird"),
  }];
  return resume;
}

async function printedPages(resume, template) {
  const buffer = await renderToBuffer(React.createElement(CvPdfDocument, {
    resume, locale: "en", theme: themeFor(template)
  }));
  return (await textItems(buffer)).map(page => page.map(item => item.text.trim()));
}

test("a split entry carries each short bullet with its text, including across several page breaks", async () => {
  for (const template of ["sample-two-column", ...TEMPLATES]) {
    const pages = await printedPages(longEntryResume(), template);
    assert.ok(pages.length > 2);
    for (const page of pages) {
      assert.equal(page.filter(t => t === "•").length, page.filter(t => /^Line\d+/.test(t)).length, template);
    }
    assert.equal(pages.flat().filter(t => t === "•").length, 67);
    assert.equal(pages.flat().filter(t => t === "third").length, 67);
  }
});

test("a section title follows the start of an oversized first job", async () => {
  for (const [template, lines] of [["sample-two-column", 32], ["signal-grid", 33], ["terminal-stack", 35], ["atelier-noir", 32]]) {
    const resume = longEntryResume();
    resume.summary = [{ position: "x", description: "Fill\n".repeat(lines - 1) + "End", default: true }];
    const pages = await printedPages(resume, template);
    const headingPage = pages.find(page => page.includes("Experience"));
    assert.ok(headingPage?.includes("Employer") && headingPage.includes("Developer"), template);
    assert.equal(pages.flat().filter(t => t === "Employer").length, 1);
    assert.ok(pages.flat().includes("Line66"));
  }
});

test("a long single-file skill list uses available sidebar space without losing or duplicating entries", async () => {
  for (const template of TEMPLATES) {
    const resume = longEntryResume();
    resume.experience = [];
    resume.contact = Array.from({ length: 13 }, (_, i) => ({ label: "C" + i, value: "mail" }));
    resume.skills = Array.from({ length: 17 }, (_, i) => ({ name: "Skill" + i, level: 4 }));
    const pages = await printedPages(resume, template);
    assert.ok(pages[0].includes("Skills") && pages[0].includes("Skill1"), template);
    assert.ok(pages[1]?.includes("Skill16"), template);
    assert.deepEqual(pages.flat().filter(t => /^Skill\d+$/.test(t)), resume.skills.map(item => item.name));
  }
});

test("a bullet longer than a sheet can still span several pages", async () => {
  const resume = longEntryResume();
  resume.experience[0].highlights = ["Beginning\n" + "middle\n".repeat(115) + "End"];
  const pages = await printedPages(resume, "sample-two-column");
  assert.ok(pages.length >= 3);
  assert.ok(pages.find(page => page.includes("•"))?.includes("Beginning"));
  assert.equal(pages.flat().filter(t => t === "middle").length, 115);
  assert.ok(pages.at(-1).includes("End"));
});

test("the first job that fits alone keeps its section heading on the same page", async () => {
  for (const template of ["sample-two-column", ...TEMPLATES]) {
    const resume = longEntryResume();
    resume.summary = [{ position: "Writer", description: "Fill\n".repeat(12) + "End", default: true }];
    const count = template === "sample-two-column" ? 36 : 39;
    resume.experience[0].highlights = Array.from({ length: count }, (_, i) => "Line" + i);
    const pages = await printedPages(resume, template);
    const first = pages.find(page => page.includes("Experience"));
    assert.ok(first?.includes("Employer") && first.includes("Developer"), template);
    assert.deepEqual(pages.flat().filter(text => /^Line\d+$/.test(text)), resume.experience[0].highlights);
  }
});

test("maximum QR size fits inside the sidebar including its frame, padding and page margin", async () => {
  const { layoutSheets } = await import("../app/lib/pdf/sheet-layout.ts");
  const { QR_CODE_LIMITS } = await import("../app/lib/qr-code.ts");
  for (const template of ["sample-two-column", ...TEMPLATES]) {
    const resume = longEntryResume();
    resume.experience = [];
    resume.qr_codes = [QR_CODE_LIMITS.maxSize, QR_CODE_LIMITS.minSize].map((size, i) =>
      ({ label: "Link " + i, value: "https://example.org/" + i, size }));
    const theme = themeFor(template);
    const pages = await layoutSheets({ resume, locale: "en", style: { template } });
    const codes = pages.flatMap(page => page.items.filter(item => item.kind === "qr"));
    assert.equal(codes.length, 2);
    const right = pages[0].width - theme.layout.pageMargin - theme.layout.cardPadding;
    const inset = theme.spacing.spaceSm + 1;
    for (const code of codes) {
      assert.ok(Math.abs(code.width - code.height) < 0.01, template);
      assert.ok(code.x >= right - sidebarTextWidth(theme) + inset - 0.01, template);
      assert.ok(code.x + code.width <= right - inset + 0.01, template);
    }
    assert.equal(codes[1].width, QR_CODE_LIMITS.minSize * 0.625);
    assert.equal(resume.qr_codes[0].size, QR_CODE_LIMITS.maxSize);
  }
});

test("long contact tokens retain every character inside the measured sidebar at every density", async () => {
  const { layoutSheets } = await import("../app/lib/pdf/sheet-layout.ts");
  const email = "w".repeat(55) + "@example.org";
  const resume = longEntryResume();
  resume.experience = [];
  resume.contact = [{ label: "Email", value: email, link: "mailto:" + email }];
  for (const template of ["sample-two-column", ...TEMPLATES]) {
    for (const density of ["compact", "normal", "relaxed"]) {
      const style = { template, density };
      const theme = applyResumeStyleToTheme(cvBasicDotTheme, style);
      const [page] = await layoutSheets({ resume, locale: "en", style });
      const lines = page.items.filter(item => item.contact === 0);
      assert.equal(lines.map(line => line.text).join(""), email);
      const right = page.width - theme.layout.pageMargin - theme.layout.cardPadding;
      for (const line of lines) {
        assert.ok(Math.abs(line.x - (right - sidebarTextWidth(theme))) < 0.02, template + " " + density);
        assert.ok(line.x + line.width <= right + 0.02, template + " " + density);
      }
    }
  }
});
