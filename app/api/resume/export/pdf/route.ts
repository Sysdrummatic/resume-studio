import { rejectAiBot } from "../../../../lib/ai-bots";
import React from "react";
import { NextRequest, NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { fetchPublishedResumeExportByPublicLink } from "../../../../lib/resume-server";
import { CvPdfDocument as CvPdfTemplate } from "../../../../lib/pdf/CvPdfDocument";
import { buildPdfFilename } from "../../../../lib/pdf/filename";
import { loadPdfFonts } from "../../../../lib/pdf/engine-react-pdf";
import { enforceRateLimit } from "../../../../lib/rate-limit";
import { getClientIp } from "../../../../lib/client-ip";
import { applyResumeStyleToTheme, usesBrowserPrint } from "../../../../lib/resume-style";
import { cvBasicDotTheme } from "../../../../lib/pdf/theme";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const blocked = rejectAiBot(req);
  if (blocked) {
    return blocked;
  }

  const { searchParams } = new URL(req.url);
  const personSlug = searchParams.get("personSlug");
  const publicId = searchParams.get("publicId");
  const lang = searchParams.get("lang") || undefined;

  if (!personSlug || !publicId) {
    return NextResponse.json({ error: "personSlug and publicId are required." }, { status: 400 });
  }

  // Rate limit by IP or personSlug (to prevent scraping)
  const limited = await enforceRateLimit({
    action: "pdf-export",
    limits: [{ dim: "ip", value: getClientIp(req.headers), interval: 60_000, limit: 5 }],
  });
  if (limited) return limited;

  const exportData = await fetchPublishedResumeExportByPublicLink(personSlug, publicId, lang);
  if (!exportData) {
    return NextResponse.json({ error: "Published CV snapshot not found." }, { status: 404 });
  }

  // Only UI actions opt in. Direct API clients always receive a generated PDF.
  if (searchParams.get("mode") === "template" && usesBrowserPrint(exportData.cvStyle.template)) {
    return new NextResponse(null, {
      status: 307,
      headers: {
        Location: `${exportData.canonicalPath}?lang=${encodeURIComponent(exportData.locale)}&print=true`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  try {
    const doc = exportData.resume;
    // Metrics have to be readable before render: pagination measures text to
    // decide what may be kept whole. See app/lib/pdf/metrics.ts.
    await loadPdfFonts();

    const pdfBytes = await renderToBuffer(
      React.createElement(CvPdfTemplate, {
        resume: doc,
        title: exportData.personSlug,
        locale: exportData.locale,
        publicId,
        // Same factors resume.css applies, so the PDF stays the web design scaled.
        theme: applyResumeStyleToTheme(cvBasicDotTheme, exportData.cvStyle),
      }),
    );

    return new NextResponse(Uint8Array.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${buildPdfFilename(doc, publicId)}"`,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (err) {
    console.error("[export-pdf-error]", err);
    return NextResponse.json({ error: "Failed to process published resume snapshot." }, { status: 500 });
  }
}
