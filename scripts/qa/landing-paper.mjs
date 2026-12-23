// Run against the local app like landing-animation.mjs. Use dark mode to expose paper under white copy.
import assert from "node:assert/strict";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";

const origin = process.env.QA_BASE_URL || "http://localhost:3000";
const output = process.env.QA_SCREENSHOTS || await mkdtemp(path.join(tmpdir(), "ocv-paper-"));
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const failures = [];

async function checkFloor(page, mobile) {
  const floor = await page.locator("[data-floor] > *").evaluateAll(nodes =>
    nodes.map(node => {
      const style = getComputedStyle(node);
      return style.backgroundImage !== "none" && style.transform !== "none" && node.getClientRects().length > 0;
    })
  );
  assert.equal(floor.length, mobile ? 1 : 50, "one floor texture on phones, individual lines on desktop");
  assert.ok(floor.every(Boolean), "the projected floor is painted");
}

async function select(page, index) {
  await page.locator("[data-rail] button").nth(index).click();
  await page.waitForSelector(`[data-stage-root][data-stage="${index}"]`);
  await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-lens]")).opacity === "1");
}

async function checkFrame(page, name, stage) {
  const png = await page.screenshot({ path: path.join(output, `${name}-${stage}.png`) });
  const problems = await page.evaluate(async ({ stage, png }) => {
    const errors = [];
    const rect = (el) => el.getBoundingClientRect();
    const caption = document.querySelectorAll("[data-caption]")[stage];
    const obstacles = [...caption.children, document.querySelector("[data-rail]")].map(rect);
    const overlaps = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
    const papers = stage === 0 ? [document.querySelector('[data-obj="card-3"]')] : [...document.querySelectorAll("[data-strip]")];
    if (stage === 3 && papers.length !== 6) errors.push("expected six strips");
    // Sample the paper in the screenshot: DOM opacity alone misses the gradient above the scene.
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    for (const paper of papers) {
      const box = rect(paper);
      const id = paper.dataset.strip || paper.dataset.obj;
      if (obstacles.some((other) => overlaps(box, other))) errors.push(`${id} overlaps copy or navigation`);
      const x = box.left + box.width * (stage === 0 ? 0.5 : 0.08);
      const y = box.top + box.height * 0.5;
      const pixels = ctx.getImageData(x - 2, y - 2, 5, 5).data;
      if (!pixels.some((value, i) => i % 4 === 1 && value > 175)) errors.push(`${id} is obscured`);
    }
    return errors;
  }, { stage, png: png.toString("base64") });
  for (const problem of problems) failures.push(`${name} stage ${stage}: ${problem}`);
}

try {
  const page = await browser.newPage({ colorScheme: "dark", reducedMotion: "reduce" });
  page.on("pageerror", (error) => failures.push(error.message));
  await page.setViewportSize({ width: 360, height: 800 });
  for (const locale of ["en", "pl"]) {
    await page.goto(`${origin}/?lang=${locale}`);
    await page.waitForSelector("[data-stage-root][data-ready]");
    await checkFloor(page, true);
    const prints = await page.locator("[data-paper]").evaluateAll(async (papers) => {
      const urls = new Set();
      for (const paper of papers) {
        if (paper.textContent.trim()) throw new Error(`${paper.dataset.obj} still lays out live CV text`);
        const layers = paper.querySelectorAll("[data-print]");
        if (!layers.length) throw new Error(`Missing print on ${paper.dataset.obj}`);
        for (const layer of layers) {
          const url = getComputedStyle(layer).backgroundImage.match(/url\("([^"]+\.png)"\)/)?.[1];
          if (!url) throw new Error(`Missing PNG on ${paper.dataset.obj}`);
          urls.add(url);
        }
      }
      return Promise.all([...urls].map(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return new URL(url).pathname;
      }));
    });
    for (const version of ["fe", "pf", "ai"]) {
      assert.ok(prints.some((url) => url.endsWith(`/${locale}-${version}.png`)), `missing ${locale} ${version}`);
    }
  }
  for (const [width, height] of [[768, 800], [800, 600], [900, 700], [768, 1024], [820, 1180], [360, 640], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?lang=pl`);
    await page.waitForSelector("[data-stage-root][data-ready]");
    await page.evaluate(() => document.fonts.ready);
    for (const stage of [0, 3]) {
      await select(page, stage);
      await checkFrame(page, `${width}x${height}`, stage);
    }
  }

  await select(page, 0);
  for (const [width, height] of [[1440, 900], [360, 640], [768, 800]]) {
    await page.setViewportSize({ width, height });
    try {
      await page.waitForFunction(() => {
        const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
        const lens = bounds("[data-lens]");
        const stage = bounds("[data-stage-root]");
        const hero = bounds('[data-obj="card-3"]');
        if (innerWidth > innerHeight) return lens.height === stage.height && hero.width > 100;
        return hero.width > 40 && hero.top > bounds("[data-rail]").bottom &&
          hero.bottom < bounds("[data-caption]").top && lens.bottom < bounds("[data-caption]").top;
      }, null, { timeout: 5000 });
      await checkFloor(page, width <= 767);
    } catch (error) {
      failures.push(`resizing to ${width}×${height}: ${error.message}`);
    }
  }

  for (const [from, via, to, delay] of [[3, 4, 3, 90], [4, 3, 4, 50], [2, 3, 2, 150], [3, 4, 5, 250]]) {
    await select(page, from);
    await page.evaluate(async ({ via, to, delay }) => {
      const buttons = document.querySelectorAll("[data-rail] button");
      buttons[via].click();
      await new Promise((resolve) => setTimeout(resolve, delay));
      buttons[to].click();
    }, { via, to, delay });
    // Let an obsolete 200 ms timer fire before checking the final frame.
    await page.waitForTimeout(250);
    try {
      await page.waitForFunction((index) => {
        const stage = document.querySelector("[data-stage-root]");
        const slot = document.querySelectorAll("[data-slot]")[index];
        return Math.abs(slot.getBoundingClientRect().top - stage.getBoundingClientRect().top) < 1 &&
          stage.dataset.stage === String(index) &&
          document.querySelectorAll("[data-rail] button")[index].getAttribute("aria-current") === "step" &&
          !document.querySelectorAll("[data-caption]")[index].inert &&
          getComputedStyle(document.querySelector("[data-lens]")).opacity === "1";
      }, to, { timeout: 2500 });
    } catch (error) {
      failures.push(`${from} → ${via} → ${to} after ${delay}ms: ${error.message}`);
    }
  }
} finally {
  await browser.close();
}
console.log(`Paper screenshots: ${output}`);
assert.deepEqual(failures, []);
