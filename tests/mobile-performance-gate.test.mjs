import assert from "node:assert/strict";
import test from "node:test";
import { compareMobilePerformance, formatMobileComparison } from "../scripts/qa/mobile-performance-compare.mjs";

function report(overrides = {}) {
  return {
    schema: 1,
    config: { width: 360, height: 800, deviceScaleFactor: 3, locale: "pl-PL", colorScheme: "dark", cpuRate: 2, browserVersion: "151.0.7922.34", browserMode: "headless-shell" },
    openingDom: { documentElements: 320, sceneElements: 130 },
    samples: [
      { label: "idle stage 0", p95ms: 16, durationSeconds: 1, gapsOver50ms: 0 },
      ...[1, 0, 1, 0].map(stage => ({ label: `to stage ${stage}`, p95ms: 20, durationSeconds: 2, gapsOver50ms: 0, styleMsPerSecond: 50, mainThreadMsPerSecond: 130 })),
    ],
    ...overrides,
  };
}

const metric = (comparison, key) => comparison.rows.find(row => row.key === key);

test("same valid workload is comparable without advisory flags", () => {
  const result = compareMobilePerformance(report(), report());
  assert.ok(result.comparable);
  assert.equal(result.rows.length, 6);
  assert.ok(result.rows.every(row => !row.advisory));
  assert.match(formatMobileComparison(result), /No diagnostic tolerance exceeded/);
});

test("large sustained timing and opening DOM growth are flagged but not failed", () => {
  const base = report();
  const head = report({ openingDom: { documentElements: 420, sceneElements: 180 }, samples: base.samples.map(sample => ({ ...sample, p95ms: 45, gapsOver50ms: 8 })) });
  const result = compareMobilePerformance(base, head);
  assert.ok(result.comparable);
  for (const key of ["callbackP95Ms", "longGapsPerSecond", "documentElements", "sceneElements"]) assert.ok(metric(result, key).advisory, key);
  assert.equal(metric(result, "longGapsPerSecond").after, 4);
  assert.match(formatMobileComparison(result), /Review flagged changes/);
  assert.match(formatMobileComparison(result), /never fail the job/);
});

test("review thresholds require meaningful absolute and relative change", () => {
  const base = report();
  const head = report({ openingDom: { documentElements: 349, sceneElements: 149 }, samples: base.samples.map(sample => ({ ...sample, p95ms: 27, gapsOver50ms: 1, mainThreadMsPerSecond: 160 })) });
  const result = compareMobilePerformance(base, head);
  assert.ok(result.rows.every(row => !row.advisory));
});

test("medians suppress a single noisy transition, not repeatable degradation", () => {
  const head = report();
  head.samples[1].p95ms = 400;
  assert.equal(metric(compareMobilePerformance(report(), head), "callbackP95Ms").after, 20);
  head.samples[2].p95ms = 60;
  assert.ok(metric(compareMobilePerformance(report(), head), "callbackP95Ms").advisory);
});

test("missing, partial, unrelated or mismatched reports cannot claim numeric comparisons", () => {
  assert.match(compareMobilePerformance(null, report()).reason, /Baseline report unavailable/);
  assert.match(compareMobilePerformance(report(), null).reason, /Candidate report unavailable/);
  const incompatible = report();
  incompatible.config.cpuRate = 4;
  assert.match(compareMobilePerformance(report(), incompatible).reason, /not comparable/);
  incompatible.config.cpuRate = 2;
  incompatible.samples[2].label = "to stage 4";
  assert.equal(compareMobilePerformance(report(), incompatible).comparable, false);
  incompatible.samples[2].label = "to stage 0";
  incompatible.samples[2].durationSeconds = 0;
  assert.equal(compareMobilePerformance(report(), incompatible).comparable, false);
  assert.match(formatMobileComparison(compareMobilePerformance(null, report())), /No numeric comparison/);
});
