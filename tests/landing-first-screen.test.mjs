import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

test("the veil covers the caption column, so no sheet runs under the lead text", () => {
  const css = read("app/landing.module.css");
  assert.match(css, /linear-gradient\(90deg, var\(--ocv-bg\) var\(--copy-edge\), transparent calc\(var\(--copy-edge\) \+ 16px\)\)/);
});

test("on wide screens inactive rail labels show only on hover or focus, with no boxes behind them", () => {
  const css = read("app/landing.module.css");
  const rule = css.slice(css.indexOf("/* Rail on wide screens"));
  assert.match(rule, /@media \(min-width: 768px\)/);
  assert.match(rule, /\.rail button \{\s*background: none;/);
  assert.match(rule, /\.rail:not\(:hover, :focus-within\) li:not\(\.railOn\) button \{\s*color: transparent;/);
});
