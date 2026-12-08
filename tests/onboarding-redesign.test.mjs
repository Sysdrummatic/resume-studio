import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { register } from "node:module";

register("./helpers/ts-extension-resolve.mjs", import.meta.url);
const { default: OnboardingStack, completedSlabs } = await import("../app/onboarding/onboarding-stack.tsx");
const { ONBOARDING_SECTIONS, ONBOARDING_REVIEW_STEP } = await import("../app/lib/resume-onboarding.ts");

const css = readFileSync("app/onboarding/onboarding.css", "utf8");
const client = readFileSync("app/onboarding/onboarding-client.tsx", "utf8");

test("the stack gains one slab per completed section and never more than there are sections", () => {
  assert.equal(completedSlabs(0, false), 0);
  assert.equal(completedSlabs(2, false), 0);
  assert.equal(completedSlabs(3, false), 1);
  assert.equal(completedSlabs(ONBOARDING_REVIEW_STEP, false), ONBOARDING_SECTIONS.length);
  assert.equal(completedSlabs(99, false), ONBOARDING_SECTIONS.length);
  assert.equal(completedSlabs(0, true), ONBOARDING_SECTIONS.length);
});

test("the stack is decorative: aria-hidden, one element per completed slab, teal once published", () => {
  const html = renderToStaticMarkup(createElement(OnboardingStack, { step: 5, finished: false, published: false }));
  assert.ok(html.includes('aria-hidden="true"'));
  assert.equal((html.match(/data-slab/g) ?? []).length, 3);
  assert.ok(!html.includes('data-published="true"'));
  const done = renderToStaticMarkup(createElement(OnboardingStack, { step: 15, finished: true, published: true }));
  assert.ok(done.includes('data-published="true"'));
});

test("presentation moves are respected by reduced motion and use the shared tokens", () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /data-direction/);
  assert.match(css, /--ocv-teal/);
  assert.match(css, /--ocv-slab/);
});

test("the redesign leaves the data flow alone: same endpoints, explicit publish choice, no new calls", () => {
  assert.ok(client.includes('method: "PATCH"'));
  assert.ok(client.includes("JSON.stringify({ publish })"));
  assert.ok(client.includes("finish(true)") && client.includes("finish(false)"));
  assert.equal((client.match(/fetch\(/g) ?? []).length, 2);
});

// Regression: ISSUE-001 — the slab stack competed with the form text on narrow desktops
// Found by /qa on 2026-11-29
test("the background stack stays faint so it never fights the form text", () => {
  const rule = css.match(/\.onboarding__stack \{[^}]*\}/)[0];
  assert.ok(Number(rule.match(/opacity:\s*([\d.]+)/)[1]) <= 0.4);
});

// Regression: ISSUE-002 — white numerals on the light indigo of the dark theme
// Found by /qa on 2026-11-29
test("rail numerals follow the theme instead of a hard-coded white", () => {
  assert.doesNotMatch(css, /color:\s*(white|#fff(fff)?)\s*;/i);
});
