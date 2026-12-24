import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
const { outputText } = ts.transpileModule(readFileSync("app/components/app-brand.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
});
const module = { exports: {} };
const localRequire = (specifier) => (specifier === "./localized-link" ? ({ __esModule: true, default: ({ href, children, ...props }) => createElement("a", { href, ...props }, children) }) : require(specifier));
new Function("require", "module", "exports", outputText)(localRequire, module, module.exports);
const AppBrand = module.exports.default;

test("the onboarding brand has no navigation while the default brand still links home", () => {
  assert.doesNotMatch(renderToStaticMarkup(createElement(AppBrand, { href: null })), /<a\b/);
  assert.match(renderToStaticMarkup(createElement(AppBrand)), /href="\/"/);
});

test("the header and onboarding share one self-contained image", () => {
  const html = renderToStaticMarkup(createElement(Fragment, null,
    createElement(AppBrand), createElement(AppBrand, { href: null }),
  ));
  assert.equal((html.match(/<img [^>]*src="\/images\/brand.svg"/g) || []).length, 2);
  assert.doesNotMatch(html, /<svg/);
  assert.match(readFileSync("public/images/brand.svg", "utf8"), /<linearGradient id="brand"/);
});
