import { getAppBaseUrl } from "../../lib/env";
import { listBlogPosts, normalizeBlogLocale } from "../../lib/blog/content";
import { buildBlogFeed } from "../../lib/blog/feed";
export const dynamic = "force-dynamic";
export function GET(request: Request) {
  const locale = normalizeBlogLocale(new URL(request.url).searchParams.get("lang") ?? "pl");
  return new Response(buildBlogFeed(getAppBaseUrl(), locale, listBlogPosts(locale)), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300"
    }
  });
}
