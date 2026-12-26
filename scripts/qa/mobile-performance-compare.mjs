// Advisory comparison: host scheduling and emulated CPU timings are not device FPS.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const transitionLabels = ["to stage 1", "to stage 0", "to stage 1", "to stage 0"];
const configKeys = ["width", "height", "deviceScaleFactor", "locale", "colorScheme", "cpuRate", "browserVersion", "browserMode"];
const finite = value => Number.isFinite(value) && value >= 0;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[1] + sorted[2]) / 2; // exactly four matching transition windows
}

function measurements(report) {
  if (report?.schema !== 1 || !Array.isArray(report.samples)) return null;
  const { config, openingDom } = report;
  if (!config || !["width", "height", "deviceScaleFactor", "cpuRate"].every(key => finite(config[key]) && config[key] > 0) ||
      !["locale", "colorScheme", "browserVersion", "browserMode"].every(key => typeof config[key] === "string" && config[key] !== "")) return null;
  if (!openingDom || !finite(openingDom.documentElements) || !finite(openingDom.sceneElements)) return null;
  const transitions = report.samples.filter(sample => typeof sample?.label === "string" && sample.label.startsWith("to stage "));
  if (transitions.length !== transitionLabels.length || transitions.some((sample, index) => sample.label !== transitionLabels[index])) return null;
  const fields = ["p95ms", "gapsOver50ms", "styleMsPerSecond", "mainThreadMsPerSecond", "durationSeconds"];
  if (transitions.some(sample => !fields.every(key => finite(sample[key])) || sample.durationSeconds <= 0)) return null;
  return {
    callbackP95Ms: median(transitions.map(sample => sample.p95ms)),
    longGapsPerSecond: median(transitions.map(sample => sample.gapsOver50ms / sample.durationSeconds)),
    styleMsPerSecond: median(transitions.map(sample => sample.styleMsPerSecond)),
    mainThreadMsPerSecond: median(transitions.map(sample => sample.mainThreadMsPerSecond)),
    documentElements: openingDom.documentElements,
    sceneElements: openingDom.sceneElements,
  };
}

// A review hint requires both meaningful absolute growth and proportional growth.
// These coarse tolerances are provisional, not validated device-specific SLOs.
const checks = [
  { key: "callbackP95Ms", label: "Transition callback gap p95 (ms)", absolute: 8, relative: 0.25 },
  { key: "longGapsPerSecond", label: "Transition callback gaps >50.2ms per second", absolute: 1, relative: 0.5 },
  { key: "styleMsPerSecond", label: "Style recalculation (ms/sec)", absolute: 40, relative: 0.25 },
  { key: "mainThreadMsPerSecond", label: "Main-thread task time (ms/sec)", absolute: 50, relative: 0.25 },
  { key: "documentElements", label: "Opening document elements", absolute: 30, relative: 0.1 },
  { key: "sceneElements", label: "Opening scene elements", absolute: 20, relative: 0.1 },
];

export function compareMobilePerformance(base, head) {
  const candidate = measurements(head);
  if (!candidate) return { comparable: false, reason: "Candidate report unavailable or incomplete. Check the candidate behavior-test job and logs.", rows: [] };
  const baseline = measurements(base);
  if (!baseline) return { comparable: false, reason: "Baseline report unavailable or incomplete. The candidate behavior test remains authoritative; no numeric regression claim.", rows: [] };
  if (configKeys.some(key => base.config[key] !== head.config[key])) return { comparable: false, reason: "Benchmark browser or configuration changed; measurements are not comparable.", rows: [] };
  const rows = checks.map(check => {
    const before = baseline[check.key];
    const after = candidate[check.key];
    const change = after - before;
    return { ...check, before, after, change, advisory: change > check.absolute && change > before * check.relative };
  });
  return { comparable: true, rows };
}

export function formatMobileComparison(result) {
  const header = ["## Mobile performance (landing page)", "", "Head and base use the same Playwright browser, mobile viewport, and CPU setting on one CI runner, sequentially.", "The measurements are callback intervals and browser work—not displayed FPS, GPU utilization, battery drain, or a physical phone test.", ""];
  if (!result.comparable) return [...header, `**No numeric comparison:** ${result.reason}`, ""].join("\n");
  const rows = result.rows.map(row => `| ${row.label} | ${row.before.toFixed(1)} | ${row.after.toFixed(1)} | ${row.change > 0 ? "+" : ""}${row.change.toFixed(1)} | >${row.absolute} and >${Math.round(row.relative * 100)}% | ${row.advisory ? "Review" : "—"} |`);
  return [
    ...header,
    "Transition results are medians of four fixed Start ↔ LiveCV? sample windows; DOM counts are opening-stage snapshots.",
    "A review hint requires both the absolute and relative tolerances to be exceeded. Timing and DOM changes never fail the job by themselves.",
    "",
    "| Metric | Baseline | Candidate | Change | Review tolerance | Signal |",
    "| --- | ---: | ---: | ---: | --- | --- |",
    ...rows,
    "",
    result.rows.some(row => row.advisory) ? "**Review flagged changes** using the JSON diagnostics and a physical handset before concluding that there is a regression." : "No diagnostic tolerance exceeded; this is not physical-device performance certification.",
    "The existing candidate assertions for sleeping scenes, inert attributes, viewport behavior, navigation and reduced motion are the blocking gate.", "",
  ].join("\n");
}

async function readReport(file) {
  try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , baseFile, headFile] = process.argv;
  if (!baseFile || !headFile) throw new Error("Usage: node scripts/qa/mobile-performance-compare.mjs <base.json> <head.json>");
  console.log(formatMobileComparison(compareMobilePerformance(await readReport(baseFile), await readReport(headFile))));
}
