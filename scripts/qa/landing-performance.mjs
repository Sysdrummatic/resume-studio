// Compare production builds on the same machine. Timing is diagnostic, loop counts are assertions.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";

const cpuRate = Number(process.env.QA_CPU_RATE ?? 1);
assert.ok(Number.isFinite(cpuRate) && cpuRate >= 1, "QA_CPU_RATE must be >= 1");
const config = { width: 360, height: 800, deviceScaleFactor: 3, locale: "pl-PL", colorScheme: "dark", cpuRate };
const headlessShell = process.env.QA_USE_HEADLESS_SHELL === "1";
const browser = await chromium.launch({ ...(headlessShell ? {} : { channel: "chromium" }), executablePath: process.env.QA_BROWSER_PATH });
const report = { schema: 1, config: { ...config, browserVersion: browser.version(), browserMode: headlessShell ? "headless-shell" : "chromium" }, samples: [] };
try {
  const page = await browser.newPage({
    viewport: { width: config.width, height: config.height }, deviceScaleFactor: config.deviceScaleFactor, isMobile: true, hasTouch: true,
    locale: config.locale, colorScheme: config.colorScheme, reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpuRate });
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
  await page.addInitScript(() => {
    const native = window.requestAnimationFrame.bind(window);
    let calls = 0;
    window.requestAnimationFrame = (callback) => {
      calls++;
      return native(callback);
    };
    window.sampleFrames = (duration, target) => new Promise(resolve => {
      const start = calls;
      const times = [];
      function record(now) {
        times.push(now);
        if (times.length === 1 && target !== undefined) document.querySelectorAll("[data-rail] button")[target].click();
        if (now - times[0] < duration) native(record);
        else resolve({ times, calls: calls - start });
      }
      native(record);
    });
  });
  await page.goto(process.env.QA_BASE_URL || "http://localhost:3000");
  await page.waitForSelector("[data-stage-root][data-ready]");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(3800);
  const backgroundLoops = await page.locator("[data-world]").evaluate(world =>
    world.getAnimations({ subtree: true }).filter(animation => animation.effect?.getTiming().iterations === Infinity).length
  );
  assert.equal(backgroundLoops, 0, "the opening scene should have no continuously rising particles");
  report.openingDom = await page.evaluate(() => ({
    documentElements: document.querySelectorAll("*").length,
    sceneElements: document.querySelectorAll("[data-world] *").length,
  }));

  async function sample(label, duration, target) {
    const before = await metrics();
    const { times, calls } = await page.evaluate(([ms, stage]) => window.sampleFrames(ms, stage), [duration, target]);
    const after = await metrics();
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    const seconds = (times.at(-1) - times[0]) / 1000;
    const perSecond = key => Math.round(1000 * (after[key] - before[key]) / seconds);
    const measurement = {
      label,
      durationSeconds: seconds,
      rafPerSecond: Math.round(gaps.length / seconds),
      p95ms: Math.round(gaps[Math.ceil(gaps.length * 0.95) - 1]),
      gapsOver50ms: gaps.filter(ms => ms > 50.2).length,
      styleMsPerSecond: perSecond("RecalcStyleDuration"),
      mainThreadMsPerSecond: perSecond("TaskDuration"),
      appCallsPerFrame: calls / gaps.length,
    };
    report.samples.push(measurement);
    console.log(label, measurement);
    return calls / gaps.length;
  }

  async function checkRest(stage) {
    if (stage === 1) {
      await page.waitForSelector('[data-obj="card-3"][data-pressed]', { timeout: 15000 });
    }
    for (let attempt = 0; attempt < 20; attempt++) {
      const { calls } = await page.evaluate(() => window.sampleFrames(450));
      if (!calls) break;
    }
    const world = page.locator("[data-world]");
    assert.equal(await world.evaluate(el => el.getAnimations({ subtree: true }).filter(a =>
      a.playState === "running" && a.effect?.getTiming().iterations === Infinity
    ).length), 0, `stage ${stage} should have no infinite scene animations`);
    assert.ok(await sample(`idle stage ${stage}`, 800) < 0.1, "the settled phone scene sleeps");
  }
  const details = page.locator('[data-obj="card-3"] :is([data-margin], [data-paper-light], [data-paper-fog]):visible');
  assert.equal(await details.count(), 0, "phone sheets have no visible curl or lighting layers");
  await checkRest(0);
  await page.evaluate(() => {
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.attributeName === "inert" && (record.oldValue !== null) === record.target.inert) {
          window.duplicateInert++;
        }
      }
    });
    window.duplicateInert = 0;
    for (const node of document.querySelectorAll("[data-caption], [data-label]")) {
      observer.observe(node, { attributeFilter: ["inert"], attributeOldValue: true });
    }
    window.stopWatching = () => observer.disconnect();
  });
  for (const stage of [1, 0, 1, 0]) {
    await sample(`to stage ${stage}`, 2200, stage);
    assert.deepEqual(errors, [], "the first frame after waking must stay on the timeline");
    await page.waitForSelector(`[data-stage-root][data-stage="${stage}"]`);
    await page.waitForTimeout(500);
    const state = await page.evaluate(() => ({
      duplicates: window.duplicateInert,
      active: [...document.querySelectorAll("[data-caption]")].map(node => !node.inert),
      hiddenTransforms: [...document.querySelectorAll("[data-caption]")].filter(node =>
        node.style.opacity === "0" && node.style.transform
      ).length,
    }));
    assert.equal(state.duplicates, 0, "avoid writing unchanged inert attributes");
    assert.deepEqual(state.active, Array.from({ length: 9 }, (_, i) => i === stage));
    assert.equal(state.hiddenTransforms, 0, "hidden captions do not travel");
  }
  await page.evaluate(() => window.stopWatching());
  await page.locator("[data-rail] button").nth(1).tap();
  await page.waitForSelector('[data-stage-root][data-stage="1"]');
  await checkRest(1);
  await page.setViewportSize({ width: 844, height: 390 });
  assert.equal(await details.count(), 0, "landscape phones also use flat paper");
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForSelector('[data-obj="tile-0"]', { state: 'attached' });
  assert.equal(await details.count(), 0);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForSelector('[data-obj="tile-0"]', { state: "detached" });
  await page.locator("[data-rail] button").nth(7).tap();
  await page.waitForSelector('[data-stage-root][data-stage="7"]');
  await page.waitForTimeout(4000);
  const left = () => page.locator("[data-drift]").evaluate(el => el.scrollLeft);
  const start = await left();
  const calls = await sample("features", 1200);
  assert.notEqual(await left(), start, "the phone carousel still moves");
  assert.ok(calls < 1.15, "only the carousel needs a loop after the phone scene settles");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(500);
  assert.ok(await sample("reduced motion", 800) < 0.1, "the carousel and scene both sleep");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForSelector("[data-drift]");
  await page.locator("[data-rail] button").nth(8).tap();
  await page.waitForSelector('[data-stage-root][data-stage="8"]');
  assert.deepEqual(errors, []);
  // Only a completed benchmark has comparable diagnostics. Functional
  // assertions above keep their original failure behavior.
  if (process.env.QA_LANDING_METRICS_FILE) {
    await writeFile(process.env.QA_LANDING_METRICS_FILE, JSON.stringify(report, null, 2) + "\n");
  }
} finally {
  await browser.close();
}
