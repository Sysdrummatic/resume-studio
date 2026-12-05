import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("the onboarding slab stack only shows where it fits beside the card", () => {
  const css = read("app/onboarding/onboarding.css");
  assert.match(css, /\.onboarding__stack \{[^}]*display: none;/);
  assert.match(css, /@media \(min-width: 1600px\) \{\s*\.onboarding__stack \{[^}]*display: block;/);
});

test("the onboarding error box uses a full border, not a side stripe", () => {
  const css = read("app/onboarding/onboarding.css");
  const rule = css.match(/\.onboarding__error \{[^}]*\}/)[0];
  assert.equal(/border-left/.test(rule), false);
  assert.match(rule, /border: 1px solid/);
});

test("landing rail labels and the Scroll button use the UI face, not Geist Mono", () => {
  const css = read("app/landing.module.css");
  for (const selector of ["\.rail button", "\.next"]) {
    const rule = css.match(new RegExp(`\n${selector} \{[^}]*\}`))[0];
    assert.match(rule, /var\(--ocv-font-ui\)/, selector);
  }
});
