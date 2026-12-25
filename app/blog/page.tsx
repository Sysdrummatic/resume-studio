import { getRequestAppI18n } from "../i18n/server";
import { listBlogPosts, BLOG_PAGE_SIZE } from "../lib/blog/content";
import { blogCopy } from "../lib/blog/copy";
import { blogMetadata } from "../lib/blog/metadata";
import { BlogExtras, BlogLink, Categories, PostCard, PostGrid } from "./blog-ui";
import styles from "./blog.module.css";

export async function generateMetadata() {
  const { locale } = await getRequestAppI18n();
  return blogMetadata(locale, "/blog");
}
export default async function BlogPage() {
  const { locale } = await getRequestAppI18n();
  const copy = blogCopy(locale);
  const posts = listBlogPosts(locale);
  const featured = posts.find((post) => post.featured) ?? posts[0];
  return (
    <>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>{copy.eyebrow}</p>
        <h1>{copy.title}</h1>
        <p>{copy.description}</p>
      </header>
      <Categories locale={locale} />
      {featured && <PostCard featured post={featured} />}
      <section>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>{copy.latest}</h2>
          <BlogLink className={styles.read} href="/blog/page/1" locale={locale}>
            {copy.browse} →
          </BlogLink>
        </div>
        <PostGrid
          locale={locale}
          posts={posts.filter((post) => post.slug !== featured?.slug).slice(0, BLOG_PAGE_SIZE)}
        />
      </section>
      <BlogExtras locale={locale} />
    </>
  );
}
