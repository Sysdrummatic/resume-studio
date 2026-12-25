import { notFound, redirect } from "next/navigation";
import { getRequestAppI18n } from "../../../../i18n/server";
import { withLangParam } from "../../../../i18n/locale";
import { blogCategoryPath, isBlogCategory } from "../../../../lib/blog/content";
import { Archive, archiveMetadata, validPage } from "../../../archive";
type Props = { params: Promise<{ category: string; page?: string[] }> };
async function resolve(params: Props["params"]) {
  const { category, page } = await params;
  if (!isBlogCategory(category) || (page && page.length !== 1)) notFound();
  const number = page ? validPage(page[0]) : 1;
  if (page && number === 1) {
    const { locale } = await getRequestAppI18n();
    redirect(withLangParam(blogCategoryPath(category), locale));
  }
  return { category, number };
}
export async function generateMetadata({ params }: Props) {
  const { category, number } = await resolve(params);
  return archiveMetadata(number, category);
}
export default async function CategoryPage({ params }: Props) {
  const { category, number } = await resolve(params);
  return <Archive category={category} page={number} />;
}
