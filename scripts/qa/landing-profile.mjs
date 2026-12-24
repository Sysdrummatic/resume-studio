// Compare the same production route with a clean browser context per viewport.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const output = process.env.QA_SCREENSHOTS || "tmp/landing-profile";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chromium", executablePath: process.env.QA_BROWSER_PATH });
try {
  const system = await (await browser.newBrowserCDPSession()).send("SystemInfo.getInfo");
  for (const mobile of [false, true]) {
    const name = mobile ? "phone" : "desktop";
    const page = await browser.newPage({
      viewport: mobile ? { width: 360, height: 800 } : { width: 1440, height: 900 },
      deviceScaleFactor: mobile ? 3 : 1, hasTouch: mobile, isMobile: mobile, colorScheme: "dark",
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: mobile ? 4 : 1 });
    await cdp.send("Performance.enable");
    const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
    const response = await page.goto((process.env.QA_BASE_URL || "http://localhost:3000") + "/?lang=pl");
    await page.waitForSelector("[data-stage-root][data-ready]");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(3300);
    const report = await page.evaluate(() => {
      const scripts = performance.getEntriesByType("resource").filter(e => e.initiatorType === "script");
      return {
        dom: document.querySelectorAll("*").length, world: document.querySelectorAll("[data-world] *").length,
        fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
        htmlEncoded: performance.getEntriesByType("navigation")[0].encodedBodySize,
        js: scripts.reduce((sum, e) => sum + e.decodedBodySize, 0),
        jsEncoded: scripts.reduce((sum, e) => sum + e.encodedBodySize, 0),
        chunks: scripts.length, languages: document.querySelectorAll(".ocv-topbar__language a").length,
      };
    });
    report.html = (await response.body()).length;
    report.gpu = system.gpu.auxAttributes.glRenderer;
    report.browser = browser.version();
    const shot = stage => page.screenshot({path: output + "/" + name + "-" + stage + ".png", scale: "css"});
    await shot(0);
    const gaps = [];
    const stages = [];
    const totals = {};
    const trace = {};
    cdp.on("Tracing.dataCollected", ({value}) => {
      for (const {name, dur, cat} of value) {
        if (dur && (["Paint", "RasterTask", "UpdateLayoutTree", "Layout"].includes(name) ||
          (cat.includes("gpu") && ["Scheduler::RunTask", "CommandBuffer::Flush", "DXGISwapChainImageBacking::Present"].includes(name))))
          trace[name] = (trace[name] || 0) + dur / 1000;
      }
    });
    await cdp.send("Tracing.start", { categories: "devtools.timeline,gpu,cc", transferMode: "ReportEvents" });
    for (const target of [1,2,3,4,5,6,7,8,7,6,5,4,3,2,1,0]) {
      const before = await metrics();
      const sample = await page.evaluate(stage => new Promise(resolve => {
        const times = [];
        const caption = document.querySelectorAll("[data-caption]")[stage];
        const record = now => {
          times.push(now);
          if (times.length === 1) document.querySelectorAll("[data-rail] button")[stage].click();
          if (now - times[0] < 9000 && (now - times[0] < 1100 || Number(caption.style.opacity) < 0.999)) {
            requestAnimationFrame(record);
          } else resolve({times, selectable: getComputedStyle(caption).pointerEvents, reached: !caption.inert && Number(caption.style.opacity) >= 0.999});
        };
        requestAnimationFrame(record);
      }), target);
      const after = await metrics();
      for (const key of ["TaskDuration","RecalcStyleDuration","LayoutDuration","ScriptDuration"]) {
        totals[key] = (totals[key] || 0) + (after[key] - before[key]) * 1000;
      }
      assert.ok(sample.reached, name + " did not reach " + target);
      gaps.push(...sample.times.slice(1).map((t, i) => t - sample.times[i]));
      if (stages.length < 8) {
        if ([1,4,5,8].includes(target)) await page.waitForTimeout(target === 1 ? 2850 : 1250);
        await shot(target);
      }
      stages.push({ target, ms: sample.times.at(-1) - sample.times[0], pointerEvents: sample.selectable });
    }
    const done = new Promise(resolve => cdp.once("Tracing.tracingComplete", resolve));
    await cdp.send("Tracing.end");
    await done;
    assert.deepEqual(errors, []);
    const seconds = gaps.reduce((a,b) => a+b, 0) / 1000;
    gaps.sort((a,b) => a-b);
    Object.assign(report, {seconds, frames: gaps.length, fps: gaps.length / seconds,
      p95: gaps[Math.ceil(gaps.length * 0.95)-1], long: gaps.filter(n => n > 50.2).length, totals, trace, stages});
    console.log(name, report);
    await writeFile(output + "/" + name + ".json", JSON.stringify(report,null,2));
    await page.close();
  }
} finally {
  await browser.close();
}
