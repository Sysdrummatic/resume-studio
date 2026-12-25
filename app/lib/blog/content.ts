import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { marked } from "marked";

export const BLOG_CATEGORIES = ["product", "engineering", "career", "behind-the-scenes"] as const;
export type BlogCategory = (typeof BLOG_CATEGORIES)[number];
export const BLOG_COVERS = [
  "experience",
  "snapshot",
  "motion",
  "code",
  "tailoring",
  "prototype"
] as const;
export type BlogLocale = "pl" | "en";
export const BLOG_PAGE_SIZE = 4;
const CONTENT_ROOT = path.join(process.cwd(), "content", "blog");
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const RESERVED = new Set(["category", "page", "feed"]);

type Translation = { title: string; description: string; body: string };
export type BlogSource = {
  slug: string;
  status: "draft" | "published";
  category: BlogCategory;
  date: string;
  author: string;
  cover: (typeof BLOG_COVERS)[number];
  featured: boolean;
  locales: Record<BlogLocale, Translation>;
};
export type BlogPost = Omit<BlogSource, "locales" | "status"> &
  Translation & { locale: BlogLocale };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Invalid blog ${label}`);
  return value.trim();
}
// Editorial Markdown may be generated externally. Only self-hosted images and
// intentional HTTPS/root-relative/anchor links are allowed; raw HTML is escaped
// by the shared documentation renderer.
function validateBody(body: string): string {
  marked.walkTokens(marked.lexer(body), (token) => {
    if (token.type !== "link" && token.type !== "image") return;
    const href = (token as { href: string }).href;
    const relative = href.startsWith("/") && !href.startsWith("//") && !href.includes("\\");
    const safeImage = relative && href.startsWith("/images/");
    const safeLink = relative || href.startsWith("#") || /^https:\/\//i.test(href);
    if (!(token.type === "image" ? safeImage : safeLink)) {
      throw new Error("Unsafe URL in blog Markdown");
    }
  });
  return body;
}
function translation(value: unknown): Translation {
  if (!isRecord(value)) throw new Error("Missing blog translation");
  return {
    title: requiredString(value.title, "title"),
    description: requiredString(value.description, "description"),
    body: validateBody(requiredString(value.body, "body"))
  };
}
export function normalizeBlogLocale(locale: string): BlogLocale {
  return locale === "pl" ? "pl" : "en";
}
export function isBlogCategory(value: string): value is BlogCategory {
  return (BLOG_CATEGORIES as readonly string[]).includes(value);
}
export function parseBlogPost(slug: string, source: string): BlogSource {
  if (!SLUG.test(slug) || RESERVED.has(slug)) throw new Error("Invalid blog slug");
  const input = yaml.load(source);
  if (!isRecord(input)) throw new Error(`Invalid blog record: ${slug}`);
  const { status, category, cover } = input;
  if (status !== "published" && status !== "draft") throw new Error(`Invalid status: ${slug}`);
  if (typeof category !== "string" || !isBlogCategory(category))
    throw new Error(`Invalid category: ${slug}`);
  if (typeof cover !== "string" || !(BLOG_COVERS as readonly string[]).includes(cover))
    throw new Error(`Invalid cover: ${slug}`);
  const date = requiredString(input.date, "date");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  ) {
    throw new Error(`Invalid date: ${slug}`);
  }
  if (!isRecord(input.locales)) throw new Error(`Missing translations: ${slug}`);
  return {
    slug,
    status,
    category,
    date,
    author: requiredString(input.author, "author"),
    cover: cover as BlogSource["cover"],
    featured: input.featured === true,
    locales: { en: translation(input.locales.en), pl: translation(input.locales.pl) }
  };
}
// The deployed content files are immutable. Re-read in development so editing
// a YAML article does not require restarting the preview.
let cachedSources: BlogSource[] | undefined;
function readSources(): BlogSource[] {
  const production = process.env.NODE_ENV === "production";
  if (production && cachedSources) return cachedSources;
  const sources = fs
    .readdirSync(CONTENT_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".yaml"))
    .map((entry) =>
      parseBlogPost(
        entry.name.slice(0, -5),
        fs.readFileSync(path.join(CONTENT_ROOT, entry.name), "utf8")
      )
    );
  if (production) cachedSources = sources;
  return sources;
}
type Options = { category?: BlogCategory; today?: string };
export function selectBlogPosts(
  sources: BlogSource[],
  localeInput: string,
  { category, today = new Date().toISOString().slice(0, 10) }: Options = {}
): BlogPost[] {
  const locale = normalizeBlogLocale(localeInput);
  return sources
    .filter(
      (post) =>
        post.status === "published" &&
        post.date <= today &&
        (!category || post.category === category)
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
    .map(({ locales, status: _status, ...post }) => {
      void _status;
      return { ...post, ...locales[locale], locale };
    });
}
export function listBlogPosts(locale: string, options?: Options): BlogPost[] {
  return selectBlogPosts(readSources(), locale, options);
}
export function getBlogPost(slug: string, locale: string): BlogPost | null {
  if (!SLUG.test(slug) || RESERVED.has(slug)) return null;
  return listBlogPosts(locale).find((post) => post.slug === slug) ?? null;
}
export function paginateBlogPosts(posts: BlogPost[], page: number) {
  const totalPages = Math.max(1, Math.ceil(posts.length / BLOG_PAGE_SIZE));
  if (!Number.isSafeInteger(page) || page < 1 || page > totalPages) return null;
  return {
    page,
    totalPages,
    items: posts.slice((page - 1) * BLOG_PAGE_SIZE, page * BLOG_PAGE_SIZE)
  };
}
export function blogCategoryPath(category: BlogCategory, page = 1): string {
  return `/blog/category/${category}${page === 1 ? "" : `/${page}`}`;
}
export function getBlogSitemapPaths(today?: string): string[] {
  const posts = listBlogPosts("en", { today });
  return [
    "/blog",
    ...posts.map((post) => `/blog/${post.slug}`),
    ...Array.from(
      { length: Math.max(1, Math.ceil(posts.length / BLOG_PAGE_SIZE)) },
      (_, i) => `/blog/page/${i + 1}`
    ),
    ...BLOG_CATEGORIES.flatMap((category) => {
      const count = posts.filter((post) => post.category === category).length;
      return count
        ? Array.from({ length: Math.ceil(count / BLOG_PAGE_SIZE) }, (_, i) =>
            blogCategoryPath(category, i + 1)
          )
        : [];
    })
  ];
}
