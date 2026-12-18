import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("tiles, rows, menus, panels and modals use the tight radius scale", () => {
  const tokens = read("app/components/design-system/tokens.css");
  assert.match(tokens, /--ocv-radius-tile: 8px;/);
  assert.match(tokens, /--ocv-radius-panel: 10px;/);
  assert.match(read("app/components/design-system/primitives.css"), /\.ocv-menu__item \{[^}]*border-radius: 4px;/);
  for (const path of ["app/admin/admin.css", "app/components/app-shell.css", "app/login/login.module.css"]) {
    assert.doesNotMatch(read(path), /border-radius: (14|16|20)px/, path);
  }
});
