// Run against a production build on loopback; no authentication or writes.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const origin = process.env.QA_BASE_URL || "http://127.0.0.1:3000";
const output = process.env.QA_SCREENSHOTS || "tmp/blog";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.QA_BROWSER_PATH });
try {
  for (const [width, height] of [
    [320, 700],
    [390, 844],
    [768, 1024],
    [1440, 1000]
  ]) {
    for (const [locale, theme] of [
      ["pl", "light"],
      ["en", "dark"],
      ["pl", "dark"],
      ["en", "light"]
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme: theme,
        reducedMotion: "reduce",
        isMobile: width < 768,
        hasTouch: width < 768
      });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${origin}/blog?lang=${locale}`);
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.locator("html").getAttribute("lang"), locale);
        await page.waitForFunction(
          (value) => document.documentElement.dataset.appTheme === value,
          theme
        );
        assert.match(await page.locator("h1").innerText(), /OpenCiVera/);
        assert.equal(await page.locator("article").count(), 5);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
          ),
          `${width} ${locale} ${theme} blog overflow`
        );
        assert.equal(await page.locator('a[href^="/blog/feed.xml"]').count(), 1);
        assert.match(
          await page.locator('link[rel="canonical"]').getAttribute("href"),
          new RegExp(`/blog\\?lang=${locale}$`)
        );
        await page.screenshot({ path: path.join(output, `blog-${width}-${locale}-${theme}.png`) });
        const expectedCategory = locale === "pl" ? "Inżynieria" : "Engineering";
        await page
          .getByRole("navigation", {
            name: locale === "pl" ? "Kategorie artykułów" : "Article categories"
          })
          .getByRole("link", { name: expectedCategory })
          .click();
        await page.waitForURL(/\/blog\/category\/engineering/);
        assert.equal(await page.locator("h1").innerText(), expectedCategory);
        assert.equal(await page.locator("article").count(), 2);
        await page.locator("article h2 a").first().click();
        await page.waitForURL(/\/blog\/(?:cv-as-code|design-for-real-devices)/);
        assert.equal(await page.locator("article h1").count(), 1);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
          ),
          `${width} ${locale} ${theme} article overflow`
        );
        assert.equal(
          await page.locator('meta[property="og:type"]').getAttribute("content"),
          "article"
        );
        assert.match(
          await page.locator('meta[property="og:image"]').first().getAttribute("content"),
          /\/images\/blog\/.*\.png$/
        );
        assert.ok(
          await page
            .locator('script[type="application/ld+json"]')
            .evaluateAll((scripts) =>
              scripts.some((script) => JSON.parse(script.textContent)["@type"] === "BlogPosting")
            )
        );
        await page.screenshot({
          path: path.join(output, `article-${width}-${locale}-${theme}.png`)
        });
        await page.goto(`${origin}/docs/tutorials/changelog?lang=${locale}`);
        assert.match(await page.locator("h1").innerText(), /Changelog|Historia zmian/i);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
          ),
          "changelog overflow"
        );
        await page.screenshot({
          path: path.join(output, `changelog-${width}-${locale}-${theme}.png`)
        });
        assert.deepEqual(errors, []);
        console.log(`PASS ${width} ${locale} ${theme}: blog, category, article, changelog`);
      } finally {
        await context.close();
      }
    }
  }
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${origin}/?lang=pl`);
  await page.locator('button[aria-controls="primary-mobile-menu"]').click();
  await page
    .locator("#primary-mobile-menu")
    .getByRole("link", { name: "Blog", exact: true })
    .click();
  await page.waitForURL(/\/blog\?lang=pl/);
  await page.goto(`${origin}/blog/page/1?lang=pl`);
  const firstTitles = await page.locator("article h2").allTextContents();
  assert.equal(firstTitles.length, 4);
  await page
    .getByRole("navigation", { name: "Strony artykułów" })
    .getByRole("link", { name: "Następna" })
    .click();
  await page.waitForURL(/\/blog\/page\/2/);
  const nextTitles = await page.locator("article h2").allTextContents();
  assert.equal(nextTitles.length, 2);
  assert.ok(nextTitles.every((text) => !firstTitles.includes(text)));
  await page.goto(`${origin}/blog/one-experience-base-many-cvs?lang=pl`);
  await page.getByRole("link", { name: "EN", exact: true }).click();
  await page.waitForURL(/\?lang=en/);
  assert.match(await page.locator("h1").innerText(), /One Experience Base/);
  const rss = await page.request.get(`${origin}/blog/feed.xml?lang=pl`);
  assert.equal(rss.status(), 200);
  assert.match(rss.headers()["content-type"], /application\/rss\+xml/);
  assert.match(await rss.text(), /<language>pl<\/language>/);
  const crawler = await page.request.get(`${origin}/blog/cv-as-code?lang=en`, {
    headers: { "User-Agent": "GPTBot/1.2" }
  });
  assert.equal(crawler.status(), 200);
  assert.match(await crawler.text(), /<html lang="en"/);
  assert.equal(
    (
      await page.request.get(`${origin}/blog-team/abc`, { headers: { "User-Agent": "GPTBot/1.2" } })
    ).status(),
    403
  );
  for (const route of ["/blog/not-a-post", "/blog/page/999", "/blog/category/unknown"]) {
    assert.equal((await page.request.get(origin + route)).status(), 404, route);
  }
  await page.close();
  console.log(
    "PASS guest nav, archive pagination, language toggle, RSS, AI bot boundary and unknown URLs"
  );
} finally {
  await browser.close();
}
