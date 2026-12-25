import test from "node:test";
import assert from "node:assert/strict";
import { readAppDictionary } from "./helpers/app-i18n.mjs";
import { register } from "node:module";
register("./helpers/ts-extension-resolve.mjs", import.meta.url);
const { listDocNavGroups, getDoc, getDocResourcePath } = await import("../app/lib/docs/content.ts");
const { renderMarkdownWithOutline } = await import("../app/lib/docs/markdown.ts");
const { canViewTestScenarios } = await import("../app/lib/docs/access.ts");
const { buildDocsTopics, buildDocsSections, filterDocs, docsHref } =
  await import("../app/lib/docs/presentation.ts");
const dictionaries = ["en", "pl"].map(readAppDictionary);

test("workflow steps resolve to current tutorial routes in both languages", () => {
  const topicSlugs = [
    "master-resume-basics",
    "create-cv-version",
    "publish-and-share-cv",
    "export-pdf-and-ats"
  ];
  for (const [index, dictionary] of dictionaries.entries()) {
    const locale = index === 0 ? "en" : "pl";
    const topics = buildDocsTopics(listDocNavGroups(false, locale), dictionary.docs);
    assert.equal(topics.length, 4);
    for (const [topicIndex, topic] of topics.entries()) {
      const url = new URL(topic.href, "https://example.test");
      const [, , category, slug] = url.pathname.split("/");
      const doc = getDoc(category, slug, locale);
      assert.ok(doc);
      assert.equal(slug, topicSlugs[topicIndex]);
      assert.equal(url.hash, "");
      assert.equal(renderMarkdownWithOutline(doc.markdown).headings.length > 0, true);
    }
  }
  assert.deepEqual(buildDocsTopics([], dictionaries[0].docs), []);
});

test("tutorial workflow links resolve to existing articles or assets in each locale", () => {
  for (const locale of ["en", "pl"]) {
    for (const item of listDocNavGroups(true, locale).flatMap((group) => group.items)) {
      const [, , docCategory, slug] = item.href.split("/");
      const doc = getDoc(docCategory, slug, locale);
      for (const [, category, target, resource] of doc.markdown.matchAll(
        /\]\(\/docs\/(tutorials|test-scenarios)\/([a-z0-9-]+)(?:\/resources\/([^\s)#]+))?(?:#[^)]*)?\)/g
      )) {
        assert.ok(getDoc(category, target, locale), `${locale}: ${slug} links to ${target}`);
        if (resource) {
          assert.ok(
            getDocResourcePath(category, target, locale, resource.split("/")),
            `${locale}: ${slug} links to missing asset ${resource}`
          );
        }
      }
    }
  }
});

test("workflow and supporting sections expose each authorized article exactly once", () => {
  for (const [index, dictionary] of dictionaries.entries()) {
    for (const eligible of [false, true]) {
      const groups = listDocNavGroups(eligible, index === 0 ? "en" : "pl");
      const sections = buildDocsSections(groups, dictionary.docs);
      const links = sections.flatMap((section) => section.items.map((item) => item.href));
      assert.equal(links.length, new Set(links).size);
      assert.deepEqual(
        [...links].sort(),
        groups.flatMap((group) => group.items.map((item) => item.href)).sort()
      );
      assert.equal(sections.find((section) => section.key === "workflow").items.length, 4);
      assert.equal(
        sections.some((section) => section.key === "test-scenarios"),
        eligible
      );
    }
  }
  assert.deepEqual(buildDocsSections([], dictionaries[0].docs), []);
});

test("search handles whitespace, case and accents without changing order or input", () => {
  const entries = [
    { title: "Wersje językowe", description: "Polski i English", href: "/one" },
    { title: "CV", description: "Publishing", href: "/two" }
  ];
  assert.deepEqual(filterDocs(entries, "  JEZYKOWE "), [entries[0]]);
  assert.deepEqual(filterDocs(entries, "publISH"), [entries[1]]);
  assert.deepEqual(filterDocs(entries, " "), entries);
  assert.deepEqual(filterDocs(entries, "no match"), []);
  assert.equal(entries.length, 2);
});

test("documentation links preserve article anchors without a separate locale query", () => {
  assert.equal(docsHref("/docs/tutorials/example#steps"), "/docs/tutorials/example#steps");
});

test("search and navigation contain test scenarios only for the existing four-role access matrix", async () => {
  for (const role of ["admin", "manager", "user", "recruiter"]) {
    for (const isTestUser of [false, true])
      for (const flag of [false, true]) {
        const visible = await canViewTestScenarios({ role, isTestUser }, async () => flag);
        const entries = listDocNavGroups(visible).flatMap((group) => group.items);
        const result = filterDocs(entries, "sign-up");
        assert.equal(
          result.some((entry) => entry.href.includes("test-scenarios")),
          role === "admin" || (isTestUser && flag)
        );
      }
  }
});

test("the public Changelog is searchable and has its own navigation item in both languages", () => {
  const href = "/docs/tutorials/changelog";
  let releaseDates;
  for (const [index, dictionary] of dictionaries.entries()) {
    const locale = index === 0 ? "en" : "pl";
    const groups = listDocNavGroups(false, locale, { publicOnly: true });
    const section = buildDocsSections(groups, dictionary.docs).find((entry) => entry.key === "changelog");
    assert.ok(section, "Changelog is a separate navigation section");
    assert.equal(section.items.length, 1);
    assert.equal(section.items[0].href, href);
    assert.equal(section.items[0].title, "Changelog");
    assert.equal(buildDocsTopics(groups, dictionary.docs).some((item) => item.href === href), false);
    assert.equal(filterDocs(groups.flatMap((group) => group.items), "changelog")[0].href, href);

    const article = getDoc("tutorials", "changelog", locale);
    assert.ok(article?.isPublic);
    assert.equal(article.locale, locale, "no translation fallback");
    const dates = renderMarkdownWithOutline(article.markdown).headings
      .filter((heading) => heading.depth === 2)
      .map((heading) => heading.text);
    assert.ok(dates.length >= 2 && dates.every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)));
    assert.deepEqual(dates, [...new Set(dates)].sort().reverse());
    if (releaseDates) assert.deepEqual(dates, releaseDates, "same release dates in both locales");
    releaseDates = dates;
  }
});
