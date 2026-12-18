import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("the veil covers the caption column, so no sheet runs under the lead text", () => {
  const css = read("app/landing.module.css");
  const veil = css.match(/\.stage::after \{[^}]*background: linear-gradient\(70deg, var\(--ocv-bg\) (\d+)%, transparent (\d+)%\)/);
  assert.ok(veil, "veil gradient found");
  assert.ok(Number(veil[1]) >= 30, `solid veil reaches ${veil[1]}%`);
});

test("on wide screens inactive rail labels show only on hover or focus, with no boxes behind them", () => {
  const css = read("app/landing.module.css");
  const rule = css.slice(css.indexOf("/* Rail on wide screens"));
  assert.match(rule, /@media \(min-width: 768px\)/);
  assert.match(rule, /\.rail button \{\s*background: none;/);
  assert.match(rule, /\.rail:not\(:hover, :focus-within\) li:not\(\.railOn\) button \{\s*color: transparent;/);
});
