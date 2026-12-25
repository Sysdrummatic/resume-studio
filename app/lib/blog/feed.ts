import type { BlogPost } from "./content";
const xml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
export function buildBlogFeed(baseUrl: string, locale: string, posts: BlogPost[]): string {
  const base = baseUrl.replace(/\/+$/, "");
  const blogUrl = `${base}/blog?lang=${locale}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>OpenCiVera Blog</title><link>${xml(blogUrl)}</link>
<description>${locale === "pl" ? "Artykuły OpenCiVera" : "OpenCiVera articles"}</description>
<language>${xml(locale)}</language>
${posts
  .map((post) => {
    const url = `${base}/blog/${post.slug}?lang=${locale}`;
    return `<item><title>${xml(post.title)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid><pubDate>${new Date(post.date).toUTCString()}</pubDate><description>${xml(post.description)}</description></item>`;
  })
  .join("\n")}
</channel></rss>`;
}
