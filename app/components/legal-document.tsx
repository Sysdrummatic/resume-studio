import type { LegalDocument } from "../i18n/types";
import "./page-chrome.css";

export function LegalDocumentView({ document }: { document: LegalDocument }) {
  return (
    <div className="ocv-page ocv-page--narrow">
      <article className="ocv-prose">
        <h1 className="ocv-title">{document.title}</h1>
        <p className="ocv-prose__meta">{document.last_updated}</p>

        {document.sections.map((section) => (
          <section key={section.title} className="ocv-prose">
            <h2 className="ocv-heading">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {section.bullets?.length ? (
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
            {section.after?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </section>
        ))}
      </article>
    </div>
  );
}
