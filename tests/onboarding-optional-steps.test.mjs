import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const text = (locale) => yaml.load(read(`app/i18n/locales/${locale}/onboarding.yaml`)).onboarding.text;

test("optional steps say Skip when empty and Continue when filled, never 'Continue / skip'", () => {
  const client = read("app/onboarding/onboarding-client.tsx");
  assert.equal(client.includes('t("Continue / skip")'), false);
  assert.match(client, /isOptionalStep \? \(sectionFilled \? t\("Continue"\) : t\("Skip"\)\)/);
  for (const locale of ["en", "pl"]) assert.ok(text(locale)["Skip"], `${locale}: Skip`);
});

test("optional steps offer one jump past the rest to the preview", () => {
  const client = read("app/onboarding/onboarding-client.tsx");
  assert.match(client, /onClick=\{\(\) => go\(ONBOARDING_REVIEW_STEP\)\}/);
  for (const locale of ["en", "pl"]) assert.ok(text(locale)["Skip optional sections"], `${locale}: Skip optional sections`);
});
