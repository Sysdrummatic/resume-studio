import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { posix } from "node:path";

// Advisory checks encode the current conventions in docs/guides/development/git-workflow.md.
const branchPattern = /^ocv-(\d{4,})-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const scopedTitle = /^(feat|fix|refactor|docs|test|chore)\(ocv-(\d{4,})\): .+$/;
const types = ["bug", "feature", "docs", "security", "chore"].map(x => "type: " + x);
const priorities = ["critical", "high", "meduim", "low"].map(x => "priority: " + x);

export function analyzeMetadata(pr, subjects = []) {
  const warnings = [];
  const scope = pr.head?.ref?.match(branchPattern)?.[1];
  if (!scope) warnings.push("Branch is not in the current ocv-NNNN-short-description format (legacy PRs are allowed).");
  const matchesScope = value => {
    const found = String(value ?? "").match(scopedTitle)?.[2];
    return Boolean(found && (!scope || scope === found));
  };
  if (!matchesScope(pr.title)) warnings.push("Title does not match the current scoped Conventional Commit convention.");
  const nonconforming = subjects.filter(subject => !matchesScope(subject));
  if (nonconforming.length) warnings.push(`Commit subjects requiring review: ${nonconforming.length} of ${subjects.length} (including any legacy commits).`);
  if (scope) {
    const issue = String(Number(scope));
    const ref = new RegExp(`(?:^|[\\s(])#${issue}(?![0-9])|https://github\\.com/Sysdrummatic/resume-studio/issues/${issue}(?![0-9])`, "im");
    if (!ref.test(pr.body ?? "")) warnings.push(`PR description has no visible matching issue reference (#${issue}); verify the issue link in GitHub.`);
  }
  const labels = (pr.labels ?? []).map(label => label.name);
  if (!labels.includes("project: OpenCiVera")) warnings.push("Project badge label is missing.");
  if (labels.filter(label => types.includes(label)).length !== 1) warnings.push("Exactly one repository type label is expected.");
  if (labels.filter(label => priorities.includes(label)).length !== 1) warnings.push("Priority label missing or ambiguous.");
  if (!pr.assignees?.length) warnings.push("Assignee is missing.");
  else if (!pr.assignees.some(a => a.login === "Sysdrummatic")) warnings.push("Assignee differs from the default owner; verify intentional delegation.");
  if (!pr.milestone) warnings.push("Milestone is missing; select the appropriate current phase.");
  return { warnings, projectNote: "Project v2 board membership, native priority and actual issue linkage require owner/Projects access and are not verified here." };
}

export function documentationImpact(changed) {
  const docs = path => path.startsWith("docs/") || path.startsWith("app/docs/");
  const ui = path => path.startsWith("app/") && !/^(app\/(api|lib|docs)\/)/.test(path);
  const api = path => /^(app\/api\/|supabase\/migrations\/|app\/lib\/(?:auth|resume-|supabase-))/.test(path);
  const workflow = path => /^(\.github\/workflows\/|scripts\/qa\/|package\.json$|netlify\.toml$)/.test(path);
  const warnings = [];
  if (changed.some(ui) && !changed.some(docs))
    warnings.push("Possible user-facing or visual change without accompanying documentation: review guides, screenshots and PL/EN text.");
  if (changed.some(api) && !changed.some(docs))
    warnings.push("Possible API/data/contract change without documentation: review guides, ADRs and manual security scenarios.");
  if (changed.some(workflow) && !changed.some(p => /^docs\/(?:runbooks|guides\/development)\//.test(p)))
    warnings.push("Possible development workflow change without runbook/development-guide update.");
  return warnings;
}

// Detect common inline Markdown references conservatively; anchors and absolute
// routes aren't repository paths. No full Markdown parser or outbound link crawl.
export function missingRelativeLinks(path, content, tracked) {
  const missing = new Set();
  let fence = null;
  for (const line of content.split(/\r?\n/)) {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (fence === marker[1][0]) fence = null;
      continue;
    }
    if (fence) continue;
    const prose = line.replace(/`[^`]*`/g, "");
    for (const match of prose.matchAll(/!?\[[^\]\n]+\]\((?:<([^>]+)>|([^\s)]+))(?:\s+"[^"]*")?\)/g)) {
      const link = match[1] ?? match[2];
      if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(link)) continue;
      const raw = link.split(/[?#]/)[0];
      if (!raw || !(/^(?:\.\.?\/)/.test(raw) || /\.[a-z0-9]{1,6}$/i.test(raw))) continue;
      let target;
      try { target = posix.normalize(posix.join(posix.dirname(path), decodeURIComponent(raw))); }
      catch { continue; }
      if (!tracked.has(target) && ![...tracked].some(item => item.startsWith(target + "/"))) missing.add(target);
    }
  }
  return [...missing].sort();
}

const isSource = path => /^app\/.*\.(?:tsx?|css)$/.test(path);
const sourceLineCount = content => content === "" ? 0 : content.replace(/\r\n/g, "\n").split("\n").length - Number(content.endsWith("\n"));
const tokens = content => (content.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm,"").match(/\b(?:if|for|while|switch|case|catch)\b|&&|\|\||\?\?/g) ?? []).length;
function eligible(line) {
  const text = line.trim();
  return text && !/^(?:\/\/|\/\*|\*|\*\/)/.test(text);
}

export function scanHealth(sources) {
  const metrics = { files: 0, lines: 0, tsLines: 0, cssLines: 0, controlTokens: 0, repeatedWindows: 0, largest: [], candidates: [], perFile: {} };
  const repeats = new Map();
  for (const { path, content } of sources) {
    if (!isSource(path)) continue;
    const lines = sourceLineCount(content);
    metrics.files++;
    metrics.lines += lines;
    metrics.perFile[path] = lines;
    if (path.endsWith(".css")) { metrics.cssLines += lines; continue; }
    metrics.tsLines += lines;
    metrics.controlTokens += tokens(content);
    // Exact 8 eligible-line windows after edge whitespace normalization;
    // overlapping windows are counted independently (not duplicate percentages).
    const normalized = content.split(/\r?\n/).filter(eligible).map(line => line.trim());
    for (let offset = 0; offset + 8 <= normalized.length; offset++) {
      const window = normalized.slice(offset, offset + 8);
      if (window.filter(line => /[a-zA-Z0-9]/.test(line)).length < 4) continue;
      const key = window.join("\n");
      if (!repeats.has(key)) repeats.set(key, { count: 0, files: new Set() });
      const entry = repeats.get(key);
      entry.count++;
      entry.files.add(path);
    }
  }
  metrics.largest = Object.entries(metrics.perFile).map(([path,lines]) => ({path,lines})).sort((a,b) => b.lines-a.lines || a.path.localeCompare(b.path)).slice(0,5);
  const repeated = [...repeats.values()].filter(item => item.count > 1);
  metrics.repeatedWindows = repeated.length;
  metrics.candidates = [...new Set(repeated.flatMap(item => [...item.files]))].sort().slice(0,12);
  return metrics;
}

// Render user-controlled filenames/metadata as text, never raw HTML or Actions commands.
function safe(value) {
  return String(value ?? "").replace(/[\x00-\x1f\x7f]/g, " ").replace(/[&<>|_*\[\]`]/g, c => `&#${c.charCodeAt(0)};`);
}
function signed(n) { return n > 0 ? "+" + n : String(n); }
export function renderReport({ metadata, docs, links, before, after, changes, whitespaceCount, conflicts, baseline, head }) {
  const warnings = [...metadata.warnings, ...docs, ...links];
  const lines = ["## PR quality, documentation & code health",
    `Base (merge-base): ${safe(baseline)} · PR head: ${safe(head)} · changed files: ${changes.length}`,
    "",
    conflicts ? `**Failed:** ${conflicts} introduced merge conflict marker diagnostic(s) in application code.` : "**No hard failure:** no introduced merge conflict markers in application code.",
    "",
    "### Advisory findings",
    ...(warnings.length ? warnings.map(item => "- " + safe(item)) : ["- No findings from implemented heuristics."]),
    `- Git whitespace diagnostics (application code, advisory): ${whitespaceCount}.`,
    "- " + safe(metadata.projectNote),
    "",
    "### Production app source health",
    "| Metric | Base | Head | Delta |", "| --- | ---: | ---: | ---: |"
  ];
  for (const [label,key] of [["Files","files"],["Physical lines (TS/TSX + CSS)","lines"],["TS/TSX lines","tsLines"],["CSS lines","cssLines"],["Lexical control-flow tokens (TS/TSX)","controlTokens"],["Repeated exact 8-line windows (TS/TSX)","repeatedWindows"]])
    lines.push(`| ${label} | ${before[key]} | ${after[key]} | ${signed(after[key]-before[key])} |`);
  lines.push("", "Largest head files:", ...after.largest.map(f=>`- ${safe(f.path)}: ${f.lines} lines.`));
  const growth = Object.entries(after.perFile).map(([path,lines])=>({path,delta:lines-(before.perFile[path]??0)})).filter(item=>item.delta>0).sort((a,b)=>b.delta-a.delta).slice(0,5);
  if (growth.length) lines.push("", "Largest positive line changes:", ...growth.map(f=>`- ${safe(f.path)}: ${signed(f.delta)} lines.`));
  if (after.candidates.length) lines.push("", "Files containing repeated-window candidates (sample, not unique duplicate groups):", ...after.candidates.map(path=>"- "+safe(path)));
  lines.push("", "These are advisory physical-line and lexical heuristics, not measured cyclomatic complexity or proof of duplication. Review intent and tests; no LOC/duplication quota.");
  return lines.join("\n")+"\n";
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 32*1024*1024 });
}
function listPaths(commit) {
  return git("ls-tree","-r","--name-only","-z",commit).split("\0").filter(Boolean);
}
function getSources(commit, paths) {
  return paths.filter(isSource).map(path=>({path,content:git("show",`${commit}:${path}`)}));
}
function sha(value) {
  if (!/^[0-9a-f]{40,64}$/.test(value ?? "")) throw new Error("Missing or invalid event commit SHA");
  return value;
}
export function run(event) {
  const pr = event.pull_request;
  if (!pr) throw new Error("A pull_request event payload is required");
  const head = sha(pr.head?.sha);
  const base = sha(pr.base?.sha);
  const baseline = sha(git("merge-base",base,head).trim());
  const changes = git("diff","--name-only","-z","--no-renames",baseline,head).split("\0").filter(Boolean);
  const subjects = git("log","--format=%s","--no-merges",`${baseline}..${head}`).trim().split("\n").filter(Boolean);
  const basePaths = listPaths(baseline), headPaths = listPaths(head);
  const tracked = new Set(headPaths);
  const links = changes.filter(path=>path.endsWith(".md") && tracked.has(path)).flatMap(path=>
    missingRelativeLinks(path,git("show",`${head}:${path}`),tracked).map(target=>`Possible missing repository link in ${path}: ${target}`));
  const sourceChanges = changes.filter(isSource);
  const check = sourceChanges.length ? spawnSync("git",["diff","--check",baseline,head,"--",...sourceChanges],{encoding:"utf8",maxBuffer:32*1024*1024}) : {status:0,stdout:""};
  if (check.error || ![0,2].includes(check.status)) throw new Error("git diff --check could not complete");
  const diagnostics = check.stdout.split("\n");
  const whitespaceCount = diagnostics.filter(line=>/trailing whitespace|space before tab|new blank line/.test(line)).length;
  const conflicts = diagnostics.filter(line=>line.includes("leftover conflict marker")).length;
  return { metadata:analyzeMetadata(pr,subjects), docs:documentationImpact(changes), links, before:scanHealth(getSources(baseline,basePaths)), after:scanHealth(getSources(head,headPaths)), changes, whitespaceCount, conflicts, baseline, head };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (!process.env.GITHUB_EVENT_PATH) throw new Error("Set GITHUB_EVENT_PATH to the pull_request event JSON");
    const result = run(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,"utf8")));
    const report = renderReport(result);
    console.log(report);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
    process.exitCode = result.conflicts > 0 ? 1 : 0;
  } catch (error) {
    console.error("PR quality checker could not complete:", safe(error.message));
    process.exitCode = 1;
  }
}
