import { pathToFileURL } from "node:url";
import { boundedPages, githubReadClient, safeText } from "./guardian-github.mjs";

const MAX_PR_CHECKS = 30;

export function missingMetadata(item) {
  const labels = (item.labels ?? []).map(label => typeof label === "string" ? label : label.name);
  return [
    !(item.assignees?.length) && !item.assignee ? "assignee" : null,
    !item.milestone ? "milestone" : null,
    !labels.some(label => label?.startsWith("type: ")) ? "type label" : null,
    !labels.some(label => ["priority: critical", "priority: high", "priority: meduim", "priority: low"].includes(label)) ? "priority label" : null,
    !labels.includes("project: OpenCiVera") ? "project badge" : null
  ].filter(Boolean);
}

export async function readPrChecks(get, pr) {
  const sha = pr.head?.sha;
  if (!/^[a-f0-9]{40}$/i.test(sha ?? "")) return { ci: "unknown head", preview: "unknown head" };
  const [ciResult, statusResult] = await Promise.allSettled([
    get(`/actions/workflows/ci.yml/runs?head_sha=${sha}&event=pull_request&per_page=10`),
    get(`/commits/${sha}/status`)
  ]);
  let ci = "unavailable";
  if (ciResult.status === "fulfilled") {
    const runs = ciResult.value.workflow_runs;
    if (Array.isArray(runs)) {
      const current = runs.filter(run => run.head_sha === sha).sort((a, b) => b.id - a.id)[0];
      ci = current ? current.conclusion ?? current.status ?? "unknown" : "not observed";
    }
  }
  let preview = "unavailable";
  if (statusResult.status === "fulfilled") {
    const statuses = statusResult.value.statuses;
    if (Array.isArray(statuses)) {
      const current = statuses.find(status => status.context === "netlify/opencivera/deploy-preview");
      preview = current?.state ?? "not observed";
    }
  }
  return { ci, preview };
}

export async function collectProjectReport(get) {
  const [issuesResult, prsResult, milestonesResult] = await Promise.all([
    boundedPages(get, "/issues?state=open"),
    boundedPages(get, "/pulls?state=open"),
    boundedPages(get, "/milestones?state=open")
  ]);
  const issues = issuesResult.values.filter(item => !item.pull_request);
  const prs = prsResult.values;
  const checks = new Map();
  // Avoid a burst of unbounded parallel requests or excessive CI/API use.
  for (let start = 0; start < Math.min(prs.length, MAX_PR_CHECKS); start += 4) {
    const group = prs.slice(start, Math.min(start + 4, MAX_PR_CHECKS));
    await Promise.all(group.map(async pr => checks.set(pr.number, await readPrChecks(get, pr))));
  }
  return {
    issues, prs, milestones: milestonesResult.values, checks,
    truncated: issuesResult.truncated || prsResult.truncated || milestonesResult.truncated,
    checkLimit: MAX_PR_CHECKS
  };
}

export function formatProjectReport(report, repository, at = new Date().toISOString()) {
  const { issues, prs, milestones, checks, truncated, checkLimit } = report;
  const link = (item, kind) => `[#${Number(item.number)}](https://github.com/${repository}/${kind}/${Number(item.number)})`;
  const lines = [
    "# OpenCiVera project status",
    "", `Observed: ${at} UTC (read only).`, "",
    `- Open issues observed: ${issues.length}`,
    `- Open PRs observed: ${prs.length} (${prs.filter(pr => pr.draft).length} drafts)`,
    `- Open milestones observed: ${milestones.length}`,
    truncated ? "- Pagination capped at 500 records per endpoint. Counts may be incomplete." : "- Pagination completed.",
    `- CI and Netlify preview checks refer only to the exact head of up to ${checkLimit} PRs.`,
    "- Missing labels or checks are advisory; no issue, PR or milestone was changed.",
    "- The project badge is a repository label, not evidence of native Projects-v2 membership or Priority.",
    "", "## Open milestones", "", "| Milestone | Open | Closed |", "| --- | ---: | ---: |"
  ];
  for (const milestone of milestones) {
    lines.push(`| ${safeText(milestone.title)} | ${Number(milestone.open_issues)} | ${Number(milestone.closed_issues)} |`);
  }
  if (!milestones.length) lines.push("| None observed | | |");
  lines.push("", "## Open PRs", "", "| PR | State | Exact head | CI | Preview | Missing metadata |", "| --- | --- | --- | --- | --- | --- |");
  for (const pr of prs) {
    const status = checks.get(pr.number);
    lines.push(`| ${link(pr, "pull")} ${safeText(pr.title)} | ${pr.draft ? "Draft" : "Open"} | ${safeText(pr.head?.sha?.slice(0, 12) ?? "unknown")} | ${safeText(status?.ci ?? "not checked")} | ${safeText(status?.preview ?? "not checked")} | ${missingMetadata(pr).join(", ") || "none observed"} |`);
  }
  if (!prs.length) lines.push("| None observed | | | | | |");
  lines.push("", "## Open issues", "", "| Issue | Milestone | Missing metadata |", "| --- | --- | --- |");
  for (const issue of issues) {
    lines.push(`| ${link(issue, "issues")} ${safeText(issue.title)} | ${safeText(issue.milestone?.title ?? "none")} | ${missingMetadata(issue).join(", ") || "none observed"} |`);
  }
  if (!issues.length) lines.push("| None observed | | |");
  return lines.join("\n") + "\n";
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY;
  const get = githubReadClient({ repository, token: process.env.GH_TOKEN });
  const result = await collectProjectReport(get);
  process.stdout.write(formatProjectReport(result, repository));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    console.error(`Project report unavailable: ${error.message}`);
    process.exitCode = 1;
  });
}
