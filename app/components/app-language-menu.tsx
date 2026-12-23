"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { isPublicCvPath } from "../lib/ai-bots";
import { APP_LANG_QUERY_PARAM, APP_LOCALE_COOKIE_MAX_AGE, APP_LOCALE_COOKIE_NAME } from "../i18n/locale";
import { useAppI18n } from "./app-i18n-provider";
import { SegmentedControl } from "./design-system/primitives";

function persistAppLocale(locale: string) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${APP_LOCALE_COOKIE_NAME}=${encodeURIComponent(locale)}; Path=/; Max-Age=${APP_LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

export default function AppLanguageMenu() {
  const { locale, locales, dictionary } = useAppI18n();

  const pathname = usePathname();
  const search = useSearchParams();

  // A public CV reserves ?lang for the document. Only change the app cookie there.
  if (isPublicCvPath(pathname)) {
    return (
      <SegmentedControl
        className="ocv-topbar__language"
        label={dictionary.language_menu.aria_label}
        options={locales.map((option) => ({ value: option.code, label: option.code.toUpperCase() }))}
        value={locale}
        onChange={(code) => {
          if (code === locale) return;
          persistAppLocale(code);
          window.location.reload();
        }}
      />
    );
  }

  return (
    <div role="group" aria-label={dictionary.language_menu.aria_label} className="ocv-seg ocv-topbar__language">
      {locales.map(({ code: nextLocale }) => {
        const searchParams = new URLSearchParams(search);
        searchParams.set(APP_LANG_QUERY_PARAM, nextLocale);
        return (
          <a
            key={nextLocale}
            className="ocv-seg__option"
            href={`?${searchParams}`}
            hrefLang={nextLocale}
            aria-current={locale === nextLocale ? "page" : undefined}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              if (locale === nextLocale) return event.preventDefault();
              persistAppLocale(nextLocale);
              event.currentTarget.hash = window.location.hash;
            }}
          >
            {nextLocale.toUpperCase()}
          </a>
        );
      })}
    </div>
  );
}
