import type { Metadata } from "next";
import ResumeViewClient from "./resume-view-client";
import { getRequestAppI18n } from "../i18n/server";
import { publicPageMetadata } from "../lib/seo-metadata";
import { getLanguageAlternatesMetadata } from "../lib/language-alternates";
import { loadSampleResumeData } from "../lib/sample-resume";
import { getAppBaseUrl } from "../lib/env";
import { buttonClassName } from "../components/design-system/primitives";
import Link from "../components/localized-link";
import "../components/page-chrome.css";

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
  const address = `${new URL(getAppBaseUrl()).host}/resume`;
  return (
    <main className="container pb-8 cv-domain-page">
      <div className="ocv-browser" aria-hidden="true">
        <p className="ocv-browser__bar">
          <i />
          <i />
          <i />
          <span className="ocv-browser__url">{address}</span>
        </p>
      </div>
      <ResumeViewClient initialLocale={locale} data={data} />
      <p className="public-resume-route__cta">
        <Link href="/login?mode=signup" className={buttonClassName("primary")}>
          {dictionary.landing.cta.primary_action}
        </Link>
      </p>
    </main>
  );
}
