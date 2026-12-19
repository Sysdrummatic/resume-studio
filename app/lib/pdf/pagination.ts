import { opticalCentringMargin, PAGE_MARGIN_PT, type PdfTheme } from "./theme";
import { mainColumnWidth, measureText, sidebarTextWidth } from "./metrics";

/**
 * Where a timeline section is allowed to break.
 *
 * react-pdf offers two controls and neither means what its name suggests on
 * first reading, so both were being used wrongly:
 *
 *  - `wrap={false}` keeps a node whole. If the node is taller than a page it
 *    does not fall back to splitting — it warns, renders the whole node on one
 *    page and lets the overflow run off the sheet. The text stays in the PDF's
 *    text layer, so an ATS still reads it, but a reader never sees it.
 *  - `minPresenceAhead` cannot strand-proof a section title at all. react-pdf
 *    only consults it when `previousElements.length > 0`, and a title is its
 *    card's first child, so the branch never runs — whatever the value. The
 *    title is bound to its first entry with `wrap={false}` instead; see
 *    PdfSectionCard.
 *
 * The remaining fix needs to know how tall an entry is before it is laid out,
 * and react-pdf exposes no measurement API, so the heights below are estimated.
 */

/** A4 in points, the other half of A4_WIDTH_PT. */
export const A4_HEIGHT_PT = 841.89;

/**
 * Height of one block of text.
 *
 * Newlines are counted first. A character-count estimate treated `\n` as an
 * ordinary character, so a highlight holding 99 of them estimated 137pt against
 * a real 1760pt — a twelve-fold under-estimate, and the entry was handed
 * `wrap={false}`.
 *
 * Each logical line is then measured with the real font, not an average
 * character width. Space Grotesk runs 0.47em per character in prose but 1.03em
 * for `@`, so any single constant is either useless (an average under-measures
 * `WWW` by 40%) or unusable (the widest glyph over-measures prose by 2.2x and
 * would split ordinary entries).
 *
 * Dividing the measured width by the column still under-counts, because a line
 * ends early whenever the next word does not fit — all-caps text came out 1.1x
 * short that way. A line is therefore assumed to carry only `width - longest
 * word`, which is the worst case for that waste.
 */
export function estimateTextHeight(
  text: string,
  fontSize: number,
  lineHeight: number,
  width: number,
  family?: string,
): number {
  const lines = text.split("\n").reduce((total, logical) => {
    const longestWord = logical
      .split(/\s+/)
      .reduce((widest, word) => Math.max(widest, measureText(word, fontSize, true, family)), 0);

    // A word wider than the column cannot be broken with hyphenation off, so it
    // overflows sideways rather than adding lines; half the column is a floor
    // that keeps the division meaningful instead of exploding.
    const usable = Math.max(width - longestWord, width / 2);

    return total + Math.max(1, Math.ceil(measureText(logical, fontSize, true, family) / usable));
  }, 0);

  return lines * fontSize * lineHeight;
}

/**
 * One block of text inside a timeline entry, as both the estimator and
 * PdfTimelineBlocks read it.
 *
 * The two used to describe an entry separately: pagination.ts summed bare
 * strings while the section components applied the margins around them. The
 * margins were therefore never counted — an entry with 37 short highlights
 * measured 773.1pt but estimated 735.15pt against a 760.2pt limit, so it was
 * handed `wrap={false}` and its tail was drawn off the sheet. One description,
 * read by both, is the only shape in which that cannot come back.
 */
export type PdfTimelineBlock = {
  text: string;
  fontSize: number;
  fontFamily?: string;
  letterSpacing?: number;
  fontWeight?: number;
  color?: string;
  marginTop?: number;
  marginBottom?: number;
  /** Rendered as an .item-list row: indented, with a bullet in front. */
  bullet?: boolean;
};

/** The marker PdfTimelineBlocks draws in front of a bullet row. */
export const BULLET = "•";

/** The period's own column and the gap after it; 0 when it sits above the entry. */
function periodColumnWidth(theme: PdfTheme): number {
  const { timelinePeriodWidth, timelinePeriodGap } = theme.components;

  return timelinePeriodWidth ? timelinePeriodWidth + (timelinePeriodGap ?? 0) : 0;
}

/** The width text actually gets inside a main-column timeline entry. */
function entryContentWidth(theme: PdfTheme): number {
  const { components } = theme;

  return (
    mainColumnWidth(theme) -
    2 * theme.layout.cardPadding -
    components.timelineRailWidth -
    periodColumnWidth(theme) -
    2 * components.timelineContentPaddingX
  );
}

/** …and what is left of it once a bullet row's indent and marker are taken out. */
function blockTextWidth(theme: PdfTheme, block: PdfTimelineBlock): number {
  const { components } = theme;
  if (!block.bullet) return entryContentWidth(theme);
  if (components.listMarkerInIndent) return entryContentWidth(theme) - components.listIndent;

  return (
    entryContentWidth(theme) -
    components.listIndent -
    measureText(BULLET, block.fontSize, false, block.fontFamily ?? theme.typography.fontFamily) -
    components.listItemGap
  );
}

/**
 * Height of the title row a first entry is bound to, so the limit it is checked
 * against is the space that will actually be left for it.
 */
export function sectionTitleHeight(theme: PdfTheme, sidebar = false): number {
  const { typography, components, spacing } = theme;
  const size = sidebar ? typography.sizes.lgSidebar : typography.sizes.lg;
  const textBox =
    size * typography.lineHeightHeading + opticalCentringMargin(size, typography.lineHeightHeading);
  const spacingBelow = components.sectionTitleSpacing ?? spacing.spaceSm;

  const marker = components.sectionDotHeight ?? components.sectionDotSize;

  return Math.max(marker, textBox) + spacingBelow + sectionRuleHeight(theme);
}

/** What a `rule` section adds under its title: the hairline and the gap above it. */
export function sectionRuleHeight(theme: PdfTheme): number {
  if (theme.variant?.section !== "rule") return 0;

  return (theme.components.sectionRuleWidth ?? 0) + (theme.components.sectionRuleGap ?? 0);
}

/** Tallest a node may be and still be guaranteed a whole page to itself. */
export function pageContentHeight(theme: PdfTheme): number {
  return A4_HEIGHT_PT - 2 * PAGE_MARGIN_PT - 2 * theme.layout.cardPadding;
}

/**
 * Height of one PdfTimelineItem, from the blocks it holds.
 *
 * Everything the item draws is counted: the period row, the content box's own
 * padding, the trailing gap, and — the part that was missing — the margins each
 * block carries. Those margins are small individually (a bullet's is 2.5pt) and
 * decisive in bulk: 37 of them are 90pt, which is most of the 38pt by which the
 * old estimate came in under a real entry that then overflowed its page.
 *
 * `isLast` follows PdfTimelineItem: the last entry has no divider under it and
 * no gap after it.
 */
export function estimateTimelineEntryHeight(
  theme: PdfTheme,
  blocks: PdfTimelineBlock[],
  isLast = false,
): number {
  const { components, typography } = theme;

  const period = Math.max(
    components.timelinePeriodMinHeight,
    (typography.sizes.period ?? typography.sizes.base) * typography.lineHeight,
  );
  // Optional fields arrive as empty strings; PdfTimelineBlocks skips them, and
  // counting them as a line each would push a whole section onto a new page for
  // text that never renders.
  const content = blocks
    .filter((block) => block.text.length > 0)
    .reduce(
      (total, block) =>
        total +
        (block.marginTop ?? 0) +
        (block.marginBottom ?? 0) +
        estimateTextHeight(
          block.text,
          block.fontSize,
          typography.lineHeight,
          blockTextWidth(theme, block),
          block.fontFamily ?? typography.fontFamily,
        ),
      0,
    );

  const divider = isLast ? 0 : (components.timelineDividerWidth ?? 0);
  // Under a divider the bottom padding replaces the vertical one, not adds to it.
  const paddingBottom = divider
    ? (components.timelineContentPaddingBottom ?? 0)
    : components.timelineContentPaddingY;

  const box = components.timelineContentPaddingY + paddingBottom + divider + content;
  const gap = isLast ? 0 : components.timelineGap;
  // Beside the entry the period adds height only when it is the taller of the
  // two; a date range wraps to two lines in its column.
  if (components.timelinePeriodWidth) return Math.max(2 * period, box) + gap;

  return period + components.timelineItemGap + box + gap;
}

export type CardPagination = {
  /**
   * Whether the card may split across pages. False — the long-standing default —
   * moves a card that does not fit the space left on the page to the next one
   * whole, which is how every card in this export has always printed. It is only
   * wrong for content taller than a page, where react-pdf does not fall back to
   * splitting: it warns and draws the overflow off the sheet.
   */
  wrap: boolean;
  /** See PdfSectionCard: binding an oversized first child recreates that. */
  keepTitleWithFirstChild: boolean;
};

/**
 * How a card holding one indivisible-looking run of content should paginate.
 *
 * The schema caps neither the length of a summary nor the number of
 * tech-stack entries or interests, so any of those cards can exceed a
 * page. Passing the estimated content height here keeps the printed result
 * unchanged for every CV that fits — the case that is not a bug — and only
 * unlocks splitting for the one that cannot.
 */
export function planCard(theme: PdfTheme, contentHeight: number, sidebar = false): CardPagination {
  const fits = contentHeight + sectionTitleHeight(theme, sidebar) <= pageContentHeight(theme);

  return { wrap: !fits, keepTitleWithFirstChild: fits };
}

/**
 * Height of a sidebar .meter-list (skills, languages).
 *
 * The list lays out as a wrapping row, so two items often share a row; charging
 * every item a row of its own over-estimates, which is the safe direction here.
 */
export function estimateMeterListHeight(
  theme: PdfTheme,
  items: { name: string; note?: string }[],
): number {
  const { components, typography } = theme;
  const width = sidebarTextWidth(theme);
  const nameSize = typography.sizes.meterLabel ?? typography.sizes.base;
  const family = typography.fontFamily;

  return items.reduce((total, item) => {
    const label =
      estimateTextHeight(item.name, nameSize, typography.lineHeightTight, width, family) +
      (item.note
        ? estimateTextHeight(item.note, typography.sizes.note, typography.lineHeightTight, width, family)
        : 0);

    return (
      total +
      label +
      components.meterItemGap +
      (components.meterDotHeight ?? components.meterDotSize) +
      components.meterListRowGap
    );
  }, 0);
}

/** Width of a chip's border, box or underline: .pill-list li is 1px on the web. */
export const PILL_BORDER_PT = 0.625;

/** The same, for a sidebar .pill-list (tech stack, interests). */
export function estimatePillListHeight(theme: PdfTheme, items: string[]): number {
  const { components, typography } = theme;
  // react-pdf counts a border in the box, so it takes height and width too.
  const border = components.pillBorderColor ? PILL_BORDER_PT : 0;
  const sides = components.pillUnderline ? 0 : 2 * border;
  const width = sidebarTextWidth(theme) - 2 * components.pillPaddingX - sides;
  const borderHeight = components.pillUnderline ? border : sides;

  return items.reduce(
    (total, item) =>
      total +
      estimateTextHeight(item, typography.sizes.pill ?? typography.sizes.base, typography.lineHeight, width, typography.fontFamily) +
      borderHeight +
      2 * components.pillPaddingY +
      components.pillGap,
    0,
  );
}

export const QR_BORDER_PT = 1;

export function qrInnerWidth(theme: PdfTheme, count = 1): number {
  const across = theme.variant?.layout === "single-column" ? Math.max(1, count) : 1;
  const cell = (sidebarTextWidth(theme) - (across - 1) * theme.spacing.spaceSm) / across;
  return cell - 2 * (theme.spacing.spaceSm + QR_BORDER_PT);
}

/** Includes the frame, inset and wrapped caption of each fitted code. */
export function estimateQrListHeight(
  theme: PdfTheme,
  items: { label: string; qrSize: number }[],
): number {
  const { spacing, typography } = theme;
  const row = theme.variant?.layout === "single-column";
  const width = qrInnerWidth(theme, items.length);

  return items.reduce((total, item) => {
    const caption = item.label
      ? spacing.spaceXs + estimateTextHeight(item.label, typography.sizes.note, typography.lineHeightTight, row ? item.qrSize : width, typography.fontFamily)
      : 0;

    const height = item.qrSize + 2 * (spacing.spaceSm + QR_BORDER_PT) + caption;
    return row ? Math.max(total, height) : total + height + spacing.spaceSm;
  }, 0);
}

export type TimelinePagination = {
  /** Per entry: may it split across pages, because it cannot fit on one. */
  allowSplit: boolean[];
  /**
   * Whether the title may be bound to the first entry. False when that entry is
   * itself allowed to split — binding it would put an oversized node inside a
   * `wrap={false}` one, which is the case that draws content off the sheet. The
   * heading reserves introductory lines separately for a splittable first entry.
   */
  keepTitleWithFirstEntry: boolean;
};

/**
 * `entries` is each entry's blocks, in render order — the same arrays the
 * section hands to PdfTimelineBlocks.
 */
export function planTimelineSection(
  theme: PdfTheme,
  entries: PdfTimelineBlock[][],
  sidebar = false,
): TimelinePagination {
  const limit = pageContentHeight(theme);
  const heights = entries.map((blocks, index) =>
    estimateTimelineEntryHeight(theme, blocks, index === entries.length - 1),
  );

  // A first entry that fits only without its heading must be splittable,
  // otherwise react-pdf moves the entire entry and strands the heading.
  const allowSplit = heights.map((height, index) =>
    height + (index === 0 ? sectionTitleHeight(theme, sidebar) : 0) > limit,
  );
  return { allowSplit, keepTitleWithFirstEntry: !allowSplit[0] };
}

/** Keep ordinary bullet rows together. An unbounded highlight must still be able to split. */
export function canSplitBullet(theme: PdfTheme, block: PdfTimelineBlock): boolean {
  const height = estimateTextHeight(
    block.text, block.fontSize, theme.typography.lineHeight, blockTextWidth(theme, block),
    block.fontFamily ?? theme.typography.fontFamily,
  );
  return height + (block.marginTop ?? 0) + (block.marginBottom ?? 0) > pageContentHeight(theme);
}

/** For unbound titles reserve the beginning of the entry, never its entire unbounded text. */
export function sectionLeadHeight(theme: PdfTheme, sidebar: boolean): number {
  const { typography, components } = theme;
  if (sidebar) return 2 * (typography.sizes.base * typography.lineHeight + components.meterItemGap +
    (components.meterDotHeight ?? components.meterDotSize) + components.meterListRowGap);
  return components.timelinePeriodMinHeight + components.timelineContentPaddingY +
    2 * components.timelineItemGap + (typography.sizes.md + typography.sizes.base) * typography.lineHeight;
}

/** In stacked sidebars, use spare space for long lists. The Basic grid flows in rows. */
export function planMeterList(theme: PdfTheme, items: { name: string; note?: string }[]) {
  const heights = items.map(item => estimateMeterListHeight(theme, [item]));
  const total = heights.reduce((sum, height) => sum + height, 0);
  const limit = pageContentHeight(theme) / 3;
  const groupRows = theme.variant?.meterList === "column" && items.length >= 4 &&
    total > limit && heights.every(height => height < limit);
  const pagination = groupRows
    ? { wrap: true, keepTitleWithFirstChild: false, leadHeight: heights[0] + heights[1] }
    : planCard(theme, total, true);
  return { groupRows, pagination };
}
