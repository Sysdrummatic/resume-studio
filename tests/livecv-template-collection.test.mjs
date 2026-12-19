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
      assert.equal(styles.usesBrowserPrint(id), true, id);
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
