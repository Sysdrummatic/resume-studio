import { createRoot } from "react-dom/client";
import { A4Sheet } from "../../app/components/resume-renderer/A4Sheet";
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
      {/* Keep the pixel comparison independent of fractional line heights in the public HTML. */}
      <section id="preview">
        {preview && <A4Sheet mode="flow">{cv(true)}</A4Sheet>}
      </section>
      <main className="container pb-8 public-resume-route cv-domain-page">
        {cv(false)}
      </main>
    </>
  );
}

function renderThumbnails({ resume, style }: SheetInput) {
  root.render(
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 240px)" }}>
      {resume.experience.slice(0, 3).map(entry => (
        <A4Sheet key={entry.company} decorative>
          <ResumeRenderer
            resume={{ ...resume, experience: [entry] }}
            locale="en"
            cvStyle={normalizeResumeStyle(style)}
            mode="public"
            status="public"
            embedded
          />
        </A4Sheet>
      ))}
    </div>
  );
}

function renderHtml({ resume, locale, style }: SheetInput) {
  root.render(<ResumeRenderer resume={resume} locale={locale === "pl" ? "pl" : "en"}
    cvStyle={normalizeResumeStyle(style)} mode="editor" embedded />);
}

Object.assign(window, { renderCV: render, renderThumbnails, renderHtml });
