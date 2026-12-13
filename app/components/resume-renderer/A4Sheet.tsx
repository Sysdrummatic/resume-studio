"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { A4_WIDTH_PT, PX_TO_PT } from "../../lib/pdf/theme";
import { A4SheetToolbarContext } from "./a4-sheet-context";

/**
 * An A4 page in the design's own pixels: the PDF is this layout multiplied by PX_TO_PT, so the sheet
 * has the PDF's geometry and the text wraps where the export wraps. The templates' 44-46px page
 * padding stands in for the PDF's 1cm margin.
 */
export const SHEET_PAGE_WIDTH_PX = A4_WIDTH_PT / PX_TO_PT;
export const SHEET_PAGE_HEIGHT_PX = (SHEET_PAGE_WIDTH_PX * 297) / 210;
/**
 * The iframe's viewport. The CV stylesheet's breakpoints read the viewport, not the element, so
 * the sheet gets a viewport of its own at the desktop breakpoint (1024px) and never sees the
 * window. The sheet is the left A4 width of it; the rest is cropped.
 */
const SHEET_VIEWPORT_PX = 1024;
/** The marker tells our document from the initial about:blank one, which srcDoc replaces. */
/**
 * The chrome-less ("plain") CV fixes itself at 210mm; the sheet sets the width, so it fills it.
 * `min-height: 100vh` on the page would make the content as tall as the iframe, so a CV could never
 * measure shorter than the one before it.
 */
const SHEET_SRC_DOC =
  "<!doctype html><html><head><style>.resume-editor-basic--plain,.resume-editor-basic--plain.resume-view-page,.resume-editor-basic--plain .resume{width:100%!important}.resume-view-page,.resume{min-height:0!important}</style></head><body data-a4-sheet></body></html>";

type A4SheetProps = {
  children: React.ReactNode;
  /** `first-page`: a fixed A4-proportioned window on the top of the CV. `flow`: the whole CV, as tall as it is. */
  mode?: "first-page" | "flow";
  className?: string;
  title?: string;
  /** Thumbnails nobody interacts with leave the tab order; interactive previews keep their controls reachable. */
  decorative?: boolean;
  /** An element of the surrounding frame that receives the CV controls, so they sit outside the sheet. */
  toolbarHost?: HTMLElement | null;
};

function syncHost(target: Document) {
  const source = document;
  for (const { name, value } of Array.from(source.documentElement.attributes)) {
    target.documentElement.setAttribute(name, value);
  }
  target.body.className = source.body.className;
}

function cloneStyles(target: Document) {
  target.head.querySelectorAll("[data-a4-sheet]").forEach((node) => node.remove());
  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    const copy = node.cloneNode(true) as HTMLElement;
    copy.setAttribute("data-a4-sheet", "");
    target.head.appendChild(copy);
  });
}

/**
 * Lays its children out as one A4 sheet whatever the window is, then scales the sheet to the width
 * it is given. Previews use this; public CV pages stay responsive.
 */
export function A4Sheet({ children, mode = "first-page", className, title = "CV preview", decorative = false, toolbarHost = null }: A4SheetProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0);
  const [contentHeight, setContentHeight] = useState(SHEET_PAGE_HEIGHT_PX);

  // A ref callback, not an effect: it also covers an iframe that loaded before hydration.
  const attach = useCallback((frame: HTMLIFrameElement | null) => {
    const doc = frame?.contentDocument;
    if (!doc?.body?.hasAttribute("data-a4-sheet")) return;
    syncHost(doc);
    cloneStyles(doc);
    doc.body.style.margin = "0";
    doc.body.style.background = "#ffffff";
    // No scrollbar: it would take width from the viewport and the sheet is sized, not scrolled.
    doc.documentElement.style.overflow = "hidden";
    doc.body.style.setProperty("--app-header-height", "0px");
    // Menus outside the sheet close on an outside click; the sheet's clicks never reach their document.
    doc.onmousedown = () => document.dispatchEvent(new MouseEvent("mousedown"));
    setBody(doc.body);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = (entry?.contentRect.width ?? 0) / SHEET_PAGE_WIDTH_PX;
      setScale((current) => (Math.abs(current - next) < 0.001 ? current : next));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!body) return;
    const doc = body.ownerDocument;
    // Theme switches change attributes on <html> of the host; the sheet follows.
    const themeObserver = new MutationObserver(() => syncHost(doc));
    themeObserver.observe(document.documentElement, { attributes: true });
    return () => themeObserver.disconnect();
  }, [body]);

  useEffect(() => {
    if (!content) return;
    // The content's own height: the iframe's document is never shorter than the iframe.
    const heightObserver = new ResizeObserver(() => setContentHeight(content.offsetHeight));
    heightObserver.observe(content);
    return () => heightObserver.disconnect();
  }, [content]);

  const sheetHeight = mode === "first-page" ? SHEET_PAGE_HEIGHT_PX : Math.max(contentHeight, SHEET_PAGE_HEIGHT_PX);

  return (
    <A4SheetToolbarContext.Provider value={toolbarHost}>
      <div style={{ width: "100%", maxWidth: SHEET_PAGE_WIDTH_PX, marginInline: "auto" }}>
        <div
          ref={hostRef}
          className={className}
          style={{
            position: "relative",
            width: "100%",
            height: scale > 0 ? sheetHeight * scale : undefined,
            aspectRatio: scale > 0 ? undefined : "210 / 297",
            overflow: "hidden",
          }}
        >
          <iframe
            ref={attach}
            title={title}
            srcDoc={SHEET_SRC_DOC}
            onLoad={(event) => attach(event.currentTarget)}
            tabIndex={decorative ? -1 : undefined}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: SHEET_VIEWPORT_PX,
              height: sheetHeight,
              border: 0,
              transform: `scale(${scale})`,
              transformOrigin: "0 0",
              background: "transparent",
              visibility: scale > 0 && body ? "visible" : "hidden",
            }}
          />
          {body
            ? createPortal(
                <div ref={setContent} style={{ width: SHEET_PAGE_WIDTH_PX }}>
                  {children}
                </div>,
                body,
              )
            : null}
        </div>
      </div>
    </A4SheetToolbarContext.Provider>
  );
}
