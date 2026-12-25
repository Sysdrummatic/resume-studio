import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Rss } from "lucide-react";
import { withLangParam } from "../i18n/locale";
import {
  BLOG_CATEGORIES,
  blogCategoryPath,
  type BlogCategory,
  type BlogPost
} from "../lib/blog/content";
import { blogCopy } from "../lib/blog/copy";
import styles from "./blog.module.css";

export function BlogLink({
  href,
  locale,
  children,
  className,
  current,
  ariaLabel
}: {
  href: string;
  locale: string;
  children: React.ReactNode;
  className?: string;
  current?: "page";
  ariaLabel?: string;
}) {
  return (
    <Link
      href={withLangParam(href, locale)}
      prefetch={false}
      className={className}
      aria-current={current}
      aria-label={ariaLabel}
    >
      {children}
    </Link>
  );
}
export function Categories({ locale, active }: { locale: string; active?: BlogCategory }) {
  const copy = blogCopy(locale);
  return (
    <nav className={styles.categories} aria-label={copy.categoriesLabel}>
      <BlogLink locale={locale} href="/blog" current={!active ? "page" : undefined}>
        {copy.all}
      </BlogLink>
      {BLOG_CATEGORIES.map((category) => (
        <BlogLink
          key={category}
          href={blogCategoryPath(category)}
          locale={locale}
          current={active === category ? "page" : undefined}
        >
          {copy.categories[category]}
        </BlogLink>
      ))}
    </nav>
  );
}
export function PostMeta({ post }: { post: BlogPost }) {
  const copy = blogCopy(post.locale);
  const date = new Intl.DateTimeFormat(post.locale, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(post.date)
  );
  return (
    <div className={styles.meta}>
      <BlogLink
        locale={post.locale}
        href={blogCategoryPath(post.category)}
        className={styles.category}
      >
        {copy.categories[post.category]}
      </BlogLink>
      <time dateTime={post.date}>{date}</time>
      <span>{post.author}</span>
    </div>
  );
}
export function PostCover({ post, featured = false }: { post: BlogPost; featured?: boolean }) {
  return (
    <Image
      src={`/images/blog/${post.cover}.svg`}
      alt=""
      width={800}
      height={460}
      unoptimized
      preload={featured}
      className={styles.cover}
    />
  );
}
export function PostCard({ post, featured = false }: { post: BlogPost; featured?: boolean }) {
  const copy = blogCopy(post.locale);
  const href = `/blog/${post.slug}`;
  return (
    <article className={featured ? styles.featured : styles.card}>
      <BlogLink
        href={href}
        locale={post.locale}
        className={styles.coverLink}
        ariaLabel={post.title}
      >
        <PostCover post={post} featured={featured} />
      </BlogLink>
      <div className={styles.cardContent}>
        {featured && <p className={styles.eyebrow}>{copy.featured}</p>}
        <PostMeta post={post} />
        <h2>
          <BlogLink href={href} locale={post.locale}>
            {post.title}
          </BlogLink>
        </h2>
        <p>{post.description}</p>
        <BlogLink
          href={href}
          locale={post.locale}
          className={styles.read}
          ariaLabel={`${copy.read}: ${post.title}`}
        >
          <span>{copy.read}</span>
          <ArrowRight size={17} aria-hidden="true" />
        </BlogLink>
      </div>
    </article>
  );
}
export function PostGrid({ posts, locale }: { posts: BlogPost[]; locale: string }) {
  return posts.length ? (
    <div className={styles.grid}>
      {posts.map((post) => (
        <PostCard key={post.slug} post={post} />
      ))}
    </div>
  ) : (
    <p>{blogCopy(locale).noPosts}</p>
  );
}
export function Pagination({
  page,
  totalPages,
  locale,
  href
}: {
  page: number;
  totalPages: number;
  locale: string;
  href: (page: number) => string;
}) {
  const copy = blogCopy(locale);
  if (totalPages <= 1) return null;
  return (
    <nav className={styles.pagination} aria-label={copy.pagination}>
      {page > 1 && (
        <BlogLink href={href(page - 1)} locale={locale}>
          {copy.previous}
        </BlogLink>
      )}
      {Array.from({ length: totalPages }, (_, i) => (
        <BlogLink
          key={i}
          href={href(i + 1)}
          locale={locale}
          current={page === i + 1 ? "page" : undefined}
        >
          {i + 1}
        </BlogLink>
      ))}
      {page < totalPages && (
        <BlogLink href={href(page + 1)} locale={locale}>
          {copy.next}
        </BlogLink>
      )}
    </nav>
  );
}
export function BlogExtras({ locale }: { locale: string }) {
  const copy = blogCopy(locale);
  return (
    <div className={styles.extras}>
      <section className={styles.highlights}>
        <h2>{copy.highlights}</h2>
        <div className={styles.highlightsLinks}>
          <BlogLink href="/docs" locale={locale}>
            {copy.docs} <ArrowRight size={16} aria-hidden="true" />
          </BlogLink>
          <BlogLink href="/resume" locale={locale}>
            {copy.sample} <ArrowRight size={16} aria-hidden="true" />
          </BlogLink>
          <BlogLink href="/docs/tutorials/changelog" locale={locale}>
            {copy.changelog} <ArrowRight size={16} aria-hidden="true" />
          </BlogLink>
        </div>
      </section>
      <section className={styles.subscribe}>
        <div>
          <h2>{copy.follow}</h2>
          <p>{copy.rssDescription}</p>
        </div>
        <a className="ocv-btn ocv-btn--quiet" href={`/blog/feed.xml?lang=${locale}`}>
          <Rss size={18} aria-hidden="true" />
          {copy.rss}
        </a>
      </section>
    </div>
  );
}
