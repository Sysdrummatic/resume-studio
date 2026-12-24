import test from "node:test";
import assert from "node:assert/strict";
import { boundedPages, githubReadClient, safeText } from "../scripts/qa/guardian-github.mjs";
import { collectProjectReport, formatProjectReport, missingMetadata, readPrChecks } from "../scripts/qa/project-guardian.mjs";
import { assessSeo, assessRedirect, inspectProduction, inspectDeployment, formatReleaseReport, PRODUCTION, SEO_PATHS } from "../scripts/qa/release-guardian.mjs";

const SHA = "a".repeat(40);
const OTHER_SHA = "b".repeat(40);
const REPO = "Sysdrummatic/resume-studio";
const json = value => new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } });
const html = (path, lang) => `<html lang="${lang}"><head>
<link href="${PRODUCTION}${path}?lang=${lang}" rel="canonical">
<link rel="alternate" hreflang="pl" href="${PRODUCTION}${path}?lang=pl">
<link rel="alternate" hreflang="en" href="${PRODUCTION}${path}?lang=en">
<link rel="alternate" hreflang="x-default" href="${PRODUCTION}${path}">
</head><body>CV</body></html>`;

test("GitHub guardian uses read-only requests, never follows redirects and validates repository", async () => {
  const calls = [];
  const get = githubReadClient({ repository: REPO, token: "fixture-token", fetchImpl: async (url, options) => {
    calls.push({ url: String(url), options });
    return json([]);
  } });
  assert.deepEqual(await get("/issues?state=open"), []);
  assert.equal(calls[0].url, `https://api.github.com/repos/${REPO}/issues?state=open`);
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.headers.Authorization, "Bearer fixture-token");
  assert.throws(() => githubReadClient({ repository: "https://evil.example/owner" }));
  await assert.rejects(() => get("//evil.example"));
});

test("pagination is bounded and explicitly reports incomplete counts", async () => {
  const pages = [];
  const get = async resource => { pages.push(resource); return Array(100).fill({ id: 1 }); };
  const report = await boundedPages(get, "/issues?state=open", 2);
  assert.equal(report.values.length, 200);
  assert.equal(report.truncated, true);
  assert.deepEqual(pages, ["/issues?state=open&per_page=100&page=1", "/issues?state=open&per_page=100&page=2"]);
  const complete = await boundedPages(async () => [{ id: 1 }], "/issues");
  assert.equal(complete.truncated, false);
});

test("PR report distinguishes exact-head CI and missing/unavailable checks from success", async () => {
  const calls = [];
  const get = async path => {
    calls.push(path);
    if (path.includes("workflow")) return { workflow_runs: [
      { id: 5, head_sha: OTHER_SHA, conclusion: "success" },
      { id: 4, head_sha: SHA, status: "in_progress" },
      { id: 3, head_sha: SHA, conclusion: "success" }
    ] };
    return { statuses: [{ context: "netlify/opencivera/deploy-preview", state: "pending" }] };
  };
  assert.deepEqual(await readPrChecks(get, { head: { sha: SHA } }), { ci: "in_progress", preview: "pending" });
  assert.ok(calls.every(path => path.includes(SHA)));
  assert.deepEqual(await readPrChecks(async () => { throw new Error("offline"); }, { head: { sha: SHA } }),
    { ci: "unavailable", preview: "unavailable" });
  assert.deepEqual(await readPrChecks(async path => path.includes("workflow") ? { workflow_runs: [] } : { statuses: [] }, { head: { sha: SHA } }),
    { ci: "not observed", preview: "not observed" });
});

test("project status excludes PRs from issue count, lists milestones and does not invent board fields", async () => {
  const calls = [];
  const labeled = { number: 2, title: "<img>|\nfixture", assignees: [{ login: "owner" }], milestone: { title: "QA" },
    labels: ["type: chore", "priority: meduim", "project: OpenCiVera"].map(name => ({ name })) };
  const get = async path => {
    calls.push(path);
    if (path.startsWith("/issues")) return [labeled, { number: 3, pull_request: {} }];
    if (path.startsWith("/pulls")) return [{ number: 3, title: "Draft", draft: true, head: { sha: SHA }, labels: [] }];
    if (path.startsWith("/milestones")) return [{ title: "QA", open_issues: 2, closed_issues: 5 }];
    if (path.startsWith("/actions")) return { workflow_runs: [] };
    if (path.startsWith("/commits")) return { statuses: [] };
    throw new Error("unexpected");
  };
  const report = await collectProjectReport(get);
  assert.equal(report.issues.length, 1);
  assert.equal(report.prs.length, 1);
  assert.deepEqual(missingMetadata(labeled), []);
  assert.deepEqual(missingMetadata(report.prs[0]), ["assignee", "milestone", "type label", "priority label", "project badge"]);
  const output = formatProjectReport(report, REPO, "2026-01-01T00:00:00Z");
  assert.match(output, /Open issues observed: 1/);
  assert.match(output, /Open PRs observed: 1 \(1 drafts\)/);
  assert.match(output, /not evidence of native Projects-v2/);
  assert.match(output, /not observed/);
  assert.ok(!output.includes("<img>"));
  assert.ok(output.includes(safeText(labeled.title)));
  assert.ok(calls.every(path => path.startsWith("/")));
});

test("SEO checks require lang, self canonical, both alternates and x-default", () => {
  const good = html("/docs", "en");
  assert.deepEqual(assessSeo(good, "/docs", "en"), []);
  assert.deepEqual(assessSeo(html("/", "en").replace(`hreflang="x-default" href="${PRODUCTION}/"`, `hreflang="x-default" href="${PRODUCTION}"`), "/", "en"), []);
  const bad = good.replace('lang="en"', 'lang="pl"').replace(`href="${PRODUCTION}/docs?lang=en" rel="canonical"`, 'href="https://elsewhere.example/" rel="canonical"')
    .replace('hreflang="x-default"', 'hreflang="de"').replace("</head>", '<meta name="robots" content="noindex"></head>');
  assert.deepEqual(assessSeo(bad, "/docs", "en"), [
    "wrong html lang", "missing or incorrect self-canonical", "missing or incorrect hreflang x-default", "unexpected noindex"
  ]);
});

test("private route gate refuses externally redirected or publicly exposed account pages", () => {
  const redirect = location => new Response(null, { status: 307, headers: { location } });
  assert.deepEqual(assessRedirect(redirect("/login?reason=signed-out")), []);
  assert.notDeepEqual(assessRedirect(redirect("https://elsewhere.example/login?reason=signed-out")), []);
  assert.notDeepEqual(assessRedirect(new Response("private data", { status: 200 })), []);
});

test("production checks issue only bounded same-origin GET/HEAD requests, no redirects or mutation", async () => {
  const calls = [];
  const fetchImpl = async (target, options) => {
    const url = new URL(target);
    calls.push({ url, options });
    const path = url.pathname;
    if (options.method === "HEAD") return new Response(null, { status: 307, headers: { location: "/login?reason=signed-out" } });
    if (path === "/sitemap.xml") return new Response(SEO_PATHS.flatMap(p => ["en", "pl"].map(l => `<loc>${PRODUCTION}${p}?lang=${l}</loc>`)).join("\n"), { headers: { "content-type": "application/xml" } });
    if (path === "/robots.txt") return new Response(`Sitemap: ${PRODUCTION}/sitemap.xml`);
    if (path === "/llms.txt") return new Response(SEO_PATHS.map(p => PRODUCTION + p).join("\n"));
    return new Response(html(path, url.searchParams.get("lang")), { headers: { "content-type": "text/html" } });
  };
  const results = await inspectProduction(fetchImpl);
  assert.equal(results.length, 18);
  assert.ok(results.every(row => row.issues.length === 0));
  for (const { url, options } of calls) {
    assert.equal(url.origin, PRODUCTION);
    assert.ok(["HEAD", "GET"].includes(options.method));
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers.Authorization, undefined);
  }
  let offlineCalls = 0;
  const offline = await inspectProduction(async () => { offlineCalls++; throw new TypeError("network unavailable"); });
  assert.equal(offlineCalls, 36); // At most one transport retry per route.
  assert.equal(offline.length, 18);
  assert.ok(offline.every(row => row.issues.length > 0));
});

test("deployment provenance requires latest production success for exact SHA and origin", async () => {
  const production = { id: 2, sha: SHA, environment: "Production" };
  const goodStatus = { id: 3, state: "success", environment_url: PRODUCTION };
  const get = (deployments, statuses) => async path => path.includes("/statuses") ? statuses : deployments;
  assert.equal((await inspectDeployment(get([production], [goodStatus]), SHA)).state, "confirmed by GitHub deployment metadata");
  for (const [deployments, statuses] of [
    [[{ ...production, environment: "deploy-preview" }], [goodStatus]],
    [[production, { ...production, id: 4, sha: OTHER_SHA }], [goodStatus]],
    [[production], [goodStatus, { ...goodStatus, id: 4, state: "pending" }]],
    [[production], [{ ...goodStatus, environment_url: "https://some-preview.netlify.app" }]]
  ]) assert.equal((await inspectDeployment(get(deployments, statuses), SHA)).state, "unconfirmed");
  assert.equal((await inspectDeployment(async () => { throw new Error("offline"); }, SHA)).state, "unconfirmed");
});

test("healthy site with no deployment evidence does not claim release confirmation or quota monitoring", () => {
  const formatted = formatReleaseReport([{ method: "GET", path: "/", status: 200, issues: [] }], {
    state: "unconfirmed", reason: "No production record."
  }, SHA);
  assert.match(formatted, /provenance: \*\*unconfirmed\*\*/);
  assert.match(formatted, /health: \*\*PASS\*\*/);
  assert.match(formatted, /not necessarily the expected SHA/);
  assert.match(formatted, /credit consumption\/quota is not verified/);
});
