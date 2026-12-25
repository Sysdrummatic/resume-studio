import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function read(relativePath) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

test("dashboard separates master resume from preset configurations", () => {
  const page = read("app/dashboard/page.tsx");
  const client = read("app/dashboard/dashboard-client.tsx");

  assert.equal(page.includes("fetchResumePresetsForUser"), true);
  assert.equal(page.includes("DashboardClient"), true);
  assert.equal(client.includes("labels.main.master_title"), true);
  assert.equal(client.includes("labels.library.title"), true);
  assert.equal(client.includes("labels.main.create_version"), true);
  assert.equal(client.includes("PresetModal"), true);
});

test("resume presets are stored as lightweight selection config", () => {
  const server = read("app/lib/resume-server.ts");
  const migration = read("supabase/migrations/20260505000000_resume_presets.sql");

  assert.equal(server.includes("export type { ResumePresetSelection }"), true);
  assert.equal(server.includes("saveResumePreset"), true);
  assert.equal(server.includes("publishResumePreset"), true);
  assert.equal(migration.includes("create table if not exists public.resume_presets"), true);
  assert.equal(migration.includes("selection jsonb not null"), true);
  assert.equal(migration.includes("document_id uuid not null references public.resume_documents"), true);
});

test("saved version editor exposes independent template and primary color settings", () => {
  const client = read("app/dashboard/dashboard-client.tsx");

  assert.equal(client.includes("accentColor"), true);
  assert.equal(client.includes('type="color"'), true);
  assert.equal(client.includes("styleSettings"), true);
  assert.equal(client.includes("preset?.style_settings"), true);
  assert.equal(client.includes("cvStyle={cvStyle}"), true);
});

test("preset APIs expose create, update, publish and delete operations", () => {
  const listRoute = read("app/api/resume/presets/route.ts");
  const itemRoute = read("app/api/resume/presets/[presetId]/route.ts");
  const publishRoute = read("app/api/resume/presets/[presetId]/publish/route.ts");

  assert.equal(listRoute.includes("saveResumePreset"), true);
  assert.equal(itemRoute.includes("saveResumePreset"), true);
  assert.equal(itemRoute.includes("deleteResumePreset"), true);
  assert.equal(itemRoute.includes("export async function DELETE"), true);
  assert.equal(publishRoute.includes("publishResumePreset"), true);
});

test("preset modal auto-selects the only summary and enables choice only for multiple summaries", () => {
  const client = read("app/dashboard/dashboard-client.tsx");

  assert.equal(client.includes("normalizeSummarySelection"), true);
  assert.equal(client.includes("const summaryChoiceEnabled = option.key !== \"summary\" || option.items.length > 1;"), true);
  assert.equal(client.includes("disabled={!summaryChoiceEnabled}"), true);
});

test("preset cards can open a rendered CV preview based on master resume selection", () => {
  const client = read("app/dashboard/dashboard-client.tsx");
  const preview = read("app/master-resume/resume-live-preview.tsx");
  const page = read("app/dashboard/page.tsx");

  assert.equal(client.includes("dictionary.dashboard.preview.open_cv"), true);
  assert.equal(client.includes("PresetPreviewModal"), true);
  assert.equal(client.includes("buildPresetResumeDocument"), true);
  assert.equal(client.includes("BasicResumeDocument"), true);
  assert.equal(page.includes("fetchResumeUserLocalesForUser"), true);
  assert.equal(page.includes("initialDocuments={ownedDocuments}"), true);
  assert.equal(page.includes("draftPdfEnabled={draftPdfEnabled && actor.role === \"admin\"}"), true);
  assert.equal(client.includes("buildLanguageOptions"), true);
  assert.equal(client.includes("onLanguageSelect={setActiveLocale}"), true);
  assert.equal(client.includes("parseCanonicalPublicPath"), true);
  const basicResumeDoc = read("app/components/resume-renderer/BasicResumeDocument.tsx");
  assert.equal(basicResumeDoc.includes("export function BasicResumeDocument"), true);
  assert.equal(preview.includes("BasicResumeDocument"), true);
});

test("selected CV retains its settings menu and confirmed delete dialog", () => {
  const client = read("app/dashboard/dashboard-client.tsx");
  const styles = read("app/globals.css");

  assert.equal(client.includes("PresetActionsMenu"), true);
  assert.equal(client.includes("formatAppMessage(labels.settings_aria, { title: preset.title })"), true);
  assert.equal(client.includes("formatAppMessage(labels.delete_aria, { title: preset.title })"), true);
  assert.equal(client.includes("preset.is_public ? labels.unpublish : labels.publish"), true);
  assert.equal(client.includes("dashboard-preset-menu__separator"), true);
  // The confirmation is a native <dialog> named by its title (Modal primitive, #291).
  assert.match(client, /<Modal[^>]*\n\s*key=\{deleteDialog\.key\}[\s\S]*?title=\{labels\.delete_modal\.title\}/);
  assert.equal(client.includes("dashboard-resume-list__secondary-actions"), false);
  assert.equal(styles.includes(".dashboard-preset-menu__panel"), true);
});

test("dashboard exposes canonical link management only; editor shows only Publish and Revision", () => {
  const client = read("app/dashboard/dashboard-client.tsx");
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const server = read("app/lib/resume-server.ts");

  assert.equal(client.includes("dashboard-resume-list__links"), false);
  assert.equal(client.includes("<dt>Updated</dt>"), false);
  assert.equal(client.includes("<dt>Canonical</dt>"), false);
  assert.equal(client.includes("<dt>Compatibility</dt>"), false);
  assert.equal(client.includes("canonical_public_path"), true);
  assert.equal(client.includes("copyPublicLink"), true);
  assert.equal(client.includes("dictionary.dashboard.preview.open_cv"), true);
  assert.equal(client.includes("labels.library.copy_link"), true);
  assert.equal(client.includes("PublishSavedVersionModal"), true);

  assert.equal(editor.includes("Open public CV"), false);
  assert.equal(editor.includes("Copy public URL"), false);
  assert.equal(editor.includes("resume_public_links"), false);
  assert.equal(server.includes("canonical_public_path"), true);
});

test("snapshot exports use canonical public paths only for dashboard and editor flows", () => {
  const dashboard = read("app/dashboard/dashboard-client.tsx");
  const editor = read("app/master-resume/editor-canvas-client.tsx");
  const userPage = read("app/user/page.tsx");
  const userClient = read("app/user/user-client.tsx");
  const exportLib = read("app/lib/resume-export.ts");

  assert.equal(exportLib.includes("buildPublishedResumeExportUrls"), true);
  assert.equal(exportLib.includes("textUrl"), true);
  assert.equal(exportLib.includes("pdfUrl"), true);
  assert.equal(dashboard.includes("buildPublishedResumeExportUrls"), true);
  assert.equal(dashboard.includes("presetId="), false);
  assert.equal(editor.includes("buildPublishedResumeExportUrls"), false);
  assert.equal(editor.includes("presetId="), false);
  assert.equal(userPage.includes("UserClient"), true);
  assert.equal(userClient.includes("Primary Resume"), false);
  assert.equal(userClient.includes('aria-label={userText("Resume preview")}'), true);
  assert.equal(userClient.includes("presetId="), false);
});

// Rendered/behavioral coverage for the "empty language version" case (#187,
// #203) lives in tests/preset-preview.test.mjs and
// tests/preset-preview-modal.test.mjs — they execute buildPresetResumeDocument
// and render PresetPreviewModal itself, rather than asserting on source text.

test("CV version actions render in a compact toolbar above the CV preview", () => {
  // ocv-0174: these used to sit below the full inline CV render, which meant
  // scrolling past the whole CV to reach "Edit selection" or the settings
  // menu — both should be immediately visible next to "Open CV".
  const client = read("app/dashboard/dashboard-client.tsx");

  const actionsIndex = client.search(/<div className="dashboard-library__actions"(?:\s|>)/);
  const previewIndex = client.indexOf("<PresetPreviewModal");
  assert.ok(actionsIndex > -1, "dashboard action toolbar not found");
  assert.ok(previewIndex > -1, "PresetPreviewModal render not found");
  assert.ok(actionsIndex < previewIndex, "actions must render before the CV preview, not after it");
  assert.equal(client.includes('className="dashboard-next"'), false, "The next-step panel is removed");
  assert.equal(client.includes("labels.library.edit_selection"), false, "Edit is available only in settings");
  assert.equal(client.includes("onEdit={() => openPresetEditor(selectedPreset)}"), true);
});
