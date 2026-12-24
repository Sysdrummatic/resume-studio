# Device-aware performance and adaptive motion

**Date:** 2026-12-24

**Scope:** All browser-facing OpenCiVera features; particularly the landing story.
**Status:** Engineering standard. The adaptive runtime checker below is a proposed
implementation, not a feature already available in production.

## Product rule

A desktop experience may be visually rich. A phone experience must be fast,
readable and responsive, even on a modest device. Mobile performance is a
definition-of-done requirement, not an optional polish task. Security, data
integrity, functionality, accessibility and privacy are never traded for speed.

This does not prescribe a mobile-first design workflow or require desktop to use
the same presentation as mobile. For every modification consider its impact on
phones and adapt layout, assets, motion and rendering cost appropriately. A less
elaborate mobile presentation is acceptable; a stalled interface is not. Desktop
and mobile need equivalent content and actions, not identical effects. Apply
this to landing pages, public LiveCV, editor, dashboard and onboarding. Use
measured rendering costs, not viewport width alone, to reason about capability.

## What we learned from the landing

[Issue #334](https://github.com/Sysdrummatic/resume-studio/issues/334) and
[PR #335](https://github.com/Sysdrummatic/resume-studio/pull/335) started with
visible stutter on a physical Moto G42 running Brave. Subsequent
[#338](https://github.com/Sysdrummatic/resume-studio/pull/338),
[#339](https://github.com/Sysdrummatic/resume-studio/pull/339) and
[#340](https://github.com/Sysdrummatic/resume-studio/pull/340) separated essential
copy from the decorative client scene, simplified the paper surface and used
SVG/PNG assets for repeated decorative content. The combined landing changes
are on master as of 8d83d0a. Final physical-device sign-off is not recorded.

An isolated emulated comparison in #338 reported p95 callback gaps decreasing
from 33.1 to 16.9 ms, 5 to 0 gaps above 50.2 ms and 576 to 368 DOM nodes for the
tested sequence. These are comparison results for that run, not a real-phone
FPS, thermal, power, or GPU measurement and not a universal release threshold.
Removing DOM nodes or choosing a file format by itself does not establish a win.

## Implementation standards

- Deliver essential headings, text, navigation, links and actions independently
  of decorative animation and its JavaScript. Keep the public content
  server-rendered, indexable and usable without scene code where relevant.
- Separate and lazily load optional scenes; avoid unnecessary hydration,
  duplicate DOM/data, repeated asset decoding and above-the-fold blocking work.
  Size images for their rendered dimensions and DPR. Compare an external SVG,
  PNG/WebP and CSS when appropriate; choose the smallest measured total cost,
  including decode, rasterization, layers and transferred bytes.
- Prefer compositor-friendly motion (transform/opacity where appropriate).
  Do not assume CSS 3D, GPU compositing, filters, large shadows, SVG or raster
  images automatically improve performance. Profile style/layout/paint,
  compositing, memory and long tasks. Batch layout reads and writes; cache
  geometry away from hot frame loops and avoid unchanged DOM attribute writes.
- On compact screens remove nonessential 3D depth, particles, orbiting objects
  and expensive continuous effects first. Keep text selectable and links tappable.
  Never hide functions or real CV contents to make a score look better.
- No idle decorative scene loop after a transition settles. Pause loops and
  optional autoplay off-screen, in hidden tabs and for reduced motion; cancel
  work and remove listeners/observers on unmount. Avoid a separate continuously
  running profiler. Keep user-directed interaction ahead of decorative work.
- Respect changes to `prefers-reduced-motion` at runtime. Essential content,
  focus, reading order, swipe/scroll and controls must survive the static mode.
- No new dependency or tracking service merely to estimate device capability.
  Use browser-native signals and local state; avoid UA model lists, hardware
  fingerprints, mandatory telemetry and assumptions about device price/age.

## Performance acceptance and evidence

Use the [validation runbook](../../runbooks/testing-and-validation.md#mobile-animation-performance-334)
for the current landing scripts, and [task checklists](../../CHECKLISTS.md) for all
UI changes. For performance-sensitive work:

| Signal | Target / acceptance |
|---|---|
| Core Web Vitals | Aim for LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at p75 of field visits, mobile and desktop separately when sufficient data exists. |
| Mobile animation | Smooth touch/scroll and timely controls; no missing images, skipped essential stage content, prolonged blank transitions or flicker. Diagnose p95 frame-callback gaps, gaps >50 ms and main-thread work against the previous release. |
| Idle and fallback | No ongoing decorative scene work after settling or while hidden; static/off mode has no running scene, carousel autoplay or rotating-word loop. |
| Regression budget | No unexplained mobile regression in measured animation timing, responsiveness, transferred JS/HTML/images, DOM or memory. A justified trade-off needs before/after evidence and explicit acceptance before merge. |

Field metrics are not lab scores. Report unavailable field data as unavailable;
Lighthouse/Playwright traces are diagnostic, not real handset sign-off. Do not
invent absolute bundle budgets until a comparable baseline has been measured.

Test production builds (not only a development server), on the same browser,
viewport, DPR, locale, theme, CPU/network settings and gesture sequence before
and after. Include cold and warmed runs, repeats without competing browser
tests, narrow 320–390 px layouts, landscape and toolbar collapse. Use the
existing 360×800 DPR 3 mobile scenario, 2× and 4× CPU-throttled diagnostics where
appropriate, and verify desktop separately. Review screenshots for visual drift.

For a new or materially altered animation, get a physical lower/mid-range
phone check before release (reference: Moto G42/Brave). Repeat Start ↔ LiveCV?,
Selection ↔ Your LiveCV mid-transition reversal, navigation/FAQ/signup, idle,
orientation and app background/return. Record browser/OS, build SHA and results.
If the handset is unavailable, state that explicitly; do not call emulation
physical sign-off or claim full mobile acceptance. For other UI changes, test
the affected real user flow at mobile and desktop widths. Keep screenshots,
profile data and clear regressions with the PR.

## Proposed adaptive motion checker (not implemented)

A browser cannot reliably determine the exact graphics throughput of a phone
from a model name or available memory. Instead, adapt to the actual responsiveness
of its current session. Start cheap and measure the animation that is already
running. Do not run a GPU benchmark during page load.

### Modes and precedence

| Mode | Behavior |
|---|---|
| Full | Default candidate on a normal large viewport; preserve the rich desktop story when it performs well. |
| Light | Mobile default, also first downgrade for a struggling full mode. Flat paper, fewer decorative layers and effects; keep the same nine stages. |
| Static (animations off) | Readable story with still illustrations or text, no 3D scene, autoplay, scroll-driven physics or rotating headline. Retain all essential content and links. |

A user's system reduced-motion preference or explicit animation-off selection
takes precedence over automatic quality. An explicit on/retry action may resume
the appropriate candidate tier only when system reduced motion does not forbid it.
Downgrade only during automatic operation; never bounce between modes while reading.
Use in-memory session state (optionally sessionStorage for a coarse mode/version
only). Do not send hardware hints, callback samples or identifiers to a server.

### Runtime algorithm — initial tuning proposal

1. Use the existing responsive query to choose full/light; if motion is reduced,
   off was selected, or runtime support is missing for the optional scene, use
   static. Render accessible content immediately; animation is enhancement.
2. While a visible, intersecting scene is actually moving, sample raw
   `requestAnimationFrame` timestamp differences in the existing scene loop
   (before any delta-time clamp). Do not create a second rAF loop. Skip initial
   warmup, off-screen/hidden intervals, and idle time; reset the previous
   timestamp when suspending or restarting.
3. Start with windows of 1 second of sampled active motion (at least four
   intervals; accumulate across short transitions without including idle gaps).
   Flag a window if ≥25% of intervals exceed 33.3 ms or at least three exceed
   50 ms. Two consecutive flagged windows cause one downgrade: full → light
   → static. Reset window counters at a mode change; no auto-upgrade in the
   session. These are deliberately provisional diagnostic thresholds, not a
   device classifier or a promise of displayed FPS. Calibrate on smooth and
   struggling real phones and tune false positives; one isolated slow frame
   or background return must not cause a downgrade.
4. An unsupported optional performance API is not evidence of a slow phone.
   Treat callback intervals as a proxy for responsiveness, not proof of GPU
   saturation, displayed frames, temperature or battery drain. Optional long
   task data can corroborate an investigation, but must not be required for
   this checker or spawn additional polling.
5. On downgrade, preserve the current reading position, selected stage, focus
   and CTA. In static mode actually unmount/stop the scene and unrelated
   decorative loops, not just hide CSS. Do not auto-load the heavy client chunk
   on initial static mode. Offer a localized, keyboard-accessible motion setting
   (including turning animation back on when appropriate).

### Integration with current landing

- `app/components/landing/landing-story.tsx` owns the interactive caption and
  feature UI, stage navigation, dynamic scene import, carousel and short-window
  simplified mode. Make a shared mode the source of truth there (or in a small
  reusable hook), rather than competing conditions across effects.
- `app/components/landing/landing-scene.tsx` owns scene construction, responsive
  paper, rendering loop and cleanup. Reuse its active frame timestamps and
  visibility state. Extend the current mobile/light variant rather than forking
  the story or adding a parallel renderer; keep stage/entry identity.
- Existing no-JS and late/failed-scene behavior is a starting point, not yet
  the runtime fallback. The caption slot observer currently disconnects when
  `data-ready` is set. When removing a running scene, clear scene-owned
  readiness/inert state and re-establish fallback navigation/captions, or make
  an accessible normal-flow static story. Synchronize the scroll and stage on
  transition; preserve the history and feature content. Do not rely on the
  existing short-window CSS-only simplification to save processing.
- Pause the independent feature drift, rotating word and decorative CSS motion
  in static mode. Use current localized dictionaries, not hardcoded labels.

### Tests required for implementation

- Unit-test the pure decision function with injected timestamps: healthy
  60/90/120 Hz, slow repeated windows, one spike, idle gap, hidden tab,
  warmup/reset, both downgrade levels and no auto-upgrade.
- Browser-test deterministic forced mode and sampled slow intervals; assert
  independent scene work/DOM is removed in static, not invisible but running.
  Check initially static avoids scene load, no duplicate loop after re-enable,
  no stale readiness, caption/navigation sync, six selected entries, CTA,
  FAQ, language links, keyboard/focus, copy and both themes. Toggle reduced
  motion and change viewport; ensure static mode is not overridden accidentally.
- Compare full/light/static production builds on the Moto G42 and at least one
  capable desktop or phone. Record measured intervals, main-thread work and
  visual/touch behavior separately. Tune thresholds before declaring the
  adaptive algorithm ready. Do not present simulated intervals as handset data.

## References

- [ADR 0026 — Native motion and portal typography](../../adr/0026-livecv-ui-css-3d-native-motion-and-portal-typography.md)
- [Design reference](../../../DESIGN.md)
- [Web Vitals (Google)](https://web.dev/articles/vitals)
- [requestAnimationFrame (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
- [Page Visibility API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
- [prefers-reduced-motion (MDN)](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)
