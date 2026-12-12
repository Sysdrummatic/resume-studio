import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { readAppDictionary } from "./helpers/app-i18n.mjs";

async function withDashboardBrowser(run) {
    const require = createRequire(import.meta.url);
    const { webpack } = require("next/dist/compiled/webpack/webpack");
    const { chromium } = await import("playwright");
    const output = path.resolve("tmp/dashboard-browser");
    await mkdir(output, { recursive: true });
    await new Promise((resolve, reject) => {
      const compiler = webpack({
        mode: "development",
        devtool: false,
        entry: path.resolve("tests/fixtures/dashboard-browser.tsx"),
        output: { path: output, filename: "bundle.js" },
        resolve: { extensions: [".tsx", ".ts", ".js"] },
        module: {
          rules: [
            {
              test: /\.(tsx?|css)$/,
              exclude: /node_modules/,
              use: path.resolve("tests/helpers/dashboard-browser-loader.cjs")
            }
          ]
        }
      });
      compiler.run((error, stats) =>
        compiler.close(() =>
          error || stats.hasErrors()
            ? reject(error || new Error(stats.toString({ all: false, errors: true })))
            : resolve()
        )
      );
    });
    const server = createServer(async (req, res) => {
      try {
        if (req.url?.startsWith("/fixture-i18n.json")) {
          // The guide follows the application locale, so a Polish run needs the Polish dictionary.
          const locale = new URL(req.url, "http://fixture").searchParams.get("locale") === "pl" ? "pl" : "en";
          const dictionary = readAppDictionary(locale);
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              locale,
              locales: [{ code: locale, name: locale, nativeName: locale }],
              dictionary
            })
          );
        } else if (req.url === "/bundle.js") {
          res.setHeader("Content-Type", "text/javascript");
          res.end(await readFile(path.join(output, "bundle.js")));
        } else if (req.url === "/test-geist.woff2") {
          res.end(await readFile("node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2"));
        } else if (req.url?.startsWith("/fonts/")) {
          res.end(await readFile(path.join(process.cwd(), "public", req.url)));
        } else {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(
            '<!doctype html><html data-app-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>@font-face{font-family:Geist;src:url(/test-geist.woff2);font-weight:100 900}:root{--font-geist-sans:Geist;--font-geist-mono:monospace}</style></head><body><div id="root"></div><script>window.process={env:{}};</script><script src="/bundle.js"></script></body></html>'
          );
        }
      } catch {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    let browser;
    try {
      browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
      await run(browser, `http://127.0.0.1:${server.address().port}`, output);
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.close(resolve));
    }
}

test(
  "dashboard browser regression (isolated data/API, real renderer)",
  { skip: process.env.DASHBOARD_BROWSER_TEST !== "1", timeout: 120000 },
  async () => {
    await withDashboardBrowser(async (browser, base, output) => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      page.setDefaultTimeout(8000);
      async function editSelectionFromSettings() {
        const settings = page.locator(".dashboard-preset-menu");
        await settings.locator("summary").click();
        await settings.getByRole("menuitem", { name: "Edit", exact: true }).click();
      }
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(base);
      try {
        await page
          .getByRole("progressbar", { name: "Experience Base completeness" })
          .waitFor({ timeout: 8000 });
      } catch (error) {
        await page.screenshot({ path: path.join(output, "failure.png"), fullPage: true });
        throw new Error(
          `${error.message}\nBrowser errors: ${JSON.stringify(errors)}\n${await page.locator("body").innerText()}`
        );
      }
      assert.equal(await page.locator(".dashboard-library-item").count(), 3);
      assert.equal(
        await page.locator(".dashboard-workspace__heading .dashboard-library__create").count(),
        1,
        "CV creation is the page heading's primary action (#291)"
      );
      assert.equal(await page.locator(".dashboard-next").count(), 0, "The removed next-step panel stays absent");
      assert.equal(await page.getByRole("navigation", { name: "Breadcrumb" }).count(), 1);
      const headerBox = await page.locator(".app-header").boundingBox();
      const breadcrumbBox = await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .boundingBox();
      const headingBox = await page.getByRole("heading", { level: 1 }).boundingBox();
      assert.ok(
        breadcrumbBox.y >= headerBox.y + headerBox.height && breadcrumbBox.y < headingBox.y,
        "Breadcrumbs sit between the top navigation and the page heading"
      );
      await page.evaluate(() => document.fonts.ready);
      const preview = page.locator(".dashboard-library-preview");
      const actionBar = page.locator(".dashboard-library__actions");
      const openCvBox = await actionBar.getByRole("button", { name: "Open LiveCV", exact: true }).boundingBox();
      const settingsBox = await page.locator(".dashboard-preset-menu > summary").boundingBox();
      assert.equal(openCvBox.height, settingsBox.height, "Open LiveCV and settings share a consistent action height");
      assert.equal(settingsBox.width, 44, "The settings control has a full-size target");
      assert.equal(
        await preview
          .locator(
            '[data-cv-text-size="large"][data-cv-density="compact"][data-cv-header-photo="off"]'
          )
          .count(),
        1
      );
      assert.doesNotMatch(
        await preview.innerText(),
        /UNSELECTED|PRIVATE COMPANY|PRIVATE SKILL|Private role/
      );
      assert.equal(
        await preview.locator(".dashboard-thumb__page").evaluate((element) => element.inert),
        true,
        "The detail sheet is a picture of the CV; its controls live in the preview dialog"
      );
      await actionBar.getByRole("button", { name: "Open LiveCV", exact: true }).click();
      const expanded = page.getByRole("dialog", { name: "LiveCV version preview", exact: true });
      await expanded.waitFor();
      assert.equal(await expanded.locator('[data-cv-density="compact"]').count(), 1);
      await expanded.getByRole("button", { name: "Polski", exact: true }).click();
      await expanded.getByText("Projektantka", { exact: true }).waitFor();
      await expanded.getByRole("button", { name: "English", exact: true }).click();
      await expanded.getByRole("button", { name: "Close", exact: true }).last().click();
      await expanded.waitFor({ state: "hidden" });
      assert.equal(
        await actionBar.getByRole("button", { name: "Open LiveCV", exact: true }).evaluate((element) => element === document.activeElement),
        true,
        "Closing the preview returns focus to the button that opened it"
      );
      await preview.locator(".dashboard-thumb__open").click();
      await expanded.waitFor();
      await page.keyboard.press("Escape");
      await expanded.waitFor({ state: "hidden" });
      const search = page.getByRole("searchbox", { name: "Search LiveCV versions" });
      await search.fill("no matching title");
      await page.getByText("No LiveCV selected", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Clear filters", exact: true }).click();
      await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
      assert.equal(await page.getByRole("button", { name: "Copy LiveCV link", exact: true }).count(), 0);
      await actionBar.getByRole("button", { name: "Open LiveCV", exact: true }).click();
      assert.equal(
        await expanded.getByRole("button", { name: "PDF", exact: true }).isDisabled(),
        true,
        "Private preview must retain the draft-PDF feature gate"
      );
      await page.keyboard.press("Escape");
      await expanded.waitFor({ state: "hidden" });
      await page.locator(".dashboard-library-item").filter({ hasText: "Onboarding test" }).click();
      assert.equal(
        await preview.count(),
        0,
        "A test draft must never fall back to the real Master CV"
      );
      assert.equal(
        await page.getByRole("link", { name: "Open test LiveCV" }).getAttribute("href"),
        "/onboarding/test-cv/isolated-test"
      );
      assert.equal(await page.getByRole("button", { name: "Edit selection" }).count(), 0);
      await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
      const fixture = await page.evaluate(() => window.dashboardFixture);
      let saved = fixture.presets[1];
      const requests = [];
      let failPublish = true;
      await page.route("**/api/resume/presets/**", async (route) => {
        const request = route.request();
        const body = request.postDataJSON();
        requests.push({ url: request.url(), method: request.method(), body });
        if (request.url().endsWith("/publish")) {
          if (failPublish) {
            failPublish = false;
            await route.fulfill({ status: 500, json: { error: "Temporary publish failure" } });
            return;
          }
          saved = { ...saved, is_public: true, canonical_public_path: "/ada-example/private-cv" };
        } else if (request.url().endsWith("/unpublish")) saved = { ...saved, is_public: false };
        else if (request.method() === "PATCH")
          saved = { ...saved, title: body.title, selection: body.selection, style_settings: body.styleSettings };
        await route.fulfill({ json: { ok: true, preset: saved } });
      });
      await editSelectionFromSettings();
      const edit = page.getByRole("dialog", { name: "Edit LiveCV version", exact: true });
      await edit.locator("input:not([type])").first().fill("Updated designer");
      await edit.getByRole("button", { name: "Save LiveCV", exact: true }).click();
      await page
        .locator(".dashboard-library-item")
        .filter({ hasText: "Updated designer" })
        .waitFor();
      assert.deepEqual(requests.at(-1).body.selection, fixture.presets[1].selection);
      assert.equal(requests.at(-1).body.documentId, "document-en");
      assert.deepEqual(requests.at(-1).body.styleSettings, {}, "renaming an inherited-style CV must keep its inheritance marker");
      await editSelectionFromSettings();
      const styleEdit = edit;
      await styleEdit.locator(".dashboard-preset-style select").selectOption("signal-grid");
      await styleEdit.getByRole("button", { name: "Save LiveCV", exact: true }).click();
      await styleEdit.waitFor({ state: "hidden" });
      assert.equal(requests.at(-1).body.styleSettings.template, "signal-grid", "an explicit style edit must save a preset-owned style");
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      const publish = page.getByRole("dialog", { name: "Publish LiveCV version", exact: true });
      await publish.getByRole("button", { name: "Publish", exact: true }).click();
      await page.getByText("Temporary publish failure", { exact: true }).waitFor();
      assert.equal(
        await publish.isVisible(),
        true,
        "Retry keeps the user's publish dialog and choices"
      );
      await publish.getByRole("button", { name: "Publish", exact: true }).click();
      await page.getByRole("button", { name: "Copy LiveCV link", exact: true }).waitFor();
      assert.deepEqual(requests.at(-1).body.selectedLocales, ["en", "pl"]);
      assert.equal(requests.at(-1).body.defaultLocale, "en");
      await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.getByRole("button", { name: "Copy LiveCV link", exact: true }).click();
      await page.getByText("LiveCV link copied to the clipboard.", { exact: true }).waitFor();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        `${base}/ada-example/private-cv`
      );
      const menu = page.locator(".dashboard-preset-menu");
      await menu.locator("summary").click();
      const popupPromise = page.waitForEvent("popup");
      await menu.getByRole("menuitem", { name: "ATS (TXT)", exact: true }).click();
      const popup = await popupPromise;
      assert.equal(new URL(popup.url()).pathname, "/api/resume/export/text");
      assert.equal(new URL(popup.url()).searchParams.get("personSlug"), "ada-example");
      assert.equal(new URL(popup.url()).searchParams.get("publicId"), "private-cv");
      await popup.close();
      await menu.locator("summary").click();
      await menu.getByRole("menuitem", { name: "Unpublish", exact: true }).click();
      await page.getByRole("button", { name: "Publish", exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Copy LiveCV link", exact: true }).count(), 0);
      await menu.locator("summary").click();
      await menu
        .getByRole("menuitem", { name: "Delete LiveCV version: Updated designer", exact: true })
        .click();
      const deletion = page.getByRole("dialog", { name: "Delete LiveCV version", exact: true });
      async function waitForDeleteDialog() {
        await deletion.waitFor();
        await deletion.evaluate(async (dialog) => {
          await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
        });
      }
      await waitForDeleteDialog();
      await deletion.getByRole("button", { name: "Cancel", exact: true }).click();
      await deletion.waitFor({ state: "hidden" });
      assert.equal(requests.filter((r) => r.method === "DELETE").length, 0);
      await menu.locator("summary").click();
      await menu
        .getByRole("menuitem", { name: "Delete LiveCV version: Updated designer", exact: true })
        .click();
      await waitForDeleteDialog();
      await deletion.getByRole("button", { name: "Delete", exact: true }).click();
      await page
        .locator(".dashboard-library-item")
        .filter({ hasText: "Updated designer" })
        .waitFor({ state: "detached" });
      assert.equal(requests.filter((r) => r.method === "DELETE").length, 1);
      await page.locator(".dashboard-library__detail").getByRole("heading", { name: "Published designer" }).waitFor();
      await page.locator('input[type="file"]').setInputFiles({
        name: "backup.yaml",
        mimeType: "text/yaml",
        buffer: Buffer.from("test: fixture")
      });
      const transfer = page.getByRole("dialog", { name: "Import data", exact: true });
      await transfer.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.goto(base);
      await page.getByRole("progressbar", { name: "Experience Base completeness" }).waitFor();
      const filters = page.getByRole("group", { name: "Filter LiveCV versions" });
      await filters.getByRole("button", { name: "Private", exact: true }).focus();
      await page.keyboard.press("Space");
      // The filter applies inside a view transition (one frame later), so wait for the list.
      await page.waitForFunction((count) => document.querySelectorAll(".dashboard-library-item").length === count, 2);
      await filters.getByRole("button", { name: "All", exact: true }).focus();
      await page.keyboard.press("Enter");
      // The filter applies inside a view transition (one frame later), so wait for the list.
      await page.waitForFunction((count) => document.querySelectorAll(".dashboard-library-item").length === count, 3);
      assert.equal(
        await filters
          .getByRole("button", { name: "All", exact: true })
          .evaluate((element) => getComputedStyle(element).outlineStyle),
        "solid"
      );
      await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
      await page.route("**/api/resume/presets", (route) =>
        route.fulfill({
          json: {
            ok: true,
            preset: {
              ...fixture.presets[1],
              id: "created",
              title: route.request().postDataJSON().title
            }
          }
        })
      );
      await page.getByRole("button", { name: "Create LiveCV", exact: true }).first().click();
      const create = page.getByRole("dialog", { name: "Create LiveCV", exact: true });
      await create.getByLabel("LiveCV name", { exact: true }).fill("New opportunity");
      await create.getByRole("button", { name: "Create LiveCV", exact: true }).click();
      await page
        .locator(".dashboard-library-item")
        .filter({ hasText: "New opportunity" })
        .waitFor();
      assert.equal(
        await page.locator(".dashboard-library__detail").getByRole("heading", { name: "New opportunity" }).count(),
        1,
        "A newly saved CV becomes the selected preview"
      );
      await page.goto(base);
      await page.getByRole("progressbar", { name: "Experience Base completeness" }).waitFor();
      await page.screenshot({ path: path.join(output, "desktop-dark.png"), fullPage: true });
      for (const theme of ["dark", "light"]) {
        await page.evaluate((theme) => (document.documentElement.dataset.appTheme = theme), theme);
        if (theme === "light")
          await page.screenshot({ path: path.join(output, "desktop-light.png"), fullPage: true });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator(".dashboard-library__actions").getByRole("button", { name: "Open LiveCV", exact: true }).click();
        const mobilePreview = page.getByRole("dialog", { name: "LiveCV version preview", exact: true });
        await mobilePreview.getByRole("button", { name: "Polski", exact: true }).click();
        const languageButton = await mobilePreview
          .getByRole("button", { name: "Polski", exact: true })
          .boundingBox();
        assert.ok(
          languageButton.height >= 24,
          "Mobile CV controls stay readable without shrinking the entire document"
        );
        await page.keyboard.press("Escape");
        await mobilePreview.waitFor({ state: "hidden" });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: path.join(output, `mobile-${theme}.png`), fullPage: true });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
          "No page-level horizontal overflow"
        );
        await page.setViewportSize({ width: 1440, height: 1100 });
      }
      await page.goto(`${base}/?pl-default`);
      await page.getByRole("progressbar", { name: "Experience Base completeness" }).waitFor();
      await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
      await editSelectionFromSettings();
      await edit.locator("input:not([type])").first().fill("Renamed English CV");
      await edit.getByRole("button", { name: "Save LiveCV", exact: true }).click();
      await page.locator(".dashboard-library-item").filter({ hasText: "Renamed English CV" }).waitFor();
      assert.deepEqual(requests.at(-1).body.selection, { ...fixture.presets[1].selection, summary: [1] });
      assert.equal(requests.at(-1).body.documentId, "document-en", "Renaming retains the preset's source document");
      assert.equal(requests.at(-1).body.defaultLocale, "en", "Renaming retains the preset's language");

      let creationBody;
      await page.route("**/api/resume/presets", (route) => {
        creationBody = route.request().postDataJSON();
        return route.fulfill({ json: { ok: true, preset: { ...fixture.presets[1], id: "created-pl", title: creationBody.title } } });
      });
      await page.getByRole("button", { name: "Create LiveCV", exact: true }).first().click();
      await create.locator("input:not([type])").first().fill("New Polish CV");
      await create.getByRole("button", { name: "Create LiveCV", exact: true }).click();
      await page.locator(".dashboard-library-item").filter({ hasText: "New Polish CV" }).waitFor();
      assert.equal(creationBody.documentId, "document-pl");
      assert.equal(creationBody.defaultLocale, "pl");
      assert.deepEqual(creationBody.selection.summary, [0]);

      await page.goto(`${base}/?pl-default&missing-source`);
      await page.getByRole("progressbar", { name: "Experience Base completeness" }).waitFor();
      await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
      const requestCount = requests.length;
      await editSelectionFromSettings();
      await page.getByText("The Experience Base for this LiveCV version is unavailable. Reload the page to try again.", { exact: true }).waitFor();
      assert.equal(await edit.count(), 0, "Missing sources must not fall back to the account default");
      assert.equal(requests.length, requestCount);

      await page.goto(`${base}/?linked-blank`);
      await page.getByRole("progressbar", { name: "Experience Base completeness" }).waitFor();
      await preview.getByText("Linked-only role", { exact: true }).waitFor();
      await page.locator(".dashboard-library__actions").getByRole("button", { name: "Open LiveCV", exact: true }).click();
      const linkedPreview = page.getByRole("dialog", { name: "LiveCV version preview", exact: true });
      await linkedPreview.getByRole("button", { name: "Polski", exact: true }).click();
      await linkedPreview.getByText("Projektantka", { exact: true }).waitFor();
      assert.doesNotMatch(await linkedPreview.innerText(), /Beta Company|Linked-only role/);
      await page.keyboard.press("Escape");

      await page.goto(`${base}/?restricted&empty`);
      await page.getByText("Start with your Experience Base", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Import", exact: true }).count(), 0);
      assert.equal(
        await page.getByRole("button", { name: "Create LiveCV", exact: true }).count(),
        0,
        "CV creation is not offered until an Experience Base exists"
      );
      await page.route("**/api/resume/languages?withDocuments=true", (route) =>
        route.fulfill({ json: { ok: true, languages: fixture.languageRows } })
      );
      await page.route("**/api/resume/document?locale=*", (route) => {
        const locale = new URL(route.request().url()).searchParams.get("locale");
        return route.fulfill({
          json: {
            ok: true,
            actor: { userId: "owner", displayName: "Ada Example", role: "user" },
            document: fixture.documents.find((doc) => doc.locale === locale),
            revisions: []
          }
        });
      });
      await page.goto(`${base}/?editor`);
      await page.getByLabel("First name", { exact: true }).waitFor();
      await page.waitForFunction(() =>
        [...document.querySelectorAll("input")].some((input) => input.value === "Ada")
      );
      const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumb" });
      assert.equal(
        await breadcrumbs.getByRole("link", { name: "Dashboard" }).getAttribute("href"),
        "/dashboard"
      );
      assert.equal(await breadcrumbs.locator('[aria-current="page"]').innerText(), "Experience Base");
      await page.getByLabel("First name", { exact: true }).fill("Ada edited");
      const localeButtons = page.locator(".locale-tab-strip");
      await localeButtons.getByRole("tab", { name: "PL", exact: true }).click();
      // The accessible name also announces default status and unsaved changes.
      await localeButtons.getByRole("tab", { name: /^EN\b/ }).click();
      assert.equal(
        await page.getByLabel("First name", { exact: true }).inputValue(),
        "Ada edited",
        "Breadcrumbs must not disturb locale buffers"
      );
      await page.screenshot({ path: path.join(output, "editor-desktop.png"), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: path.join(output, "editor-mobile.png"), fullPage: true });
      assert.equal(await breadcrumbs.isVisible(), true);
      const progressWrites = [];
      await page.route("**/api/resume/onboarding", (route) => {
        const body = route.request().postDataJSON();
        progressWrites.push(body);
        return route.fulfill({ json: { state: { ...body, first_preset_id: null } } });
      });
      for (const polish of [false, true]) {
        await page.setViewportSize(polish ? { width: 390, height: 844 } : { width: 1440, height: 1100 });
        await page.goto(`${base}/?editor&onboarding=12${polish ? "&pl" : ""}`);
        const clause = page.getByRole("button", { name: polish ? "Wstaw standardową angielską klauzulę" : "Use standard EN wording", exact: true });
        await clause.waitFor();
        assert.equal(await page.locator("#onboarding-title").innerText(), polish ? "Klauzula RODO" : "GDPR clause");
        for (const theme of ["dark", "light"]) {
          await page.evaluate((value) => document.documentElement.dataset.appTheme = value, theme);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          await page.screenshot({ path: path.join(output, `onboarding-${polish ? "pl-mobile" : "en-desktop"}-${theme}.png`), fullPage: true });
        }
        await clause.focus();
        assert.equal(await clause.evaluate((element) => element === document.activeElement), true);
        // Optional steps read Skip while empty and Continue once filled (design review 2026-12-03).
        await page.getByRole("button", { name: polish ? /^(Pomiń|Dalej)$/ : /^(Skip|Continue)$/ }).click();
        await page.getByRole("heading", { name: polish ? "Sprawdź swoje pierwsze LiveCV" : "Review your first LiveCV", exact: true }).waitFor();
        assert.equal(progressWrites.at(-1).step, 13);
        await page.getByRole("button", { name: polish ? "Dalej" : "Continue", exact: true }).click();
        await page.getByRole("heading", { name: polish ? "Czy chcesz opublikować swoje pierwsze LiveCV?" : "Publish your first LiveCV?", exact: true }).waitFor();
        assert.equal(progressWrites.at(-1).step, 14);
        await page.getByRole("button", { name: polish ? "Wstecz" : "Back", exact: true }).click();
        await page.getByRole("heading", { name: polish ? "Sprawdź swoje pierwsze LiveCV" : "Review your first LiveCV", exact: true }).waitFor();
        assert.equal(progressWrites.at(-1).step, 13);
      }
      assert.deepEqual(errors, []);
    });
  }
);

test(
  "post-onboarding walkthroughs replay without saving or publishing (PL mobile, EN desktop)",
  { skip: process.env.WALKTHROUGH_BROWSER_TEST !== "1", timeout: 120000 },
  async () => withDashboardBrowser(async (browser, base, output) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
    page.setDefaultTimeout(7500);
    const writes = [];
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/**", (route) => {
      if (route.request().method() !== "GET") writes.push(route.request().url());
      return route.fulfill({ json: {}, status: 501 });
    });

    await page.goto(base);
    await page.getByRole("progressbar", { name: "Experience Base completeness" }).waitFor();
    assert.equal(await page.getByTestId("walkthrough-tooltip").count(), 0, "walkthroughs never auto-start on Dashboard");
    await page.getByRole("button", { name: "How to publish a LiveCV" }).click();
    const tip = page.getByTestId("walkthrough-tooltip");
    await tip.getByRole("heading", { name: "Start with a private version" }).waitFor();
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "How to publish a LiveCV");

    await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
    await page.getByRole("button", { name: "How to publish a LiveCV" }).click();
    const publish = page.getByRole("dialog", { name: "Publish LiveCV version", exact: true });
    await tip.getByRole("heading", { name: "Choose public languages" }).waitFor();
    await tip.getByRole("button", { name: "Next", exact: true }).focus();
    await page.keyboard.press("Tab");
    assert.equal(await tip.evaluate((element) => element.contains(document.activeElement)), true);
    assert.equal(await publish.getByRole("button", { name: "Publish", exact: true }).isDisabled(), true);
    await tip.getByRole("button", { name: "Next", exact: true }).click();
    await tip.getByRole("heading", { name: "Check who can open the link" }).waitFor();
    await tip.getByRole("button", { name: "Back", exact: true }).click();
    await tip.getByRole("heading", { name: "Choose public languages" }).waitFor();
    await tip.getByRole("button", { name: "Next", exact: true }).click();
    await tip.getByRole("button", { name: "Next", exact: true }).click();
    await tip.getByRole("heading", { name: "Publish when you are ready" }).waitFor();
    await tip.getByRole("button", { name: "Done", exact: true }).click();
    await tip.waitFor({ state: "hidden" });
    assert.equal(await publish.isVisible(), true);
    assert.equal(await publish.getByRole("button", { name: "Publish", exact: true }).isEnabled(), true);
    await publish.getByRole("button", { name: "Cancel", exact: true }).click();
    await publish.waitFor({ state: "hidden" });

    await page.locator(".dashboard-library-item").filter({ hasText: "Published designer" }).click();
    await page.getByRole("button", { name: "How to change the look of a LiveCV" }).click();
    const versionEditor = page.getByRole("dialog", { name: "Edit LiveCV version", exact: true });
    await tip.getByRole("heading", { name: "Choose a template" }).waitFor();
    await tip.getByRole("button", { name: "Next", exact: true }).click();
    await tip.getByRole("heading", { name: "Choose an accent color" }).waitFor();
    await tip.getByRole("button", { name: "Next", exact: true }).click();
    await tip.getByText(/Update LiveCV.*existing public link/).waitFor();
    assert.equal(await versionEditor.getByRole("button", { name: "Update LiveCV", exact: true }).isDisabled(), true);
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "hidden" });
    assert.equal(await versionEditor.isVisible(), true, "Escape stops the walkthrough before closing the editor");
    await versionEditor.getByRole("button", { name: "Cancel", exact: true }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/?pl`);
    await page.evaluate(() => { document.documentElement.dataset.appTheme = "light"; });
    await page.getByRole("progressbar", { name: "Kompletność Bazy doświadczeń" }).waitFor();
    await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
    await page.getByRole("button", { name: "Jak opublikować LiveCV", exact: true }).click();
    const mobilePublish = page.getByRole("dialog", { name: "Opublikuj wersję LiveCV", exact: true });
    for (const [index, title] of ["Wybierz publiczne języki", "Sprawdź, kto może otworzyć link", "Opublikuj, gdy wszystko jest gotowe"].entries()) {
      await tip.getByRole("heading", { name: title }).waitFor();
      const bounds = await tip.boundingBox();
      assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= 391, "dialog tooltip fits on a phone");
      await tip.getByRole("button", { name: index === 2 ? "Gotowe" : "Dalej", exact: true }).click();
    }
    await tip.waitFor({ state: "hidden" });
    await mobilePublish.getByRole("button", { name: "Anuluj", exact: true }).click();
    await mobilePublish.waitFor({ state: "hidden" });
    const editorGuideLink = page.getByRole("link", { name: "Jak zaktualizować Bazę doświadczeń" });
    assert.match(await editorGuideLink.getAttribute("href"), /\/master-resume\?.*guide=experience/);
    const fixture = await page.evaluate(() => window.dashboardFixture);
    await page.route("**/api/resume/languages?withDocuments=true", (route) =>
      route.fulfill({ json: { ok: true, languages: fixture.languageRows } })
    );
    await page.route("**/api/resume/document?locale=*", (route) => {
      const language = new URL(route.request().url()).searchParams.get("locale");
      return route.fulfill({ json: {
        ok: true,
        actor: { userId: "owner", displayName: "Ada Example", role: "user" },
        document: fixture.documents.find((doc) => doc.locale === language),
        revisions: []
      } });
    });
    // The fixture renders the real editor at ?editor instead of the authenticated App Router URL.
    await page.goto(`${base}/?editor&pl&guide=experience`);
    for (const [index, title] of ["Wybierz język treści", "Otwórz sekcję", "Zmień potrzebne dane", "Zapisz w Bazie doświadczeń"].entries()) {
      await tip.getByRole("heading", { name: title }).waitFor();
      const bounds = await tip.boundingBox();
      assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= 391, "tooltip fits a phone-width viewport");
      if (index === 0) await page.screenshot({ path: path.join(output, "walkthrough-mobile-pl.png") });
      await tip.getByRole("button", { name: index === 3 ? "Gotowe" : "Dalej", exact: true }).click();
    }
    await tip.waitFor({ state: "hidden" });
    assert.equal(new URL(page.url()).searchParams.has("guide"), false, "used guide URL is cleared");
    await page.getByRole("button", { name: "Jak zaktualizować Bazę doświadczeń" }).click();
    await tip.getByRole("heading", { name: "Wybierz język treści" }).waitFor();
    await tip.getByRole("button", { name: "Zakończ przewodnik" }).click();
    await tip.waitFor({ state: "hidden" });
    assert.deepEqual(writes, [], "none of the guides creates, saves, or publishes anything");
    assert.deepEqual(errors, []);
  })
);
