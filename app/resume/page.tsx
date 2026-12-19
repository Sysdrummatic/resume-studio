import type { Metadata } from "next";
import ResumeTemplatePreview from "./resume-template-preview";
import { getRequestAppI18n } from "../i18n/server";
import { publicPageMetadata } from "../lib/seo-metadata";
import { getLanguageAlternatesMetadata } from "../lib/language-alternates";
import { loadSampleResumeData } from "../lib/sample-resume";
import { buttonClassName } from "../components/design-system/primitives";
import Link from "../components/localized-link";

export async function generateMetadata(): Promise<Metadata> {
  const { dictionary } = await getRequestAppI18n();
  return publicPageMetadata({
    ...dictionary.meta.pages.resume,
    path: "/resume",
    index: true,
    alternates: await getLanguageAlternatesMetadata("/resume"),
  });
}

export default async function SampleResumePage() {
  const [{ locale, dictionary }, data] = await Promise.all([getRequestAppI18n(), loadSampleResumeData()]);
  return (
    <main className="container pb-8 cv-domain-page">
      <ResumeTemplatePreview initialLocale={locale} data={data} />
      <p className="public-resume-route__cta">
        <Link href="/login?mode=signup" className={buttonClassName("primary")}>
          {dictionary.landing.cta.primary_action}
        </Link>
      </p>
    </main>
  );
}
