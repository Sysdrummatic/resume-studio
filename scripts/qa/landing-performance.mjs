// Compare production builds on the same machine. Timing is diagnostic, loop counts are assertions.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chromium", executablePath: process.env.QA_BROWSER_PATH });
try {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    locale: "pl-PL", colorScheme: "dark", reducedMotion: "no-preference",
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.QA_CPU_RATE ?? 1) });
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

  async function sample(label, duration, target) {
    const before = await metrics();
    const { times, calls } = await page.evaluate(([ms, stage]) => window.sampleFrames(ms, stage), [duration, target]);
    const after = await metrics();
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    const seconds = (times.at(-1) - times[0]) / 1000;
    const perSecond = key => Math.round(1000 * (after[key] - before[key]) / seconds);
    console.log(label, {
      rafPerSecond: Math.round(gaps.length / seconds),
      p95ms: Math.round(gaps[Math.ceil(gaps.length * 0.95) - 1]),
      gapsOver50ms: gaps.filter(ms => ms > 50.2).length,
      styleMsPerSecond: perSecond("RecalcStyleDuration"),
      mainThreadMsPerSecond: perSecond("TaskDuration"),
      appCallsPerFrame: (calls / gaps.length).toFixed(2),
    });
    return calls / gaps.length;
  }

  for (const stage of [1, 0, 1, 0]) {
    await sample(`to stage ${stage}`, 2200, stage);
    await page.waitForSelector(`[data-stage-root][data-stage="${stage}"]`);
    await page.waitForTimeout(500);
  }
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
} finally {
  await browser.close();
}
