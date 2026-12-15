"use client";

import React, { useState, useSyncExternalStore } from "react";
import { A4Sheet } from "./A4Sheet";

/** Below this the sheet's text is too small to read, so the CV reflows instead. */
const SHEET_QUERY = "(min-width: 768px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(SHEET_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * The public LiveCV: the responsive CV on a phone, the scaled A4 sheet on anything wider. The
 * responsive copy stays in the document for the server render, crawlers and printing.
 */
export function PublicResumeSheet({ children }: { children: React.ReactNode }) {
  const wide = useSyncExternalStore(subscribe, () => window.matchMedia(SHEET_QUERY).matches, () => false);
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);

  return (
    <>
      <div className={wide ? "public-cv-reflow public-cv-reflow--replaced" : "public-cv-reflow"}>{children}</div>
      {wide ? (
        <div className="public-cv-sheet">
          <div ref={setToolbar} className="public-cv-sheet__toolbar" />
          <A4Sheet mode="flow" title="LiveCV" toolbarHost={toolbar} linksLeaveSheet>
            {children}
          </A4Sheet>
        </div>
      ) : null}
    </>
  );
}
