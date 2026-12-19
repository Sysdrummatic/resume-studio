import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadRoute } from "./helpers/load-route.mjs";
import * as styles from "../app/lib/resume-style.ts";

register("./helpers/ts-extension-resolve.mjs", import.meta.url);

const schema = await import("../app/lib/resume-schema.ts");
const selection = await import("../app/lib/preset-selection.ts");
const { AppI18nProvider } = await import("../app/components/app-i18n-provider.tsx");
const { default: TemplateGallery } = await import("../app/cv-templates/template-gallery.tsx");

const collection = {
  standard: ["folio-one", "margin", "gazette", "northline", "index-card"],
  premium: ["portico", "sage-house", "lido", "sonata", "tide"],
  tech: ["branch", "packet", "vector-lab", "relay", "bitplane"],
  bold: ["riso", "afterglow"],
};

test("the public gallery exposes each new design as a named preview button", () => {
  const value = { locale: "en", dictionary: { settings: { text: {} }, editor: { text: {} } } };
  const markup = renderToStaticMarkup(
    createElement(AppI18nProvider, { value }, createElement(TemplateGallery, { data: {} })),
  );
  const buttons = [...markup.matchAll(/<button[^>]*aria-haspopup="dialog"[^>]*>([^<]+)/g)].map((match) => match[1]);
  for (const [family, ids] of Object.entries(collection)) {
    for (const id of ids) {
      const template = styles.getResumeTemplate(id);
      assert.equal(template.id, id);
      assert.equal(template.family, family, id);
      assert.equal(styles.usesBrowserPrint(id), false, id);
      assert.equal(buttons.filter((name) => name === template.name).length, 1, id);
    }
  }
});

test("creating a LiveCV preserves each selected design and its own accent over the master style", async () => {
  const master = { id: "doc", locale: "pl", style_settings: { template: "signal-grid" } };
  const server = loadRoute("app/lib/resume-server.ts", {
    "node:fs": {}, "node:path": {}, "js-yaml": {},
    "./onboarding-test-server": {}, "./profile-name": {}, "./published-export": {}, "./resume-language-parity": {},
    "./resume-schema": schema,
    "./preset-selection": selection,
    "./resume-style": styles,
    "./platform-feature-flags": { isPublicCvIndexingEnabled: () => false },
    "./supabase-http": {
      queryTable: ({ table }) => ({ data: table === "resume_documents" ? [master] : [] }),
      insertTable: ({ values }) => ({ data: [{ id: "saved", ...values }] }),
    },
  });
  const { POST } = loadRoute("app/api/resume/presets/route.ts", {
    "next/server": { NextResponse: Response },
    "../../../lib/auth-request": { requireRequestActor: () => ({ ok: true, actor: { userId: "user" }, accessToken: "test" }) },
    "../../../lib/resume-server": server,
    "../../../lib/resume-schema": schema,
    "../../../lib/rate-limit": { enforceRateLimit: () => null },
  });
  for (const template of Object.values(collection).flat()) {
    const response = await POST(new Request("https://example.test/api/resume/presets", {
      method: "POST",
      body: JSON.stringify({ documentId: master.id, title: template, selection: { summary: [0] }, styleSettings: { template } }),
    }));
    assert.equal(response.status, 200, template);
    const { preset } = await response.json();
    const restored = styles.normalizeResumeStyle(styles.presetStyleSource(preset.style_settings, master.style_settings));
    assert.equal(restored.template, template);
    assert.equal(restored.accentColor, styles.getResumeTemplate(template).palette.accent, template);
  }
});

const { BasicResumeDocument } = await import("../app/components/resume-renderer/BasicResumeDocument.tsx");
const { cvBasicDotTheme, PX_TO_PT } = await import("../app/lib/pdf/theme.ts");
const { layoutSheets } = await import("../app/lib/pdf/sheet-layout.ts");
const { loadSampleResumeData } = await import("../app/lib/sample-resume.ts");
const example = (await loadSampleResumeData()).locales.find((entry) => entry.code === "pl").resume;

test("template switches use the new default but preserve a custom colour and the other settings", () => {
  for (const { id, palette } of styles.RESUME_TEMPLATES) {
    const current = styles.normalizeResumeStyle({ textSize: "large", liveLinkQr: false });
    const next = styles.switchResumeTemplate(current, id);
    assert.deepEqual(next, { ...current, template: id, accentColor: palette.accent });
    const custom = styles.switchResumeTemplate({ ...current, accentColor: "#123456" }, id);
    assert.equal(custom.accentColor, "#123456");
  }
});

test("all built-in designs offer draft PDF only when enabled", () => {
  for (const { id } of styles.RESUME_TEMPLATES.filter((entry) => entry.pdfMode === "generated")) {
    for (const draftPdfEnabled of [true, false]) {
      const markup = renderToStaticMarkup(createElement(BasicResumeDocument, {
        locale: "pl", resume: example, cvStyle: styles.normalizeResumeStyle({ template: id }), draftPdfEnabled,
      }));
      assert.equal(/<button[^>]+aria-label="PDF"/.test(markup), draftPdfEnabled, id);
    }
  }
});

test("collection themes match the manifest, including custom accents and hidden details", () => {
  for (const id of Object.values(collection).flat()) {
    const entry = styles.getResumeTemplate(id);
    const theme = styles.applyResumeStyleToTheme(cvBasicDotTheme, { template: id });
    assert.equal(theme.id, "cv-" + id);
    assert.equal(theme.variant.layout, entry.pdfLayout, id);
    assert.equal(theme.colors.accent, entry.palette.accent, id);
    assert.notEqual(theme.variant.meter, "none", id);
    const custom = styles.applyResumeStyleToTheme(cvBasicDotTheme, {
      template: id, accentColor: "#fefefe", sectionDividers: false, headerPhoto: false, liveLinkQr: false,
    });
    assert.equal(custom.colors.accent, "#fefefe");
    assert.equal(custom.components.sectionRuleWidth, 0);
    assert.ok(custom.components.hideInitials && custom.components.hideQrCodes, id);
  }
});

test("the A4 preview keeps every design distinct and its QR square inside the page", async () => {
  const layouts = new Set();
  const generated = styles.RESUME_TEMPLATES.filter((entry) => entry.pdfMode === "generated");
  for (const { id } of generated) {
    const pages = await layoutSheets({ resume: example, locale: "pl", style: styles.normalizeResumeStyle({ template: id }) });
    const items = pages.flatMap((page) => page.items);
    const names = items.filter((item) => item.level === 1).map((item) => item.text).join(" ");
    assert.ok(names.includes(example.family_name), id);
    layouts.add(JSON.stringify(items.filter((item) => item.kind === "text").map(({ x, y, size }) => [x, y, size])));
    const codes = items.filter((item) => item.kind === "qr");
    assert.equal(codes.length, example.qr_codes.length, id);
    for (const code of codes) {
      assert.ok(Math.abs(code.width - code.height) < 0.01, id);
      assert.ok(code.width > 0 && code.width <= example.qr_codes[code.index].size * PX_TO_PT + 0.01, id);
      assert.ok(code.x >= 0 && code.x + code.width <= pages[0].width + 0.01, id);
      assert.ok(code.y >= 0 && code.y + code.height <= pages[0].height + 0.01, id);
    }
  }
  assert.equal(layouts.size, generated.length);
});

test("two large QR codes stay clear of text on multi-page CVs", async () => {
  const resume = structuredClone(example);
  resume.qr_codes = [
    { label: "Portfolio", value: "https://example.org", size: 400 },
    { label: "Profile", value: "https://example.com", size: 400 },
  ];
  resume.experience = [...resume.experience, ...resume.experience];
  for (const template of Object.values(collection).flat()) {
    const style = styles.normalizeResumeStyle({ template, textSize: "large", density: "relaxed" });
    const pages = await layoutSheets({ resume, locale: "pl", style });
    assert.ok(pages.length > 1, template);
    const indices = [];
    for (const page of pages) {
      const lines = page.items.filter((item) => item.kind === "text");
      assert.ok(lines.length, template);
      for (const code of page.items.filter((item) => item.kind === "qr")) {
        indices.push(code.index);
        assert.ok(code.y >= 0 && code.y + code.height <= page.height, template);
        assert.ok(code.x >= 0 && code.x + code.width <= page.width, template);
        assert.ok(!lines.some((line) =>
          line.x < code.x + code.width && line.x + line.width > code.x &&
          line.y > code.y && line.y - line.size < code.y + code.height
        ), template);
      }
    }
    assert.deepEqual(indices, [0, 1], template);
  }
});
