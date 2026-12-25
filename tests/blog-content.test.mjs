import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBlogPost,
  selectBlogPosts,
  paginateBlogPosts,
  getBlogPost,
  listBlogPosts,
  getBlogSitemapPaths
} from "../app/lib/blog/content.ts";
import { buildBlogFeed } from "../app/lib/blog/feed.ts";

const source = `status: published
category: product
date: "2026-12-24"
author: OpenCiVera
cover: experience
locales:
  en: { title: "Test", description: "A & B", body: "## Hello" }
  pl: { title: "Test PL", description: "A i B", body: "## Cześć" }
`;
test("blog content is bilingual, dated and explicitly approved for publishing", () => {
  const post = parseBlogPost("article", source);
  assert.equal(post.locales.pl.title, "Test PL");
  for (const bad of [
    source.replace("published", "unknown"),
    source.replace("product", "fake"),
    source.replace("2026-12-24", "2026-02-30"),
    source.replace("  pl:", "  de:")
  ]) {
    assert.throws(() => parseBlogPost("article", bad));
  }
  assert.throws(() => parseBlogPost("../article", source));
  const pending = parseBlogPost("draft", source.replace("published", "draft"));
  const future = parseBlogPost("future", source.replace("2026-12-24", "2027-01-01"));
  assert.deepEqual(
    selectBlogPosts([post, pending, future], "en", { today: "2026-12-25" }).map((p) => p.slug),
    ["article"]
  );
});
test("blog Markdown rejects untrusted link and image protocols", () => {
  for (const body of [
    "[click](javascript:alert%281%29)",
    "![image](https://other.example/x.png)",
    "[click](//other.example)"
  ]) {
    assert.throws(() => parseBlogPost("article", source.replace("## Hello", body)), /Unsafe URL/);
  }
  assert.doesNotThrow(() =>
    parseBlogPost("article", source.replace("## Hello", "[guide](/docs?lang=en)"))
  );
});
test("category and archive paging return deterministic results and reject out-of-range pages", () => {
  const posts = listBlogPosts("pl", { today: "2026-12-25" });
  assert.ok(posts.length >= 5);
  assert.ok(posts.every((p) => p.locale === "pl"));
  const product = listBlogPosts("en", { category: "product", today: "2026-12-25" });
  assert.ok(product.length && product.every((p) => p.category === "product"));
  const first = paginateBlogPosts(posts, 1);
  const next = paginateBlogPosts(posts, 2);
  assert.ok(first && next);
  assert.equal(
    new Set([...first.items, ...next.items].map((p) => p.slug)).size,
    first.items.length + next.items.length
  );
  for (const page of [0, -1, 1.5, 999]) assert.equal(paginateBlogPosts(posts, page), null);
  assert.equal(getBlogPost("../privacy", "en"), null);
  assert.equal(getBlogPost("does-not-exist", "pl"), null);
});
test("RSS and sitemap expose only real published bilingual URLs", () => {
  const paths = getBlogSitemapPaths("2026-12-25");
  assert.ok(paths.some((p) => p === "/blog"));
  assert.ok(paths.some((p) => p === "/blog/page/2"));
  assert.ok(paths.some((p) => p.startsWith("/blog/category/")));
  const feed = buildBlogFeed(
    "https://opencivera.example",
    "en",
    [parseBlogPost("article", source)].flatMap((p) =>
      selectBlogPosts([p], "en", { today: "2026-12-25" })
    )
  );
  assert.match(feed, /A &amp; B/);
  assert.match(feed, /https:\/\/opencivera\.example\/blog\/article\?lang=en/);
  assert.doesNotMatch(feed, /## Hello/);
});
