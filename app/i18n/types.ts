export type AppLocaleOption = {
  code: string;
  name: string;
  nativeName: string;
};

export type LegalSection = {
  title: string;
  paragraphs: string[];
  bullets?: string[];
  after?: string[];
};

export type LegalDocument = {
  title: string;
  description: string;
  last_updated: string;
  sections: LegalSection[];
};

export type PublicMetaPageKey = "resume" | "docs" | "login" | "privacy" | "terms";
export type PageMeta = { title: string; description: string };

export type WalkthroughStepCopy = { title: string; text: string };

export type AppDictionary = {
  meta: {
    default_title: string;
    description: string;
    pages: Record<PublicMetaPageKey, PageMeta>;
  };
  common: {
    loading: string;
    close: string;
    save: string;
    cancel: string;
    home: string;
    breadcrumb: string;
    close_notification: string;
    skip_to_content: string;
  };
  footer: { aria_label: string; docs: string; privacy: string; terms: string };
  navigation: {
    personal_hub: string;
    dashboard: string;
    sample_cv: string;
    docs: string;
    sign_up: string;
    sign_in: string;
    primary_aria: string;
    open_primary_aria: string;
  };
  errors: {
    not_found: { eyebrow: string; title: string; description: string };
    server: { eyebrow: string; title: string; description: string; retry: string };
    home: string;
    docs: string;
  };
  language_menu: { aria_label: string };
  theme: { aria_label: string };
  account: {
    open_menu_aria: string;
    actions_aria: string;
    profile: string;
    user_management: string;
    admin_settings: string;
    settings: string;
    signing_out: string;
    log_out: string;
    profile_modal: Record<string, string>;
  };
  landing: {
    hero: {
      /** one item per headline line */
      title: string[];
      title_prefix: string;
      title_suffix: string;
      rotating_words: string[];
      /** Long form for llms-full.txt; the landing shows `lead`. */
      description: string[];
      lead: string;
      free_note: string;
      primary_action: string;
      secondary_action: string;
    };
    story: {
      aria_label: string;
      rail_label: string;
      short_screen: { title: string; text: string; action: string };
      next: string;
      back: string;
      faq: string;
      formats_label: string;
      start_label: string;
      /** Every stage after the start, in story order. */
      stages: Array<{ id: string; label: string; title: string; body: string }>;
      scene: {
        base: string;
        /** one form per Intl.PluralRules category the language uses; other is the fallback */
        picked: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
        published: string;
        saved: string;
        /** titles of the three LiveCVs the scene builds from the sample CV */
        versions: { fe: string; pf: string; ai: string };
        /** v3 (published), v2, v1 with their dates */
        snapshots: string[];
      };
    };
    features: {
      list_label: string;
      close: string;
      description: string;
      items: Array<{ tag: string; title: string; description: string }>;
    };
    faq: {
      title: string;
      close: string;
      items: Array<{ id?: string; question: string; answer: string }>;
    };
    cta: {
      primary_action: string;
    };
    footer: {
      sample_resume: string;
      docs: string;
      faq: string;
      platform: string;
      privacy_policy: string;
      terms: string;
      contact: string;
    };
  };
  auth: {
    entry: { title: string; free_note: string };
    contextual: Record<string, string>;
    modes: Record<
      "signup" | "reset" | "new_password" | "signin",
      {
        eyebrow: string;
        title: string;
        lead: string;
        alternate_label: string;
        alternate_action: string;
      }
    >;
    fields: { email: string; password: string; new_password: string };
    actions: Record<string, string>;
    signup: Record<string, string>;
    messages: Record<string, string>;
  };
  dashboard: {
    option_labels: Record<string, string>;
    preset_editor: Record<string, string>;
    preview: Record<string, string>;
    actions: Record<string, string>;
    messages: Record<string, string>;
    main: Record<string, string>;
    library: Record<string, string>;
    delete_modal: Record<string, string>;
    import_modal: Record<string, string>;
    language_modal: Record<string, string>;
    publish_modal: Record<string, string>;
  };
  walkthroughs: {
    title: string;
    description: string;
    controls: { back: string; next: string; last: string; skip: string; progress: string };
    catalog: { help: string; all: string; close: string; editor: string; dashboard: string };
    create: { launch: string; missing: WalkthroughStepCopy; name: WalkthroughStepCopy; summary: WalkthroughStepCopy; entries: WalkthroughStepCopy; style: WalkthroughStepCopy; save: WalkthroughStepCopy };
    update: { launch: string; missing: WalkthroughStepCopy; entries: WalkthroughStepCopy; languages: WalkthroughStepCopy; confirm: WalkthroughStepCopy };
    share: { launch: string; missing: WalkthroughStepCopy; link: WalkthroughStepCopy; exports: WalkthroughStepCopy; preview: WalkthroughStepCopy };
    lifecycle: { launch: string; missing: WalkthroughStepCopy; state: WalkthroughStepCopy; menu: WalkthroughStepCopy; restore: WalkthroughStepCopy };
    library: { launch: string; empty: WalkthroughStepCopy; filters: WalkthroughStepCopy; preview: WalkthroughStepCopy; delete: WalkthroughStepCopy };
    import: { launch: string; file: WalkthroughStepCopy; review: WalkthroughStepCopy; save: WalkthroughStepCopy };
    languages: { launch: string; add: WalkthroughStepCopy; translate: WalkthroughStepCopy; parity: WalkthroughStepCopy; save: WalkthroughStepCopy };
    history: { launch: string; list: WalkthroughStepCopy; preview: WalkthroughStepCopy; restore: WalkthroughStepCopy; empty: WalkthroughStepCopy };
    experience: {
      launch: string;
      language: WalkthroughStepCopy;
      section: WalkthroughStepCopy;
      edit: WalkthroughStepCopy;
      save: WalkthroughStepCopy;
    };
    publish: {
      launch: string;
      select: WalkthroughStepCopy;
      empty: WalkthroughStepCopy;
      languages: WalkthroughStepCopy;
      visibility: WalkthroughStepCopy;
      finish: WalkthroughStepCopy;
    };
    appearance: {
      launch: string;
      select: WalkthroughStepCopy;
      template: WalkthroughStepCopy;
      color: WalkthroughStepCopy;
      layout: WalkthroughStepCopy;
      save_private: WalkthroughStepCopy;
      save_public: WalkthroughStepCopy;
    };
  };
  editor: { text: Record<string, string> };
  admin: { text: Record<string, string> };
  user: { text: Record<string, string> };
  onboarding: { steps: string[]; text: Record<string, string> };
  settings: { text: Record<string, string> };
  legal: {
    privacy: LegalDocument;
    terms: LegalDocument;
  };
  docs: {
    workflow: Record<string, string>;
    title: string;
    home: string;
    help_center: string;
    overview: string;
    topics: string;
    tutorials: string;
    test_scenarios: string;
    menu: string;
    outline: string;
    development: string;
    development_note: string;
    heading: string;
    lead: string;
    search: string;
    placeholder: string;
    results: string;
    clear: string;
    no_results: string;
    start: string;
    first_cv: string;
    first_cv_note: string;
    open_guide: string;
    tools: string;
    choose: string;
    guides: string;
    privacy_tag: string;
    privacy_title: string;
    privacy_note: string;
    privacy_link: string;
    about: string;
    no_docs: string;
    article_fallback: string;
    footer: string;
    master: string;
    version: string;
    published: string;
    master_note: string;
    version_note: string;
    published_note: string;
    topics_content: Array<{ title: string; description: string; label: string }>;
  };
  sample_resume: { loading: string };
};

export type AppI18nContextValue = {
  locale: string;
  locales: AppLocaleOption[];
  dictionary: AppDictionary;
};
