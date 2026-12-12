"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** An A4 page at 96 dpi: 210 x 297 mm. The CV renderer is 210mm wide on its own at this size. */
export const SHEET_PAGE_WIDTH_PX = 793.7;
export const SHEET_PAGE_HEIGHT_PX = 1122.5;
/**
 * The iframe's viewport. The CV stylesheet's breakpoints read the viewport, not the element, so
 * the sheet gets a viewport of its own at the desktop breakpoint (1024px) and never sees the
 * window. The sheet is the left 210mm of it; the rest is cropped.
 */
const SHEET_VIEWPORT_PX = 1024;
/** The marker tells our document from the initial about:blank one, which srcDoc replaces. */
const SHEET_SRC_DOC = "<!doctype html><html><head></head><body data-a4-sheet></body></html>";

type A4SheetProps = {
  children: React.ReactNode;
  /** `first-page`: a fixed A4-proportioned window on the top of the CV. `flow`: the whole CV, as tall as it is. */
  mode?: "first-page" | "flow";
  className?: string;
  title?: string;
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
export function A4Sheet({ children, mode = "first-page", className, title = "CV preview" }: A4SheetProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(0);
  const [contentHeight, setContentHeight] = useState(SHEET_PAGE_HEIGHT_PX);

  const attach = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc?.body?.hasAttribute("data-a4-sheet")) return;
    syncHost(doc);
    cloneStyles(doc);
    doc.body.style.margin = "0";
    doc.body.style.background = "#ffffff";
    // No scrollbar: it would take width from the viewport and the sheet is sized, not scrolled.
    doc.documentElement.style.overflow = "hidden";
    doc.body.style.setProperty("--app-header-height", "0px");
    setBody(doc.body);
  }, []);

  // SSR'd frames can finish loading before hydration attaches onLoad.
  useEffect(() => {
    attach();
  }, [attach]);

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
    const doc = frameRef.current?.contentDocument;
    if (!body || !doc) return;
    // Theme switches change attributes on <html> of the host; the sheet follows.
    const themeObserver = new MutationObserver(() => syncHost(doc));
    themeObserver.observe(document.documentElement, { attributes: true });
    const heightObserver = new ResizeObserver(() => setContentHeight(doc.documentElement.scrollHeight));
    heightObserver.observe(body);
    return () => {
      themeObserver.disconnect();
      heightObserver.disconnect();
    };
  }, [body]);

  const sheetHeight = mode === "first-page" ? SHEET_PAGE_HEIGHT_PX : Math.max(contentHeight, SHEET_PAGE_HEIGHT_PX);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: SHEET_PAGE_WIDTH_PX,
        marginInline: "auto",
        height: scale > 0 ? sheetHeight * scale : undefined,
        aspectRatio: scale > 0 ? undefined : "210 / 297",
        overflow: "hidden",
      }}
    >
      <iframe
        ref={frameRef}
        title={title}
        srcDoc={SHEET_SRC_DOC}
        onLoad={attach}
        tabIndex={-1}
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
      {body ? createPortal(<div style={{ width: SHEET_PAGE_WIDTH_PX }}>{children}</div>, body) : null}
    </div>
  );
}
