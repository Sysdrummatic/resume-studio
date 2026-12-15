"use client";

import React, { useState } from "react";
import { A4Sheet } from "./A4Sheet";
import { useDesktopSheet } from "./a4-sheet-context";

/**
 * The public LiveCV: the responsive CV on a phone, the scaled A4 sheet on anything wider. The
 * responsive copy stays in the document for the server render, crawlers and printing.
 */
export function PublicResumeSheet({ children }: { children: React.ReactNode }) {
  const wide = useDesktopSheet();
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
