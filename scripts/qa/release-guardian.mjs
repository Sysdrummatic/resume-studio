import { pathToFileURL } from "node:url";
import { githubReadClient, safeText } from "./guardian-github.mjs";

export const PRODUCTION = "https://opencivera.com";
const GUIDE_PATHS = ["/docs/tutorials/what-is-a-livecv", "/docs/tutorials/one-master-cv-many-versions", "/docs/tutorials/cv-as-code-yaml"];
export const SEO_PATHS = ["/", "/resume", "/docs", ...GUIDE_PATHS];
const LANGUAGES = ["pl", "en"];

function attrs(tag) {
  return Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
    .map(match => [match[1].toLowerCase(), match[2] ?? match[3] ?? match[4]]));
}

function sameAbsoluteUrl(actual, expected) {
  try { return new URL(actual).href === expected; } catch { return false; }
}

export function assessSeo(html, path, language) {
  const issues = [];
  const lang = attrs(html.match(/<html\b[^>]*>/i)?.[0] ?? "").lang;
  if (lang !== language) issues.push("wrong html lang");
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map(match => attrs(match[0]));
  const expected = new URL(`${path}?lang=${language}`, PRODUCTION).href;
  const canonical = links.filter(link => link.rel?.toLowerCase() === "canonical");
  if (canonical.length !== 1 || !sameAbsoluteUrl(canonical[0].href, expected)) issues.push("missing or incorrect self-canonical");
  for (const code of [...LANGUAGES, "x-default"]) {
    const href = new URL(code === "x-default" ? path : `${path}?lang=${code}`, PRODUCTION).href;
    if (!links.some(link => link.rel?.toLowerCase() === "alternate" && link.hreflang === code && sameAbsoluteUrl(link.href, href))) {
      issues.push(`missing or incorrect hreflang ${code}`);
    }
  }
  if ([...html.matchAll(/<meta\b[^>]*>/gi)].map(match => attrs(match[0])).some(meta =>
    ["robots", "googlebot"].includes(meta.name?.toLowerCase()) && /\bnoindex\b/i.test(meta.content ?? ""))) {
    issues.push("unexpected noindex");
  }
  return issues;
}

export function assessRead(response, type, content) {
  const issues = [];
  if (response.status !== 200) issues.push(`expected HTTP 200, got ${response.status}`);
  const mime = response.headers.get("content-type") ?? "";
  if (type === "html" && !mime.includes("text/html")) issues.push("expected HTML");
  if (type === "xml" && !/(?:text|application)\/xml/i.test(mime)) issues.push("expected XML");
  if (type === "text" && !mime.includes("text/plain")) issues.push("expected plain text");
  if (content === "") issues.push("empty response");
  if (type === "html" && /\bnoindex\b/i.test(response.headers.get("x-robots-tag") ?? "")) issues.push("unexpected X-Robots-Tag noindex");
  return issues;
}

export function assessRedirect(response) {
  if (![301, 302, 303, 307, 308].includes(response.status)) return [`expected signed-out redirect, got ${response.status}`];
  try {
    const location = new URL(response.headers.get("location") ?? "", PRODUCTION);
    if (location.origin === PRODUCTION && location.pathname === "/login" && location.searchParams.get("reason") === "signed-out") return [];
  } catch { /* malformed redirect */ }
  return ["expected same-origin login?reason=signed-out redirect"];
}

export async function inspectProduction(fetchImpl = fetch) {
  const results = [];
  // Fixed HTTPS origin, GET/HEAD only, no redirect following or credentials.
  const read = async (path, method, assess) => {
    try {
      const attempt = async (timeout) => {
        const response = await fetchImpl(new URL(path, PRODUCTION), {
          method, redirect: "manual", signal: AbortSignal.timeout(timeout),
          headers: { "User-Agent": "OpenCiVera-Release-Guardian/1.0" }
        });
        return { response, body: method === "GET" ? await response.text() : "" };
      };
      // Retry once for transport failures only, within the workflow deadline.
      // An observed HTTP error is still a failure rather than silently retried.
      const { response, body } = await attempt(8000).catch(() => attempt(5000));
      results.push({ path, method, status: response.status, issues: assess(response, body) });
    } catch (error) {
      results.push({ path, method, status: null, issues: [`request failed: ${error.name}`] });
    }
  };
  for (const path of SEO_PATHS) {
    for (const language of LANGUAGES) {
      await read(`${path}?lang=${language}`, "GET", (response, body) => [
        ...assessRead(response, "html", body), ...assessSeo(body, path, language)
      ]);
    }
  }
  await read("/sitemap.xml", "GET", (response, body) => [
    ...assessRead(response, "xml", body),
    ...SEO_PATHS.flatMap(path => LANGUAGES.filter(lang => !body.includes(`<loc>${PRODUCTION}${path}?lang=${lang}</loc>`))
      .map(lang => `missing sitemap location ${path}?lang=${lang}`))
  ]);
  await read("/robots.txt", "GET", (response, body) => [
    ...assessRead(response, "text", body),
    ...(!body.includes(`Sitemap: ${PRODUCTION}/sitemap.xml`) ? ["missing canonical sitemap directive"] : [])
  ]);
  await read("/llms.txt", "GET", (response, body) => [
    ...assessRead(response, "text", body),
    ...GUIDE_PATHS.filter(path => !body.includes(`${PRODUCTION}${path}`)).map(path => `missing guide reference ${path}`)
  ]);
  for (const path of ["/dashboard", "/master-resume", "/admin"]) await read(path, "HEAD", assessRedirect);
  return results;
}

export async function inspectDeployment(get, expectedSha) {
  const unconfirmed = reason => ({ state: "unconfirmed", reason });
  if (!/^[a-f0-9]{40}$/i.test(expectedSha ?? "")) return unconfirmed("No exact expected repository commit.");
  try {
    const deployments = await get("/deployments?per_page=20");
    if (!Array.isArray(deployments)) return unconfirmed("Invalid GitHub deployment response.");
    // Do not accept older successes, previews or deployments of another SHA.
    const latest = deployments.filter(item => item.production_environment === true || item.environment?.toLowerCase() === "production")
      .sort((a, b) => b.id - a.id)[0];
    if (!latest) return unconfirmed("No production deployment in the latest 20 GitHub records.");
    const statuses = await get(`/deployments/${latest.id}/statuses?per_page=20`);
    if (!Array.isArray(statuses)) return unconfirmed("Invalid deployment status response.");
    const current = [...statuses].sort((a, b) => b.id - a.id)[0];
    if (latest.sha !== expectedSha) return unconfirmed("Latest production deployment record refers to a different commit.");
    if (current?.state !== "success") return unconfirmed(`Latest production deployment state is ${current?.state ?? "unknown"}.`);
    const url = current.environment_url;
    if (!url || new URL(url).origin !== PRODUCTION) return unconfirmed("Production deployment has no matching public environment URL.");
    return { state: "confirmed by GitHub deployment metadata", reason: `Deployment #${latest.id} matches the expected commit and public origin.` };
  } catch {
    return unconfirmed("GitHub deployment metadata unavailable; public health does not prove a specific commit was deployed.");
  }
}

export function formatReleaseReport(results, provenance, expectedSha, at = new Date().toISOString()) {
  const failures = results.filter(result => result.issues.length);
  const lines = [
    "# OpenCiVera release guardian", "", `Observed: ${at} UTC`, "",
    `- Expected repository commit: ${safeText(expectedSha ?? "unknown")}`,
    `- Deployment provenance: **${safeText(provenance.state)}** — ${safeText(provenance.reason)}`,
    `- Public read-only health: **${failures.length ? "FAIL" : "PASS"}** (${results.length - failures.length}/${results.length} checks passed)`,
    "- Health concerns the currently served production site, not necessarily the expected SHA.",
    "- No authentication, writes, browser scripts, deploy actions or Netlify credentials used.",
    "- This is technical availability/SEO validation, not indexing or AI discoverability evidence.",
    "- Netlify credit consumption/quota is not verified; consult team billing before a release.",
    "", "| Request | HTTP | Result |", "| --- | ---: | --- |"
  ];
  for (const result of results) lines.push(`| ${safeText(result.method)} ${safeText(result.path)} | ${result.status ?? "—"} | ${result.issues.length ? safeText(result.issues.join("; ")) : "PASS"} |`);
  return lines.join("\n") + "\n";
}

async function main() {
  const expectedSha = process.env.GITHUB_SHA;
  const get = githubReadClient({ repository: process.env.GITHUB_REPOSITORY, token: process.env.GH_TOKEN });
  const [results, provenance] = await Promise.all([inspectProduction(), inspectDeployment(get, expectedSha)]);
  process.stdout.write(formatReleaseReport(results, provenance, expectedSha));
  if (results.some(result => result.issues.length)) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    console.error(`Release check unavailable: ${error.message}`);
    process.exitCode = 1;
  });
}
