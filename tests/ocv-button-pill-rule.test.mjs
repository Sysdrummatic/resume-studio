import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// DESIGN.md "Radii": every button is a pill. Clickable surfaces (list rows, cards,
// the thumbnail overlay, menu items) are not buttons in shape and are not listed here.
const BUTTON_SUBJECT =
  /\.(button|ocv-btn|ocv-icon-btn|docs-button|tab|dashboard-chip|dashboard-lang-chip|hero__(login|export)-button|admin-[\w-]+__button|locale-tab-strip(__tab|__manage)?|resume-editor-linkage-status__toggle|resume-human-editor__add|resume-editor-segmented|resume-editor-tabs(__tab|__indicator)?)(?![\w-])[^\s>+~]*$/;
const PILL = /^(var\(--ocv-radius-pill\)|50%)$/;

test("every button style is a pill, never a fixed corner radius", () => {
  const offenders = [];
  for (const file of readdirSync(new URL("../app", import.meta.url), { recursive: true })) {
    if (!file.endsWith(".css")) continue;
    const css = readFileSync(new URL(`../app/${file.replaceAll("\\", "/")}`, import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const radius = body.match(/(?:^|[;\s])border-radius:\s*([^;]+)/)?.[1].trim();
      if (!radius || PILL.test(radius)) continue;
      for (const selector of selectors.split(",")) {
        if (BUTTON_SUBJECT.test(selector.trim())) offenders.push(`${file}: ${selector.trim()} => ${radius}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});
