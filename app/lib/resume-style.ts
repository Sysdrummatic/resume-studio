/** Structural subset of PdfTheme this module needs; avoids a runtime import. */
type PdfThemeShape = {
  id: string;
  colors: Record<string, string>;
  typography: {
    sizes: Record<string, number>;
    fontFamily?: string;
    families?: Record<string, string>;
    letterSpacing?: Record<string, number>;
    headingWeight?: number;
    subheadingWeight?: number;
    summaryLineHeight?: number;
    nameLineHeight?: number;
  };
  spacing: Record<string, number>;
  layout: {
    columnGap: number;
    cardPadding: number;
    sectionGap: number;
    mainColumnFlex?: number;
    sideColumnFlex?: number;
    sidebarRule?: number;
  };
  components: Record<string, number | string | boolean | undefined>;
  variant?: {
    layout?: ResumePdfLayout;
    section?: "card" | "rule";
    timeline?: "rail" | "stacked";
    meter?: "dots" | "bars" | "none";
    meterList?: "row" | "column";
    headerAlign?: "left" | "center";
  };
  header?: {
    backgroundColor?: string;
    textColor?: string;
    roleColor?: string;
    roleAccent?: boolean;
    roleWeight?: number;
    roleSpacing?: number;
    logoBackgroundColor?: string;
    logoTextColor?: string;
    logoBorderColor?: string;
    logoBorderWidth?: number;
    logoBorderRadius?: number;
    bleed?: boolean;
    paddingTop?: number;
    paddingBottom?: number;
    borderBottomColor?: string;
    borderBottomWidth?: number;
    marginBottom?: number;
    logoRight?: boolean;
    logoLayers?: "rings" | "offset";
    logoShadow?: number;
    logoRing?: { inset: number; color: string };
    accentBar?: { width: number; height: number };
    grid?: { size: number; color: string };
  };
};

/**
 * CV presentation settings. Master documents use this as their default; saved
 * CV versions store the same shape independently on their preset row.
 *
 * ADR 0014 requires the PDF to be the web design *scaled*, never a second
 * design. These settings therefore never introduce new base values: both
 * renderers start from the canonical tokens (`app/resume/resume.css` for the
 * web, `cvBasicDotTheme` for the PDF) and multiply them by the factors below.
 * That keeps `tests/pdf-web-style-parity.test.mjs` meaningful — it still
 * compares the untouched base values — while the two surfaces stay in step
 * because they scale from one shared table.
 */

export type ResumeTextSize = "small" | "medium" | "large";
export type ResumeDensity = "compact" | "normal" | "relaxed";
export type ResumeTemplatePalette = {
  accent: string;
  accentDark: string;
  accentLight: string;
};

export type ResumeTemplateFamily = "standard" | "premium" | "tech" | "bold";
export type ResumeExperienceFit = "beginner" | "mid" | "senior";
/** Which PDF page structure renders the template (app/lib/pdf/templates). */
export type ResumePdfLayout = "two-column" | "two-column-left" | "single-column";

export type ResumePdfMode = "generated" | "print";

/** Collection-specific measurements in CSS pixels. Both the A4 worker and the PDF
 * routes convert these at the same boundary. Layout and palette stay on the entry. */
type CollectionDesign = {
  nameSize: number;
  sectionSize: number;
  gap: number;
  tracking: number;
  sectionTracking: number;
  uppercase?: boolean;
  titleColumn?: number;
  ruleColor?: string;
  logoLayers?: "rings" | "offset";
  bandTop?: number;
  bandBottom?: number;
  serif?: boolean;
  serifTitles?: boolean;
  centre?: boolean;
  logoRight?: boolean;
  logoSize?: number;
  logoRadius?: number;
  logoBg?: string;
  logoText?: string;
  logoOutline?: string;
  band?: string;
  nameColor?: string;
  roleColor?: string;
  rule?: number;
  marker?: number;
  markerHeight?: number;
  diamond?: boolean;
  side?: number;
  columnGap?: number;
  inset?: number;
  sideBg?: string;
  sidePadding?: number;
  paper?: string;
  text?: string;
  muted?: string;
  pillBg?: string;
  pillText?: string;
  pillRadius?: number;
  periodWidth?: number;
  techFirst?: boolean;
};

type ResumeTemplateDefinition = {
  id: string;
  /** Product name; the editor passes it through its text catalogue. */
  name: string;
  /** Key under `dashboard.labels`; without it both selectors show `name`. */
  labelKey?: string;
  family: ResumeTemplateFamily;
  experienceFit: readonly ResumeExperienceFit[];
  bestFor: string;
  pdfLayout: Exclude<ResumePdfLayout, "single-column">;
  /** "generated": react-pdf file. "print": browser print, so the PDF matches the page CSS. */
  pdfMode: ResumePdfMode;
  palette: ResumeTemplatePalette;
  design?: CollectionDesign;
};

/**
 * The only list of CV templates (how to add one: docs/guides/features/cv-templates.md). The id type, the palettes and both selectors
 * (editor, dashboard) derive from it.
 *
 * Saved CV versions store the id as JSON and `normalizeResumeStyle` falls back
 * to the default for an id it does not know, so an entry may be added but never
 * renamed or removed.
 */
export const RESUME_TEMPLATES = [
  {
    id: "sample-two-column",
    name: "Basic",
    labelKey: "template_sample_two_column",
    family: "standard",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Any role and seniority",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#009c8a", accentDark: "#007d6c", accentLight: "#e6f4f2" },
  },
  {
    id: "signal-grid",
    name: "Signal Grid",
    labelKey: "template_signal_grid",
    family: "standard",
    experienceFit: ["mid", "senior"],
    bestFor: "Product, data, research, engineering",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#2448e8", accentDark: "#17349f", accentLight: "#e9edff" },
  },
  {
    id: "atelier-noir",
    name: "Atelier Noir",
    labelKey: "template_atelier_noir",
    family: "premium",
    experienceFit: ["senior"],
    bestFor: "Leadership, strategy, creative technology",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#d7a24a", accentDark: "#93651f", accentLight: "#f8ebd2" },
  },
  {
    id: "terminal-stack",
    name: "Terminal Stack",
    labelKey: "template_terminal_stack",
    family: "tech",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Software engineering, platform, data",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#00a3a3", accentDark: "#006b70", accentLight: "#dcf2f0" },
  },
  {
    id: "folio-one",
    design: {
      sectionTracking: 0.09, uppercase: true,
      nameSize: 56, sectionSize: 14, gap: 19, tracking: -0.052, logoRight: true, logoSize: 63, logoBg: "#ffffff",
      rule: 3,
    },
    name: "Folio One",
    family: "standard",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "General and operations roles",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#136a60", accentDark: "#0f524a", accentLight: "#e7f0ef" },
  },
  {
    id: "portico",
    design: {
      sectionTracking: -0.032, bandTop: 51, bandBottom: 46,
      nameSize: 63, sectionSize: 24, gap: 28, tracking: -0.045, serif: true, serifTitles: true, logoRight: true,
      logoSize: 78, logoRadius: 28, logoBg: "#572236", logoText: "#f1ceae", logoOutline: "#b88d7f",
      band: "#572236", nameColor: "#fff4e7", roleColor: "#f7d8c8", rule: 5, marker: 7, diamond: true, inset: 26,
      pillBg: "#f6eeeb", pillRadius: 0, text: "#31232a", muted: "#715962",
    },
    name: "Portico",
    family: "premium",
    experienceFit: ["mid", "senior"],
    bestFor: "Leadership and consulting",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#a23947", accentDark: "#7d2c37", accentLight: "#f6ebed" },
  },
  {
    id: "branch",
    design: {
      sectionTracking: -0.03, bandTop: 44, bandBottom: 44,
      nameSize: 56, sectionSize: 16, gap: 26, tracking: -0.052, band: "#102e2d", nameColor: "#ffffff",
      roleColor: "#86eac5", logoBg: "#193e38", logoText: "#7ef0ba", logoOutline: "#7ef0ba", logoRadius: 18,
      sideBg: "#eef7f4", sidePadding: 20, pillBg: "#ffffff", rule: 0, side: 30,
    },
    name: "Branch",
    family: "tech",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Software engineering and DevOps",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#168164", accentDark: "#11634d", accentLight: "#e8f2f0" },
  },
  {
    id: "margin",
    design: {
      sectionTracking: -0.01, titleColumn: 171,
      nameSize: 60, sectionSize: 15, gap: 26, tracking: -0.07, logoSize: 68, logoRadius: 0, logoText: "#ffffff",
      rule: 0,
    },
    name: "Margin",
    family: "standard",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Analytics and finance",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#365aa6", accentDark: "#2a4580", accentLight: "#ebeef6" },
  },
  {
    id: "riso",
    design: {
      sectionTracking: -0.05, uppercase: true, logoLayers: "offset", bandTop: 44, bandBottom: 38,
      nameSize: 79, sectionSize: 18, gap: 25, tracking: -0.078, logoRight: true, logoSize: 112, logoBg: "#ff7040",
      logoText: "#141450", band: "#252ac9", nameColor: "#fff7d8", roleColor: "#fff7d8", rule: 0, marker: 15,
      sideBg: "#ffefbe", sidePadding: 20, pillBg: "#2925a6", pillText: "#fffdfa", pillRadius: 40, side: 30,
      paper: "#fffaf0", text: "#101558", muted: "#4b4766",
    },
    name: "Riso",
    family: "bold",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Art direction and branding",
    pdfLayout: "two-column-left",
    pdfMode: "generated",
    palette: { accent: "#ed492c", accentDark: "#b63822", accentLight: "#fdedea" },
  },
  {
    id: "sage-house",
    design: {
      sectionTracking: 0.09, uppercase: true,
      nameSize: 62, sectionSize: 14, gap: 28, tracking: -0.045, serif: true, logoSize: 114, logoRadius: 32,
      logoText: "#ffffff", rule: 0, marker: 20, markerHeight: 10, sideBg: "#eff4ef", sidePadding: 22,
      pillBg: "#fffefa", pillRadius: 18, side: 31, paper: "#fffefa", text: "#223e34", muted: "#4b6457",
    },
    name: "Sage House",
    family: "premium",
    experienceFit: ["mid", "senior"],
    bestFor: "Architecture and project leadership",
    pdfLayout: "two-column-left",
    pdfMode: "generated",
    palette: { accent: "#32604f", accentDark: "#264a3d", accentLight: "#eaefed" },
  },
  {
    id: "packet",
    design: {
      sectionTracking: 0.015, uppercase: true,
      nameSize: 54, sectionSize: 14, gap: 19, tracking: -0.052, logoSize: 64, logoRadius: 0, logoBg: "#ffffff",
      marker: 7, markerHeight: 13, rule: 1, pillRadius: 0, techFirst: true,
    },
    name: "Packet",
    family: "tech",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Backend and networking",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#085dda", accentDark: "#0648a8", accentLight: "#e6effb" },
  },
  {
    id: "gazette",
    design: {
      sectionTracking: 0.06, uppercase: true,
      nameSize: 55, sectionSize: 17, gap: 21, tracking: -0.052, serif: true, serifTitles: true, centre: true,
      logoSize: 58, logoBg: "#ffffff", rule: 4, pillBg: "#ffffff", text: "#241f1c",
    },
    name: "Gazette",
    family: "standard",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Editorial and academic roles",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#34312f", accentDark: "#282624", accentLight: "#ebeaea" },
  },
  {
    id: "lido",
    design: {
      sectionTracking: -0.02,
      nameSize: 60, sectionSize: 21, gap: 29, tracking: -0.052, serif: true, serifTitles: true, centre: true,
      logoSize: 62, logoBg: "#fffcf6", rule: 1, sideBg: "#f5eee3", sidePadding: 22, pillBg: "#f5eee3",
      pillRadius: 0, paper: "#fffcf6", text: "#382c23", muted: "#645343",
    },
    name: "Lido",
    family: "premium",
    experienceFit: ["mid", "senior"],
    bestFor: "Hospitality and client services",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#975820", accentDark: "#744419", accentLight: "#f5eee9" },
  },
  {
    id: "vector-lab",
    design: {
      sectionTracking: -0.025,
      nameSize: 54, sectionSize: 15, gap: 29, tracking: -0.052, logoRight: true, logoRadius: 20,
      logoText: "#ffffff", band: "#f0ecf8", rule: 0, marker: 11, sidePadding: 11, pillRadius: 0, side: 30,
      text: "#241c3d",
    },
    name: "Vector Lab",
    family: "tech",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Data science and machine learning",
    pdfLayout: "two-column-left",
    pdfMode: "generated",
    palette: { accent: "#6944b6", accentDark: "#51348c", accentLight: "#f0ecf8" },
  },
  {
    id: "northline",
    design: {
      sectionTracking: -0.03,
      nameSize: 51, sectionSize: 19, gap: 22, tracking: -0.052, logoSize: 58, logoBg: "#ffffff", rule: 5,
      marker: 4, markerHeight: 19, pillBg: "#ffffff",
    },
    name: "Northline",
    family: "standard",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Legal and procurement",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#234568", accentDark: "#1b3550", accentLight: "#e9ecf0" },
  },
  {
    id: "sonata",
    design: {
      sectionTracking: -0.01,
      nameSize: 54, sectionSize: 21, gap: 19, tracking: -0.052, serif: true, serifTitles: true, centre: true,
      logoSize: 52, logoBg: "#ffffff", rule: 1, pillRadius: 24, text: "#342334",
    },
    name: "Sonata",
    family: "premium",
    experienceFit: ["mid", "senior"],
    bestFor: "Consulting and communications",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#693551", accentDark: "#51293e", accentLight: "#f0ebee" },
  },
  {
    id: "relay",
    design: {
      sectionTracking: 0.04, uppercase: true,
      nameSize: 58, sectionSize: 15, gap: 27, tracking: -0.052, logoBg: "#222933", logoText: "#ffffff",
      logoRadius: 0, rule: 8, marker: 13, sidePadding: 15, sideBg: "#f5f7f9", pillBg: "#edf0f3", pillRadius: 0,
      side: 31, columnGap: 28, text: "#21272b",
    },
    name: "Relay",
    family: "tech",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Systems engineering and automation",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#c94812", accentDark: "#9b370e", accentLight: "#faede7" },
  },
  {
    id: "index-card",
    design: {
      sectionTracking: 0.045, uppercase: true,
      nameSize: 50, sectionSize: 14, gap: 20, tracking: -0.052, logoSize: 58, logoRadius: 12, rule: 1,
      periodWidth: 134, pillRadius: 30, text: "#392c29",
    },
    name: "Index Card",
    family: "standard",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "People operations and coordination",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#62504c", accentDark: "#4b3e3b", accentLight: "#efeeed" },
  },
  {
    id: "tide",
    design: {
      sectionTracking: 0.09, uppercase: true,
      nameSize: 63, sectionSize: 14, gap: 29, tracking: -0.052, serif: true, logoRadius: 0, logoBg: "#102d40",
      logoText: "#d4be91", logoOutline: "#d4be91", band: "#102d40", nameColor: "#ffffff", roleColor: "#bbe5e7",
      rule: 0, inset: 23, marker: 24, markerHeight: 2, pillBg: "#ffffff", pillRadius: 0, text: "#183446",
      muted: "#446071",
    },
    name: "Tide",
    family: "premium",
    experienceFit: ["mid", "senior"],
    bestFor: "Product and business leadership",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#1e5066", accentDark: "#173e4f", accentLight: "#e8eef0" },
  },
  {
    id: "bitplane",
    design: {
      sectionTracking: -0.045, ruleColor: "#c1fc6f", bandTop: 29, bandBottom: 29,
      nameSize: 52, sectionSize: 16, gap: 19, tracking: -0.052, logoRight: true, logoRadius: 0, logoBg: "#c1fc6f",
      logoText: "#131f18", band: "#202820", nameColor: "#f7fff6", roleColor: "#c1fc6f", rule: 6, marker: 9,
      pillRadius: 0, techFirst: true, text: "#151e1c",
    },
    name: "Bitplane",
    family: "tech",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Frontend and quality assurance",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#477119", accentDark: "#375713", accentLight: "#edf1e8" },
  },
  {
    id: "afterglow",
    design: {
      sectionTracking: -0.055, logoLayers: "rings", bandTop: 57, bandBottom: 49,
      nameSize: 74, sectionSize: 21, gap: 27, tracking: -0.065, serif: true, logoRight: true, logoSize: 92,
      logoBg: "#32133f", logoText: "#ffd9fb", band: "#e0c2ff", nameColor: "#281134", roleColor: "#431b60",
      rule: 0, marker: 15, sideBg: "#f5ebff", sidePadding: 23, pillBg: "#ffffff", pillRadius: 25, side: 31,
      columnGap: 30, text: "#281134",
    },
    name: "Afterglow",
    family: "bold",
    experienceFit: ["beginner", "mid", "senior"],
    bestFor: "Visual design and media",
    pdfLayout: "two-column",
    pdfMode: "generated",
    palette: { accent: "#8235be", accentDark: "#642992", accentLight: "#f2ebf8" },
  },
] as const satisfies readonly ResumeTemplateDefinition[];

export type ResumeVisualTemplate = (typeof RESUME_TEMPLATES)[number]["id"];
type CollectionTemplate = Extract<(typeof RESUME_TEMPLATES)[number], { design: CollectionDesign }>;
type GeneratedTemplate = Extract<(typeof RESUME_TEMPLATES)[number], { pdfMode: "generated" }>["id"];

export const RESUME_TEMPLATE_PALETTES = Object.fromEntries(
  RESUME_TEMPLATES.map((template) => [template.id, template.palette]),
) as Record<ResumeVisualTemplate, ResumeTemplatePalette>;

export function getResumeTemplate(id: ResumeVisualTemplate) {
  return RESUME_TEMPLATES.find((template) => template.id === id) ?? RESUME_TEMPLATES[0];
}

export function usesBrowserPrint(id: ResumeVisualTemplate): id is Exclude<ResumeVisualTemplate, GeneratedTemplate> {
  return (getResumeTemplate(id).pdfMode as ResumePdfMode) === "print";
}

export type ResumeStyleSettings = {
  template: ResumeVisualTemplate;
  columns: 1 | 2;
  accentColor: string;
  textSize: ResumeTextSize;
  density: ResumeDensity;
  sectionDividers: boolean;
  headerPhoto: boolean;
  /** Persisted key controlling the entire QR section, including custom codes. */
  liveLinkQr: boolean;
};

/**
 * Every default reproduces the CV exactly as it renders without any style
 * settings — a document that has never been styled must look unchanged, so no
 * default may hide an element the renderer normally draws.
 */
export const DEFAULT_RESUME_STYLE: ResumeStyleSettings = {
  template: "sample-two-column",
  columns: 2,
  accentColor: RESUME_TEMPLATE_PALETTES["sample-two-column"].accent,
  textSize: "medium",
  density: "normal",
  sectionDividers: true,
  headerPhoto: true,
  liveLinkQr: true,
};

/** Multiplies every `--font-size-*` token (web) and every font size (PDF). */
export const TEXT_SIZE_SCALE: Record<ResumeTextSize, number> = {
  small: 0.92,
  medium: 1,
  large: 1.1,
};

/** Multiplies every `--space-*` token (web) and every spacing value (PDF). */
export const DENSITY_SCALE: Record<ResumeDensity, number> = {
  compact: 0.82,
  normal: 1,
  relaxed: 1.18,
};

const TEXT_SIZES: ResumeTextSize[] = ["small", "medium", "large"];
const DENSITIES: ResumeDensity[] = ["compact", "normal", "relaxed"];
const VISUAL_TEMPLATES: ResumeVisualTemplate[] = RESUME_TEMPLATES.map((template) => template.id);

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed.slice(1).split("").map((part) => `${part}${part}`).join("")}`;
  }
  return null;
}

function mixHexColor(color: string, target: string, targetWeight: number): string {
  const channels = (value: string) => [1, 3, 5].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
  const sourceChannels = channels(color);
  const targetChannels = channels(target);
  const mixed = sourceChannels.map((source, index) => Math.round(source + (targetChannels[index] - source) * targetWeight));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG 2.x relative luminance of a `#rrggbb` colour. */
function relativeLuminance(color: string): number {
  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(foreground: string, background: string): number {
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * The text colour for a surface painted in a user-chosen accent. The accent is
 * an arbitrary hex, so white cannot be assumed. One of pure white and pure
 * black always clears WCAG AA (4.5:1): white does up to a luminance of 0.183,
 * black from 0.175. An off-black would leave mid-greys such as #777777 with
 * neither.
 */
export function readableTextOn(background: string): "#ffffff" | "#000000" {
  return contrastRatio("#ffffff", background) >= contrastRatio("#000000", background) ? "#ffffff" : "#000000";
}

function getAccentPalette(template: ResumeVisualTemplate, accentColor: string): ResumeTemplatePalette {
  const defaults = RESUME_TEMPLATE_PALETTES[template];
  if (accentColor === defaults.accent) return defaults;
  return {
    accent: accentColor,
    accentDark: mixHexColor(accentColor, "#000000", 0.25),
    accentLight: mixHexColor(accentColor, "#ffffff", 0.88),
  };
}

/** Follow the palette until the author chooses a different accent. */
export function switchResumeTemplate(style: ResumeStyleSettings, template: ResumeVisualTemplate): ResumeStyleSettings {
  const followPalette = style.accentColor === RESUME_TEMPLATE_PALETTES[style.template].accent;
  return { ...style, template, accentColor: followPalette ? RESUME_TEMPLATE_PALETTES[template].accent : style.accentColor };
}

export function resumeStyleCssVariables(style: ResumeStyleSettings): Record<string, string> {
  const palette = getAccentPalette(style.template, style.accentColor);
  return {
    "--accent": palette.accent,
    "--accent-dark": palette.accentDark,
    "--accent-light": palette.accentLight,
  };
}

/**
 * A saved CV version without its own style (`{}`, the column default) uses its
 * document's style, like the publish trigger
 * (20260926000000_preset_style_inherits_document.sql).
 */
export function presetStyleSource(presetStyle: unknown, documentStyle: unknown): unknown {
  const hasOwnStyle = Boolean(presetStyle) && typeof presetStyle === "object" && Object.keys(presetStyle as object).length > 0;
  return hasOwnStyle ? presetStyle : documentStyle;
}

/**
 * Accepts anything the database or a YAML import may hold and always returns a
 * complete, valid settings object — style must never be able to break a render.
 */
export function normalizeResumeStyle(input: unknown): ResumeStyleSettings {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ...DEFAULT_RESUME_STYLE };
  }
  const source = input as Record<string, unknown>;
  const template = VISUAL_TEMPLATES.includes(source.template as ResumeVisualTemplate)
    ? (source.template as ResumeVisualTemplate)
    : DEFAULT_RESUME_STYLE.template;
  const accentColor = normalizeHexColor(source.accentColor) || RESUME_TEMPLATE_PALETTES[template].accent;
  const textSize = TEXT_SIZES.includes(source.textSize as ResumeTextSize)
    ? (source.textSize as ResumeTextSize)
    : DEFAULT_RESUME_STYLE.textSize;
  const density = DENSITIES.includes(source.density as ResumeDensity)
    ? (source.density as ResumeDensity)
    : DEFAULT_RESUME_STYLE.density;

  return {
    template,
    columns: source.columns === 1 ? 1 : DEFAULT_RESUME_STYLE.columns,
    accentColor,
    textSize,
    density,
    sectionDividers: asBoolean(source.sectionDividers, DEFAULT_RESUME_STYLE.sectionDividers),
    headerPhoto: asBoolean(source.headerPhoto, DEFAULT_RESUME_STYLE.headerPhoto),
    liveLinkQr: asBoolean(source.liveLinkQr, DEFAULT_RESUME_STYLE.liveLinkQr),
  };
}

export function isDefaultResumeStyle(style: ResumeStyleSettings): boolean {
  return (
    style.columns === DEFAULT_RESUME_STYLE.columns &&
    style.template === DEFAULT_RESUME_STYLE.template &&
    style.accentColor === DEFAULT_RESUME_STYLE.accentColor &&
    style.textSize === DEFAULT_RESUME_STYLE.textSize &&
    style.density === DEFAULT_RESUME_STYLE.density &&
    style.sectionDividers === DEFAULT_RESUME_STYLE.sectionDividers &&
    style.headerPhoto === DEFAULT_RESUME_STYLE.headerPhoto &&
    style.liveLinkQr === DEFAULT_RESUME_STYLE.liveLinkQr
  );
}

/** Data attributes the CV root carries so `resume.css` can select the variant. */
export function resumeStyleDataAttributes(style: ResumeStyleSettings): Record<string, string> {
  return {
    "data-cv-template": style.template,
    "data-cv-columns": String(style.columns),
    "data-cv-text-size": style.textSize,
    "data-cv-density": style.density,
    "data-cv-dividers": style.sectionDividers ? "on" : "off",
    "data-cv-header-photo": style.headerPhoto ? "on" : "off",
    "data-cv-live-qr": style.liveLinkQr ? "on" : "off",
  };
}

function applyResumeTemplateToTheme<T extends PdfThemeShape>(theme: T, style: ResumeStyleSettings, palette: ResumeTemplatePalette): T {
  const entry = getResumeTemplate(style.template);
  const single = style.columns === 1;
  if (entry.pdfMode !== "generated") return theme;
  if (entry.id === "sample-two-column") {
    if (!single) return theme;
    return {
      ...theme,
      variant: { ...theme.variant, layout: "single-column" },
      components: { ...theme.components, inlineContacts: true },
      typography: { ...theme.typography, sizes: { ...theme.typography.sizes, lgSidebar: theme.typography.sizes.lg } },
    };
  }

  type TemplateTheme = Pick<PdfThemeShape, "id" | "colors"> & {
    header: NonNullable<PdfThemeShape["header"]>;
    variant?: PdfThemeShape["variant"];
    /** Overrides on top of the base tokens; geometry lives here, never in `variant` (ADR 0027). */
    components?: PdfThemeShape["components"];
    cardPadding?: number;
    sizes?: Record<string, number>;
    /** See `columns()`. */
    layout?: ReturnType<typeof columns> & { sidebarPadding?: number; sidebarBg?: string };
    typography?: Omit<PdfThemeShape["typography"], "sizes">;
  };
  /** Web CSS px to PDF points; PX_TO_PT in pdf/theme.ts, which this file cannot import. */
  const px = (value: number) => value * 0.625;
  /**
   * The template's CSS grid: `main fr, side fr` with `gap`, and the sidebar's
   * padding-left (`inset`) behind its rule. The flex weights are the two text
   * widths in CSS px on the 861.7px the A4 sheet holds.
   */
  const columns = (gap: number, inset: number, main: number, side: number, sectionGap: number) => {
    const free = 861.74 - gap;
    return {
      columnGap: px(gap + inset),
      sectionGap: px(sectionGap),
      mainColumnFlex: (free * main) / (main + side),
      sideColumnFlex: (free * side) / (main + side) - inset,
      sidebarRule: px(inset),
    };
  };
  /** Shared by the three: ragged prose, dark contact links, square QR card, uppercase labels. */
  const screen = { proseLeft: true, contactLinkAsText: true, contactLabelUppercase: true, qrRadius: 0, timelinePeriodGap: px(20), listMarkerInIndent: true };
  function collectionTheme(entry: CollectionTemplate): TemplateTheme {
    const d: CollectionDesign = entry.design;
    const tech = entry.family === "tech";
    const ink = palette.accentDark;
    const paper = d.paper ?? "#ffffff";
    const text = d.text ?? "#19252e";
    const gap = d.columnGap ?? 34;
    const side = (861.74 * (d.side ?? 29)) / 100;
    const size = d.logoSize ?? 76;
    const display = d.serif ? "Fraunces" : "Geist";
    const border = mixHexColor(palette.accent, "#dfe3e4", 0.85);
    const marker = d.marker ?? 0;
    return {
      id: "cv-" + entry.id,
      colors: {
        ...palette, accentDark: ink, text, muted: d.muted ?? "#4e5965", cardBg: paper, pageBg: paper,
        border, rule: border, pillBg: d.pillBg ?? palette.accentLight, meterDotInactive: "#d9dfe2",
        qrCardBg: "#ffffff", onAccent: readableTextOn(palette.accent),
      },
      variant: {
        section: "rule", timeline: "stacked", meter: "bars", headerAlign: d.centre ? "center" : "left",
      },
      cardPadding: 0,
      layout: {
        ...columns(gap, d.inset ?? 0, 861.74 - gap - side, side, d.gap),
        sidebarPadding: px(d.sidePadding ?? 0), sidebarBg: d.sideBg,
      },
      header: {
        logoRight: d.logoRight, logoLayers: d.logoLayers, bleed: !!d.band, backgroundColor: d.band,
        textColor: d.nameColor ?? text, roleColor: d.roleColor ?? ink,
        logoBackgroundColor: d.logoBg ?? (d.logoText ? ink : palette.accentLight),
        logoTextColor: d.logoText ?? ink, logoBorderColor: d.logoOutline ?? ink,
        logoBorderWidth: d.logoOutline || d.logoBg === paper ? px(1) : 0,
        logoBorderRadius: px(d.logoRadius ?? size / 2),
        paddingTop: d.band ? px(d.bandTop ?? 42) : 0, paddingBottom: px(d.bandBottom ?? (d.band ? 32 : single ? 18 : 25)),
        borderBottomColor: d.ruleColor ?? palette.accent,
        borderBottomWidth: px(d.rule ?? 2), marginBottom: px(single ? 14 : d.gap),
      },
      typography: {
        fontFamily: "Geist",
        families: { display, title: d.serifTitles ? "Fraunces" : tech ? "GeistMono" : "Geist",
          logo: tech ? "GeistMono" : display, mono: tech ? "GeistMono" : "Geist" },
        headingWeight: d.serif ? 500 : 700, subheadingWeight: 700,
        letterSpacing: { display: d.tracking, title: d.sectionTracking, entryTitle: -0.025, label: 0.04 },
        summaryLineHeight: 1.48, nameLineHeight: 1.07,
      },
      sizes: {
        xl: px(d.nameSize), role: px(18), logo: px(Math.min(32, size * 0.34)),
        lg: px(d.sectionSize), lgSidebar: px(d.sectionSize), base: px(16), md: px(19.68),
        summary: px(17), subheading: px(16), period: px(13.76), contactLabel: px(12),
        contactValue: px(15), meterLabel: px(15), pill: px(14),
      },
      components: {
        ...screen, techFirst: single && d.techFirst, contactLabelUppercase: false,
        titleUppercase: d.uppercase, titleColumn: single ? px(d.titleColumn ?? 0) : 0,
        titleColor: ink, logoSize: px(size), sectionDotSize: px(marker),
        sectionDotHeight: px(d.markerHeight ?? marker), sectionDotRadius: tech || d.diamond ? 0 : px(marker / 2),
        sectionDotRotation: d.diamond ? 45 : undefined, sectionTitleGap: px(marker ? 10 : 0),
        sectionTitleSpacing: px(single ? 9 : 12), sectionRuleWidth: px(1), sectionRuleGap: px(5),
        timelineGap: px(single ? 16 : 20), timelineRailWidth: 0, timelineContentPaddingX: 0, timelineContentPaddingY: 0,
        timelinePeriodWidth: d.periodWidth ? px(d.periodWidth) : undefined, timelinePeriodGap: px(12),
        timelineItemGap: px(4), timelinePeriodMinHeight: px(18), contactRowGap: px(13),
        meterListRowGap: px(10), meterItemGap: px(4), meterDotSize: px(single ? 4 : 9), meterDotHeight: px(single ? 4 : 5),
        meterDotRadius: tech ? 0 : px(1), meterDotGap: px(single ? 2 : 3),
        pillRadius: px(d.pillRadius ?? 4), pillTextColor: d.pillText ?? ink,
        pillPaddingX: px(8), pillPaddingY: px(4), pillGap: px(7), listMarkerAccent: true,
      },
    };
  }
  const themes: Record<Exclude<GeneratedTemplate, "sample-two-column" | CollectionTemplate["id"]>, TemplateTheme> = {
    "signal-grid": {
      id: "cv-signal-grid",
      colors: {
        accent: "#2448e8", accentDark: "#17349f", accentLight: "#e9edff", text: "#15201c", muted: "#63706b",
        cardBg: "#ffffff", border: "#ccd6d1", pageBg: "#ffffff", pillBg: "#fbfcfb", meterDotInactive: "#dfe4e1", qrCardBg: "#ffffff",
        rule: "#95a29d",
      },
      header: {
        logoBackgroundColor: "#d7ef66", logoTextColor: "#15201c", logoBorderColor: "#15201c", logoBorderWidth: 0.625, logoBorderRadius: 0,
        paddingBottom: 18.75, borderBottomColor: "#15201c", borderBottomWidth: 0.625, marginBottom: px(44),
        roleAccent: true, roleWeight: 700, roleSpacing: 0.01, logoShadow: px(4), accentBar: { width: px(118), height: px(4) },
      },
      typography: {
        fontFamily: "Geist", families: { mono: "GeistMono" }, letterSpacing: { display: -0.055, title: -0.02, entryTitle: -0.025, label: 0.08 },
        subheadingWeight: 700, summaryLineHeight: 1.56, nameLineHeight: 0.98,
      },
      // signal-grid.css: two columns, no card surface, hairline under section titles, period above
      // the entry, square 12x4 section marker and 12x3 meter dashes. Every value is the web pixel
      // value times PX_TO_PT (0.625).
      variant: { section: "rule", timeline: "stacked", meter: "bars", headerAlign: "left" },
      cardPadding: 0,
      layout: columns(48, 30, 1.68, 0.7, 38),
      sizes: {
        xl: px(48), role: px(15), logo: px(23), lg: px(16), lgSidebar: px(15), md: px(19), summary: px(18), subheading: px(13),
        period: px(10), contactLabel: px(10), contactValue: px(14), meterLabel: px(14), pill: px(12),
      },
      components: {
        ...screen, timelinePeriodWidth: px(98), timelinePeriodPaddingTop: px(2), listMarkerAccent: true,
        logoSize: px(72), sectionTitleGap: px(12), sectionTitleSpacing: px(20), timelineGap: px(26),
        timelineDividerWidth: px(1), timelineContentPaddingBottom: px(22), timelinePeriodMinHeight: px(16),
        contactRowGap: px(14), meterListRowGap: px(14), meterItemGap: px(7), pillGap: px(7), pillPaddingY: px(5), pillPaddingX: px(9),
        sectionDotSize: 7.5, sectionDotHeight: 2.5, sectionDotRadius: 0,
        sectionRuleWidth: 0.625, sectionRuleGap: 6.875,
        timelineRailWidth: 0, timelineContentPaddingX: 0, timelineContentPaddingY: 0,
        meterDotSize: 7.5, meterDotHeight: 1.875, meterDotRadius: 0, meterDotGap: 2.5,
        pillRadius: 0, pillBorderColor: "#ccd6d1", pillTextColor: "#15201c",
      },
    },
    "atelier-noir": {
      id: "cv-atelier-noir",
      colors: {
        accent: "#d7a24a", accentDark: "#93651f", accentLight: "#f8ebd2", text: "#25222a", muted: "#726e76",
        cardBg: "#fbf9f5", border: "#ddd7cd", pageBg: "#fbf9f5", pillBg: "#fbf9f5", meterDotInactive: "#c8c2ba", qrCardBg: "#fbf9f5",
        rule: "#ddd7cd",
      },
      header: {
        backgroundColor: "#25232b", textColor: "#ffffff", roleColor: "#d9d3c8", logoBackgroundColor: "#2c2933", logoTextColor: "#d7a24a",
        logoBorderColor: "#d7a24a", logoBorderWidth: 0.625, logoBorderRadius: 24.375, bleed: true, paddingTop: 31.25, paddingBottom: 21.25,
        borderBottomColor: "#d7a24a", borderBottomWidth: 1.875, marginBottom: px(46),
        logoRing: { inset: px(5), color: "#5c4b39" }, roleSpacing: 0.035,
      },
      typography: {
        fontFamily: "Geist",
        families: { logo: "Fraunces", display: "Fraunces", title: "Fraunces", entryTitle: "Fraunces", summary: "Fraunces", mono: "GeistMono" },
        letterSpacing: { display: -0.045, title: -0.02, label: 0.08 },
        headingWeight: 500, subheadingWeight: 700, summaryLineHeight: 1.58, nameLineHeight: 0.96,
      },
      // atelier-noir.css (values are web px x 0.625).
      variant: { section: "rule", timeline: "stacked", meter: "bars", headerAlign: "left" },
      cardPadding: 0,
      layout: columns(46, 28, 1.62, 0.72, 34),
      sizes: {
        xl: px(50), role: px(14), logo: px(25), lg: px(21), lgSidebar: px(18), md: px(20), summary: px(18), subheading: px(14),
        period: px(10), contactLabel: px(10), contactValue: px(14), meterLabel: px(14), pill: px(12),
      },
      components: {
        ...screen, timelinePeriodWidth: px(88), timelinePeriodPaddingTop: px(3),
        logoSize: px(78), sectionTitleGap: px(10), sectionTitleSpacing: px(18), timelineGap: px(24),
        timelineDividerWidth: px(1), timelineContentPaddingBottom: px(22), timelinePeriodMinHeight: px(16),
        contactRowGap: px(14), meterListRowGap: px(14), meterItemGap: px(7), pillGap: px(7),
        sectionDotSize: 4.375, sectionDotHeight: 4.375, sectionDotRadius: 0, sectionDotRotation: 45,
        sectionRuleWidth: 0.625, sectionRuleGap: 7.5,
        timelineRailWidth: 0, timelineContentPaddingX: 0, timelineContentPaddingY: 0,
        meterDotSize: 8.125, meterDotHeight: 1.875, meterDotRadius: 0,
        pillRadius: 0, pillUnderline: true, pillBorderColor: "#cfb98e", pillTextColor: "#25222a", pillPaddingX: 0, pillPaddingY: 2.5,
      },
    },
    "terminal-stack": {
      id: "cv-terminal-stack",
      colors: {
        accent: "#00a3a3", accentDark: "#006b70", accentLight: "#dcf2f0", text: "#13262e", muted: "#5c727b",
        cardBg: "#fbfcfd", border: "#cad7da", pageBg: "#fbfcfd", pillBg: "#fbfcfd", meterDotInactive: "#c8d4d8", qrCardBg: "#fbfcfd",
  rule: "#cad7da",
      },
      header: {
        backgroundColor: "#10252d", textColor: "#ffffff", roleColor: "#82e4da", logoBackgroundColor: "#163a44", logoTextColor: "#82e4da",
        logoBorderColor: "#48bbb8", logoBorderWidth: 0.625, logoBorderRadius: 0, bleed: true, paddingTop: 28.75, paddingBottom: 18.75,
        borderBottomColor: "#00a3a3", borderBottomWidth: 1.875, marginBottom: px(44),
        logoRing: { inset: px(5), color: "#1c464c" }, grid: { size: px(24), color: "#162f36" },
        roleWeight: 700, roleSpacing: 0.015,
      },
      typography: {
        fontFamily: "GeistMono",
        families: { display: "Geist", summary: "Geist", entryTitle: "Geist", list: "Geist", title: "GeistMono", mono: "GeistMono" },
        letterSpacing: { display: -0.055, title: 0.025, entryTitle: -0.02, label: 0.07 },
        subheadingWeight: 700, summaryLineHeight: 1.58, nameLineHeight: 0.98,
      },
      // terminal-stack.css (values are web px x 0.625).
      variant: { section: "rule", timeline: "stacked", meter: "bars", headerAlign: "left" },
      cardPadding: 0,
      layout: columns(44, 28, 1.7, 0.7, 34),
      sizes: {
        xl: px(46), role: px(14), logo: px(22), lg: px(13), lgSidebar: px(12), md: px(19), summary: px(17), subheading: px(12),
        period: px(10), contactLabel: px(9), contactValue: px(12), meterLabel: px(12), pill: px(11),
      },
      components: {
        ...screen, timelinePeriodWidth: px(116), timelinePeriodPaddingTop: px(4), listMarkerAccent: true, titleColor: "#18343d",
        logoSize: px(72), sectionTitleGap: px(10), sectionTitleSpacing: px(18), timelineGap: px(24),
        timelineDividerWidth: px(1), timelineContentPaddingBottom: px(22), timelinePeriodMinHeight: px(16),
        contactRowGap: px(14), meterListRowGap: px(13), meterItemGap: px(7), pillGap: px(6),
        sectionDotSize: 8.75, sectionDotHeight: 1.875, sectionDotRadius: 0,
        sectionRuleWidth: 0.625, sectionRuleGap: 6.875,
        timelineRailWidth: 0, timelineContentPaddingX: 0, timelineContentPaddingY: 0,
        meterDotSize: 7.5, meterDotHeight: 1.875, meterDotRadius: 0, meterDotGap: 2.5,
        pillRadius: 0, pillBorderColor: "#b8cdd1", pillPaddingX: 5, pillPaddingY: 3.125,
      },
    },
  };

  const selected = "design" in entry ? collectionTheme(entry) : themes[entry.id];
  return {
    ...theme,
    id: selected.id,
    colors: { ...theme.colors, ...selected.colors },
    header: selected.header,
    variant: { ...selected.variant, layout: single ? "single-column" : entry.pdfLayout, meterList: single ? "row" : "column" },
    components: { ...theme.components, ...selected.components, inlineContacts: single },
    typography: { ...theme.typography, ...selected.typography, sizes: { ...theme.typography.sizes, ...selected.sizes } },
    layout: { ...theme.layout, ...selected.layout, ...(selected.cardPadding !== undefined ? { cardPadding: selected.cardPadding } : null) },
  };
}

/**
 * Applies the settings to a PDF theme.
 *
 * Lives here rather than in `pdf/theme.ts` so that file stays a pure table of
 * design values with no imports, and so both renderers read their factors from
 * one module. ADR 0014's rule holds: every `pt(<web pixel value>)` literal in
 * `cvBasicDotTheme` is untouched, so `tests/pdf-web-style-parity.test.mjs`
 * still compares the real base design, and these factors are the same ones
 * `resume.css` applies through its `--*-base` aliases.
 */
export function applyResumeStyleToTheme<T extends PdfThemeShape>(theme: T, style: ResumeStyleSettings): T {
  const normalizedStyle = normalizeResumeStyle(style);
  const accent = getAccentPalette(normalizedStyle.template, normalizedStyle.accentColor);
  // Match --ink in _collection-17.css even for a near-white custom accent.
  const palette = "design" in getResumeTemplate(normalizedStyle.template)
    ? { ...accent, accentDark: mixHexColor(accent.accentDark, "#121a22", 0.52) }
    : accent;
  const templateTheme = applyResumeTemplateToTheme(theme, normalizedStyle, palette);
  const defaultAccent = RESUME_TEMPLATE_PALETTES[normalizedStyle.template].accent;
  const header = templateTheme.header
    ? {
        ...templateTheme.header,
        logoTextColor: templateTheme.header.logoTextColor === defaultAccent ? palette.accent : templateTheme.header.logoTextColor,
        logoBorderColor: templateTheme.header.logoBorderColor === defaultAccent ? palette.accent : templateTheme.header.logoBorderColor,
        borderBottomColor: templateTheme.header.borderBottomColor === defaultAccent ? palette.accent : templateTheme.header.borderBottomColor,
      }
    : templateTheme.header;
  const defaultDetails = normalizedStyle.headerPhoto && normalizedStyle.liveLinkQr && normalizedStyle.sectionDividers;
  const styledTheme = {
    ...templateTheme,
    components: {
      ...templateTheme.components,
      hideInitials: !normalizedStyle.headerPhoto,
      hideQrCodes: !normalizedStyle.liveLinkQr,
      ...(!normalizedStyle.sectionDividers ? { sectionRuleWidth: 0 } : null),
    },
    colors: {
      ...templateTheme.colors,
      accent: palette.accent,
      accentDark: palette.accentDark,
      accentLight: palette.accentLight,
    },
    header,
  };
  const text = TEXT_SIZE_SCALE[normalizedStyle.textSize];
  const space = DENSITY_SCALE[normalizedStyle.density];
  if (text === 1 && space === 1) {
    return (defaultDetails && normalizedStyle.accentColor === defaultAccent ? templateTheme : styledTheme) as T;
  }

  const scaleAll = <V extends Record<string, number>>(values: V, factor: number): V =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value * factor])) as V;

  return {
    ...styledTheme,
    typography: {
      ...templateTheme.typography,
      sizes: scaleAll(templateTheme.typography.sizes, text),
    },
    spacing: scaleAll(templateTheme.spacing, space),
    layout: {
      ...templateTheme.layout,
      // Page margin is paper geometry, not design rhythm — scaling it would
      // resize the printable area instead of the content's density.
      columnGap: templateTheme.layout.columnGap * space,
      cardPadding: templateTheme.layout.cardPadding * space,
      sectionGap: templateTheme.layout.sectionGap * space,
    },
  };
}
