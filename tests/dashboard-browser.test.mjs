import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { browserFixture } from "./helpers/browser-fixture.mjs";

test(
  "dashboard browser regression (isolated data/API, real renderer)",
  { skip: process.env.DASHBOARD_BROWSER_TEST !== "1", timeout: 120000 },
  async (t) => {
    const { chromium } = await import("playwright");
    const { server, output, base } = await browserFixture("dashboard-browser");
    let browser;
    try {
      browser = await chromium.launch({ headless: true, ignoreDefaultArgs: ["--hide-scrollbars"] });
      const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      page.setDefaultTimeout(8000);
      async function editSelectionFromSettings() {
        const settings = page.locator(".dashboard-preset-menu");
        await settings.locator("summary").click();
        await settings.getByRole("menuitem", { name: "Edit", exact: true }).click();
      }
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      let sheetWorkers = 0;
      page.on("worker", () => sheetWorkers++);
      await t.test("the print sheet keeps desktop columns on one A4 page", async () => {
        const { PDFParse } = await import("pdf-parse");
        await page.goto(`${base}/?print`);
        const root = page.locator(".resume-view-page");
        await root.evaluate((el) => el.classList.add("resume-print-faithful"));
        await page.evaluate(() => document.fonts.ready);
        const columns = () => page.locator(".layout").evaluate((el) =>
          getComputedStyle(el).gridTemplateColumns.split(" ").map(value => Math.round(parseFloat(value))));
        const desktop = await columns();
        await page.emulateMedia({ media: "print" });
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 900 });
          const data = await page.pdf({ preferCSSPageSize: true, printBackground: true, path: path.join(output, `print-${width}.pdf`) });
          const pdf = new PDFParse({ data });
          try {
            const text = await pdf.getText();
            assert.equal(text.total, 1);
            // zoom rounds computed track sizes, so allow 1px either way.
            const printed = await columns();
            assert.equal(printed.length, desktop.length);
            printed.forEach((value, i) => assert.ok(Math.abs(value - desktop[i]) <= 1, `column ${i}: ${value}px vs desktop ${desktop[i]}px`));
            assert.match(text.text, /Selected profile/);
          } finally {
            await pdf.destroy();
          }
        }
      });
      await page.emulateMedia({ media: "screen" });
      await t.test("the Personal Hub sheet settles when a classic scrollbar just fits", async () => {
        await page.setViewportSize({ width: 1440, height: 1100 });
        await page.goto(`${base}/?hub`);
        await page.frameLocator("iframe").locator(".resume").waitFor();
        await page.locator(".resume-preview-frame").evaluate(el => el.style.height = "415px");
        const widths = await page.locator(".a4-sheet__page").evaluate(async el => {
          const values = [];
          for (let i = 0; i < 16; i++) {
            await new Promise(requestAnimationFrame);
            values.push(el.clientWidth);
          }
          return values.slice(-8);
        });
        assert.equal(new Set(widths).size, 1, widths.join(","));
      });
      await t.test("inline and enlarged editor previews keep A4 pages and allow zoom on phones", async () => {
        await page.setViewportSize({ width: 800, height: 1000 });
        await page.goto(`${base}/?expanded`);
        const sheet = page.locator(".resume-editor-preview-modal__sheet");
        const summary = sheet.frameLocator("iframe").locator(".cv-paper").getByText("Selected profile");
        await summary.waitFor();
        await page.frameLocator(".resume-editor-preview-frame iframe").locator(".cv-paper").getByText("Selected profile").waitFor();
        const font = await summary.evaluate(el => parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM().a);
        const scale = await sheet.locator("iframe").evaluate(el => el.getBoundingClientRect().width / el.offsetWidth);
        assert.ok(font * scale >= 14, `effective font ${font * scale}px`);
        assert.ok(await sheet.evaluate(el => el.scrollWidth > el.clientWidth));
        await page.getByRole("button", { name: "Fit to width" }).click();
        await page.waitForFunction(() => {
          const el = document.querySelector(".resume-editor-preview-modal__sheet");
          return el.scrollWidth === el.clientWidth;
        });
        await page.getByRole("button", { name: "Actual size" }).click();
        assert.ok(await sheet.evaluate(el => el.scrollWidth > el.clientWidth));

        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("button", { name: "Fit to width" }).click();
        await summary.waitFor();
        assert.ok(await sheet.evaluate(el => el.scrollWidth === el.clientWidth));
      });
      await page.setViewportSize({ width: 1440, height: 1100 });
      await page.goto(`${base}/?pl&invalid-preset-source`);
      await page.locator(".dashboard-library-item").filter({ hasText: "Private designer" }).click();
      const invalidSourceMenu = page.locator(".dashboard-preset-menu");
      await invalidSourceMenu.locator("summary").click();
      await invalidSourceMenu.getByRole("menuitem", { name: "Edytuj", exact: true }).click();
      await page.getByText("Nie udało się odczytać Bazy doświadczeń. Otwórz edytor i sprawdź dane.", { exact: true }).waitFor();
      assert.equal(await page.getByRole("dialog").count(), 0, "editing does not open when the source is invalid");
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
          .frameLocator("iframe")
          .locator(
            '[data-cv-text-size="large"][data-cv-density="compact"][data-cv-header-photo="off"]'
          )
          .count(),
        1
      );
      await preview.frameLocator("iframe").locator(".cv-paper").first().waitFor();
      assert.equal(await preview.frameLocator("iframe").locator(".cv-paper").count(), 1);
      assert.doesNotMatch(
        await preview.frameLocator("iframe").locator("body").innerText(),
        /UNSELECTED|PRIVATE COMPANY|PRIVATE SKILL|Private role/
      );
      assert.equal(
        await preview.locator("iframe").getAttribute("tabindex"),
        "-1",
        "The detail sheet is a picture of the CV; its controls live in the preview dialog"
      );
      assert.equal(
        await preview.frameLocator("iframe").locator(".dashboard-thumb__page").evaluate((element) => element.inert),
        true
      );
      await page.evaluate(() => {
        const start = document.startViewTransition.bind(document);
        document.startViewTransition = (update) => start(async () => {
          await update();
          const frame = document.querySelector(".dashboard-preset-preview iframe");
          window.sheetCaptured = Boolean(frame?.contentDocument?.querySelector(".cv-paper, .summary-text") &&
            frame.getBoundingClientRect().width && getComputedStyle(frame).visibility === "visible");
        });
      });
      const thumbnailWorkers = sheetWorkers;
      const previewStart = Date.now();
      await actionBar.getByRole("button", { name: "Open LiveCV", exact: true }).click();
      const expanded = page.getByRole("dialog", { name: "LiveCV version preview", exact: true });
      await expanded.waitFor();
      assert.equal(await expanded.frameLocator("iframe").locator('[data-cv-density="compact"]').count(), 1);
      const firstPage = expanded.frameLocator("iframe").locator(".cv-paper").first();
      await firstPage.waitFor();
      console.log("Dashboard preview ms", Date.now() - previewStart, "new workers", sheetWorkers - thumbnailWorkers);
      assert.equal(sheetWorkers, thumbnailWorkers, "reuse the thumbnail layout when expanding the same CV");
      const bounds = await firstPage.boundingBox();
      assert.ok(Math.abs(bounds.width / bounds.height - 210 / 297) < 0.002);
      await page.waitForFunction(() => window.sheetCaptured !== undefined);
      assert.equal(await page.evaluate(() => window.sheetCaptured), true, "transition captured an empty sheet");
      assert.match(await expanded.getByRole("link", { name: "PDF", exact: true }).getAttribute("href"), /&mode=template/);
      await expanded.getByRole("button", { name: "Polski", exact: true }).click();
      await expanded.frameLocator("iframe").locator(".cv-paper").getByText("Projektantka", { exact: true }).waitFor();
      assert.ok(sheetWorkers > thumbnailWorkers, "a different language needs its own layout");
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
      const publishFailures = ["offline", "non-json", "api"];
      const unpublishFailures = ["offline", "non-json"];
      const deleteFailures = ["offline", "non-json", "api"];
      const expectFailure = async (message) => {
        await page.getByText(message, { exact: true }).waitFor();
        // Native dialogs make the background inert. Let the toast expire in that case.
        if (!await page.locator("dialog:modal").count()) {
          await page.getByRole("button", { name: "Close notification" }).click();
        }
        await page.getByText(message, { exact: true }).waitFor({ state: "hidden" });
      };
      await page.route("**/api/resume/presets/**", async (route) => {
        const request = route.request();
        const body = request.postDataJSON();
        requests.push({ url: request.url(), method: request.method(), body });
        const action = request.url().split("/").at(-1);
        const failure = action === "publish" ? publishFailures.shift()
          : action === "unpublish" ? unpublishFailures.shift()
          : request.method() === "DELETE" ? deleteFailures.shift() : undefined;
        if (failure === "offline") return route.abort("internetdisconnected");
        if (failure === "non-json") return route.fulfill({ status: 500, contentType: "text/html", body: "<h1>Unavailable</h1>" });
        if (failure === "api") {
          return route.fulfill({
            status: 500,
            json: { error: action === "publish" ? "Temporary publish failure" : "Temporary delete failure" }
          });
        }
        if (action === "publish") saved = { ...saved, is_public: true, canonical_public_path: "/ada-example/private-cv" };
        else if (action === "unpublish") saved = { ...saved, is_public: false };
        else if (request.method() === "PATCH")
          saved = { ...saved, title: body.title, selection: body.selection, style_settings: body.styleSettings };
        await route.fulfill({ json: { ok: true, preset: saved } });
      });
      const visibilityFilters = page.getByRole("group", { name: "Filter LiveCV versions" });
      await visibilityFilters.getByRole("button", { name: "Public", exact: true }).click();
      // The filter applies inside a view transition, so the list updates after the click resolves.
      await page.locator(".dashboard-library-item").nth(1).waitFor({ state: "detached" });
      assert.equal(await page.locator(".dashboard-library-item").count(), 1);
      assert.equal(
        await actionBar.count(),
        0,
        "Filtering out the selected private CV must not silently retarget actions to another CV"
      );
      const detailTitle = page.locator("#dashboard-detail-title").getByText("Private designer", { exact: true });
      await visibilityFilters.getByRole("button", { name: "All", exact: true }).click();
      await detailTitle.waitFor();
      await search.fill("Published designer");
      await page.getByText("No LiveCV selected", { exact: true }).waitFor();
      await search.clear();
      await detailTitle.waitFor();
      assert.deepEqual(requests, [], "Filtering and searching never persist a change");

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
      const single = styleEdit.getByRole("button", { name: "One column" });
      assert.equal(await styleEdit.getByRole("button", { name: "Two columns" }).getAttribute("aria-pressed"), "true");
      await single.focus();
      await page.keyboard.press("Space");
      await styleEdit.locator(".dashboard-preset-style select").selectOption("signal-grid");
      assert.equal(await single.getAttribute("aria-pressed"), "true");
      await styleEdit.getByRole("button", { name: "Save LiveCV", exact: true }).click();
      await styleEdit.waitFor({ state: "hidden" });
      assert.equal(requests.at(-1).body.styleSettings.template, "signal-grid", "an explicit style edit must save a preset-owned style");
      assert.equal(requests.at(-1).body.styleSettings.columns, 1);
      await editSelectionFromSettings();
      assert.equal(await single.getAttribute("aria-pressed"), "true");
      await styleEdit.getByRole("button", { name: "Two columns" }).click();
      await styleEdit.getByRole("button", { name: "Save LiveCV", exact: true }).click();
      await styleEdit.waitFor({ state: "hidden" });
      assert.equal(requests.at(-1).body.styleSettings.columns, 2);
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      const publish = page.getByRole("dialog", { name: "Publish LiveCV version", exact: true });
      for (const message of ["LiveCV version publish failed.", "LiveCV version publish failed.", "Temporary publish failure"]) {
        await publish.getByRole("button", { name: "Publish", exact: true }).click();
        await expectFailure(message);
        assert.equal(await publish.isVisible(), true, "Failed publish keeps the dialog and choices");
      }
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
      for (let attempt = 0; attempt < 2; attempt++) {
        await menu.locator("summary").click();
        await menu.getByRole("menuitem", { name: "Unpublish", exact: true }).click();
        await expectFailure("LiveCV version unpublish failed.");
        assert.equal(await page.getByRole("button", { name: "Copy LiveCV link", exact: true }).isVisible(), true);
      }
      await menu.locator("summary").click();
      await menu.getByRole("menuitem", { name: "Unpublish", exact: true }).click();
      await page.getByRole("button", { name: "Publish", exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Copy LiveCV link", exact: true }).count(), 0);
      await menu.locator("summary").click();
      await menu
        .getByRole("menuitem", { name: "Delete LiveCV version: Updated designer", exact: true })
        .click();
      const deletion = page.getByRole("dialog", { name: "Delete LiveCV version", exact: true });
      await deletion.getByRole("button", { name: "Cancel", exact: true }).click();
      assert.equal(requests.filter((r) => r.method === "DELETE").length, 0);
      await menu.locator("summary").click();
      await menu
        .getByRole("menuitem", { name: "Delete LiveCV version: Updated designer", exact: true })
        .click();
      for (const message of ["LiveCV version delete failed.", "LiveCV version delete failed.", "Temporary delete failure"]) {
        await deletion.getByRole("button", { name: "Delete", exact: true }).click();
        await expectFailure(message);
        assert.equal(await deletion.isVisible(), true, "Failed delete keeps the confirmation open");
        assert.equal(await deletion.getByRole("button", { name: "Delete", exact: true }).isEnabled(), true);
      }
      await deletion.getByRole("button", { name: "Delete", exact: true }).click();
      await page
        .locator(".dashboard-library-item")
        .filter({ hasText: "Updated designer" })
        .waitFor({ state: "detached" });
      await deletion.waitFor({ state: "hidden" });
      assert.equal(requests.filter((r) => r.method === "DELETE").length, 4);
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
      assert.equal(await create.getByRole("button", { name: "Two columns" }).getAttribute("aria-pressed"), "true");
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
        await mobilePreview.waitFor();
        const layout = mobilePreview.frameLocator("iframe").locator(".cv-paper").first();
        await layout.waitFor();
        const paper = await layout.boundingBox();
        assert.ok(Math.abs(paper.width / paper.height - 210 / 297) < 0.002);
        assert.ok(await mobilePreview.evaluate(el => el.scrollWidth <= el.clientWidth), "No horizontal scrolling");
        const pdfLink = mobilePreview.getByRole("link", { name: "PDF", exact: true });
        const phonePdf = await pdfLink.getAttribute("href");
        assert.ok(phonePdf);
        await page.setViewportSize({ width: 768, height: 900 });
        await mobilePreview.frameLocator("iframe").locator(".cv-paper").first().waitFor();
        assert.equal(await pdfLink.getAttribute("href"), phonePdf);
        await page.setViewportSize({ width: 767, height: 900 });
        await layout.waitFor();
        await page.setViewportSize({ width: 390, height: 844 });
        await mobilePreview.getByRole("button", { name: "Polski", exact: true }).click();
        const languageButton = await mobilePreview
          .getByRole("button", { name: "Polski", exact: true })
          .boundingBox();
        assert.ok(
          languageButton.height >= 24,
          "Mobile CV controls stay readable above the scaled document"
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
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${base}/?pl`);
      await page.getByRole("button", { name: "Utwórz LiveCV", exact: true }).first().click();
      const columns = page.getByRole("group", { name: "Układ CV" });
      for (const [theme, label] of [["dark", "Jedna kolumna"], ["light", "Dwie kolumny"]]) {
        await page.evaluate(theme => document.documentElement.dataset.appTheme = theme, theme);
        const choice = columns.getByRole("button", { name: label });
        await choice.click();
        assert.equal(await choice.getAttribute("aria-pressed"), "true");
        assert.ok(await columns.evaluate(el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth));
      }
      await page.setViewportSize({ width: 1440, height: 1100 });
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
      await preview.frameLocator("iframe").getByText("Linked-only role", { exact: true }).waitFor();
      await page.locator(".dashboard-library__actions").getByRole("button", { name: "Open LiveCV", exact: true }).click();
      const linkedPreview = page.getByRole("dialog", { name: "LiveCV version preview", exact: true });
      await linkedPreview.getByRole("button", { name: "Polski", exact: true }).click();
      await linkedPreview.frameLocator("iframe").getByText("Projektantka", { exact: true }).waitFor();
      assert.doesNotMatch(await linkedPreview.frameLocator("iframe").locator("body").innerText(), /Beta Company|Linked-only role/);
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
      await page.getByRole("tab", { name: "Style", exact: true }).click();
      const stylePanel = page.locator(".resume-editor-style-panel");
      await stylePanel.getByRole("button", { name: "One column" }).click();
      await stylePanel.getByRole("combobox").selectOption("riso");
      assert.equal(await stylePanel.getByRole("button", { name: "One column" }).getAttribute("aria-pressed"), "true");
      await page.getByRole("tab", { name: "Preview", exact: true }).click();
      await page.frameLocator(".resume-editor-preview iframe").locator('[data-cv-template="riso"][data-cv-columns="1"]').waitFor();
      await page.getByLabel("First name", { exact: true }).fill("Ada edited");
      const localeButtons = page.locator(".locale-tab-strip");
      await localeButtons.getByRole("tab", { name: /^PL\b/ }).click();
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
      // Dispatch a real input event within the collapse delay, even on a slow CI machine.
      await page.locator("#resume-editor-section-select").selectOption("skills");
      await page.locator(".resume-human-editor__section").getByRole("button", { name: "Remove", exact: true }).first().click();
      const confirmation = page.getByRole("dialog", { name: "Confirm removal" });
      await confirmation.getByRole("button", { name: "Remove", exact: true }).evaluate(async button => {
        button.click();
        await Promise.resolve();
        const field = document.querySelectorAll('input[aria-label="Skill"]')[1];
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, "Fresh edit");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
      const skills = page.locator('input[aria-label="Skill"]');
      await skills.nth(1).waitFor({ state: "detached" });
      assert.equal(await skills.first().inputValue(), "Fresh edit");
      await confirmation.waitFor({ state: "hidden" });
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
          await page.locator(".onboarding__card").evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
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
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.close(resolve));
    }
  }
);

test(
  "post-onboarding walkthroughs replay without saving or publishing (PL mobile, EN desktop)",
  { skip: process.env.WALKTHROUGH_BROWSER_TEST !== "1", timeout: 240000 },
  async () => {
    const { chromium } = await import("playwright");
    const { server, output, base } = await browserFixture("dashboard-browser");
    let browser;
    try {
      browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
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
      await page.getByRole("button", { name: "All interactive guides", exact: true }).click();
      const catalog = page.getByRole("dialog", { name: "Interactive guides" });
      await catalog.getByRole("button", { name: "How to create a tailored LiveCV", exact: true }).click();
      const createTip = page.getByTestId("walkthrough-tooltip");
      await createTip.getByRole("heading", { name: "Name the new LiveCV" }).waitFor();
      const createDialog = page.getByRole("dialog", { name: "Create LiveCV", exact: true });
      assert.equal(await createDialog.getByRole("button", { name: "Create LiveCV", exact: true }).isDisabled(), true);
      await page.keyboard.press("Escape");
      await createTip.waitFor({ state: "hidden" });
      await createDialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await createDialog.waitFor({ state: "hidden" });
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
      await tip.getByRole("heading", { name: "Choose one or two columns" }).waitFor();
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
          revisions: page.url().includes("history-revisions") ? [
            { id: "rev-2", revision_number: 2, change_note: "Updated", created_at: "2026-12-20T12:00:00Z" },
            { id: "rev-1", revision_number: 1, change_note: "Original", created_at: "2026-12-19T12:00:00Z" },
          ] : []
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
      // Every new guide is available from the persistent header launcher. Test both
      // desktop/EN and compact/PL without allowing mutations.
      async function runCatalogGuide(label, title, steps, helpLabel, catalogTitle, nextLabel, doneLabel) {
        await page.getByRole("button", { name: helpLabel, exact: true }).click();
        const dialog = page.getByRole("dialog", { name: catalogTitle, exact: true });
        await dialog.getByRole("button", { name: label, exact: true }).click();
        await tip.getByRole("heading", { name: title, exact: true }).waitFor();
        for (let n = 0; n < steps; n++) {
          await tip.getByText(nextLabel === "Dalej" ? `Krok ${n + 1} z ${steps}` : `Step ${n + 1} of ${steps}`, { exact: true }).waitFor();
          const bounds = await tip.boundingBox();
          const size = page.viewportSize();
          assert.ok(bounds && bounds.x >= -2 && bounds.x + bounds.width <= size.width + 2, "guide fits viewport: " + label);
          await tip.getByRole("button", { name: n === steps - 1 ? doneLabel : nextLabel, exact: true }).click();
        }
        await tip.waitFor({ state: "hidden" });
      }

      for (const mobile of [false, true]) {
        await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
        const suffix = mobile ? "?pl" : "";
        const controls = mobile
          ? ["Pomoc i interaktywne przewodniki", "Interaktywne przewodniki", "Dalej", "Gotowe"]
          : ["Help and interactive guides", "Interactive guides", "Next", "Done"];

        await page.goto(base + suffix);
        await page.locator(".dashboard-library-item").filter({ hasText: "Published designer" }).click();
        await runCatalogGuide(mobile ? "Jak utworzyć dopasowane LiveCV" : "How to create a tailored LiveCV",
          mobile ? "Nazwij nowe LiveCV" : "Name the new LiveCV", 5, ...controls);
        await page.getByRole("button", { name: mobile ? "Anuluj" : "Cancel", exact: true }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        await runCatalogGuide(mobile ? "Jak zaktualizować opublikowane LiveCV" : "How to update a published LiveCV",
          mobile ? "Sprawdź wybrane treści" : "Review the selected content", 3, ...controls);
        await page.getByRole("button", { name: mobile ? "Anuluj" : "Cancel", exact: true }).click();
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        await runCatalogGuide(mobile ? "Jak udostępnić i pobrać LiveCV" : "How to share and download a LiveCV",
          mobile ? "Skopiuj link publiczny" : "Copy the public link", 3, ...controls);
        await runCatalogGuide(mobile ? "Jak zarządzać publicznym linkiem LiveCV" : "How to manage a public LiveCV link",
          mobile ? "Sprawdź status publiczny lub prywatny" : "Check published or private status", 3, ...controls);
        await runCatalogGuide(mobile ? "Jak zarządzać biblioteką LiveCV" : "How to manage the LiveCV library",
          mobile ? "Znajdź właściwą wersję" : "Find the right version", 3, ...controls);
        await page.goto(base + "/?editor" + (mobile ? "&pl" : ""));
        await page.getByRole("button", { name: mobile ? "Jak zaktualizować Bazę doświadczeń" : "How to update the Experience Base" }).waitFor();
        await runCatalogGuide(mobile ? "Jak zaimportować istniejące CV" : "How to import an existing CV",
          mobile ? "Wybierz plik CV" : "Choose your CV file", 3, ...controls);
        await runCatalogGuide(mobile ? "Jak dodać język CV" : "How to add a CV language",
          mobile ? "Otwórz zarządzanie językami" : "Open language management", 4, ...controls);
        await runCatalogGuide(mobile ? "Jak odzyskać wcześniejszą Bazę doświadczeń" : "How to recover an earlier Experience Base",
          mobile ? "Otwórz historię wersji" : "Find the revision history", 2, ...controls);
      }
      await page.goto(base);
      await page.getByRole("button", { name: "Help and interactive guides", exact: true }).click();
      await page.getByRole("dialog", { name: "Interactive guides" }).getByRole("button", { name: "How to import an existing CV", exact: true }).click();
      await page.waitForURL(/master-resume/);
      await tip.getByRole("heading", { name: "Choose your CV file" }).waitFor();
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "hidden" });
      // Same-page help must not reload the editor or discard its unsaved text.
      await page.getByLabel("First name", { exact: true }).fill("Uncommitted example");
      await runCatalogGuide("How to add a CV language", "Open language management", 4,
        "Help and interactive guides", "Interactive guides", "Next", "Done");
      assert.equal(await page.getByLabel("First name", { exact: true }).inputValue(), "Uncommitted example");
      page.once("dialog", dialog => dialog.accept()); // discard only the synthetic unsaved test value
      await page.goto(base + "/?editor&history-revisions&guide=history");
      await tip.getByRole("heading", { name: "Find the revision history" }).waitFor();
      await tip.getByRole("button", { name: "Next", exact: true }).click();
      await tip.getByRole("heading", { name: "Inspect an earlier revision" }).waitFor();
      await tip.getByRole("button", { name: "Next", exact: true }).click();
      await tip.getByRole("heading", { name: "Restore only when you are ready" }).waitFor();
      assert.equal(await page.locator('[data-walkthrough="experience-history-restore"]').isDisabled(), true);
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "hidden" });
      await page.goto(base + "/?empty&guide=create");
      await tip.getByRole("heading", { name: "Start with the Experience Base" }).waitFor();
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "hidden" });
      await page.goto(base + "/?empty&guide=library");
      await tip.getByRole("heading", { name: "Your LiveCV library is empty" }).waitFor();
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "hidden" });
      const narrow = await browser.newPage({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
      try {
        await narrow.goto(base + "/?header-help&pl");
        const help = narrow.getByRole("button", { name: "Pomoc i interaktywne przewodniki", exact: true });
        await help.waitFor();
        const headerBounds = await narrow.locator(".ocv-topbar__end").boundingBox();
        assert.ok(headerBounds.x + headerBounds.width <= 321, "header controls do not overflow at 320px");
        const helpBounds = await help.boundingBox();
        assert.ok(helpBounds.width >= 44 && helpBounds.height >= 44, "help remains a touch target");
        await help.tap();
        await narrow.getByRole("dialog", { name: "Interaktywne przewodniki", exact: true }).waitFor();
        await narrow.screenshot({path: path.join(output, "guides-catalog-mobile-pl.png")});
      } finally { await narrow.close(); }
      assert.deepEqual(writes, [], "none of the guides creates, saves, or publishes anything");
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.close(resolve));
    }
  }
);
