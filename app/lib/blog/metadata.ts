import type { Metadata } from "next";
import { publicPageMetadata } from "../seo-metadata";
import { getLanguageAlternatesMetadata } from "../language-alternates";
import { blogCopy } from "./copy";
export async function blogMetadata(
  locale: string,
  pathname: string,
  title?: string,
  description?: string
): Promise<Metadata> {
  const copy = blogCopy(locale);
  const alternates = await getLanguageAlternatesMetadata(pathname);
  return {
    ...publicPageMetadata({
      title: title ?? copy.title,
      description: description ?? copy.description,
      path: pathname,
      index: true,
      alternates
    }),
    alternates: { ...alternates, types: { "application/rss+xml": `/blog/feed.xml?lang=${locale}` } }
  };
}
