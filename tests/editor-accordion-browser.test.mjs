import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { readAppDictionary } from "./helpers/app-i18n.mjs";

test(
  "Experience Base and onboarding accordion (isolated data/API)",
  { skip: process.env.EDITOR_ACCORDION_BROWSER_TEST !== "1", timeout: 120000 },
  async () => {
    const require = createRequire(import.meta.url);
    const { webpack } = require("next/dist/compiled/webpack/webpack");
    const { chromium } = await import("playwright");
    const output = path.resolve("tmp/editor-accordion-browser");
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
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const base = `http://127.0.0.1:${server.address().port}`;
      await page.goto(base);
      await page.waitForFunction(() => window.dashboardFixture);
      const fixture = await page.evaluate(() => window.dashboardFixture);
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
      await page.goto(`${base}/?editor&onboarding=4`);
      const cards = page.locator("details.resume-human-editor__card--collapsible");
      const addPosition = page.getByRole("button", { name: "+ Add position", exact: true });
      await addPosition.waitFor();
      await page.waitForFunction(() => document.querySelectorAll("details.resume-human-editor__card--collapsible").length === 2);
      // Activate the second row, then add a row before any native toggle event
      // queued by the first activation can reach the editor.
      await addPosition.evaluate((add) => {
        add.parentElement.querySelectorAll("details > summary")[1].click();
        add.click();
      });
      // Allow the browser to dispatch those native events before checking the
      // final state. A transient open row is not enough.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await cards.count(), 3, "one activation adds one experience entry");
      assert.deepEqual(await cards.evaluateAll((elements) => elements.map((entry) => entry.open)), [false, false, true]);
      await cards.last().getByRole("textbox", { name: "Role", exact: true }).fill("New position");
      const openCards = () => cards.evaluateAll((elements) => elements.map((entry) => entry.open));
      const firstSummary = cards.first().locator("summary");
      await firstSummary.press("Enter");
      assert.deepEqual(await openCards(), [true, false, false], "Enter opens one card and closes its sibling");
      await firstSummary.press("Space");
      assert.deepEqual(await openCards(), [false, false, false], "Space collapses the active card");

      await page.goto(`${base}/?editor`);
      await page.getByLabel("First name", { exact: true }).waitFor();
      await page.locator(".resume-editor-nav__item").filter({ hasText: "Summary" }).click();
      const addSummary = page.getByRole("button", { name: "+ Add summary", exact: true });
      assert.equal(await cards.count(), 2);
      await addSummary.press("Enter");
      assert.deepEqual(await openCards(), [false, false, true], "keyboard Add opens a summary in the Experience Base");
      await cards.last().getByRole("textbox", { name: "Position", exact: true }).fill("New summary");

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${base}/?editor&onboarding=5&pl`);
      await page.evaluate(() => (document.documentElement.dataset.appTheme = "light"));
      const addEducation = page.getByRole("button", { name: "+ Dodaj wykształcenie", exact: true });
      await addEducation.click();
      assert.deepEqual(await openCards(), [true], "a single touch-sized viewport click opens the first education entry");
      await cards.last().getByRole("textbox", { name: "Szkoła lub uczelnia", exact: true }).fill("Przykładowa uczelnia");

      await page.goto(`${base}/?editor&onboarding=8`);
      const courseName = page.getByRole("textbox", { name: "Course name", exact: true });
      await courseName.first().waitFor();
      await page.getByRole("button", { name: "+ Add course", exact: true }).click();
      assert.equal(await courseName.count(), 2, "one click also adds exactly one non-collapsible entry");
      await courseName.last().fill("New course");
      assert.deepEqual(errors, []);
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.close(resolve));
    }
  }
);
