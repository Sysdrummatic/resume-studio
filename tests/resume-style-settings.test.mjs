import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  DEFAULT_RESUME_STYLE,
  RESUME_TEMPLATES,
  RESUME_TEMPLATE_PALETTES,
  DENSITY_SCALE,
  TEXT_SIZE_SCALE,
  applyResumeStyleToTheme,
  resumeStyleCssVariables,
  normalizeResumeStyle,
  resumeStyleDataAttributes,
} from "../app/lib/resume-style.ts";
import { cvBasicDotTheme } from "../app/lib/pdf/theme.ts";

function read(relativePath) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

test("defaults reproduce the unstyled CV, hiding nothing the renderer draws", () => {
  // A document that has never been styled must render exactly as before, so no
  // default may switch an element off.
  assert.equal(DEFAULT_RESUME_STYLE.sectionDividers, true);
  assert.equal(DEFAULT_RESUME_STYLE.headerPhoto, true);
  assert.equal(DEFAULT_RESUME_STYLE.liveLinkQr, true);
  assert.equal(DEFAULT_RESUME_STYLE.template, "sample-two-column");
  assert.equal(DEFAULT_RESUME_STYLE.accentColor, "#009c8a");
  assert.equal(TEXT_SIZE_SCALE[DEFAULT_RESUME_STYLE.textSize], 1);
  assert.equal(DENSITY_SCALE[DEFAULT_RESUME_STYLE.density], 1);
});

test("normalizeResumeStyle never returns an unusable object", () => {
  assert.deepEqual(normalizeResumeStyle(null), DEFAULT_RESUME_STYLE);
  // Save retries and the editor compare serialized normalized styles.
  assert.equal(JSON.stringify(normalizeResumeStyle({})), JSON.stringify(normalizeResumeStyle(null)));
  assert.deepEqual(normalizeResumeStyle("nonsense"), DEFAULT_RESUME_STYLE);
  assert.deepEqual(normalizeResumeStyle([]), DEFAULT_RESUME_STYLE);
  assert.equal(normalizeResumeStyle({ textSize: "enormous" }).textSize, "medium");
  assert.equal(normalizeResumeStyle({ density: 7 }).density, "normal");
  assert.equal(normalizeResumeStyle({ template: "unknown" }).template, "sample-two-column");
  assert.equal(normalizeResumeStyle({ template: "terminal-stack" }).template, "terminal-stack");
  assert.equal(normalizeResumeStyle({ template: "terminal-stack" }).accentColor, "#00a3a3");
  assert.equal(normalizeResumeStyle({ accentColor: "#ABCDEF" }).accentColor, "#abcdef");
  assert.equal(normalizeResumeStyle({ accentColor: "not-a-color" }).accentColor, DEFAULT_RESUME_STYLE.accentColor);
  assert.equal(normalizeResumeStyle({ sectionDividers: "yes" }).sectionDividers, true);
  assert.equal(normalizeResumeStyle({ textSize: "large", liveLinkQr: false }).textSize, "large");
  assert.equal(normalizeResumeStyle({ liveLinkQr: false }).liveLinkQr, false);
});

test("data attributes drive the CSS variants", () => {
  const attrs = resumeStyleDataAttributes({ ...DEFAULT_RESUME_STYLE, textSize: "large", liveLinkQr: false });
  assert.equal(attrs["data-cv-text-size"], "large");
  assert.equal(attrs["data-cv-live-qr"], "off");
  assert.equal(attrs["data-cv-dividers"], "on");
  assert.equal(attrs["data-cv-template"], "sample-two-column");
});

test("web variants scale from *-base aliases, never from a restated literal", () => {
  const css = read("app/resume/resume.css");
  const variants = css.slice(css.indexOf("── CV STYLE VARIANTS"));

  // Self-reference (`--x: calc(var(--x) * k)`) is a cycle even on a descendant
  // and computes to guaranteed-invalid, which silently drops the token.
  assert.equal(/--font-size-md:\s*calc\(var\(--font-size-md\)/.test(variants), false);
  assert.match(variants, /--font-size-md:\s*calc\(var\(--font-size-md-base\) \* 1\.1\)/);
  assert.match(variants, /--space-md:\s*calc\(var\(--space-md-base\) \* 1\.18\)/);
  assert.match(variants, /--space-md:\s*calc\(var\(--space-md-base\) \* 0\.82\)/);

  // The aliases must be declared after the parity boundary so the canonical
  // block stays the only thing pdf-web-style-parity reads.
  assert.equal(css.indexOf("--font-size-md-base:") > css.indexOf(".resume-editor-basic {"), true);
});

test("web and PDF scale by the identical factors", () => {
  const css = read("app/resume/resume.css");
  const variants = css.slice(css.indexOf("── CV STYLE VARIANTS"));

  for (const [size, factor] of Object.entries(TEXT_SIZE_SCALE)) {
    if (factor === 1) continue;
    assert.equal(
      variants.includes(`[data-cv-text-size="${size}"]`),
      true,
      `resume.css must implement the ${size} text variant`,
    );
    assert.equal(variants.includes(`* ${factor})`), true, `${size} must scale by ${factor} in CSS as well as the PDF`);
  }

  for (const [density, factor] of Object.entries(DENSITY_SCALE)) {
    if (factor === 1) continue;
    assert.equal(variants.includes(`[data-cv-density="${density}"]`), true);
    assert.equal(variants.includes(`* ${factor})`), true);
  }
});

test("applyResumeStyleToTheme multiplies type and spacing, and leaves the page margin alone", () => {
  const scaled = applyResumeStyleToTheme(cvBasicDotTheme, {
    ...DEFAULT_RESUME_STYLE,
    textSize: "large",
    density: "relaxed",
  });

  assert.equal(scaled.typography.sizes.base, cvBasicDotTheme.typography.sizes.base * 1.1);
  assert.equal(scaled.spacing.spaceMd, cvBasicDotTheme.spacing.spaceMd * 1.18);
  assert.equal(scaled.layout.cardPadding, cvBasicDotTheme.layout.cardPadding * 1.18);
  // Page margin is paper geometry; scaling it would resize the printable area.
  assert.equal(scaled.layout.pageMargin, cvBasicDotTheme.layout.pageMargin);
});

test("default settings return the theme untouched", () => {
  assert.equal(applyResumeStyleToTheme(cvBasicDotTheme, DEFAULT_RESUME_STYLE), cvBasicDotTheme);
});

test("the primary color is an independent, validated style setting", () => {
  const style = normalizeResumeStyle({ template: "atelier-noir", accentColor: "#123456" });
  const variables = resumeStyleCssVariables(style);

  assert.equal(variables["--accent"], "#123456");
  assert.equal(variables["--accent-dark"], "#0e2741");
  assert.equal(variables["--accent-light"], "#e3e7eb");

  const themed = applyResumeStyleToTheme(cvBasicDotTheme, style);
  assert.equal(themed.colors.accent, "#123456");
  assert.equal(themed.colors.accentDark, "#0e2741");
  assert.equal(themed.colors.accentLight, "#e3e7eb");

  const themedTemplate = applyResumeStyleToTheme(cvBasicDotTheme, {
    ...DEFAULT_RESUME_STYLE,
    template: "atelier-noir",
    accentColor: "#123456",
  });
  assert.equal(themedTemplate.header?.borderBottomColor, "#123456");
  assert.equal(themedTemplate.header?.logoTextColor, "#123456");
});

test("visual templates keep the print margin and take their columns from their own CSS", () => {
  const themed = applyResumeStyleToTheme(cvBasicDotTheme, { ...DEFAULT_RESUME_STYLE, template: "atelier-noir", accentColor: "#d7a24a" });

  assert.equal(themed.id, "cv-atelier-noir");
  assert.equal(themed.header?.backgroundColor, "#25232b");
  assert.equal(themed.colors.accent, "#d7a24a");
  assert.equal(themed.layout.pageMargin, cvBasicDotTheme.layout.pageMargin);
  // atelier-noir.css: minmax(0, 1.62fr) minmax(205px, 0.72fr). Exact widths are
  // pinned in pdf-template-design.test.mjs.
  assert.ok(themed.layout.mainColumnFlex / themed.layout.sideColumnFlex > 2.25);
});

test("the renderer puts the style attributes on a descendant of the token root", () => {
  const renderer = read("app/components/resume-renderer/ResumeRenderer.tsx");

  // The tokens live on the root; the variants must not be applied there or the
  // alias lookup would resolve against the element being redefined.
  assert.match(renderer, /<div className="resume" \{\.\.\.resumeStyleDataAttributes\(cvStyle\)\}>/);
  assert.equal(renderer.includes('rootClassName'), true);
});

test("style is persisted on the document and frozen into the snapshot", () => {
  const server = read("app/lib/resume-server.ts");
  const publishRoute = read("app/api/resume/publish/route.ts");
  const rpc = read("supabase/migrations/20260901052107_publish_rpc_carries_style_settings.sql");

  // Document round-trip.
  assert.match(server, /RESUME_DOCUMENT_SELECT = "[^"]*style_settings/);
  assert.equal(server.includes("style_settings: normalizeResumeStyle(payload.styleSettings)"), true);
  assert.equal(publishRoute.includes("styleSettings: body.styleSettings"), true);

  // The snapshot carries its own copy, written once by the publish RPC.
  assert.match(server, /RESUME_PUBLISHED_CV_LOCALE_SELECT[\s\S]{0,240}style_settings/);
  assert.match(rpc, /coalesce\(d\.style_settings, '\{\}'::jsonb\)/);
});

test("saved CV versions carry their own style settings", () => {
  const server = read("app/lib/resume-server.ts");
  const presetRoute = read("app/api/resume/presets/route.ts");
  const dashboard = read("app/dashboard/dashboard-client.tsx");
  const migration = read("supabase/migrations/20260919000000_resume_preset_style_settings.sql");
  const publishMigration = read("supabase/migrations/20260919010000_publish_preset_style_settings.sql");

  assert.match(server, /RESUME_PRESET_SELECT\s*=\s*\n?\s*"[^"]*style_settings/);
  assert.equal(server.includes("style_settings: normalizeResumeStyle(payload.styleSettings"), true);
  assert.equal(presetRoute.includes("styleSettings?: unknown"), true);
  assert.equal(presetRoute.includes("styleSettings: body.styleSettings"), true);
  assert.equal(dashboard.includes("style_settings"), true);
  assert.equal(migration.includes("alter table public.resume_presets"), true);
  assert.equal(migration.includes("style_settings jsonb not null default '{}'::jsonb"), true);
  assert.equal(publishMigration.includes("p.style_settings"), true);
});

test("published surfaces read the frozen style, not the editable document", () => {
  const server = read("app/lib/resume-server.ts");
  const pdfRoute = read("app/api/resume/export/pdf/route.ts");
  const publicPage = read("app/[personSlug]/[publicId]/page.tsx");

  // A published CV must not restyle itself when the owner later edits the
  // Master Resume, so both public surfaces read activeLocaleRow, not document.
  assert.equal(server.includes("cvStyle: normalizeResumeStyle(activeLocaleRow.style_settings)"), true);
  assert.equal(pdfRoute.includes("applyResumeStyleToTheme(cvBasicDotTheme, exportData.cvStyle)"), true);
  assert.equal(publicPage.includes("cvStyle={published.cvStyle}"), true);
});

test("one manifest is the only list of templates", () => {
  // Saved presets store the id as JSON, so an id may be added but never renamed
  // or removed. The first four are the ones already stored in production.
  assert.deepEqual(
    RESUME_TEMPLATES.slice(0, 4).map((template) => template.id),
    ["sample-two-column", "signal-grid", "atelier-noir", "terminal-stack"],
  );
  assert.equal(new Set(RESUME_TEMPLATES.map((template) => template.id)).size, RESUME_TEMPLATES.length);

  const dashboardLabels = { en: read("app/i18n/locales/en/dashboard.yaml"), pl: read("app/i18n/locales/pl/dashboard.yaml") };
  for (const template of RESUME_TEMPLATES) {
    assert.ok(["standard", "premium", "tech", "bold"].includes(template.family), `${template.id} family`);
    assert.ok(["two-column", "two-column-left"].includes(template.pdfLayout), `${template.id} pdfLayout`);
    assert.ok(template.experienceFit.length > 0, `${template.id} experienceFit`);
    assert.ok(template.experienceFit.every((level) => ["beginner", "mid", "senior"].includes(level)));
    assert.ok(template.bestFor.trim().length > 0, `${template.id} bestFor`);
    assert.ok(template.name.trim().length > 0, `${template.id} name`);
    assert.equal(RESUME_TEMPLATE_PALETTES[template.id], template.palette);
    assert.equal(normalizeResumeStyle({ template: template.id }).template, template.id);
    assert.equal(normalizeResumeStyle({ template: template.id }).accentColor, template.palette.accent);
    if (!template.labelKey) continue;
    for (const locale of ["en", "pl"]) {
      assert.ok(dashboardLabels[locale].includes(`${template.labelKey}:`), `${template.labelKey} missing in ${locale} dashboard labels`);
    }
  }

  // The selectors must read the manifest instead of restating the ids.
  for (const file of ["app/master-resume/editor-canvas-client.tsx", "app/dashboard/dashboard-client.tsx"]) {
    const source = read(file);
    assert.ok(source.includes("RESUME_TEMPLATES"), `${file} must read RESUME_TEMPLATES`);
    assert.equal(source.includes('"signal-grid"'), false, `${file} must not restate template ids`);
  }
});

test("text on an accent stays readable whatever colour the user picks", async () => {
  const { readableTextOn, contrastRatio } = await import("../app/lib/resume-style.ts");
  // Light, dark, saturated, mid-grey, and every template default.
  const accents = ["#ffe98a", "#0b1d33", "#ff0055", "#777777", ...RESUME_TEMPLATES.map((template) => template.palette.accent)];
  for (const accent of accents) {
    const text = readableTextOn(accent);
    assert.ok(contrastRatio(text, accent) >= 4.5, `${text} on ${accent} is ${contrastRatio(text, accent).toFixed(2)}:1`);
  }
  assert.equal(readableTextOn("#ffffff"), "#000000");
  assert.equal(readableTextOn("#000000"), "#ffffff");
});

test("Signal Grid's PDF follows its web design: flat ruled sections, stacked periods, bar meters", () => {
  const theme = applyResumeStyleToTheme(cvBasicDotTheme, { template: "signal-grid" });
  // Web: two columns, no card surface, hairline under each section title, period above the
  // entry, 12x3 square meter dashes, 12x4 square section marker (signal-grid.css).
  assert.deepEqual(theme.variant, { layout: "two-column", section: "rule", timeline: "stacked", meter: "bars", meterList: "column", headerAlign: "left" });
  assert.equal(theme.layout.cardPadding, 0, "a flat section has no card padding");
  assert.equal(theme.components.timelineRailWidth, 0, "a stacked timeline has no rail");
  assert.equal(theme.components.timelineContentPaddingX, 0);
  assert.equal(theme.components.timelineContentPaddingY, 0);
  assert.ok(theme.components.sectionRuleWidth > 0 && theme.components.sectionRuleGap > 0, "ruled section needs its hairline");
  assert.ok(theme.components.meterDotHeight < theme.components.meterDotSize, "bar, not dot");
  assert.equal(theme.components.meterDotRadius, 0);
  assert.ok(theme.components.sectionDotHeight < theme.components.sectionDotSize, "rectangular section marker");
  assert.equal(theme.components.sectionDotRadius, 0);
  // .pill-list li: 1px border, square corners, body-coloured text. Without a border token the tech-stack chips lose their outline.
  assert.equal(theme.components.pillRadius, 0);
  assert.ok(theme.components.pillBorderColor, "chips keep their border");
});

test("all templates default to two columns and respect the author's choice in HTML and PDF", () => {
  assert.equal(normalizeResumeStyle({ columns: 3 }).columns, 2);
  for (const template of RESUME_TEMPLATES) {
    const style = normalizeResumeStyle({ template: template.id });
    assert.equal(style.columns, 2, template.id);
    for (const columns of [1, 2]) {
      const saved = normalizeResumeStyle({ ...style, columns });
      assert.equal(resumeStyleDataAttributes(saved)["data-cv-columns"], String(columns));
      const theme = applyResumeStyleToTheme(cvBasicDotTheme, saved);
      assert.equal(theme.variant?.layout ?? "two-column", columns === 1 ? "single-column" : template.pdfLayout, template.id);
    }
  }
});

test("the other templates' PDF themes carry no variant yet (Basic output unchanged)", () => {
  for (const id of ["sample-two-column"]) {
    assert.equal(applyResumeStyleToTheme(cvBasicDotTheme, { template: id }).variant, undefined);
  }
});

test("Atelier Noir's PDF follows its web design: ruled sections, diamond marker, stacked periods, bar meters, underlined chips", () => {
  const theme = applyResumeStyleToTheme(cvBasicDotTheme, { template: "atelier-noir" });
  // atelier-noir.css: two columns, no card surface, hairline under titles, 7x7 accent diamond,
  // period above the entry, 13x3 meter dashes, chips that are only an underline.
  assert.deepEqual(theme.variant, { layout: "two-column", section: "rule", timeline: "stacked", meter: "bars", meterList: "column", headerAlign: "left" });
  assert.equal(theme.layout.cardPadding, 0);
  assert.equal(theme.components.timelineRailWidth, 0);
  assert.equal(theme.components.timelineContentPaddingX, 0);
  assert.equal(theme.components.timelineContentPaddingY, 0);
  assert.equal(theme.colors.rule, "#ddd7cd");
  assert.ok(theme.components.sectionRuleWidth > 0 && theme.components.sectionRuleGap > 0);
  assert.equal(theme.components.sectionDotSize, theme.components.sectionDotHeight, "the marker is a square, rotated into a diamond");
  assert.equal(theme.components.sectionDotRadius, 0);
  assert.equal(theme.components.sectionDotRotation, 45);
  assert.ok(theme.components.meterDotHeight < theme.components.meterDotSize);
  assert.equal(theme.components.meterDotRadius, 0);
  assert.equal(theme.components.pillUnderline, true);
  assert.equal(theme.components.pillPaddingX, 0);
  assert.ok(theme.header.bleed && theme.header.backgroundColor, "the dark header band is kept");
});

test("the PDF renderer reads the diamond and underline tokens", () => {
  const primitives = read("app/lib/pdf/primitives.tsx");
  assert.match(primitives, /sectionDotRotation/);
  assert.match(primitives, /pillUnderline/);
});

test("Terminal Stack's PDF follows its web design: ruled sections, dash marker, stacked periods, bar meters, boxed square chips", () => {
  const theme = applyResumeStyleToTheme(cvBasicDotTheme, { template: "terminal-stack" });
  // terminal-stack.css: two columns, no card surface, hairline under titles, 14x3 accent dash,
  // period above the entry, 12x3 meter dashes, square 1px-bordered chips.
  assert.deepEqual(theme.variant, { layout: "two-column", section: "rule", timeline: "stacked", meter: "bars", meterList: "column", headerAlign: "left" });
  assert.equal(theme.layout.cardPadding, 0);
  assert.equal(theme.components.timelineRailWidth, 0);
  assert.equal(theme.components.timelineContentPaddingX, 0);
  assert.equal(theme.components.timelineContentPaddingY, 0);
  assert.equal(theme.colors.rule, "#cad7da");
  assert.ok(theme.components.sectionRuleWidth > 0 && theme.components.sectionRuleGap > 0);
  assert.ok(theme.components.sectionDotHeight < theme.components.sectionDotSize, "dash, not a dot");
  assert.equal(theme.components.sectionDotRadius, 0);
  assert.ok(theme.components.meterDotHeight < theme.components.meterDotSize);
  assert.equal(theme.components.meterDotRadius, 0);
  assert.equal(theme.components.pillRadius, 0);
  assert.equal(theme.components.pillBorderColor, "#b8cdd1");
  assert.notEqual(theme.components.pillUnderline, true, "boxed, not underlined");
  assert.ok(theme.header.bleed && theme.header.backgroundColor, "the dark header band is kept");
});

test("only generated templates other than Basic need a react-pdf variant", () => {
  for (const template of RESUME_TEMPLATES) {
    const variant = applyResumeStyleToTheme(cvBasicDotTheme, { template: template.id }).variant;
    if (template.pdfMode === "print" || template.id === DEFAULT_RESUME_STYLE.template) {
      assert.equal(variant, undefined, template.id);
    } else {
      assert.ok(variant, `${template.id} has no PDF variant`);
    }
  }
});
