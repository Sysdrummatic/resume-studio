import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const fontDir = path.resolve("public/fonts");
const fonts = (await readdir(fontDir)).filter(name => /-(Regular|Medium|Bold)\.ttf$/.test(name));
assert.ok(fonts.length, "No static PDF fonts found");

for (const route of ["pdf", "pdf/preview"]) {
  const dir = path.resolve(".next/server/app/api/resume/export", route);
  const trace = JSON.parse(await readFile(path.join(dir, "route.js.nft.json"), "utf8"));
  const files = new Set(trace.files.map(file => path.resolve(dir, file)));
  const missing = fonts.filter(name => !files.has(path.join(fontDir, name)));
  assert.deepEqual(missing, [], `Missing fonts in ${route} trace: ${missing.join(", ")}`);
  console.log(`${route} export includes all ${fonts.length} static fonts`);
}
