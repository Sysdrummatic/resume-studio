import { createRoot } from "react-dom/client";
import { A4Sheet } from "../../app/components/resume-renderer/A4Sheet";
import { PublicResumeSheet } from "../../app/components/resume-renderer/PublicResumeSheet";
import ResumeRenderer from "../../app/components/resume-renderer/ResumeRenderer";
import { normalizeResumeStyle } from "../../app/lib/resume-style";
import type { SheetInput } from "../../app/lib/pdf/sheet-layout";
import "../../app/globals.css";

const root = createRoot(document.getElementById("root")!);

function render({ resume, locale, style }: SheetInput, preview: boolean) {
  const cv = (embedded: boolean) => (
    <ResumeRenderer
      resume={resume}
      locale={locale === "pl" ? "pl" : "en"}
      cvStyle={normalizeResumeStyle(style)}
      mode="public"
      status="public"
      embedded={embedded}
    />
  );
  root.render(
    <>
      <PublicResumeSheet>{cv(false)}</PublicResumeSheet>
      {preview && (
        <section id="preview">
          <A4Sheet mode="flow">{cv(true)}</A4Sheet>
        </section>
      )}
    </>
  );
}

Object.assign(window, { renderCV: render });
