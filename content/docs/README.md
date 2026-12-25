# Documentation content

The `/docs` route keeps the URL stable and selects Markdown content from the
application locale. Localized content is organized as:

```text
content/docs/
  locales/
    en/
      docs-overview.md
      tutorials/<slug>/<slug>.md
      test-scenarios/<slug>/<slug>.md
    pl/
      docs-overview.md
      tutorials/<slug>/<slug>.md
      test-scenarios/<slug>/<slug>.md
```

Use the same slug and frontmatter order in both locales so navigation stays
consistent. Put article-specific images in the locale that owns the article;
the resource route falls back to English assets when a localized asset is not
available.

The English locale is the content fallback. A missing Polish translation is
therefore visible, but the UI marks the article as a fallback instead of
silently pretending it was translated.

## Workflow and navigation

`app/lib/docs/presentation.ts` defines the four main steps: master resume,
tailored version, publication, and PDF/ATS export. Both the hub and sidebar use
this order. The first-CV article is a short process map, not a second walkthrough.
Language, transfer and revision guides are supporting topics; troubleshooting,
limits and privacy are grouped as help. Test scenarios remain access-gated.

Tutorials and the overview are public (ADR 0025): they render without login, are
indexable and are listed in the sitemap. Add `public: false` to a tutorial's
frontmatter to keep it behind login; `test-scenarios` ignore the field and are
never public. Do not put private or beta-only information in a tutorial.

Each authorized article occurs once in sidebar navigation and search results.
The optional language link is also shown after step one. Main-step articles
include a goal, prerequisites, instructions and a result checklist. Previous/next
links come from the same workflow list. Keep EN/PL content and UI labels aligned.

Use [LiveCV terminology](../../docs/guides/brand-language-and-terminology.md) in
both article sets: Experience Base → LiveCV version → published LiveCV and its
link. Match current button labels and preserve slugs, image paths and API names.

Validate navigation and access with `node --test tests/docs-workspace.test.mjs
tests/docs-routes.test.mjs tests/beta-docs-site.test.mjs`. For isolated browser QA,
set `$env:DOCS_BROWSER_TEST='1'` and run `node --test tests/docs-browser.test.mjs`.
This checks real components in desktop/mobile, EN/PL and both themes; it does not
exercise live authentication or Supabase.

## Changelog

The public Changelog is an ordinary localized Markdown document at
`locales/<locale>/tutorials/changelog/changelog.md` and is reachable at
`/docs/tutorials/changelog` (PL/EN). It has a dedicated sidebar item and hub
section, is indexed with the other public docs, and does not change the
four-step learning path or any access rules.

Keep the dates in the two files identical and newest first, using `## YYYY-MM-DD`
headings for date anchors. Group concise, user-facing descriptions below each
date; link relevant tutorials if a user needs instructions. Update both
translations and their `updatedAt` fields together. Do not copy raw commit logs,
unreleased work, personal details, test accounts, or private repository data.
Verify that each change is included in the main product version; if describing
a production rollout rather than the merge, independently verify deployment.
For the initial history, the main-branch evidence is:

| Date (Europe/Warsaw) | Main-branch changes |
| --- | --- |
| 2026-12-24 | #335 (`8d83d0a`) |
| 2026-12-23 | #337 (`a5249b0`) |
| 2026-12-20 | #299, #325, #323, #319, #320 |
| 2026-12-12 | #317, #322 |
| 2026-10-18 | #239 (`94aa709`) |
| 2026-10-10 | #215 (`6fff962`) |
| 2026-10-08 | #205 (`192c851`) |

A maintained user-facing Changelog is not an automatic dump of Git history.
Unmerged PRs or previews are not released changes. In particular, do not claim
physical-device performance from an emulated browser benchmark.
