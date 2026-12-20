import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const text = (locale) => yaml.load(read(`app/i18n/locales/${locale}/onboarding.yaml`)).onboarding.text;

test("a blocked publish step links straight to the missing name or summary", () => {
  const client = read("app/onboarding/onboarding-client.tsx");
  const publish = client.slice(client.indexOf("step === ONBOARDING_PUBLISH_STEP ? ("), client.indexOf("{finished ? ("));
  assert.match(publish, /onClick=\{\(\) => go\(2\)\}/, "jumps to personal details");
  assert.match(publish, /onClick=\{\(\) => go\(3\)\}/, "jumps to the professional summary");
  for (const key of ["Add your name", "Add a professional summary"]) {
    for (const locale of ["en", "pl"]) assert.ok(text(locale)[key], `${locale}: ${key}`);
  }
});

test("a failure says what did not work: saving, finishing or publishing", () => {
  const client = read("app/onboarding/onboarding-client.tsx");
  assert.match(client, /async function run\(action: \(\) => Promise<void>, failure\?: \(\) => string\)/);
  for (const key of [
    "Your entries are saved, but your LiveCV could not be published. Try again.",
    "Your entries are saved, but the guide could not be finished. Try again.",
  ]) {
    assert.match(client, new RegExp(key.replace(/[.,]/g, "\$&")));
    for (const locale of ["en", "pl"]) assert.ok(text(locale)[key], `${locale}: ${key}`);
  }
});
