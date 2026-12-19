import { Font } from "@react-pdf/renderer";
import { A4_WIDTH_PT, type PdfTheme } from "./theme";

/**
 * Text measurement and column geometry, shared by everything that has to know
 * how wide something will be before react-pdf lays it out.
 */

/**
 * Space Grotesk's widest glyph, `@`, over unitsPerEm.
 *
 * Only used when the font has not been parsed yet — see loadPdfFonts(). Treating
 * every character as the widest one over-estimates prose by more than two times,
 * which would split entries that fit comfortably; that is the harmless direction
 * to fail in, and it beats silently returning to a guess that under-measures.
 */
const WIDEST_GLYPH = 1.026;

function pdfFont(bold: boolean, family: string) {
  return (
    Font.getFont({
      fontFamily: family,
      fontWeight: bold ? 700 : 400,
      fontStyle: "normal",
    })?.data ?? null
  );
}

/** Advance width of `text` at `fontSize`, in points. */
export function measureText(text: string, fontSize: number, bold = false, family = "SpaceGrotesk"): number {
  const font = pdfFont(bold, family);
  if (!font) return text.length * fontSize * WIDEST_GLYPH;

  return (font.layout(text).advanceWidth / font.unitsPerEm) * fontSize;
}

/**
 * Advance width of every code point in `text`, in points — one shaping pass.
 *
 * Breaking a long token used to measure a fresh, one-character-longer prefix per
 * step, so shaping cost grew with the square of the token: 64k characters took
 * ~1.9s of blocked event loop before react-pdf had drawn anything, on a route
 * whose only other protection is a per-process rate limiter. Shaping once and
 * adding up glyph advances is linear.
 *
 * A glyph can cover several code points (a ligature, a base plus a combining
 * mark). Its whole advance is charged to the first of them and the rest measure
 * zero, so this array stays aligned with `Array.from(text)` and any prefix sum
 * is exact at a cluster boundary — the only place a break may land anyway.
 */
export function characterWidths(text: string, fontSize: number, bold = false, family = "SpaceGrotesk"): number[] {
  const font = pdfFont(bold, family);
  if (!font) return Array.from(text, () => fontSize * WIDEST_GLYPH);

  const { glyphs, positions } = font.layout(text);
  const scale = fontSize / font.unitsPerEm;
  const widths: number[] = [];

  glyphs.forEach((glyph: { codePoints?: number[] }, index: number) => {
    widths.push(positions[index].xAdvance * scale);
    const covered = Math.max(glyph.codePoints?.length ?? 1, 1);
    for (let extra = 1; extra < covered; extra += 1) widths.push(0);
  });

  return widths;
}

/** The separator and its inset occupy part of the template's column gap. */
export function columnGeometry(theme: PdfTheme) {
  const { layout, variant } = theme;
  const usable = A4_WIDTH_PT - 2 * layout.pageMargin;
  if (variant?.layout === "single-column") {
    return { mainWidth: usable, sideWidth: usable, gap: 0, inset: 0 };
  }
  const tracks = usable - layout.columnGap;
  const mainWidth = (tracks * layout.mainColumnFlex) / (layout.mainColumnFlex + layout.sideColumnFlex);
  const inset = variant?.layout === "two-column-left" ? 0 : layout.sidebarRule ?? 0;
  return { mainWidth, sideWidth: tracks - mainWidth + inset, gap: layout.columnGap - inset, inset };
}

export function mainColumnWidth(theme: PdfTheme): number {
  return columnGeometry(theme).mainWidth - (theme.components.titleColumn ?? 0);
}

export function sidebarTextWidth(theme: PdfTheme): number {
  const { sideWidth, inset } = columnGeometry(theme);
  const padding = theme.variant?.layout === "single-column" ? 0 : theme.layout.sidebarPadding ?? 0;
  return sideWidth - inset - (theme.components.titleColumn ?? 0) - 2 * (theme.layout.cardPadding + padding);
}

/**
 * Breaks `value` onto as few lines as fit `width`, splitting only at the points
 * `parts` marks.
 *
 * The web gets the same break points from `<wbr>`, which costs nothing when the
 * value fits. The PDF has no equivalent: react-pdf's hyphenation callback does
 * offer break opportunities, but it paints a hyphen at the break — a rendered
 * `ariana.holt-` / `@example.com`, in the text layer as well as on the page,
 * which is worse for an ATS than the overflow it replaces. A newline only
 * appears here when the value could not have stayed on one line anyway.
 *
 * The trade-off this makes, deliberately: a wrapped value is two lines in the
 * PDF's text layer too, so `pdftotext` returns `ariana.holt` / `@examplecorp.com`
 * and a naive one-line e-mail regex will not match it. There is no third option
 * — PDF has no soft break — so the choice is between a value a reader cannot see
 * and a value an unsophisticated parser has to rejoin. Layout wins here because
 * machine-grade extraction is not this surface's job: `/api/resume/export/text`
 * and `/api/resume/export/yaml` exist for that and emit every contact value on
 * one unbroken line. Values that fit — the overwhelming majority — are untouched
 * and extract as a single token. See tests/pdf-contact-wrapping.test.mjs, which
 * pins the split shape without rejoining the lines.
 */
export function wrapAtBreakPoints(parts: string[], width: number, fontSize: number, family?: string): string {
  return fill(parts, width, fontSize, family)
    .flatMap((line) => (measureText(line, fontSize, false, family) <= width ? [line] : rescue(line, width, fontSize, family)))
    .join("\n");
}

/**
 * Greedy: keep adding parts while the line still fits.
 *
 * Each part is measured once and the widths added, rather than re-measuring the
 * growing line — that was quadratic. Adding widths ignores kerning across a part
 * boundary, which is never positive, so the running total is at worst a hair
 * wide and the line breaks a hair early. Never the other way round.
 */
function fill(parts: string[], width: number, fontSize: number, family?: string): string[] {
  const lines: string[] = [];
  let current = "";
  let currentWidth = 0;

  for (const part of parts) {
    const partWidth = measureText(part, fontSize, false, family);

    if (current && currentWidth + partWidth > width) {
      lines.push(current);
      current = part;
      currentWidth = partWidth;
    } else {
      current += part;
      currentWidth += partWidth;
    }
  }

  if (current) lines.push(current);
  return lines;
}

/**
 * A line still wider than the column would be broken by react-pdf itself, and it
 * paints a hyphen where it breaks — inside the address, in the text layer.
 *
 * First choice is punctuation the value already contains, so breaking after one
 * adds nothing. A slug like `aleksandrawisniewskakowalczyk` has none, so the last
 * resort is a hard cut: no hyphen, which is what `overflow-wrap: break-word`
 * gives the same value on the web.
 */
function rescue(line: string, width: number, fontSize: number, family?: string): string[] {
  return fill(line.split(/(?<=[.\-_])/).filter(Boolean), width, fontSize, family).flatMap((piece) =>
    measureText(piece, fontSize, false, family) <= width ? [piece] : hardBreak(piece, width, fontSize, family),
  );
}

function hardBreak(token: string, width: number, fontSize: number, family?: string): string[] {
  const characters = Array.from(token);
  const widths = characterWidths(token, fontSize, false, family);
  const pieces: string[] = [];
  let start = 0;
  let used = 0;

  characters.forEach((_character, index) => {
    const advance = widths[index] ?? 0;

    if (index > start && used + advance > width) {
      pieces.push(characters.slice(start, index).join(""));
      start = index;
      used = 0;
    }

    used += advance;
  });

  if (start < characters.length) pieces.push(characters.slice(start).join(""));
  return pieces;
}
