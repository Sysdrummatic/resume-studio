import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { analyzeMetadata, documentationImpact, missingRelativeLinks, scanHealth, renderReport } from "../scripts/qa/pr-quality.mjs";

const valid = {
  head: { ref: "ocv-0123-test-case", sha: "1".repeat(40) },
  base: { sha: "2".repeat(40) },
  title: "feat(ocv-0123): add feature",
  body: "Closes #123",
  assignees: [{ login: "Sysdrummatic" }],
  labels: [{ name: "type: feature" }, { name: "project: OpenCiVera" }, { name: "priority: meduim" }],
  milestone: { number: 6 },
};

test("current PR workflow metadata is recognized, including actual priority typo", () => {
  assert.deepEqual(analyzeMetadata(valid, ["feat(ocv-0123): add feature"]).warnings, []);
});

test("legacy branch and missing PR fields are reported, not classified as blockers", () => {
  const result = analyzeMetadata({ head: { ref: "feat/legacy" }, title: "old title", body: null, labels: [] }, ["old commit"]);
  assert.ok(result.warnings.some(item => item.includes("Branch")));
  assert.ok(result.warnings.some(item => item.includes("Milestone")));
  assert.ok(result.warnings.some(item => item.includes("Priority")));
  assert.equal(result.blockers, undefined);
});

test("matching branch and title scope do not overlook wrong issue and ambiguous labels", () => {
  const result = analyzeMetadata({ ...valid, title: "fix(ocv-9999): wrong", body: "Closes #999", labels: [...valid.labels, {name:"priority: high"}] }, ["chore(ocv-9999): wrong"]);
  assert.ok(result.warnings.some(item => item.includes("Title")));
  assert.ok(result.warnings.some(item => item.includes("issue")));
  assert.ok(result.warnings.some(item => item.includes("Priority")));
  assert.ok(result.warnings.some(item => item.includes("Commit")));
});

test("documentation checks are scoped to UI/API/DB/contract and workflow changes, not tests", () => {
  const changes = ["app/dashboard/dashboard-client.tsx", "app/api/resume/presets/route.ts", "supabase/migrations/new.sql", ".github/workflows/ci.yml"];
  const warnings = documentationImpact(changes);
  assert.ok(warnings.some(item => item.includes("user-facing")));
  assert.ok(warnings.some(item => item.includes("API/data")));
  assert.ok(warnings.some(item => item.includes("development workflow")));
  assert.deepEqual(documentationImpact([...changes, "docs/guides/features/guide.md", "docs/runbooks/testing-and-validation.md"]), []);
  assert.deepEqual(documentationImpact(["tests/dashboard.test.mjs"]), []);
});

test("relative repository Markdown link check skips external links, anchors and fenced samples", () => {
  const markdown = "[ok](../existing.md#part)\n[missing](./missing.md)\n![image](./img.png)\n[external](https://example.com)\n[local](#anchor)\n```md\n[ignore](./ignored.md)\n```\n";
  assert.deepEqual(missingRelativeLinks("docs/guides/a.md", markdown, new Set(["docs/existing.md", "docs/guides/img.png"])), ["docs/guides/missing.md"]);
});

test("health reports physical LOC, long file trends, branch-token and repeated-window candidates", () => {
  const block = Array.from({length: 8}, (_, i) => `const value${i} = ${i};`).join("\n");
  const baseline = [{path:"app/a.ts", content:block + "\n"}, {path:"app/a.css", content:".a { color: red; }"}];
  const head = [...baseline, {path:"app/b.ts", content:block + "\nif (ready) return value0;\n"}];
  const before = scanHealth(baseline);
  const after = scanHealth(head);
  assert.equal(before.lines, 9);
  assert.equal(after.lines, 18);
  assert.equal(after.files, 3);
  assert.equal(before.repeatedWindows, 0);
  assert.equal(after.repeatedWindows, 1);
  assert.equal(after.controlTokens, 1);
  assert.deepEqual(after.largest[0], {path:"app/b.ts",lines:9});
});

test("report escapes untrusted Markdown input and distinguishes warnings from failures", () => {
  const h = scanHealth([{path:"app/a.ts",content:"const a = 1;"}]);
  const report = renderReport({ metadata:{warnings:["Title <script>\n::error::unsafe"], projectNote:"not checked"}, docs:[], links:[], before:h, after:h, changes:[], whitespaceCount:0, conflicts:0, baseline:"abc", head:"def" });
  assert.doesNotMatch(report, /<script>/);
  assert.match(report, /advisory/i);
  assert.match(report, /no hard failure/i);
});

test("entry point reads actual git revisions and event, reports advisory metadata, fails introduced merge markers", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "ocv-pr-quality-"));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8"}).trim();
  git("init","-q"); git("config","user.email","e2e@example.test"); git("config","user.name","QA");
  mkdirSync(join(cwd,"app")); writeFileSync(join(cwd,"app","x.ts"),"const x = 1;\n");
  git("add","."); git("commit","-qm","legacy base"); const base=git("rev-parse","HEAD");
  writeFileSync(join(cwd,"app","x.ts"),"const x = 2;\n");
  git("add","."); git("commit","-qm","legacy head");
  const event=join(cwd,"event.json"); const summary=join(cwd,"summary.md");
  const entry=fileURLToPath(new URL("../scripts/qa/pr-quality.mjs", import.meta.url));
  const run=()=>{writeFileSync(event,JSON.stringify({pull_request:{...valid, title:"Legacy title", head:{ref:"feat/legacy",sha:git("rev-parse","HEAD")},base:{sha:base}}})); return spawnSync(process.execPath,[entry],{cwd,encoding:"utf8",env:{...process.env,GITHUB_EVENT_PATH:event,GITHUB_STEP_SUMMARY:summary}});};
  const okay=run(); assert.equal(okay.status,0,okay.stderr); assert.match(readFileSync(summary,"utf8"),/Title/);
  writeFileSync(join(cwd,"app","x.ts"),"<<<<<<< HEAD\nconst x = 3;\n=======\nconst x = 4;\n>>>>>>> other\n");
  git("add","app/x.ts"); git("commit","-qm","conflicting text");
  const failed=run(); assert.equal(failed.status,1,failed.stderr); assert.match(failed.stdout,/introduced merge conflict marker/i);
});
