import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import yaml from "js-yaml";

// A real Next server, browser, Auth and PostgREST. No intercepted application
// API responses. The service key is used only by the Node test to confirm
// synthetic email addresses, provision a second test user, and clean up.
const enabled = process.env.OCV_E2E === "1" || process.env.npm_lifecycle_event === "test:e2e";
const appOrigin = "http://localhost:3000";
const supabaseOrigin = "http://127.0.0.1:54321";
const artifacts = "tmp/e2e-artifacts";
const selected = "E2E Selected Studio";
const hidden = "E2E Private Studio";
const updated = "E2E Updated Studio";
const title = "E2E tailored LiveCV";
const password = () => `E2e-${randomUUID()}-A9!`;

function localConfig(env = process.env) {
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, ""), supabaseOrigin,
    "E2E is restricted to the disposable local Supabase CLI endpoint; remote targets are forbidden");
  assert.ok(env.NEXT_PUBLIC_SUPABASE_ANON_KEY, "Missing local anon key");
  assert.ok(env.SUPABASE_SERVICE_ROLE_KEY, "Missing local service role key");
  assert.equal(env.NEXT_PUBLIC_APP_BASE_URL, "https://opencivera.example",
    "Build with the reserved test canonical origin; never use production URLs");
  assert.equal(env.NEXT_PUBLIC_APP_ENV, "e2e", "Set the isolated E2E environment explicitly");
}

test("E2E environment refuses missing keys and non-local/prod targets", () => {
  const valid = { NEXT_PUBLIC_SUPABASE_URL: supabaseOrigin, NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture", SUPABASE_SERVICE_ROLE_KEY: "fixture", NEXT_PUBLIC_APP_BASE_URL: "https://opencivera.example", NEXT_PUBLIC_APP_ENV: "e2e" };
  assert.doesNotThrow(() => localConfig(valid));
  assert.throws(() => localConfig({ ...valid, NEXT_PUBLIC_SUPABASE_URL: "https://remote.example" }));
  assert.throws(() => localConfig({ ...valid, NEXT_PUBLIC_APP_ENV: "production" }));
  assert.throws(() => localConfig({ ...valid, NEXT_PUBLIC_APP_BASE_URL: "https://opencivera.com" }));
  assert.throws(() => localConfig({ ...valid, SUPABASE_SERVICE_ROLE_KEY: "" }));
});

async function json(response, label) {
  const body = await response.text();
  assert.ok(response.ok(), `${label}: HTTP ${response.status()} ${body.slice(0, 500)}`);
  return JSON.parse(body);
}

async function admin(path, method = "GET", body) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(`${supabaseOrigin}/auth/v1/admin/users${path}`, {
    method, redirect: "error", headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000)
  });
  assert.ok(response.ok, `Local test-account setup/cleanup: HTTP ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function startNext() {
  // Refuse to connect to a pre-existing server (which could target live data).
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(3000, "127.0.0.1", resolve);
  });
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], {
    env: { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_SUPABASE_URL: supabaseOrigin },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let log = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { log = (log + chunk).slice(-80_000); });
  child.on("error", error => { log += String(error); });
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await Promise.race([exited, delay(5000, undefined, { ref: false })]);
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
    await writeFile(`${artifacts}/next.log`, log);
  }
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (child.exitCode !== null) throw new Error("Next server exited during startup");
      const response = await fetch("http://127.0.0.1:3000/login", { signal: AbortSignal.timeout(5000) }).catch(() => null);
      if (response?.ok) return stop;
      await delay(500);
    }
    throw new Error("Next server did not become ready; inspect next.log");
  } catch (error) {
    await stop();
    throw error;
  }
}

async function browserContext(browser, viewport) {
  const context = await browser.newContext({ baseURL: appOrigin, locale: "en-US", viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addCookies([{ name: "opencivera-app-locale", value: "en", url: appOrigin }]);
  // Preserve all real same-origin requests. Prevent accidentally following a
  // canonical/third-party link out of the isolated environment.
  await context.route("**/*", route => new URL(route.request().url()).origin === appOrigin ? route.continue() : route.abort());
  return context;
}

async function signin(page, email, secret) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(secret);
  const response = page.waitForResponse(r => r.url().endsWith("/api/auth/signin") && r.request().method() === "POST");
  await page.locator('form button[type="submit"]').click();
  // The UI navigates immediately on success; Chromium may discard the old
  // response body before the test reads it. Assert the real status and then
  // verify identity through the new page’s authenticated session endpoint.
  const signed = await response;
  assert.equal(signed.status(), 200, "UI sign in");
  await page.waitForURL(/\/(onboarding|dashboard)(\?.*)?$/);
  const session = await json(await page.request.get("/api/auth/session"), "session cookie");
  assert.equal(session.actor.email, email);
  assert.equal(session.actor.role, "user");
  assert.ok(session.actor.userId);
  return session.actor.userId;
}

const fixture = {
  first_name: "Avery", family_name: "Example", brand_initials: "AE",
  summary: [{ position: "QA Specialist", description: "Synthetic CV for browser testing", default: true }],
  contact: [], qr_codes: [], skills: [{ name: "Test automation", level: 4 }], tech_stack: [],
  languages: [{ name: "English", level: 4, level_text: "B2" }], interests: [],
  experience: [
    { company: selected, role: "Test engineer", period: "2020–2023", highlights: ["Synthetic selected work"] },
    { company: hidden, role: "Private role", period: "2023–2024", highlights: ["Synthetic unselected work"] }
  ], education: [], courses: [], gdpr_clause: ""
};

// Explicitly enabling the suite must fail on missing/unsafe configuration;
// the normal unit test discovery intentionally skips the live E2E run.
test("real CV lifecycle: E01–E07 and E10", { skip: !enabled, timeout: 240_000 }, async (t) => {
  localConfig();
  await rm(artifacts, { recursive: true, force: true });
  await mkdir(artifacts, { recursive: true });
  const { chromium } = await import("playwright");
  const { PDFParse } = await import("pdf-parse");
  const users = [];
  const contexts = [];
  let browser, stopNext, stage = "startup", failed = false;
  const begin = name => { stage = name; t.diagnostic(name); };
  const getDocument = async (page, locale = "en") => (await json(await page.request.get(`/api/resume/document?locale=${locale}`), `read ${locale} document`)).document;
  const getPresets = async page => (await json(await page.request.get("/api/resume/presets"), "list versions")).presets;
  const getPreset = async page => {
    const preset = (await getPresets(page)).find(item => item.title === title);
    assert.ok(preset, "Saved version found by unique test title");
    return preset;
  };
  try {
    stopNext = await startNext();
    browser = await chromium.launch();
    const ownerContext = await browserContext(browser, { width: 1440, height: 1000 });
    contexts.push({ name: "owner", context: ownerContext });
    await ownerContext.tracing.start({ screenshots: true, snapshots: true, sources: false });
    const owner = await ownerContext.newPage();
    owner.setDefaultTimeout(20_000);
    const email = `ocv-e2e-${randomUUID()}@example.com`;
    const secret = password();

    begin("E01: real signup, local email confirmation, sign in and onboarding");
    await owner.goto("/login?mode=signup");
    await owner.locator('input[type="email"]').fill(email);
    await owner.locator('input[type="password"]').fill(secret);
    await owner.locator('form input[type="checkbox"]').last().check(); // terms/privacy, not beta opt-in
    const signup = owner.waitForResponse(r => r.url().endsWith("/api/auth/signup") && r.request().method() === "POST");
    await owner.locator('form button[type="submit"]').click();
    assert.equal((await signup).status(), 200, "UI signup");
    const listed = await admin("?page=1&per_page=1000");
    const enrolled = listed.users.find(user => user.email === email);
    assert.ok(enrolled?.id, "Sign-up created an Auth user in the local database");
    users.push(enrolled.id);
    // Email delivery/OTP is not being tested here; this is explicitly local setup.
    await admin(`/${enrolled.id}`, "PUT", { email_confirm: true });
    const ownerId = await signin(owner, email, secret);
    assert.equal(ownerId, enrolled.id);
    assert.equal(new URL(owner.url()).pathname, "/onboarding");
    await owner.getByRole("button", { name: "Let’s begin", exact: true }).click();
    await owner.getByRole("radio", { name: /Import my CV/ }).check();

    begin("E02: upload, review, explicitly apply and save real YAML import");
    await owner.locator('input[type="file"]').setInputFiles({ name: "fictional.yaml", mimeType: "text/yaml", buffer: Buffer.from(yaml.dump(fixture)) });
    const review = owner.getByRole("dialog", { name: "Review import" });
    await review.getByRole("button", { name: "Add to draft", exact: true }).waitFor();
    // Fresh accounts can have a default name derived from their email. The
    // fictional import is intentionally accepted and the name then corrected.
    const mismatch = review.getByRole("checkbox", { name: /Add anyway/ });
    if (await mismatch.count()) await mismatch.check();
    await review.getByRole("button", { name: "Add to draft", exact: true }).click();
    await review.waitFor({ state: "hidden" });
    await owner.getByRole("button", { name: "Continue", exact: true }).click();
    await owner.locator(".onboarding__step-count strong").filter({ hasText: /^3 \/ 15$/ }).waitFor();
    await owner.locator(".onboarding__card .resume-human-editor").getByLabel("First name", { exact: true }).fill(fixture.first_name);
    await owner.locator(".onboarding__card .resume-human-editor").getByLabel("Family name", { exact: true }).fill(fixture.family_name);
    // Advance actual guide steps, including the review. The optional empty
    // sections legitimately use Skip rather than Continue.
    for (let step = 2; step < 14; step++) {
      const next = owner.locator(".onboarding__footer .actions-row button.button--primary");
      const progression = owner.waitForResponse(r => r.url().endsWith("/api/resume/onboarding") && r.request().method() === "PATCH");
      await next.click();
      const result = await json(await progression, `onboarding step ${step + 1}`);
      assert.equal(result.state.step, step + 1);
      await owner.locator(".onboarding__step-count strong").filter({ hasText: new RegExp(`^${step + 2} / 15$`) }).waitFor();
    }
    await owner.getByRole("button", { name: "Finish without publishing", exact: true }).click();
    await owner.getByRole("link", { name: "Go to dashboard", exact: true }).click();
    await owner.waitForURL("**/dashboard");
    let document = await getDocument(owner);
    let saved = yaml.load(document.yaml_content);
    assert.ok(saved.experience.some(row => row.company === selected));
    assert.ok(saved.experience.some(row => row.company === hidden));
    assert.equal(saved.first_name, fixture.first_name);
    assert.equal(saved.family_name, fixture.family_name);
    assert.equal((await getPresets(owner)).length, 0, "Finishing without publishing created no public version");

    begin("E03: edit via YAML UI, save revision, add second language with real API");
    await owner.goto("/master-resume");
    await owner.getByRole("tab", { name: "YAML editor" }).click();
    saved.experience.find(row => row.company === selected).role = "Senior test engineer";
    saved.skills = [{ name: "Browser QA", level: 4 }];
    saved.languages = [{ name: "English", level: 4, level_text: "B2" }];
    await owner.locator("textarea.resume-editor-yaml").fill(yaml.dump(saved));
    await owner.getByRole("button", { name: "Save Experience Base", exact: true }).click();
    const saveDialog = owner.getByRole("dialog", { name: "Save Experience Base" });
    await saveDialog.getByLabel("Change note").fill("E2E update");
    await saveDialog.getByRole("button", { name: "Save Experience Base", exact: true }).click();
    await saveDialog.waitFor({ state: "hidden" });
    document = await getDocument(owner);
    saved = yaml.load(document.yaml_content);
    assert.ok(saved.experience.some(row => row.role === "Senior test engineer"));
    assert.ok(saved.skills.some(row => row.name === "Browser QA"));
    await json(await owner.request.post("/api/resume/languages", { data: { code: "pl", label: "Polski", shortLabel: "PL", createDocument: true } }), "add language");
    const polish = structuredClone(saved);
    polish.summary[0].position = "Specjalista QA";
    polish.summary[0].description = "Fikcyjne CV do testów";
    await json(await owner.request.post("/api/resume/draft", { data: { locale: "pl", yamlContent: yaml.dump(polish), title: "E2E Polish" } }), "persist Polish document");
    const languages = await json(await owner.request.get("/api/resume/languages"), "language versions");
    assert.ok(languages.languages.some(item => item.code === "pl"));
    assert.match((await getDocument(owner, "pl")).yaml_content, /Fikcyjne CV/);

    begin("E04: create a tailored private version via dashboard and change template");
    await owner.goto("/dashboard");
    await owner.getByRole("button", { name: "Create LiveCV", exact: true }).first().click();
    const create = owner.getByRole("dialog", { name: "Create LiveCV", exact: true });
    await create.getByLabel("LiveCV name", { exact: true }).fill(title);
    await create.getByRole("checkbox", { name: new RegExp(hidden) }).uncheck();
    await create.locator(".dashboard-preset-style select").selectOption("signal-grid");
    await create.getByRole("button", { name: "Create LiveCV", exact: true }).click();
    await owner.locator(".dashboard-library-item").filter({ hasText: title }).waitFor();
    const privatePreset = await getPreset(owner);
    assert.equal(privatePreset.is_public, false);
    assert.equal(privatePreset.style_settings.template, "signal-grid");
    assert.ok(privatePreset.selection.experience.includes(saved.experience.findIndex(row => row.company === selected)));
    assert.ok(!privatePreset.selection.experience.includes(saved.experience.findIndex(row => row.company === hidden)));

    begin("E05: publish via dashboard and access the public snapshot without cookies");
    await owner.getByRole("button", { name: "Publish", exact: true }).click();
    const publish = owner.getByRole("dialog", { name: "Publish LiveCV version", exact: true });
    await publish.getByRole("button", { name: "Publish", exact: true }).click();
    await owner.getByRole("button", { name: "Copy LiveCV link", exact: true }).waitFor();
    const published = await getPreset(owner);
    assert.equal(published.is_public, true);
    assert.match(published.canonical_public_path, /^\/[a-z0-9-]+\/[a-z0-9-]+$/);
    const path = published.canonical_public_path;
    const [personSlug, publicId] = path.slice(1).split("/");
    const publicContext = await browserContext(browser, { width: 390, height: 844 });
    contexts.push({ name: "public-mobile", context: publicContext });
    await publicContext.tracing.start({ screenshots: true, snapshots: true, sources: false });
    const visitor = await publicContext.newPage();
    assert.equal((await visitor.request.get("/api/auth/session")).status(), 401);
    const view = async (expectCompany) => {
      const response = await visitor.goto(`${path}?lang=en`);
      assert.equal(response.status(), 200);
      await visitor.getByText(expectCompany, { exact: true }).first().waitFor();
      assert.equal(await visitor.getByText(hidden, { exact: true }).count(), 0);
      assert.ok(!(await visitor.locator("body").innerText()).includes(hidden));
    };
    await view(selected);
    assert.ok(published.published_locales.includes("pl"), "The publication includes the Polish version");
    await visitor.goto(`${path}?lang=pl`);
    await visitor.getByText("Specjalista QA", { exact: true }).first().waitFor();
    assert.ok(!(await visitor.locator("body").innerText()).includes(hidden));

    begin("E06: private edit is not published until explicit update; withdraw and restore");
    saved.experience.find(row => row.company === selected).company = updated;
    await json(await owner.request.post("/api/resume/draft", { data: { locale: "en", yamlContent: yaml.dump(saved), title: "E2E private edit" } }), "private edit");
    polish.experience.find(row => row.company === selected).company = updated;
    await json(await owner.request.post("/api/resume/draft", { data: { locale: "pl", yamlContent: yaml.dump(polish), title: "E2E Polish private edit" } }), "private Polish edit");
    assert.match((await getDocument(owner)).yaml_content, /E2E Updated Studio/);
    await view(selected);
    assert.equal(await visitor.getByText(updated, { exact: true }).count(), 0);
    const presetUrl = `/api/resume/presets/${published.id}`;
    await json(await owner.request.post(`${presetUrl}/republish`, { data: {} }), "explicit update");
    assert.equal((await getPreset(owner)).canonical_public_path, path);
    await view(updated);
    assert.equal(await visitor.getByText(selected, { exact: true }).count(), 0);
    await json(await owner.request.post(`${presetUrl}/unpublish`), "unpublish");
    assert.equal((await getPreset(owner)).is_public, false);
    const query = new URLSearchParams({ personSlug, publicId, lang: "en" });
    assert.equal((await visitor.request.get(`/api/resume/export/text?${query}`)).status(), 404);
    await json(await owner.request.post(`${presetUrl}/publish`, { data: { selectedLocales: ["en", "pl"], defaultLocale: "en", allowIndexing: false } }), "republish withdrawn version");
    assert.equal((await getPreset(owner)).canonical_public_path, path);
    await view(updated);

    begin("E07: real public TXT, ATS YAML, CVasCode and PDF downloads");
    for (const [format, type] of [["text", "text/plain"], ["yaml", "text/yaml"], ["cvac", "text/yaml"], ["pdf", "application/pdf"]]) {
      const response = await visitor.request.get(`/api/resume/export/${format}?${query}`);
      assert.equal(response.status(), 200, `${format} download`);
      assert.ok(response.headers()["content-type"].startsWith(type));
      assert.match(response.headers()["content-disposition"], /^attachment;/i);
      let text;
      if (format === "pdf") {
        const bytes = await response.body();
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        const parser = new PDFParse({ data: bytes });
        try { text = (await parser.getText()).text; } finally { await parser.destroy(); }
      } else {
        text = await response.text();
      }
      text = text.replace(/\s+/g, " ");
      assert.ok(text.includes(updated), `${format} contains the selected role's company`);
      assert.ok(!text.includes(hidden), `${format} must exclude unselected experience`);
      assert.ok(!text.includes(selected), `${format} must not use the stale publication`);
    }

    begin("E10: separate actual account cannot read or mutate the owner's private CV");
    const otherEmail = `ocv-e2e-other-${randomUUID()}@example.com`;
    const otherPassword = password();
    const other = await admin("", "POST", { email: otherEmail, password: otherPassword, email_confirm: true });
    users.push(other.id);
    const otherContext = await browserContext(browser, { width: 1440, height: 1000 });
    contexts.push({ name: "other", context: otherContext });
    await otherContext.tracing.start({ screenshots: true, snapshots: true, sources: false });
    const outsider = await otherContext.newPage();
    assert.notEqual(await signin(outsider, otherEmail, otherPassword), ownerId);
    const otherDoc = await getDocument(outsider);
    assert.notEqual(otherDoc.id, document.id);
    assert.ok(!otherDoc.yaml_content.includes(hidden));
    assert.ok(!(await getPresets(outsider)).some(row => row.id === published.id));
    // Real PostgREST read with each ordinary user's access token; no service
    // role for authorization assertions. Owner is the positive control.
    const rowsFor = async context => {
      const token = (await context.cookies(appOrigin)).find(cookie => cookie.name === "resume_studio_access_token")?.value;
      assert.ok(token, "Ordinary authenticated session cookie exists");
      const response = await fetch(`${supabaseOrigin}/rest/v1/resume_documents?id=eq.${document.id}&select=id`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, authorization: `Bearer ${token}` }, redirect: "error"
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    assert.deepEqual(await rowsFor(ownerContext), [{ id: document.id }]);
    assert.deepEqual(await rowsFor(otherContext), []);
    const foreign = { documentId: document.id, title: "E2E unauthorized mutation", selection: published.selection, defaultLocale: "en" };
    for (const response of [
      await outsider.request.post("/api/resume/presets", { data: foreign }),
      await outsider.request.patch(presetUrl, { data: foreign }),
      await outsider.request.post(`${presetUrl}/unpublish`),
      await outsider.request.delete(presetUrl)
    ]) assert.ok(!response.ok(), "Cross-account operation must not succeed");
    const unchanged = await getPreset(owner);
    assert.equal(unchanged.title, title);
    assert.equal(unchanged.is_public, true);
    assert.equal(unchanged.canonical_public_path, path);
    assert.match((await getDocument(owner)).yaml_content, /E2E Private Studio/);
    await view(updated);
  } catch (error) {
    failed = true;
    throw new Error(`Failed at ${stage}: ${error.message}`, { cause: error });
  } finally {
    for (const { name, context } of contexts) {
      if (failed) {
        for (const [index, page] of context.pages().entries()) await page.screenshot({ path: `${artifacts}/${name}-${index}.png`, fullPage: true }).catch(() => {});
        await context.tracing.stop({ path: `${artifacts}/${name}-trace.zip` }).catch(() => {});
      } else await context.tracing.stop().catch(() => {});
      await context.close().catch(() => {});
    }
    await browser?.close();
    try {
      for (const id of users.reverse()) await admin(`/${id}`, "DELETE");
    } finally { await stopNext?.(); }
  }
});
