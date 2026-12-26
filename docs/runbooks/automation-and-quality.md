# Automation and quality checks

These GitHub Actions extend the [Git workflow](../guides/development/git-workflow.md) and [testing and validation](testing-and-validation.md) procedures. Existing CI, database-security, Claude review, Netlify previews and the real E2E lifecycle suite have separate purposes. A workflow run or preview is not permission to merge or deploy. Preserve desktop and mobile functionality, accessibility, privacy and published CV snapshot boundaries.

## What runs when

| Automation | Trigger | Result and severity |
| --- | --- | --- |
| PR Quality Checker | PR opened, updated, retitled, or metadata changed | Summary with branch/title/commits, issue reference, labels, milestone and assignee. Missing fields are advisory, not a hard failure. Introduced merge-conflict markers in app TS/TSX/CSS fail the check. |
| Documentation Checker | Same PR job | Changed UI/API/data/CI paths without relevant docs and missing relative Markdown paths are review hints. It does not infer screenshot correctness or force a documentation change for every refactor. |
| Code Health Tracker | Same PR job | Base merge-point versus candidate: physical LOC, largest/growing files, lexical control tokens and repeated 8-line windows. No arbitrary LOC or complexity gate; these are heuristics, not an AST-based cyclomatic complexity or duplicate-percentage measurement. |
| Mobile Performance Gate | PR affecting landing/app UI, assets, configuration or benchmark | Runs existing behavior assertions on production builds, with a baseline for advisory diagnostics when measurable. Candidate functional failures block; numeric deltas alone do not. |
| Dependency Guardian | Mondays 06:15 UTC or manual | `npm audit --omit=dev --audit-level=high` checks the lockfile. High/critical vulnerabilities or audit failure are red; moderate/low findings are reported. Dependabot proposes up to two concurrent routine weekly update PRs, grouped by production/development patch/minor. No auto-merge. |
| Release Guardian | Push to master, daily 06:35 UTC or manual | Read-only GET/HEAD checks of public PL/EN routes, guides, sitemap/robots/llms, and signed-out redirects. Public health errors fail the check. Commit provenance may be unconfirmed; never equate a working site with the latest release. |
| Project Manager | Mondays 06:15 UTC or manual | Read-only snapshot of open issues/PRs/milestones plus exact-head CI and preview status for up to 30 PRs. Incomplete metadata and unknown checks are explicit. No issue, project or PR status mutations. |

Use the Actions job summary and short-lived artifacts for reports. No new runtime dependency or app data access is required. PR jobs run with read-only permissions, no secrets and no `pull_request_target` execution. The scheduled/manual jobs use only the repository token with scoped read permissions and do not send comments, close issues, deploy or publish CVs. Do not expose production credentials in these jobs.

## PR report

From a checkout with both Git revisions and their merge base, supply a genuine pull-request event JSON for the intended comparison:

```bash
node --test tests/pr-quality-automation.test.mjs
GITHUB_EVENT_PATH=/path/to/pr-event.json node scripts/qa/pr-quality.mjs
```

A PR report identifies the scope and visible issue reference, but cannot establish that the referenced issue or the native GitHub Projects board membership/priority field is correct. Missing Project v2 metadata still needs owner review. Existing branch protection remains unchanged; do not make a path-filtered workflow a required check for all commits without handling skipped paths.

## Mobile benchmark

The mobile workflow checks out the PR head and current base, builds both and runs the same candidate benchmark on the same runner, sequentially. The Chromium headless-shell configuration uses a 360 × 800 mobile viewport, DPR 3, PL, dark theme and CPU throttling ×2. Baseline setup/build or test failure is disclosed instead of blocking the head just because a baseline is unavailable. A failed candidate behavior assertion is a failed job.

For a local comparison, prepare two production-build checkouts using `npm ci`, `npx playwright install chromium --only-shell` and `NEXT_PUBLIC_APP_BASE_URL=https://opencivera.example npm run build`. Then from the candidate benchmark checkout:

```bash
QA_CPU_RATE=2 node scripts/qa/mobile-performance-run.mjs /path/to/baseline tmp/mobile/base
QA_CPU_RATE=2 node scripts/qa/mobile-performance-run.mjs /path/to/candidate tmp/mobile/head
node scripts/qa/mobile-performance-compare.mjs tmp/mobile/base/metrics.json tmp/mobile/head/metrics.json
node --test tests/mobile-performance-gate.test.mjs
```

Run sequentially on an idle machine with no existing server on port 3101. The launcher owns and stops only its own server. Compare matched browser/configuration and four fixed transition windows; inspect the JSON and logs (retained for seven days). Numeric review tolerances require both an absolute and a proportional increase; timing and DOM deltas alone do not prove a regression. The gate measures callback intervals, main-thread work and DOM counts, **not displayed FPS, GPU utilization, battery drain, or a physical handset**. Validate visually on a real phone and desktop for animation/layout changes. This is separate from the proposed adaptive runtime motion fallback.

## Maintenance and release

Run **Maintenance Guardian** or **Release Guardian** using Actions → workflow → Run workflow once they are on the default branch. The version update configuration becomes active only when it is on the default branch; Dependabot-generated branch names/commit subjects won't match the human issue-scoped convention, so review their advisory metadata and link an issue as appropriate before merging. Security updates are managed separately by GitHub's security-update setting; the routine two-PR limit does not govern that setting. Do not enable automatic merges.

For focused local read-only checks:

```bash
node --test tests/maintenance-guardians.test.mjs
npm audit --omit=dev --audit-level=high
GITHUB_REPOSITORY=Sysdrummatic/resume-studio node scripts/qa/project-guardian.mjs
GITHUB_REPOSITORY=Sysdrummatic/resume-studio GITHUB_SHA=$(git rev-parse HEAD) node scripts/qa/release-guardian.mjs
```

The GitHub API calls are GET-only, bounded and do not follow redirects. An optional `GH_TOKEN` must be read-only and scoped to the intended repository; Actions uses its job token. Project reports cap pagination and PR CI lookups, and do not infer native Project v2 membership or priority from the project badge. Unknown/not-observed CI is not green.

The release guard checks the currently served `https://opencivera.com` without credentials and never creates accounts, writes data or publishes LiveCVs. A push to master can precede Netlify publication, so only a current GitHub production deployment record with matching commit SHA, success and public origin confirms release provenance. If Netlify does not publish that metadata, the guard explicitly reports **unconfirmed** even when the site is healthy; verify the exact production deployment in the provider UI. Technical SEO checks are not indexing/AI visibility proof. Netlify billing/credit usage is not available from these read-only GitHub data sources; check the team billing dashboard before releasing. No auto-rollback or production deployment is performed.
