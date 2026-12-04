import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("a fling can pass several stages: slots snap, but do not force a stop", () => {
  const css = read("app/landing.module.css");
  assert.match(css, /\.slot \{[^}]*scroll-snap-align: start;[^}]*scroll-snap-stop: normal;/);
  assert.equal(/scroll-snap-stop: always/.test(css), false);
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
  assert.equal(/\.nextBack \{/.test(css), false, "Back no longer has to rise above a footer");
  assert.equal(/\.caption\[data-stage="go"\] \{/.test(css), false, "the last caption is not raised over a footer on phones");
});
