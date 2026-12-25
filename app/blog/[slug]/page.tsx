import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRequestAppI18n } from "../../i18n/server";
import { withLangParam } from "../../i18n/locale";
import { getAppBaseUrl } from "../../lib/env";
import { safeJsonLdScript } from "../../lib/jsonld";
import { renderMarkdownWithOutline } from "../../lib/docs/markdown";
import { getBlogPost, listBlogPosts, blogCategoryPath } from "../../lib/blog/content";
import { blogCopy } from "../../lib/blog/copy";
import { blogMetadata } from "../../lib/blog/metadata";
import { BlogExtras, BlogLink, PostCover, PostGrid, PostMeta } from "../blog-ui";
import styles from "../blog.module.css";

type Props = { params: Promise<{ slug: string }> };
async function getArticle(params: Props["params"]) {
  const [{ slug }, { locale }] = await Promise.all([params, getRequestAppI18n()]);
  const post = getBlogPost(slug, locale);
  if (!post) notFound();
  return { post, locale };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { post, locale } = await getArticle(params);
  const pathname = `/blog/${post.slug}`;
  return {
    ...(await blogMetadata(locale, pathname, post.title, post.description)),
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.description,
      images: [`/images/blog/${post.cover}.png`]
    },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.description,
      publishedTime: post.date,
      url: withLangParam(pathname, locale),
      images: [{ url: `/images/blog/${post.cover}.png`, width: 800, height: 460, alt: post.title }]
    }
  };
}
export default async function ArticlePage({ params }: Props) {
  const { post, locale } = await getArticle(params);
  const copy = blogCopy(locale);
  const { html, headings } = renderMarkdownWithOutline(post.body);
  const canonical = `${getAppBaseUrl().replace(/\/+$/, "")}${withLangParam(`/blog/${post.slug}`, locale)}`;
  const encoded = encodeURIComponent(canonical);
  const related = listBlogPosts(locale)
    .filter((other) => other.slug !== post.slug)
    .sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category))
    .slice(0, 2);
  return (
    <>
      <nav className={styles.breadcrumb} aria-label={copy.back}>
        <BlogLink locale={locale} href="/blog">
          {copy.title}
        </BlogLink>
        <span aria-hidden="true">/</span>
        <BlogLink href={blogCategoryPath(post.category)} locale={locale}>
          {copy.categories[post.category]}
        </BlogLink>
      </nav>
      <article>
        <header className={styles.articleHeader}>
          <PostMeta post={post} />
          <h1>{post.title}</h1>
          <p>{post.description}</p>
        </header>
        <div className={styles.articleHero}>
          <PostCover post={post} featured />
        </div>
        <div className={styles.articleLayout}>
          <div className={styles.articleBody} dangerouslySetInnerHTML={{ __html: html }} />
          <aside className={styles.outline}>
            {headings.length > 0 && (
              <nav aria-label={copy.contents}>
                <h2>{copy.contents}</h2>
                <ul>
                  {headings.map((heading) => (
                    <li key={heading.slug}>
                      <a href={`#${heading.slug}`}>{heading.text}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <div className={styles.share}>
              <h2>{copy.share}</h2>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encoded}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {copy.linkedIn} ↗
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encoded}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {copy.facebook} ↗
              </a>
            </div>
          </aside>
        </div>
      </article>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLdScript({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.description,
            datePublished: post.date,
            inLanguage: locale,
            mainEntityOfPage: canonical,
            author: { "@type": "Organization", name: post.author },
            publisher: { "@type": "Organization", name: "OpenCiVera" },
            image: new URL(`/images/blog/${post.cover}.png`, getAppBaseUrl()).href
          })
        }}
      />
      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>{copy.related}</h2>
          <BlogLink locale={locale} href="/blog" className={styles.read}>
            {copy.back} →
          </BlogLink>
        </div>
        <PostGrid posts={related} locale={locale} />
      </section>
      <BlogExtras locale={locale} />
    </>
  );
}
