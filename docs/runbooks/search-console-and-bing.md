# Verify OpenCiVera in Search Console and Bing

Use this runbook for [#234](https://github.com/Sysdrummatic/resume-studio/issues/234).
The domain owner performs verification and sitemap submission. This runbook does
not establish that either property is already verified.

## 1. Check the production sitemap

1. Open [robots.txt](https://opencivera.com/robots.txt) and confirm its sitemap
   declaration names [the production sitemap](https://opencivera.com/sitemap.xml).
2. Open the sitemap. Confirm it returns HTTP 200 and that its location entries
   point to canonical production URLs. Include only public, indexable pages.
   Check the [indexing policy](../seo/indexing-concept-t20.md) before treating an
   intentionally omitted page as a bug. Do not submit a staging sitemap, private
   URLs, or a CV the owner has not chosen to index.

## 2. Verify and submit

- **Google Search Console:** Use the existing production property if verified.
  Otherwise, create a Domain property for `opencivera.com` and add the DNS
  verification record Google gives you. If DNS verification is unsuitable, use a
  URL-prefix property for `https://opencivera.com/` and an approved verification
  method. In **Sitemaps**, submit the production sitemap and confirm **Success**.
  See [Google ownership verification](https://support.google.com/webmasters/answer/9008080)
  and the [Sitemaps report](https://support.google.com/webmasters/answer/7451001).
- **Bing Webmaster Tools:** Verify the production site directly or import an
  already verified Google property if the owner approves linking the accounts.
  Confirm the production sitemap is present in **Sitemaps**, submit it if missing,
  and check its processing result. See
  [Bing verification](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b)
  and [Bing sitemaps](https://www.bing.com/webmasters/help/Sitemaps-3b5cf6ed).

Keep the verification record in place. Do not commit verification values, login
details, or exports containing private URLs to this repository. A successful
sitemap submission confirms processing, not indexing of every listed page.

## 3. Record handoff and weekly evidence

Keep this log in an owner-controlled internal location. Do not use an empty
report as evidence of zero impressions or clicks.

| Date checked | Tool and property | Owner role / backup | Sitemap status | Indexed pages | Impressions | Clicks | Reporting period / notes |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | --- |
| YYYY-MM-DD | Google or Bing / exact property | Role / role | Pending, processed, or error | N/A | N/A | N/A | Explicit date range and any exclusions |

Close #234 only after verifying ownership and successful processing of the
production sitemap in both services. Use the same date range and property when
comparing weekly reports, and keep Google and Bing totals separate.
