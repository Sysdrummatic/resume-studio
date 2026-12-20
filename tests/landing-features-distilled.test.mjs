import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const features = (locale) => yaml.load(read(`app/i18n/locales/${locale}/landing.yaml`)).landing.features;

test("the features stage groups the benefits into six, the same in both languages", () => {
  for (const locale of ["en", "pl"]) {
    const items = features(locale).items;
    assert.equal(items.length, 6, `${locale}: six features`);
    for (const item of items) assert.equal(item.chip, undefined, `${locale}: ${item.tag} has no chip`);
  }
  assert.equal(/CLM|Lifecycle Management/.test(read("app/i18n/locales/en/landing.yaml")), false, "no CLM jargon");
});

test("cards and tiles show the tag, title and description, without a second chip label", () => {
  const story = read("app/components/landing/landing-story.tsx");
  const faces = read("app/components/landing/scene-faces.tsx");
  assert.equal(/feature\.chip/.test(story), false);
  assert.equal(/feature\.chip/.test(faces), false);
});
