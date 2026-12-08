import type { Metadata } from "next";
import Link from "next/link";
import { getRequestAppI18n } from "./i18n/server";
import { buttonClassName } from "./components/design-system/primitives";
import "./components/page-chrome.css";

export const metadata: Metadata = {
  title: "404",
  robots: { index: false, follow: false },
};

export default async function NotFound() {
  const { dictionary } = await getRequestAppI18n();
  const { errors } = dictionary;

  return (
    <section className="ocv-page ocv-page--narrow ocv-lost" aria-labelledby="not-found-title">
      <p className="ocv-lost__code">{errors.not_found.eyebrow}</p>
      <h1 id="not-found-title" className="ocv-title">
        {errors.not_found.title}
      </h1>
      <p className="ocv-lead">{errors.not_found.description}</p>
      <div className="ocv-lost__actions">
        <Link href="/" className={buttonClassName("primary")}>
          {errors.home}
        </Link>
        <Link href="/docs" className={buttonClassName("secondary")}>
          {errors.docs}
        </Link>
      </div>
    </section>
  );
}
