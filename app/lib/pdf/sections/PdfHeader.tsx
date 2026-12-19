import React from "react";
import { Text, View } from "@react-pdf/renderer";
import { resumeFullName, type ResumeDocument } from "../../resume-schema";
import { A4_WIDTH_PT, type PdfTheme } from "../theme";
import { PdfCircle } from "../primitives";

type PdfHeaderProps = {
  resume: ResumeDocument;
  heroRole: string;
  theme: PdfTheme;
};

/** Enough 24px grid rows for the tallest header; the rest is clipped. */
const GRID_ROWS = 14;
/** (ascender + descender) / unitsPerEm of Geist, which the styled templates set names in. */
const GEIST_LINE_HEIGHT = 1.3;

// Mirrors .hero / .hero__title / .logo-circle / .hero__identity. The export
// chrome (.hero__actions) has no PDF counterpart, as in @media print.
export function PdfHeader({ resume, heroRole, theme }: PdfHeaderProps) {
  const { components, spacing, typography } = theme;
  const header = theme.header;
  const bleed = header?.bleed;
  // Concentric discs and offset shadows use the same box primitives on the A4 canvas.
  const layers = header?.logoLayers === "rings"
    ? ["#592084", "#ffa973", "#f9c2f2", "#592084", "#ffa973", "#f9c2f2"]
    : header?.logoLayers === "offset" ? ["#ff7040", "#f6db4f"] : [];
  const centred = theme.variant?.headerAlign === "center";
  // Stacked under the logo the identity is a full-width row, not a flex share.
  const centredIdentity = centred ? ({ flex: undefined, width: "100%", alignItems: "center" } as const) : null;

  return (
    <View
      style={{
        flexDirection: centred ? "column" : header?.logoRight ? "row-reverse" : "row",
        alignItems: "center",
        gap: layers.length ? 32 : spacing.spaceMd,
        marginBottom: header?.marginBottom ?? spacing.spaceXl,
        // The web band touches the top of the sheet, not the print margin.
        marginTop: bleed ? -theme.layout.pageMargin : undefined,
        backgroundColor: header?.backgroundColor,
        color: header?.textColor,
        paddingTop: header?.paddingTop,
        paddingBottom: header?.paddingBottom,
        paddingLeft: bleed ? theme.layout.pageMargin : undefined,
        paddingRight: bleed ? theme.layout.pageMargin : undefined,
        marginLeft: bleed ? -theme.layout.pageMargin : undefined,
        marginRight: bleed ? -theme.layout.pageMargin : undefined,
        borderBottomColor: header?.borderBottomColor,
        borderBottomWidth: header?.borderBottomWidth,
        position: "relative",
        overflow: header?.grid ? "hidden" : undefined,
      }}
    >
      {/* Terminal Stack's background grid: react-pdf has no repeating gradient. */}
      {header?.grid
        ? Array.from({ length: Math.ceil(A4_WIDTH_PT / header.grid.size) }, (_, index) => (
            <View
              key={`column-${index}`}
              style={{ position: "absolute", top: 0, bottom: 0, left: index * header.grid!.size, width: 0.625, backgroundColor: header.grid!.color }}
            />
          ))
        : null}
      {header?.grid
        ? Array.from({ length: GRID_ROWS }, (_, index) => (
            <View
              key={`row-${index}`}
              style={{ position: "absolute", left: 0, right: 0, top: index * header.grid!.size, height: 0.625, backgroundColor: header.grid!.color }}
            />
          ))
        : null}
      {header?.accentBar ? (
        <View
          style={{ position: "absolute", left: 0, bottom: -header.accentBar.height / 2, ...header.accentBar, backgroundColor: theme.colors.accent }}
        />
      ) : null}
      {components.hideInitials ? null : (
        <View style={{ position: "relative" }}>
          {layers.map((color, index) => {
            const depth = layers.length - index;
            const offset = header?.logoLayers === "offset";
            const spread = offset ? 0 : depth * 3.75;
            const size = components.logoSize + spread * 2;
            return (
              <View key={index} style={{
                position: "absolute", left: offset ? -depth * 9.375 : -spread,
                top: offset ? depth * 6.25 : -spread, width: size, height: size,
                borderRadius: size / 2, backgroundColor: color,
              }} />
            );
          })}
          {header?.logoShadow ? (
            <View
              style={{
                position: "absolute",
                left: header.logoShadow,
                top: header.logoShadow,
                width: components.logoSize,
                height: components.logoSize,
                borderRadius: header.logoBorderRadius,
                backgroundColor: theme.colors.accent,
              }}
            />
          ) : null}
          <PdfCircle
            size={components.logoSize}
            color={header?.logoBackgroundColor || theme.colors.accent}
            theme={theme}
            style={{
              justifyContent: "center",
              alignItems: "center",
              borderRadius: header?.logoBorderRadius ?? theme.radii.full,
              borderColor: header?.logoBorderColor,
              borderWidth: header?.logoBorderWidth,
            }}
          >
            {/* .logo-circle asks for 'Homemade Apple' first, but that family has no
                @font-face and is not vendored, so the web already falls back to
                Space Grotesk. The PDF matches by using the same fallback. */}
            {header?.logoRing ? (
              <View
                style={{
                  position: "absolute",
                  top: header.logoRing.inset,
                  left: header.logoRing.inset,
                  width: components.logoSize - 2 * header.logoRing.inset - 2 * (header.logoBorderWidth ?? 0),
                  height: components.logoSize - 2 * header.logoRing.inset - 2 * (header.logoBorderWidth ?? 0),
                  borderRadius: Math.max(0, (header.logoBorderRadius ?? 0) - header.logoRing.inset),
                  borderWidth: 0.625,
                  borderColor: header.logoRing.color,
                }}
              />
            ) : null}
            <Text
              style={{
                color: header?.logoTextColor || theme.colors.onAccent || theme.colors.white,
                fontSize: typography.sizes.logo,
                fontFamily: typography.families?.logo ?? "SpaceGrotesk",
                // Natural, not 1.6: the circle centres this Text, and react-pdf
                // hangs all leading below the glyphs, so a 1.6 box put the initials
                // 3.2pt above the middle. At the natural height the box is the
                // glyphs, and the circle's own centring is correct. No padding is
                // needed here — nothing depends on this Text's height.
                lineHeight: typography.lineHeightNatural,
                fontWeight: typography.weights.bold,
              }}
            >
              {resume.brand_initials || "CV"}
            </Text>
          </PdfCircle>
        </View>
      )}
      {/* flex + minWidth, or a long name and role run past the right margin —
          a flex item defaults to min-width: auto and refuses to shrink below
          its longest line. .hero__identity carries `min-width: 0` for the same
          reason. */}
      <View style={{ flexDirection: "column", gap: spacing.space2xs, flex: 1, minWidth: 0, ...centredIdentity }}>
        <Text id="heading-name"
          style={{
            fontSize: typography.sizes.xl,
            fontFamily: typography.families?.display,
            letterSpacing: (typography.letterSpacing?.display ?? 0) * typography.sizes.xl,
            // .hero__title h1 — the heading leading, which is what closed the
            // gap to the role below.
            lineHeight: typography.nameLineHeight ?? typography.lineHeightHeading,
            // react-pdf hangs all leading below the glyphs, so a box tighter
            // than the face would let its descenders reach the role.
            marginBottom: typography.nameLineHeight
              ? (GEIST_LINE_HEIGHT - typography.nameLineHeight) * typography.sizes.xl
              : undefined,
            fontWeight: typography.headingWeight ?? typography.weights.bold,
            textAlign: centred ? "center" : undefined,
            color: header?.textColor || theme.colors.text,
          }}
        >
          {resumeFullName(resume)}
        </Text>
        {heroRole ? (
          <Text
            style={{
              // --role-font-size, which used to happen to equal sizes.base.
              fontSize: typography.sizes.role,
              lineHeight: typography.lineHeight,
              fontWeight: header?.roleWeight ?? typography.weights.medium,
              letterSpacing: (header?.roleSpacing ?? 0) * typography.sizes.role,
              textAlign: centred ? "center" : undefined,
              color: header?.roleAccent ? theme.colors.accentDark : header?.roleColor || theme.colors.muted,
            }}
          >
            {heroRole}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
