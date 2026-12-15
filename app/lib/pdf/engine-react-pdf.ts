import { Font } from "@react-pdf/renderer";
import type { PdfTheme } from "./theme";

/**
 * Static instances, not the variable font the browser uses.
 *
 * `Font.register` resolves a weight by picking a registered file; it does not
 * instance a variation axis. Pointing every weight at
 * SpaceGrotesk-VariableFont_wght.ttf embedded that file's default instance —
 * Light (300) — for all of them, so the PDF had no bold at all and its body
 * text sat a weight below the web. Selecting a named instance via
 * `postscriptName` loads correctly but crashes fontkit's glyf subsetter during
 * embedding, so static files are the only working route.
 *
 * These are the upstream statics built from the same source as the variable
 * font; their metrics match its 400/500/700 instances to within rounding.
 */
const FONT_DIR = typeof location === "undefined" ? `${process.cwd()}/public/fonts` : `${location.origin}/fonts`;

// Geist and Geist Mono are the screen faces of the Signal Grid, Atelier Noir and
// Terminal Stack templates; the statics are copied from the `geist` package (OFL).
const FONT_FILES: Record<string, string[]> = {
  SpaceGrotesk: ["SpaceGrotesk-Regular.ttf", "SpaceGrotesk-Medium.ttf", "SpaceGrotesk-Bold.ttf"],
  Geist: ["Geist-Regular.ttf", "Geist-Medium.ttf", "Geist-Bold.ttf"],
  Fraunces: ["Fraunces-Regular.ttf", "Fraunces-Medium.ttf", "Fraunces-Bold.ttf"],
  GeistMono: ["GeistMono-Regular.ttf", "GeistMono-Medium.ttf", "GeistMono-Bold.ttf"],
};
/** In the order of each family's files. */
const WEIGHTS = [{ fontWeight: 400 as const }, { fontWeight: 500 as const }, { fontWeight: 700 as const }];

let fontsRegistered = false;

export function registerPdfFonts(): void {
  if (fontsRegistered) {
    return;
  }
  for (const [family, files] of Object.entries(FONT_FILES)) {
    Font.register({
      family,
      fonts: WEIGHTS.map(({ fontWeight }, index) => ({ src: `${FONT_DIR}/${files[index]}`, fontWeight })),
    });
  }

  /**
   * The browser never hyphenates: `hyphens` is not set anywhere in resume.css,
   * so its initial `manual` applies and only an explicit soft hyphen breaks a
   * word. react-pdf does the opposite — with no callback registered
   * @react-pdf/textkit falls back to `hyphen` with the en-US pattern set and
   * offers a break inside every word, whatever the document's language. It
   * split Polish on English rules (Odpowiedzial-ność, Warsza-wa) and, worse,
   * broke contact values mid-token (sys-drum-mat-ic@gmail.com).
   *
   * Returning the word whole is textkit's own `defaultHyphenate`, which is only
   * reachable by registering it.
   */
  Font.registerHyphenationCallback((word) => [word]);

  fontsRegistered = true;
}

/**
 * Parses the registered files so their metrics are readable before layout.
 *
 * `Font.register` only records a path; `Font.getFont(...).data` stays null until
 * something loads it, and react-pdf does that after the component tree has been
 * rendered. app/lib/pdf/metrics.ts needs the metrics *during* render — it is how
 * pagination decides what may be kept whole — so the export routes await this
 * first. Idempotent, and the underlying store caches.
 */
export async function loadPdfFonts(typography?: PdfTheme["typography"]): Promise<void> {
  registerPdfFonts();
  // Each browser worker has a fresh font store. Preload only its template's
  // families before measuring. The server shares its store across templates.
  const families = typography
    ? new Set([
        typography.fontFamily,
        typography.families?.logo ?? "SpaceGrotesk",
        ...Object.values(typography.families ?? {}),
      ])
    : new Set(Object.keys(FONT_FILES));

  await Promise.all(
    [...families].flatMap((fontFamily) =>
      WEIGHTS.map(({ fontWeight }) => Font.load({ fontFamily, fontWeight, fontStyle: "normal" })),
    ),
  );
}

registerPdfFonts();
