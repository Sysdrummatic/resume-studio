"use client";

import type { ResumeLocale } from "../lib/resume-schema";
import type { ResumeLanguageMetadata } from "./use-multi-locale-resume-documents";

export type LocaleTabStripLabels = {
  /** Accessible name of the tab list. */
  tablist: string;
  /** Visible text of the manage trigger, e.g. "+ Language". */
  manage: string;
  /** Accessible name of the manage trigger. */
  manageLabel: string;
  /** Marks the default language version. */
  defaultLanguage: string;
  /** Text alternative for the unsaved-changes dot. */
  unsaved: string;
};

type LocaleTabStripProps = {
  variant: "yaml" | "human";
  languageOptions: ResumeLanguageMetadata[];
  activeLocale: ResumeLocale;
  defaultLocale: ResumeLocale;
  dirtyLocales: ResumeLocale[];
  errorLocales?: ResumeLocale[];
  disabled?: boolean;
  labels: LocaleTabStripLabels;
  /** YAML pane has its own "Languages" button elsewhere; the form view shows the trigger inline. */
  showManageTrigger?: boolean;
  onSelect: (locale: ResumeLocale) => void;
  onManageLanguages: () => void;
};

export default function LocaleTabStrip({
  variant,
  languageOptions,
  activeLocale,
  defaultLocale,
  dirtyLocales,
  errorLocales = [],
  disabled = false,
  labels,
  showManageTrigger = false,
  onSelect,
  onManageLanguages,
}: LocaleTabStripProps) {
  return (
    <div className={`locale-tab-strip locale-tab-strip--${variant}`} role="tablist" aria-label={labels.tablist}>
      {languageOptions.map((language) => {
        const isDefault = language.code === defaultLocale;
        const label = variant === "yaml" ? language.label : language.short_label;
        return (
          <button
            key={language.code}
            type="button"
            role="tab"
            aria-selected={activeLocale === language.code}
            className={`locale-tab-strip__tab ${activeLocale === language.code ? "is-active" : ""}`}
            onClick={() => onSelect(language.code)}
            disabled={disabled}
            title={isDefault ? labels.defaultLanguage : undefined}
          >
            {label}
            {isDefault ? (
              <span className="locale-tab-strip__default">
                <span className="sr-only">{labels.defaultLanguage}</span>
              </span>
            ) : null}
            {dirtyLocales.includes(language.code) ? (
              <span className={`locale-tab-strip__dot ${errorLocales.includes(language.code) ? "locale-tab-strip__dot--error" : ""}`}>
                <span className="sr-only">{labels.unsaved}</span>
              </span>
            ) : null}
          </button>
        );
      })}
      {showManageTrigger ? (
        <button
          type="button"
          className="locale-tab-strip__manage"
          onClick={onManageLanguages}
          disabled={disabled}
          aria-label={labels.manageLabel}
        >
          {labels.manage}
        </button>
      ) : null}
    </div>
  );
}
