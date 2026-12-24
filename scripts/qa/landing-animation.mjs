// Browser QA for the CSS 3D landing (issue #290): run against a running app, see docs/runbooks/testing-and-validation.md.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import yaml from "js-yaml";
import { chromium } from "playwright";

const origin = process.env.QA_BASE_URL || "http://localhost:3000";
const screenshots = process.env.QA_SCREENSHOTS || (await mkdtemp(path.join(tmpdir(), "ocv-landing-")));
const dictionary = (lang) => yaml.load(readFileSync(`app/i18n/locales/${lang}/landing.yaml`, "utf8")).landing;
const STAGES = 9;
const FEATS = 7;
const browser = await chromium.launch({ headless: true });
const failures = [];
const errors = [];

/* every check runs; the report lists all that failed */
async function check(name, run) {
  try {
    await run();
    console.log(`  ok    ${name}`);
  } catch (error) {
    failures.push(`${name}: ${error.message.split("\n")[0]}`);
    console.log(`  FAIL  ${name}\n        ${error.message.split("\n")[0]}`);
  }
}

async function open(options = {}, url = `${origin}/`) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(`${url}: ${error.message}`));
  await page.goto(url);
  if (options.javaScriptEnabled !== false) await page.waitForSelector("[data-stage-root][data-ready]");
  await page.waitForTimeout(600);
  return { context, page };
}

async function goStage(page, stage, settle = 3500) {
  await page.locator("[data-rail] button").nth(stage).click();
  await page.waitForFunction((value) => document.querySelector("[data-stage-root]")?.dataset.stage === String(value), stage);
  await page.waitForTimeout(settle);
}

/* what has the focus: hidden from assistive tech, inside a faded caption or label, or not visible at all */
const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const opacity = (node) => (node ? Number(getComputedStyle(node).opacity) : 1);
    const box = el.getBoundingClientRect();
    return {
      name: (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40),
      hidden: Boolean(el.closest('[aria-hidden="true"]')),
      caption: opacity(el.closest("[data-caption]")),
      label: opacity(el.closest("[data-label]")),
      visible: box.width > 0 && box.height > 0,
    };
  });

/* requestAnimationFrame calls per painted frame: two loops running at once would double it */
async function rafPerFrame(page, ms = 1200) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const start = window.__rafCalls;
        let frames = 0;
        const t0 = performance.now();
        const count = () => {
          frames += 1;
          if (performance.now() - t0 < duration) window.__origRaf(count);
          else resolve((window.__rafCalls - start) / frames);
        };
        window.__origRaf(count);
      }),
    ms,
  );
}

const countRaf = () => {
  /* the init script runs on every navigation: wrap the original once */
  if (window.__origRaf) return;
  window.__origRaf = window.requestAnimationFrame.bind(window);
  window.__rafCalls = 0;
  window.requestAnimationFrame = (callback) => {
    window.__rafCalls += 1;
    return window.__origRaf(callback);
  };
};

const activeWord = (page) => page.locator(".lp-rot__word.is-active").first().textContent();

try {
  console.log(`Landing QA against ${origin}; screenshots: ${screenshots}`);

  console.log("1. Focus and the sample LiveCV link");
  {
    const { context, page } = await open();
    await check("Tab and Shift+Tab never land on a hidden or faded control", async () => {
      const bad = [];
      for (const key of ["Tab", "Shift+Tab"]) {
        for (let i = 0; i < 28; i += 1) {
          await page.keyboard.press(key);
          const info = await focused(page);
          /* nextjs-portal is the dev-only Next.js overlay */
          if (info && info.name !== "NEXTJS-PORTAL" && (info.hidden || info.caption <= 0.5 || info.label <= 0.5 || !info.visible)) bad.push(`${key} → ${info.name}`);
        }
      }
      assert.deepEqual(bad, []);
    });
    await goStage(page, FEATS);
    await check("closing a feature (Escape or its close button) gives the focus back to the control that opened it", async () => {
      const opener = page.locator("[class*=featureList] button").first();
      for (const close of ["Escape", "button"]) {
        await opener.focus();
        await page.keyboard.press("Enter");
        await page.locator("[data-feature-card]:not([hidden])").waitFor();
        if (close === "Escape") await page.keyboard.press("Escape");
        else await page.locator("[data-feature-card] button").click();
        await page.locator("[data-feature-card][hidden]").waitFor({ state: "attached" });
        assert.equal(await opener.evaluate((el) => el === document.activeElement), true, `after ${close}`);
      }
    });
    await page.screenshot({ path: path.join(screenshots, "feats-desktop.png") });
    await check("window controls appear in order after the outline, also on the next cycle", async () => {
      await goStage(page, 1, 0);
      await page.waitForSelector('[data-trace="cycle"]');
      const samples = await page.locator("[data-window-control]").evaluateAll(controls => {
        const animations = controls.map(control => control.getAnimations()[0]);
        const { duration } = animations[0].effect.getTiming();
        return [0, duration].flatMap(start => [2250, 2340, 2440, 2650].map(t =>
          animations.map((animation, index) => {
            animation.pause();
            animation.currentTime = start + t;
            return Number(getComputedStyle(controls[index]).opacity) > 0;
          })
        ));
      });
      const sequence = [[false, false, false], [true, false, false], [true, true, false], [true, true, true]];
      assert.deepEqual(samples, [...sequence, ...sequence]);
    });
    await context.close();
  }

  await check("language links keep the query, theme is local, text and CTA work on later stages", async () => {
    const { context, page } = await open({ reducedMotion: "reduce" }, origin + "/?lang=pl&source=qa");
    try {
      const language = page.locator(".ocv-topbar__language");
      assert.equal(await language.locator("a").count(), 2);
      await language.getByText("EN").click();
      await page.waitForSelector('html[lang="en"] [data-ready][data-stage-root]');
      assert.equal(new URL(page.url()).searchParams.get("source"), "qa");
      const url = page.url();
      const theme = page.getByRole("switch");
      const before = await theme.getAttribute("aria-checked");
      await theme.click();
      await page.waitForFunction(old => document.querySelector('[role="switch"]').getAttribute("aria-checked") !== old, before);
      assert.equal(page.url(), url);
      await goStage(page, 5, 550);
      const heading = page.locator('[data-caption][data-stage="versions"] h2');
      const box = await heading.boundingBox();
      await page.mouse.move(box.x + 3, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + 170, box.y + 20, { steps: 10 });
      await page.mouse.up();
      assert.ok(await page.evaluate(() => getSelection().toString().trim().length > 2));
      await goStage(page, 8, 550);
      await page.locator('[data-caption][data-stage="go"] a').click({ trial: true });
      await page.locator("[data-faq-open]").click();
      await page.locator("#faq summary").first().click();
      assert.equal(await page.locator("#faq details[open]").count(), 1);
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("#faq").isVisible(), false);
    } finally {
      await context.close();
    }
  });

  // 360x640 is for the history dates only: its final CV stays near 42% of the width (a known limit).
  for (const [width, height, finalCv] of [[320, 640, true], [360, 640, false], [360, 800, true], [390, 844, true], [1280, 720], [1440, 900]]) {
    const { context, page } = await open({ viewport: { width, height }, reducedMotion: "reduce" }, origin + "/?lang=pl");
    try {
      await check(`${width}x${height}: window shows the three macOS controls`, async () => {
        await goStage(page, 1, 550);
        assert.equal(await page.locator("[data-play]").count(), 0);
        const colors = await page.locator("[data-window-control]").evaluateAll(nodes =>
          nodes.filter(node => getComputedStyle(node).opacity === "1").map(node => getComputedStyle(node).backgroundColor)
        );
        assert.deepEqual(colors, ["rgb(255, 95, 87)", "rgb(254, 188, 46)", "rgb(40, 200, 64)"]);
      });
      await check(`${width}x${height}: pages cascade down-right and each date points to its own page`, async () => {
        await goStage(page, 6, 550);
        const dates = page.locator("[data-history] li");
        assert.equal(await dates.count(), 3);
        let previous = null;
        for (const [i, id] of ["snap-2", "snap-1", "sheet-0"].entries()) {
          const date = dates.nth(i);
          assert.ok((await date.innerText()).includes(dictionary("pl").story.scene.snapshots[2 - i]));
          const line = await date.locator("i").boundingBox();
          const paper = await page.locator(`[data-obj="${id}"]`).boundingBox();
          const box = await date.boundingBox();
          assert.ok(line.y > paper.y && line.y < paper.y + paper.height / 3, id);
          assert.ok(Math.abs(line.x - (paper.x + paper.width)) < 6, id);
          assert.ok(box.x + box.width <= width, `${id} date fits`);
          assert.equal(await date.evaluate(el => getComputedStyle(el, "::after").content), "none", `${id} has no vertical line`);
          if (previous) {
            // newer page lower and to the right; the older leader and date stay clear of it; dates never overlap
            assert.ok(paper.x > previous.paper.x && paper.y > previous.paper.y, `${id} cascades`);
            assert.ok(Math.abs(line.width - previous.line.width) <= 1, `${id} leaders have one length`);
            assert.ok(previous.line.y < paper.y, `${id} leader clear`);
            assert.ok(previous.box.x >= paper.x + paper.width || previous.box.y + previous.box.height <= paper.y, `${id} older date clear`);
            assert.ok(box.y >= previous.box.y + previous.box.height - 1, `${id} dates overlap`);
          }
          previous = { line, paper, box };
        }
      });
      if (finalCv) await check(`${width}x${height}: final CV fills the space above the signup action`, async () => {
        await goStage(page, 8, 550);
        const frame = await page.locator('[data-obj="frame"]').boundingBox();
        const copy = await page.locator('[data-caption][data-stage="go"]').boundingBox();
        const rail = await page.locator("[data-rail]").boundingBox();
        assert.ok(frame.width > width * 0.45 && Math.abs(frame.x + frame.width / 2 - width / 2) < 16);
        assert.ok(frame.y > rail.y + rail.height && frame.y + frame.height < copy.y);
        assert.ok(height - copy.y - copy.height < 80);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForSelector('[data-footer="in"]');
        await page.locator('[data-caption][data-stage="go"] a').click({ trial: true });
      });
    } finally {
      await context.close();
    }
  }

  {
    const { context, page } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, origin + "/?lang=pl");
    try {
      await check("touch phone: PL/EN switch is as tall as the buttons beside it and keeps a 44px target", async () => {
        const { seg, buttons, hit } = await page.evaluate(() => {
          const switcher = document.querySelector(".ocv-topbar__language");
          const option = switcher.querySelector(".ocv-seg__option");
          const r = option.getBoundingClientRect();
          return {
            seg: switcher.getBoundingClientRect().height,
            buttons: [...switcher.parentElement.querySelectorAll(".ocv-icon-btn")].map((el) => el.getBoundingClientRect().height),
            hit: document.elementFromPoint(r.x + r.width / 2, r.y - 3) === option && r.height + 8 >= 44,
          };
        });
        assert.ok(buttons.length > 0 && buttons.every((h) => Math.abs(h - seg) < 1), `${seg} vs ${buttons}`);
        assert.ok(hit);
      });
    } finally {
      await context.close();
    }
  }

  console.log("2. Without JavaScript");
  {
    const { context, page } = await open({ javaScriptEnabled: false });
    await check("the page opens at the top", async () => {
      const box = await page.locator("h1").boundingBox();
      assert.ok(box && box.y >= 0 && box.y < 900, `h1 at ${box?.y}`);
    });
    await check("it scrolls all the way to the footer", async () => {
      for (let i = 0; i < 40; i += 1) await page.mouse.wheel(0, 900);
      await page.waitForTimeout(600);
      const box = await page.locator("footer").last().boundingBox();
      assert.ok(box && box.y + box.height <= 901 && box.y >= 0, `footer at ${box?.y}`);
    });
    await page.goto(`${origin}/#faq`);
    await page.waitForTimeout(600);
    await check("/#faq shows the FAQ and its questions open natively", async () => {
      const faq = page.locator("#faq");
      assert.ok(await faq.isVisible(), "#faq visible");
      const first = faq.locator("details").first();
      await first.locator("summary").click();
      assert.notEqual(await first.getAttribute("open"), null);
    });
    await page.screenshot({ path: path.join(screenshots, "no-js-faq.png") });
    await context.close();
  }

  console.log("3. Stage names on a phone");
  for (const lang of ["pl", "en"]) {
    const { context, page } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, `${origin}/?lang=${lang}`);
    await check(`${lang}: every stage button has its name; the active one is marked`, async () => {
      const copy = dictionary(lang);
      const labels = [copy.story.start_label, ...copy.story.stages.map((stage) => stage.label)];
      const buttons = page.locator("[data-rail] button");
      assert.equal(await buttons.count(), STAGES);
      for (const [index, label] of labels.entries()) {
        await page.getByRole("button", { name: label, exact: true }).first().waitFor({ state: "attached", timeout: 2000 });
        assert.equal(await buttons.nth(index).getAttribute("aria-current"), index === 0 ? "step" : null);
      }
    });
    await context.close();
  }

  console.log("4. Reduced motion switched on and off in an open tab");
  {
    const { context, page } = await open();
    await page.addInitScript(countRaf);
    await page.reload();
    await page.waitForSelector("[data-stage-root][data-ready]");
    await page.waitForTimeout(800);
    await page.locator("[data-rail] button").nth(1).click();
    const baseline = await rafPerFrame(page);
    for (let round = 1; round <= 3; round += 1) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.waitForTimeout(700);
      await check(`round ${round}: reduce stops the scene loop and the rotating word at once`, async () => {
        const calls = await rafPerFrame(page, 1000);
        assert.ok(calls < 0.05, `${calls.toFixed(2)} rAF calls per frame while reduced`);
        const word = await activeWord(page);
        await page.waitForTimeout(2600);
        assert.equal(await activeWord(page), word, "the word stays");
      });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.waitForTimeout(300);
      await check(`round ${round}: back to full motion, one loop and the word rotates again`, async () => {
        await page.locator("[data-rail] button").nth(round % 2 === 0 ? 1 : 2).click();
        const calls = await rafPerFrame(page);
        assert.ok(calls <= baseline + 0.2, `${calls.toFixed(2)} rAF calls per frame (baseline ${baseline.toFixed(2)})`);
        await goStage(page, 0, 300);
        const word = await activeWord(page);
        await page.waitForFunction((before) => document.querySelector(".lp-rot__word.is-active")?.textContent !== before, word, { timeout: 6000 });
      });
    }
    await context.close();
  }

  console.log("5. Phone feature carousel");
  {
    const { context, page } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await goStage(page, FEATS, 2500);
    const list = page.locator("[class*=featureList]");
    const left = () => list.evaluate((el) => Math.round(el.scrollLeft));
    await check("it drifts on its own", async () => {
      const start = await left();
      await page.waitForTimeout(1500);
      assert.notEqual(await left(), start);
    });
    await check("focus inside the list holds it for as long as the focus stays (> 4s)", async () => {
      await list.locator("button").first().focus();
      await page.waitForTimeout(400);
      const held = await left();
      await page.waitForTimeout(5000);
      assert.equal(await left(), held);
    });
    await check("leaving the list lets it drift again", async () => {
      await page.locator("[data-rail] button").first().focus();
      const start = await left();
      await page.waitForTimeout(5200);
      assert.notEqual(await left(), start);
    });
    await check("a finger scroll takes over, then the drift resumes", async () => {
      await list.dispatchEvent("pointerdown", { pointerType: "touch" });
      await list.evaluate((el) => el.scrollBy(60, 0));
      await page.waitForTimeout(500);
      const after = await left();
      await page.waitForTimeout(2000);
      assert.equal(await left(), after, "held after the touch");
      await page.waitForTimeout(3500);
      assert.notEqual(await left(), after, "drifts again");
    });
    await context.close();
  }

  console.log("6. Short computer window");
  for (const how of ["Escape", "button"]) {
    const { context, page } = await open({ viewport: { width: 1280, height: 460 } });
    await check(`${how} on the screen leads to the simplified version`, async () => {
      const dialog = page.locator("dialog[class*=shortScreen]");
      await dialog.waitFor({ state: "visible" });
      if (how === "Escape") await page.keyboard.press("Escape");
      else await dialog.locator("button").click();
      await dialog.waitFor({ state: "hidden" });
      assert.notEqual(await page.locator("[data-stage-root]").getAttribute("data-simple"), null);
      assert.equal(await page.locator("[data-caption] p").first().isVisible(), false, "only the headings show");
    });
    await page.screenshot({ path: path.join(screenshots, `short-${how}.png`) });
    await context.close();
  }

  console.log("7. Scene chunk slow or missing");
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    for (const mode of ["missing", "slow"]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      let held = 0;
      let release;
      const gate = new Promise((resolve) => (release = resolve));
      /* found by its content: a production chunk has no readable name */
      await page.route(/\.js(\?|$)/, async (route) => {
        const response = await route.fetch();
        if (!(await response.text()).includes("lp-trace-(frame|once)")) return route.fulfill({ response });
        held += 1;
        if (mode === "missing") return route.abort();
        await gate;
        return route.fulfill({ response });
      });
      await check(`${viewport.width} ${mode}: text, signup and Scroll work without the scene`, async () => {
        await page.goto(`${origin}/?lang=pl`);
        await page.waitForTimeout(1500);
        assert.ok(held > 0, "the scene chunk was intercepted");
        const start = page.locator('[data-caption][data-stage="start"]');
        await start.locator('a[href*="mode=signup"]').click({ trial: true });
        await page.getByRole("button", { name: dictionary("pl").story.next, exact: true }).click();
        const shown = () => page.locator("[data-caption]").evaluateAll((all) =>
          all.filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((el) => el.dataset.stage));
        await page.waitForTimeout(1200);
        assert.deepEqual(await shown(), ["livecv"]);
        await page.locator("[data-rail] button").nth(8).click();
        await page.waitForTimeout(2000);
        assert.deepEqual(await shown(), ["go"]);
        await page.locator('[data-caption][data-stage="go"] a').click({ trial: true });
        await page.screenshot({ path: path.join(screenshots, `${mode}-scene-${viewport.width}.png`) });
        release();
        if (mode === "slow") {
          await page.waitForSelector("[data-stage-root][data-ready]");
          await page.waitForTimeout(500);
          assert.deepEqual(await shown(), ["go"], "the scene takes over on the same stage");
        }
        assert.deepEqual(pageErrors, []);
      });
      release();
      await context.close();
    }
  }

  console.log("8. Frames for comparison and the routes around the landing");
  for (const [device, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
    for (const lang of ["pl", "en"]) {
      for (const colorScheme of ["light", "dark"]) {
        const { context, page } = await open({ viewport, colorScheme }, `${origin}/?lang=${lang}`);
        for (const stage of [0, 1, 4, 6, 8]) {
          if (stage) await goStage(page, stage);
          await page.screenshot({ path: path.join(screenshots, `${device}-${lang}-${colorScheme}-${stage}.png`) });
        }
        await context.close();
      }
    }
  }
  {
    const { context, page } = await open();
    await check("CTAs and the example keep their routes; /login renders", async () => {
      assert.ok(await page.locator('a[href*="/login?mode=signup"]').first().isVisible());
      assert.ok((await page.locator('a[href^="/resume"]').count()) > 0);
      const response = await page.goto(`${origin}/login`);
      assert.equal(response.status(), 200);
      assert.equal(await page.locator("h1").count(), 1);
    });
    await context.close();
  }

  await check("no runtime errors in the browser", async () => assert.deepEqual(errors, []));
} finally {
  await browser.close();
}

if (failures.length) {
  console.log(`\nLanding QA: ${failures.length} failed\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nLanding QA passed. Screenshots: ${screenshots}`);
