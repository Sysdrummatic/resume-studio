import test from "node:test";
import assert from "node:assert/strict";
import { usesBrowserPrint } from "../app/lib/resume-style.ts";
import { loadRoute } from "./helpers/load-route.mjs";

function pdfRoute(snapshot) {
  const { GET } = loadRoute("app/api/resume/export/pdf/route.ts", {
    "../../../../lib/ai-bots": { rejectAiBot: () => null },
    "next/server": { NextResponse: Response },
    react: { createElement: () => null },
    "@react-pdf/renderer": { renderToBuffer: () => Buffer.from("generated") },
    "../../../../lib/resume-server": { fetchPublishedResumeExportByPublicLink: () => snapshot },
    "../../../../lib/pdf/CvPdfDocument": {},
    "../../../../lib/pdf/filename": { buildPdfFilename: () => "cv.pdf" },
    "../../../../lib/pdf/engine-react-pdf": { loadPdfFonts() {} },
    "../../../../lib/rate-limit": { enforceRateLimit: () => null },
    "../../../../lib/client-ip": { getClientIp: () => "localhost" },
    "../../../../lib/resume-style": {
      usesBrowserPrint: (id) => id === "print-demo" || usesBrowserPrint(id),
      applyResumeStyleToTheme: () => ({}),
    },
    "../../../../lib/pdf/theme": {},
  });
  return (query = "") => GET(new Request("https://example.test/api/resume/export/pdf?personSlug=ada&publicId=abc&lang=en" + query));
}

test("the PDF action follows the resolved snapshot and locale, while direct API calls still return PDF", async () => {
  const snapshot = { canonicalPath: "/ada/abc", locale: "pl", cvStyle: { template: "print-demo" } };
  const get = pdfRoute(snapshot);
  const printed = await get("&mode=template&template=signal-grid");
  assert.equal(printed.status, 307);
  assert.equal(printed.headers.get("location"), "/ada/abc?lang=pl&print=true");
  assert.match(printed.headers.get("cache-control"), /no-store/);
  assert.equal(await (await get()).text(), "generated");
  const generated = pdfRoute({ ...snapshot, cvStyle: { template: "folio-one" } });
  assert.equal(await (await generated("&mode=template&template=print-demo")).text(), "generated");
  assert.equal((await pdfRoute(null)("&mode=template")).status, 404);
});
