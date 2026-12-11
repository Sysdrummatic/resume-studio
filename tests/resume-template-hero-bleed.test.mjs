import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.join(process.cwd(), "app/resume/templates", file), "utf8");
const TEMPLATES = ["signal-grid", "atelier-noir", "terminal-stack"];

// The embedded renderer (dashboard thumbnail, editor preview) bleeds the hero by --space-lg
// (20px) with a rule of higher specificity than a template's own. A template whose page padding is
// 44-46px was left with a 24-26px strip on each side. The hero bleed is therefore one variable
// per template, read by the template's hero and by the embedded rule.
for (const id of TEMPLATES) {
  test(`${id} declares its hero bleed once and uses it`, () => {
    const css = read(`${id}.css`);
    assert.match(css, new RegExp(`\\.resume-template--${id} \\{[^}]*--hero-bleed-x: \\d+px;`), "root declares --hero-bleed-x");
    const hero = css.match(new RegExp(`\\.resume-template--${id} \\.hero \\{[^}]*\\}`))?.[0] ?? "";
    assert.match(hero, /var\(--hero-bleed-x\)/, "hero reads --hero-bleed-x");
  });

  test(`${id}'s hero keeps its bleed in the embedded renderer`, () => {
    const selector = `.resume-view-page.resume-renderer--embedded.resume-template--${id} .hero`;
    const block = read("_shared-controls.css")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("}")
      .find((rule) => rule.split("{")[0].split(",").some((part) => part.trim() === selector));
    assert.ok(block, `no embedded rule for ${id}`);
    assert.match(block, /var\(--hero-bleed-x\)/);
  });
}

test("the phone breakpoint changes the variable, not each hero rule", () => {
  const shared = read("_shared-controls.css");
  assert.match(shared, /@media screen and \(max-width: 640px\) \{[\s\S]*--hero-bleed-x: 22px/);
});
