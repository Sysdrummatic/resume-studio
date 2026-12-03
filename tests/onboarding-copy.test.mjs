import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const text = (locale) => yaml.load(read(`app/i18n/locales/${locale}/onboarding.yaml`)).onboarding.text;

test("the end-without-publishing choice names its outcome, not 'Not now'", () => {
  assert.match(text("en")["Not now"], /without publishing/i);
  assert.match(text("pl")["Not now"], /bez publikowania/i);
  const client = read("app/onboarding/onboarding-client.tsx");
  assert.match(client, /t\("If you finish without publishing, your Experience Base stays saved\. You can create a LiveCV from the dashboard at any time\."\)/);
  for (const locale of ["en", "pl"]) {
    assert.ok(text(locale)["If you finish without publishing, your Experience Base stays saved. You can create a LiveCV from the dashboard at any time."]);
  }
});

test("the guide explains the Experience Base and does not promise a selection step", () => {
  const welcome = "Tell your story, one section at a time. We’ll help you build your Master CV and turn it into a CV you can share with a link.";
  assert.equal(/select the information/i.test(text("en")[welcome]), false);
  assert.equal(/wybierzesz informacje/i.test(text("pl")[welcome]), false);
  assert.match(text("en")[welcome], /private/i);
  assert.match(text("pl")[welcome], /prywatn/i);
  const hint = "Add the details you want in your CV. You can edit them later.";
  assert.match(text("en")[hint], /Experience Base/);
  assert.match(text("pl")[hint], /Bazie doświadczeń/);
  assert.equal(/LiveCV/.test(text("en")["CV language"]), false);
  assert.equal(/LiveCV/.test(text("pl")["CV language"]), false);
});

test("Download PDF is translated in both languages", () => {
  assert.equal(text("en")["Download PDF"], "Download PDF");
  assert.equal(text("pl")["Download PDF"], "Pobierz PDF");
});
