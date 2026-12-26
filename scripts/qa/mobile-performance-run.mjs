// Run the same benchmark from this checkout against any *local* production build.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const [appDirArg, outputDirArg] = process.argv.slice(2);
assert.ok(appDirArg && outputDirArg, "Usage: node scripts/qa/mobile-performance-run.mjs <built-app-dir> <output-dir>");
const appDir = path.resolve(appDirArg);
const outputDir = path.resolve(outputDirArg);
const benchmarkDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.QA_MOBILE_PORT ?? 3101);
assert.ok(Number.isInteger(port) && port > 1024 && port < 65536, "Use an unprivileged local port");
const origin = `http://127.0.0.1:${port}`;
await mkdir(outputDir, { recursive: true });
await rm(path.join(outputDir, "metrics.json"), { force: true });

// Refuse to test or stop a pre-existing server, even if it is healthy.
const probe = createServer();
await new Promise((resolve, reject) => {
  probe.once("error", reject);
  probe.listen(port, "127.0.0.1", resolve);
});
await new Promise(resolve => probe.close(resolve));

const serverLog = createWriteStream(path.join(outputDir, "server.log"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
  cwd: appDir,
  env: { ...process.env, NEXT_PUBLIC_APP_BASE_URL: "https://opencivera.example", NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.pipe(serverLog, { end: false });
server.stderr.pipe(serverLog, { end: false });
let serverError;
server.on("error", error => { serverError = error; });
const serverClosed = once(server, "close").catch(() => []);
let benchmark;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (serverError) throw serverError;
    assert.ok(server.exitCode === null && server.signalCode === null, "Next exited before the benchmark; see server.log");
    const response = await fetch(origin, { signal: AbortSignal.timeout(2000), redirect: "error" }).catch(() => null);
    if (response?.ok) {
      await response.body?.cancel();
      ready = true;
      break;
    }
    await response?.body?.cancel();
    await delay(500);
  }
  assert.ok(ready, "Local production build did not become ready; see server.log");
  const benchmarkLog = createWriteStream(path.join(outputDir, "benchmark.log"));
  try {
    benchmark = spawn(process.execPath, [path.join(benchmarkDir, "landing-performance.mjs")], {
      env: { ...process.env, QA_BASE_URL: origin, QA_LANDING_METRICS_FILE: path.join(outputDir, "metrics.json"), QA_CPU_RATE: process.env.QA_CPU_RATE ?? "2", QA_USE_HEADLESS_SHELL: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 180_000,
    });
    benchmark.stdout.pipe(process.stdout);
    benchmark.stderr.pipe(process.stderr);
    benchmark.stdout.pipe(benchmarkLog, { end: false });
    benchmark.stderr.pipe(benchmarkLog, { end: false });
    const [code, signal] = await once(benchmark, "close");
    assert.equal(code, 0, `Mobile behavior benchmark failed (${signal || code}); see benchmark.log`);
  } finally {
    benchmarkLog.end();
    await once(benchmarkLog, "finish");
  }
} finally {
  if (benchmark && benchmark.exitCode === null && benchmark.signalCode === null) benchmark.kill("SIGTERM");
  if (server.exitCode === null && server.signalCode === null) {
    server.kill("SIGTERM");
    await Promise.race([serverClosed, delay(5000, undefined, { ref: false })]);
    if (server.exitCode === null && server.signalCode === null) server.kill("SIGKILL");
  }
  await serverClosed;
  serverLog.end();
  await once(serverLog, "finish");
}
