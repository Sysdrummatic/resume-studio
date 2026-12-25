// Run against a built local app. Chromium Auto Dark is not Samsung Internet.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const origin = process.env.QA_BASE_URL || "http://127.0.0.1:3000";
const output = process.env.QA_SCREENSHOTS || "tmp/browser-theme";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.QA_BROWSER_PATH });
const failures = [];

async function pixels(page, name, points) {
  const screenshot = await page.screenshot({ path: path.join(output, name + ".png"), scale: "css" });
  return page.evaluate(async ({ png, points }) => {
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    return points.map(([x, y]) => {
      const data = ctx.getImageData(Math.round(x) - 2, Math.round(y) - 2, 5, 5).data;
      const brightness = [];
      for (let i = 0; i < data.length; i += 4) {
        brightness.push((data[i] + data[i + 1] + data[i + 2]) / 3);
      }
      return Math.round(brightness.sort((a, b) => a - b)[12]);
    });
  }, { png: screenshot.toString("base64"), points });
}

async function theme(page, expected) {
  await page.waitForFunction(t => document.documentElement.dataset.appTheme === t &&
    document.body.dataset.appTheme === t, expected);
  await page.waitForFunction(t => document.querySelector(".ocv-topbar__theme")?.getAttribute("aria-checked") === String(t === "light"), expected);
}

async function toggle(page, expected) {
  const button = page.getByRole("switch");
  await button.focus();
  await button.press("Space");
  await theme(page, expected);
}

function check(condition, message) {
  if (!condition) failures.push(message);
}

try {
  for (const { width, height, locale, mobile } of [
    { width: 390, height: 844, locale: "en", mobile: true },
    { width: 360, height: 800, locale: "pl", mobile: true },
    { width: 1440, height: 900, locale: "en", mobile: false },
  ]) {
    for (const forced of [false, true]) {
      const name = `${width}-${locale}-auto-${forced}`;
      const context = await browser.newContext({
        viewport: { width, height }, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile,
        colorScheme: "dark", reducedMotion: "reduce",
      });
      try {
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setAutoDarkModeOverride", { enabled: forced });
        const landing = async (expected) => {
          await theme(page, expected);
          await page.waitForSelector("[data-stage-root][data-ready]");
          // The scene fades in after data-ready; mid-fade the paper blends with the dark portal.
          await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-lens]")).opacity === "1");
          await page.evaluate(() => document.fonts.ready);
          const hero = await page.locator('[data-obj="card-3"]').boundingBox();
          const [portal, paper] = await pixels(page, name + "-landing-" + expected, [
            [10, 120], [hero.x + hero.width / 2, hero.y + hero.height / 2],
          ]);
          console.log(name, expected, { portal, paper });
          check(expected === "light" ? portal > 180 : portal < 95, `${name}: ${expected} portal brightness ${portal}`);
          check(paper > 175, `${name}: ${expected} landing paper brightness ${paper}`);
        };
        await page.goto(`${origin}/?lang=${locale}`);
        await landing("dark");
        if (!forced) {
          await page.emulateMedia({ colorScheme: "light" });
          await theme(page, "light");
          await page.emulateMedia({ colorScheme: "dark" });
          await theme(page, "dark");
        }
        await toggle(page, "light");
        await landing("light");
        await page.reload();
        await landing("light");
        // OS changes must not override a manual choice.
        await page.emulateMedia({ colorScheme: "light" });
        await page.emulateMedia({ colorScheme: "dark" });
        await theme(page, "light");

        for (const expected of ["light", "dark"]) {
          await page.goto(`${origin}/resume?lang=${locale}`);
          await theme(page, expected);
          const paper = mobile
            ? page.locator(".public-cv-reflow .resume")
            : page.frameLocator(".public-cv-sheet iframe").locator(".resume");
          await paper.waitFor({ state: "visible" });
          await page.evaluate(() => document.fonts.ready);
          // The sample's first page has a blank left margin beneath the toolbar.
          const box = await paper.boundingBox();
          const [brightness] = await pixels(page, name + "-cv-" + expected, [
            [box.x + box.width * 0.035, Math.max(box.y + 250, 300)],
          ]);
          console.log(name, expected, { cv: brightness });
          check(brightness > 175, `${name}: ${expected} CV paper brightness ${brightness}`);
          if (expected === "light") await toggle(page, "dark");
        }
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
assert.deepEqual(failures, [], "Rendered theme regression (not just computed CSS)");
