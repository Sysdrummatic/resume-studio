import Link from "./localized-link";
import type { AppDictionary } from "../i18n/types";
import styles from "../landing.module.css";

/* The landing's footer: comes after the pinned story, shown by scrolling on from the last stage (#290, 2026-12-04). */
export default function LandingPageFooter({ labels }: { labels: AppDictionary["landing"]["footer"] }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <span>© 2026 OpenCiVera</span>
        <nav className={styles.footerLinks}>
          <Link href="/resume">{labels.sample_resume}</Link>
          <Link href="/docs">{labels.docs}</Link>
          <Link href="/blog">{labels.blog}</Link>
          <Link href="/#faq">{labels.faq}</Link>
          <Link href="/login">{labels.platform}</Link>
          <Link href="/privacy">{labels.privacy_policy}</Link>
          <Link href="/terms">{labels.terms}</Link>
          <a href="mailto:contact@opencivera.com">{labels.contact}</a>
        </nav>
      </div>
    </footer>
  );
}
