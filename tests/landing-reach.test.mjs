import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("a fling can pass several stages: slots snap, but do not force a stop", () => {
  const css = read("app/landing.module.css");
  assert.match(css, /\.slot \{[^}]*scroll-snap-align: start;[^}]*scroll-snap-stop: normal;/);
  assert.equal(css.split("scroll-snap-stop: always").length - 1, 1, "only the last stage forces a stop");
});

test("a fling stops on the last stage; the footer needs a scroll of its own", () => {
  const css = read("app/landing.module.css");
  assert.match(css, /\.slot:last-child \{[^}]*scroll-snap-stop: always;/);
});

test("the FAQ button stays on phones, next to the Scroll button", () => {
  const css = read("app/landing.module.css");
  const phone = css.slice(css.indexOf("/* Phones: FAQ sits at the bottom right"));
  assert.match(phone, /\.faqButton \{[^}]*top: auto;[^}]*bottom: calc\(\(var\(--lp-rest\) - 34px\) \/ 2\);/);
  assert.equal(/\.faqButton \{\s*display: none;\s*\}/.test(css), false);
});

test("the footer comes after the last stage, not over it", () => {
  const css = read("app/landing.module.css");
  const footer = css.match(/\n\.footer \{[^}]*\}/)[0];
  assert.equal(/margin-top/.test(footer), false, "no negative margin pulling the footer over the story");
  assert.match(css, /\.nextBack \{[^}]*transform: translate\(-50%, calc\(-1 \* var\(--lp-back-lift\)\)\);/, "Back rises above the footer that scrolls in over the pinned stage");
});

test("Scroll glides up into Back instead of jumping", () => {
  const css = read("app/landing.module.css");
  assert.match(css, /\n\.next \{[^}]*transition: transform 400ms var\(--ease-out\);/);
  const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reduced, /\.next \{\s*transition: none;/);
});

test("Back lifts only when the footer scrolls in, not on arrival at the last stage", () => {
  const css = read("app/landing.module.css");
  const story = read("app/components/landing/landing-story.tsx");
  assert.match(css, /\.stage\[data-footer="in"\] \.nextBack \{[^}]*transform: translate\(-50%, calc\(-1 \* var\(--lp-back-lift\)\)\);/);
  assert.match(story, /dataset\.footer = entry\.intersectionRatio >= 0\.05 \? "in" : "out"/, "touching the viewport edge at rest does not count");
});
