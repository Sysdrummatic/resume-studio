import { notFound } from "next/navigation";
import { getRequestAppI18n } from "../i18n/server";
import {
  listBlogPosts,
  paginateBlogPosts,
  blogCategoryPath,
  type BlogCategory
} from "../lib/blog/content";
import { blogCopy } from "../lib/blog/copy";
import { blogMetadata } from "../lib/blog/metadata";
import { BlogExtras, BlogLink, Categories, Pagination, PostGrid } from "./blog-ui";
import styles from "./blog.module.css";
export function validPage(value: string) {
  if (!/^[1-9][0-9]*$/.test(value)) notFound();
  const page = Number(value);
  if (!Number.isSafeInteger(page)) notFound();
  return page;
}
function archivePath(page: number, category?: BlogCategory) {
  return category ? blogCategoryPath(category, page) : `/blog/page/${page}`;
}
async function archiveData(page: number, category?: BlogCategory) {
  const { locale } = await getRequestAppI18n();
  const posts = listBlogPosts(locale, { category });
  const result = paginateBlogPosts(posts, page);
  if (!result) notFound();
  const copy = blogCopy(locale);
  const title = category ? copy.categories[category] : copy.archive;
  return { locale, copy, title, result };
}
export async function archiveMetadata(page: number, category?: BlogCategory) {
  const { locale, copy, title } = await archiveData(page, category);
  return blogMetadata(
    locale,
    archivePath(page, category),
    page > 1 ? `${title} — ${copy.page} ${page}` : title
  );
}
export async function Archive({ page, category }: { page: number; category?: BlogCategory }) {
  const { locale, copy, title, result } = await archiveData(page, category);
  return (
    <>
      <div className={styles.breadcrumb}>
        <BlogLink href="/blog" locale={locale}>
          {copy.title}
        </BlogLink>
        <span aria-hidden="true">/</span>
        <span>{title}</span>
      </div>
      <header className={styles.hero}>
        <h1>{title}</h1>
        <p>{copy.description}</p>
      </header>
      <Categories locale={locale} active={category} />
      <PostGrid locale={locale} posts={result.items} />
      <Pagination
        locale={locale}
        page={page}
        totalPages={result.totalPages}
        href={(value) => archivePath(value, category)}
      />
      <BlogExtras locale={locale} />
    </>
  );
}
