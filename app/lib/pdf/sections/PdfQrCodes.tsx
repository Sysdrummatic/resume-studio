import React from "react";
import { Path, Svg, Text, View } from "@react-pdf/renderer";
import type { PdfTheme } from "../theme";
import { PX_TO_PT } from "../theme";
import { wrapAtBreakPoints } from "../metrics";
import { PdfSectionCard } from "../primitives";
import { estimateQrListHeight, planCard, QR_BORDER_PT, qrInnerWidth } from "../pagination";
import { buildQrMatrix, buildQrGeometry } from "../../qr-code";
import type { ResumeQrCode } from "../../resume-schema";

type PdfQrCodesProps = {
  qrCodes: ResumeQrCode[];
  title: string;
  theme: PdfTheme;
};

// Mirrors .qr-list / .qr-card / .qr-card figcaption. Geometry comes from the
// one buildQrGeometry() helper the web SVG renderer also draws from — same
// payload, same quiet zone, same module coordinates on both surfaces.
export function PdfQrCodes({ qrCodes, title, theme }: PdfQrCodesProps) {
  const codes = qrCodes.flatMap((item, sourceIndex) => {
    const built = buildQrMatrix(item.value);
    return built.status === "ok" ? [{ item, sourceIndex, geometry: buildQrGeometry(built.matrix) }] : [];
  });
  if (!codes.length) return null;
  const row = theme.variant?.layout === "single-column";
  const available = qrInnerWidth(theme, codes.length);
  const rendered = codes.map(({ item, sourceIndex, geometry }) => {
    const qrSize = Math.min(available, Math.max(1, item.size) * PX_TO_PT);
    const label = item.label.replace(/\S+/gu, word =>
      wrapAtBreakPoints([word], row ? qrSize : available, theme.typography.sizes.note, theme.typography.fontFamily),
    );
    return { label, sourceIndex, geometry, qrSize };
  });
  const pagination = planCard(theme, estimateQrListHeight(theme, rendered), true);

  return (
    <PdfSectionCard title={title} theme={theme} sidebar {...pagination}>
      <View style={{
        flexDirection: row ? "row" : "column",
        justifyContent: row ? "center" : "flex-start",
        gap: theme.spacing.spaceSm,
      }}>
        {rendered.map(({ label, sourceIndex, qrSize, geometry }) => (
          // wrap={false}: a QR card must never split across a page break —
          // half a symbol on each page cannot be scanned.
          <View
            key={sourceIndex}
            wrap={false}
            style={{
              width: row ? qrSize + 2 * (theme.spacing.spaceSm + QR_BORDER_PT) : undefined,
              alignItems: "center",
              backgroundColor: theme.colors.qrCardBg,
              borderWidth: QR_BORDER_PT,
              borderColor: theme.colors.border,
              borderRadius: theme.components.qrRadius ?? theme.radii.md,
              padding: theme.spacing.spaceSm,
            }}
          >
            <Svg id={`qr-${sourceIndex}`} width={qrSize} height={qrSize} viewBox={`0 0 ${geometry.viewBoxSize} ${geometry.viewBoxSize}`}>
              <Path d={`M0,0h${geometry.viewBoxSize}v${geometry.viewBoxSize}h${-geometry.viewBoxSize}Z`} fill={theme.colors.white} />
              <Path d={geometry.path} fill={theme.colors.text} />
            </Svg>
            {label ? (
              <Text
                style={{
                  marginTop: theme.spacing.spaceXs,
                  fontSize: theme.typography.sizes.note,
                  color: theme.colors.muted,
                  lineHeight: theme.typography.lineHeightTight,
                  textAlign: "center",
                }}
              >
                {label}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    </PdfSectionCard>
  );
}
