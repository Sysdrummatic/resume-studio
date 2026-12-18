import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const landing = (locale) => yaml.load(read(`app/i18n/locales/${locale}/landing.yaml`)).landing;
const raw = (locale) => read(`app/i18n/locales/${locale}/landing.yaml`);

test("the headline states the model; it no longer promises a LiveCV that grows by itself", () => {
  assert.equal(landing("en").hero.rotating_words.includes("grows"), false);
  assert.equal(landing("pl").hero.rotating_words.includes("rośnie"), false);
  assert.match(landing("en").hero.title.join(" "), /Experience Base/);
  assert.match(landing("pl").hero.title.join(" "), /Baza doświadczeń/);
  assert.equal(landing("en").hero.rotating_words.length, landing("pl").hero.rotating_words.length);
});

test("privacy claims are only what the privacy policy states", () => {
  for (const locale of ["en", "pl"]) {
    assert.equal(/GDPR compliance|GDPR compliant|zgodność z RODO|zgodna z RODO/i.test(raw(locale)), false, `${locale}: no compliance claim`);
    assert.equal(/third parties|stronom trzecim|stron trzecich/i.test(raw(locale)), false, `${locale}: no third-party claim`);
  }
  assert.match(raw("en"), /European Union/);
  assert.match(raw("pl"), /Unii Europejskiej/);
});

test("the publishing FAQ is answered once, in both languages", () => {
  const en = landing("en").faq.items;
  const pl = landing("pl").faq.items;
  assert.equal(en.some((item) => item.question === "Does changing my data update a published LiveCV?"), false);
  assert.equal(en.length, pl.length);
});

test("the long-form texts (llms-full.txt) make no claim about other CV builders", () => {
  assert.equal(/No other CV builder/i.test(landing("en").features.description), false);
  assert.equal(/nie znajdziesz w żadnym innym/i.test(landing("pl").features.description), false);
});

test("the sample LiveCV link shows the address it opens", () => {
  const config = yaml.load(read("content/landing.yaml")).sample_livecv;
  assert.ok(config.label.endsWith(config.url), `${config.label} shows ${config.url}`);
});

test("Polish relative clauses take their comma", () => {
  assert.match(raw("pl"), /w językach, które znasz/);
  assert.equal(/nad tym co udostępniasz/.test(raw("pl")), false);
});
