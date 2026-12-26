# Testing and validation — Codex workflow

Working rules: [AGENTS.md](../../AGENTS.md).
Use checks that can detect regressions in the requested behavior.

## TDD for behavior changes

1. Reproduce the missing/incorrect behavior with the smallest relevant test.
2. Run it before implementation and confirm the expected failure.
3. Implement the smallest change that makes the test pass.
4. Refactor while keeping the test passing; reuse existing code and fixtures.
5. Run the default suite before declaring code changes complete.

Prefer behavioral tests of outputs, interactions, roles, ownership and failures.
For visual changes, a reproducible failing browser check can establish the
regression; do not create artificial unit tests for copy or CSS declarations.
Keep reusable automated regression checks in the repository when practical.

## Default suite

On Windows PowerShell:

```powershell
npm.cmd run verify
```

This runs `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd test`.
On other platforms use `npm run verify`. The package scripts are the command
source of truth.

For a focused Node test:

```powershell
node --test tests/onboarding-progress.test.mjs
```

Run the smallest relevant check after a meaningful implementation change.
For frontend/Next changes, run lint and typecheck once the code is ready.
Broaden checks when changes, failures or unresolved concerns justify it; avoid
rerunning unchanged passing suites without a reason.

For build/deployment-sensitive changes, use `npm.cmd run build` or
`npm.cmd run ci` as appropriate to the task.

For a hosted deploy (Netlify Deploy Preview or production), run
`npm.cmd run qa:env -- --target=preview|production` inside that scope before
smoke testing — it gates on the runtime config contract (missing values,
placeholders, wrong `NEXT_PUBLIC_APP_ENV`, unsafe URLs, incomplete e-mail
pair) without ever printing configured values. See
`docs/guides/development/environment-matrix.md` for the full variable
contract; passing the local unit tests proves the validator, not that the
real hosting scope has correct secrets configured.

## Documentation-only changes

Check referenced files, Markdown links, example commands and consistency with
current code. Run `npm.cmd test` when changing development/testing workflows.
Lint/typecheck/build can be omitted when no application or executable configuration
changes; report the reason. Do not describe documented manual scenarios as executed.

## CV visual regression

CI runs this test on synthetic documents without Supabase. Run locally from PowerShell with

```powershell
npx.cmd playwright install chromium --only-shell
$env:CV_VISUAL_TEST = "1"
node --test tests/cv-visual.test.mjs
```

For both column counts of each generated template, compare every preview page to the rendered
PDF for a short English CV and a multi-page Polish CV. Keep preview pagination on phones.
Check the public LiveCV independently for one continuous HTML document, uninterrupted
experience entries, working links, badge shape and single-column reflow without overflow
at 390 px. Review the PNGs in `tmp/cv-visual/` if a comparison fails. The mean RGB channel
difference uses a 0–255 scale after downsampling to 300 × 424 pixels for antialiasing tolerance.

The default two-column reference images in `tests/fixtures/cv-reference/` catch changes shared by
both renderers. For a deliberate design update set `$env:UPDATE_CV_REFERENCES = "1"` for one
local run, then remove the variable with `Remove-Item Env:UPDATE_CV_REFERENCES`. Inspect the PNG
diffs before committing them. CI never updates the references.

## Browser and integration checks

- **UI:** desktop/mobile, dark/light, relevant EN/PL copy, keyboard/focus, dialogs,
  overflow and the shared shell after navigating away.
- **Auth:** signup/verify/signin/signout, refresh and protected redirects when affected.
- **Admin/RBAC:** anonymous, user, recruiter, manager and admin boundaries, activity,
  verification, cross-account isolation and audit behavior.
- **Resume:** locale switching, draft save/load, import, revisions/rollback, export.
- **Publication:** selected snapshot content, consent, retries, stable links,
  unpublish/republish and no private-data fallback.
- **Public SEO:** canonical identity, locale selection, indexing and missing/inactive links.
- **Onboarding:** [User and Admin scenarios](../../docs/guides/test-scenarios/ONBOARDING_TEST_SCENARIOS.md).
- **SQL:** validate the actual new migration and policies/RPCs in an isolated
  environment; identify any real Supabase staging checks still needed.

Preserve existing development servers. Reuse an appropriate server or create an
isolated test instance; do not stop the user's process merely to free a port/lock.
Use test data for publication checks.

### End-to-end CV lifecycle (local Supabase)

Unlike the isolated dashboard/CV visual tests, `npm run test:e2e` launches the
production Next.js build and real Chromium against a **disposable local
Supabase CLI stack**. The first suite follows signup, sign-in, onboarding,
reviewed YAML import, Experience Base editing, private version creation and
style selection, anonymous published LiveCV, publication lifecycle, four
exports and cross-account access control. UI interactions use the actual app;
language creation, snapshot updates/withdrawal and download checks use its
real HTTP endpoints. The service role only provisions/confirms synthetic test
accounts and deletes them afterward. Email delivery and OTP verification are
not tested by this suite. There are no mocked app API responses.

CI runs the `end-to-end` job for PRs targeting master/main and on their pushes.
It uses the same pinned Supabase CLI as `database-security`, its own runner,
a production build with a reserved `.example` canonical origin and a fresh
local stack. Before starting Supabase it removes the custom SMTP block in
that disposable checkout so signup email uses the local catcher, never Resend.
It uploads synthetic screenshots, traces and Next logs on failure
for three days. A failed stage reports its scenario ID. The normal `npm test`
only runs the environment guard and skips the live lifecycle; `npm run test:e2e`
requires the environment and fails instead of silently skipping.

For a **fresh disposable checkout** on a machine with Docker, Node 22 and
Supabase CLI 2.105.0, use Bash (do not run this against a developer's existing
Supabase project or with real user data):

```bash
npm ci
npx playwright install chromium --only-shell
export NEXT_PUBLIC_APP_ENV=e2e
node scripts/qa/prepare-e2e-supabase.mjs
supabase start
set -a
eval "$(supabase status -o env \
  --override-name api.url=NEXT_PUBLIC_SUPABASE_URL \
  --override-name auth.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY \
  --override-name auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY)"
set +a
export NEXT_PUBLIC_APP_BASE_URL=https://opencivera.example
npm run build
npm run test:e2e
supabase stop --no-backup
```

The suite refuses any Supabase URL other than `http://127.0.0.1:54321`, a
production environment/canonical origin, or missing keys. Port 3000 must be
free; it refuses to attach to an existing app instead of stopping it. Test
accounts and content are fictional. Do not copy production keys even onto a
local machine. The browser has separate owner, anonymous mobile and outsider
contexts; the test asserts snapshots are filtered and the private data survives
negative cross-account requests. Treat local test artifacts as short-lived
because they contain synthetic session information.

Follow-up coverage: mail link/OTP delivery, history and rollback, Joyride tours
once their PR lands, fault injection/retry, and a broader PL/EN UI, theme,
viewport and browser matrix. A mobile viewport is not a physical handset test.
Production monitoring remains read-only and separate from E2E.

### Landing animation

With the application running, execute `node scripts/qa/landing-animation.mjs`.
It defaults to `http://localhost:3000`; set `QA_BASE_URL` for another local/preview
instance and `QA_SCREENSHOTS` for a fixed screenshot folder (otherwise a new OS
temporary directory, printed at the end). It uses the installed Playwright Chromium,
runs every check and lists all failures; exit code 1 when any check fails.

It checks the current CSS 3D landing (the old homepage iframe and
`/animations/opencivera-animation.html` are gone):

- Tab and Shift+Tab never land on a hidden or faded control; closing a feature card (Escape or its button) gives
  the focus back to the button that opened it.
- Without JavaScript the page opens at the top, scrolls to the footer, and `/#faq`
  shows the FAQ with native `<details>`.
- On a phone every stage button has its PL/EN stage label as its name and
  `aria-current` on the active one.
- Reduced motion switched on and off three times in an open tab: the scene loop and the
  rotating word stop at once, and come back as one loop (rAF calls per frame).
- The phone feature carousel drifts, holds while the focus is in the list (more than
  4s), drifts again after, and gives way to a finger scroll.
- On a short computer window Escape and the screen's button both lead to the simplified
  version.
- With the scene chunk blocked or slow, each stage still shows its text and signup works;
  a late scene takes over on the same stage.
- CTAs and the sample link keep their routes, `/login` renders, no runtime errors.
- Screenshots of stages 0, 1, 4, 6 and 8 on desktop and phone, PL/EN, light/dark, for
  comparing frames before and after a change.

Motion quality itself still needs a look in a real browser. These are local checks,
not Supabase integration or production validation.

#### Mobile animation performance (#334)

Run `node scripts/qa/landing-performance.mjs` with `QA_BASE_URL` pointing to a
production build. The default is `http://localhost:3000`. Use the same browser,
viewport and CPU settings on both revisions. The script uses Chromium at 360 × 800
CSS pixels, DPR 3, Polish, dark theme and touch input. Set `QA_BROWSER_PATH` to a
Chromium-based executable such as Brave and `QA_CPU_RATE=2` for a separate run at
half CPU speed. Run each comparison without other browser tests in parallel.

The script checks that the opening scene has no looping background particles.
On the phone, Start and LiveCV? must stop requesting frames after settling.
The LiveCV? window draws once and stays visible. Check that the paper uses
one surface on both devices. Orbiting tiles mount on desktop and disappear
when resizing back to a phone.
During each Start ↔ LiveCV? transition the browser checks for repeated
`inert` writes. Only the settled caption accepts focus, and hidden captions
have no active transform.
It reports the 95th percentile of intervals between frame callbacks,
gaps over 50 ms, style recalculation time and main-thread time per second for
four Start ↔ LiveCV? transitions. These timings depend on the machine. Only the
carousel should request frames once the phone's Features scene settles. Enabling
reduced motion should stop both loops, and disabling it should restore the
carousel and navigation. The script fails if these behaviors regress.

For device sign-off, repeat in Brave on a Moto G42. Compare touch scroll, quick
reversals, the last-to-first jump and 30 seconds at rest on Start, Your LiveCV
and Features. Check orientation changes, tab backgrounding and return. Record
the browser version and separate emulated results from device measurements.
Compare CPU and GPU activity separately. Callback frequency alone cannot show
how many frames reached the display or how much power the device used.

Run `node scripts/qa/landing-profile.mjs` once for each production build. Use
different `QA_SCREENSHOTS` directories. The script records all nine stages
in Polish dark mode, aiming for the same 16 forward and reverse transitions
at 1440×900 and 360×800 (DPR 3, touch, CPU throttled 4×). Compare the JSON
reports alongside the images. Interval samples cover scrolling until the
caption settles. The trace also includes screenshot and frame-reveal waits.
GPU process tasks and raster times can overlap. They do not measure hardware
utilization. Compare the same Chromium channel with no competing tests.

#### Paper layout and navigation

The landing combines `paper.svg` with checked-in transparent PNGs for CVs, strips and anonymous files.
After changing the public sample, localized version titles, print typography or
paper dimensions, run `node scripts/dev/landing-prints.mjs` from the repository
root with Playwright Chromium installed. Review and commit `public/images/landing/`
and `app/components/landing/scene-prints.module.css` together. The generator uses
the public sample in both languages and records crop positions from the same
render as the PNGs. The login page keeps its own live layout.

Check the three versions with motion reduced, then enable motion and scrub
forward and backward across selection and assembly. Each strip should meet the
matching entry without clipping, double text or a jump when the page settles.

Run `node scripts/qa/landing-paper.mjs` against the same app to check compact
layouts and rapid navigation. It verifies that the decorative papers have no
live text and their PNGs decode in PL and EN. It accepts the same `QA_BASE_URL` and
`QA_SCREENSHOTS` variables. Chromium checks the Polish dark theme at 768×800,
800×600, 900×700, 768×1024, 820×1180, 360×640 and 320×568. It checks the paper
against the caption and rail bounds and samples the visible paper in screenshots
to detect a gradient covering a strip. With reduced motion enabled it verifies
that scrolling, the active button, the caption and the visible scene agree after
rapid jumps 3 → 4 → 3, 4 → 3 → 4, 2 → 3 → 2 and 3 → 4 → 5 (zero-based stages).

Check the paper animation manually on desktop and phone in PL and EN, in both themes.
Scroll or use the stage buttons. Timing follows scroll progress.

1. Watch Ariana Holt’s papers fan out and settle into a stack. Check for straight edges,
   a bright centre and darker margins. Only the desktop pages sway. Leave Start and
   LiveCV? idle, then scroll again to check that the scene wakes immediately.
   Check that the navigation stays clear.
2. Advance to Selection. Six strips should leave the stack in sequence, showing
   two roles, education, a course and two skills. The source stack stays intact.
3. Advance to Your LiveCV. Each strip should turn into the matching printed entry
   on arrival. Check both skill columns, then reverse direction halfway through
   the transition and check for duplicated or missing rows. With motion enabled,
   time single steps on a phone in both directions. Allow about 2 seconds for
   Base ↔ Selection and 2.5 seconds for Selection ↔ Your LiveCV, plus any input
   delay. Check that captions hand over without a prolonged blank or double text.
4. With reduced motion enabled, jump between Selection and Your LiveCV. Check for
   six strips at Selection and six printed entries on the completed page.
5. Rotate a tablet and resize across the 767/768 and 979/980 boundaries. Check
   the fan, both actions, the six strips and the version fan against the rail
   and text. Switch motion preferences during a transition and verify the last
   selected stage remains visible.

6. Verify selection and copy on a later caption. After the window outline finishes,
   check that red, yellow and green dots appear in order without a play triangle.
   Reduced motion shows all three immediately. Check the enlarged central version.
   Scroll both ways through History: the pages cascade from the oldest at the top left
   to the current publication at the bottom right, parallel to the screen diagonal,
   and each page has its own horizontal line, all of one length, to its dot and date
   (no vertical line joins the dots).
7. On a portrait phone check that the final CV fills the space between the stage
   navigation and the heading. Scroll the footer into view and back. The signup
   action must stay usable. On a real phone scroll until the browser toolbar
   collapses: Scroll/Back and FAQ stay at the bottom edge, with no empty band below. Check the language links with another query parameter
   present. Switching theme keeps the URL.

## Browser automatic darkening

With the built local app running, run `node scripts/qa/browser-theme.mjs`
(Playwright Chromium, optional `QA_BASE_URL`, `QA_BROWSER_PATH` and
`QA_SCREENSHOTS`). The CI runs the same check after the build. It checks
actual screenshot brightness for the portal and the CV paper with Chromium Auto
Dark both on and off, in light/dark, EN/PL and phone/desktop viewports. It also
checks the system default, keyboard toggle and persistence after reload.

For physical acceptance, use Samsung Internet on a Galaxy phone: enable browser
Dark sites and system dark mode, open the landing and sample CV, switch the
portal both ways, reload and repeat with browser Dark sites disabled. Light
portal surfaces should remain light and CV paper should retain its template
colors in both themes. Compare Android Chrome and repeat in portrait/landscape.
Browser emulation is not a Samsung Internet test; report the device and browser
version separately. Keep forced-colors/high-contrast available; no inversion
filters or device detection.

## Reporting

State the commands and outcomes, browser checks actually performed, and remaining
failures or unavailable checks. Identify mocked services and isolated databases;
they do not establish that production or real Supabase integration was tested.
Distinguish local completion, migration application, push and deployment.


