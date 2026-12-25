import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./helpers/ts-extension-resolve.mjs", import.meta.url);

const {
  normalizeResumeLanguageInput,
  validateResumeLanguageInput,
  validateResumeUserLocaleInput,
} = await import("../app/lib/resume-server.ts");
const { buildResumeRendererLabels } = await import("../app/components/resume-renderer/build-resume-render-model.ts");
const { getPreviewLabels } = await import("../app/lib/resume-schema.ts");
const { parseYamlCv } = await import("../app/lib/resume-import/parse-yaml-cv.ts");

test("platform and private locale inputs share their validation contract", () => {
  for (const [input, expected] of [
    [{ code: " PL ", label: " Polski ", shortLabel: " pol " }, []],
    [{ code: "en", label: "English" }, []],
    [{ code: "english", label: "", shortLabel: "1" }, [
      "Language name is required.",
      "Short label must contain two uppercase letters.",
    ]],
    [{ code: "1", label: "", shortLabel: "1" }, [
      "Language name is required.",
      "Short label must contain two uppercase letters.",
    ]],
    [{ code: "xx", label: " ", shortLabel: " " }, [
      "Language name is required.",
      "Short label must contain two uppercase letters.",
    ]],
  ]) {
    assert.deepEqual(validateResumeLanguageInput(input), expected);
    assert.deepEqual(validateResumeUserLocaleInput(input), expected);
  }
  const normalized = normalizeResumeLanguageInput({
    code: " PL ", label: " Polski ", shortLabel: " pol ",
    labels: { summary: " Profil ", " language_switcher ": " Język ", "draft_view_badge": " ", unused: " " },
    isEnabled: false,
  });
  assert.equal(normalized.code, "pl");
  assert.equal(normalized.label, "Polski");
  assert.equal(normalized.shortLabel, "PO");
  assert.equal(normalized.labels.summary, "Profil");
  assert.equal(normalized.labels.language_switcher, "Język");
  assert.equal(normalized.labels.draft_view_badge, "Draft");
  assert.equal(normalized.labels.experience, "Experience");
  assert.equal("unused" in normalized.labels, false);
  assert.equal(normalized.isEnabled, false);
});

test("renderer reuses the locale section labels and keeps chrome and caller precedence", () => {
  for (const locale of ["en", "pl", "fr", " PL "]) {
    const preview = getPreviewLabels(locale);
    const labels = buildResumeRendererLabels(locale);
    for (const key of Object.keys(preview)) assert.equal(labels[key], preview[key]);
    assert.equal(labels.pdfAction, "PDF");
    assert.equal(labels.atsUnavailable, "Available after publish");
  }
  const labels = buildResumeRendererLabels("pl", { summary: "My label", skills: undefined, languageSwitcher: "" });
  assert.equal(labels.summary, "My label");
  assert.equal(labels.skills, getPreviewLabels("pl").skills);
  assert.equal(labels.languageSwitcher, "");
  assert.equal(labels.qrCodeAlt, "Kod QR prowadzący do");
  assert.equal(buildResumeRendererLabels("en").qrCodeAlt, "QR code linking to");
});

test("both YAML import formats preserve missing start or end dates, open ranges and blank periods", () => {
  const fixtures = [
    `basics: {name: Test Person}
work:
  - {name: Full, startDate: "2020", endDate: "2023"}
  - {name: Open, startDate: "2024"}
  - {name: End, endDate: "2023"}
  - {name: Missing}
education:
  - {institution: Full, startDate: "2020", endDate: "2023"}
  - {institution: Open, startDate: "2024"}
  - {institution: End, endDate: "2023"}
  - {institution: Missing}`,
    `full_name: Test Person
experience:
  - {company: Full, start: "2020", end: "2023"}
  - {company: Open, start: "2024"}
  - {company: End, end: "2023"}
  - {company: Missing}
education:
  - {school: Full, from: "2020", to: "2023"}
  - {school: Open, from: "2024"}
  - {school: End, to: "2023"}
  - {school: Missing}`,
  ];
  for (const fixture of fixtures) {
    const { resume } = parseYamlCv(fixture);
    const periods = ["2020 – 2023", "2024 – Present", "2023", ""];
    assert.deepEqual(resume.experience.map((entry) => entry.period), periods);
    assert.deepEqual(resume.education.map((entry) => entry.period), periods);
  }
});
