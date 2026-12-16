"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { A4_WIDTH_PT, PX_TO_PT } from "../../lib/pdf/theme";
import { A4SheetToolbarContext, SheetPagesContext, useDesktopSheet } from "./a4-sheet-context";

/**
 * An A4 page in the design's own pixels: the PDF is this layout multiplied by PX_TO_PT, so the sheet
 * has the PDF's geometry and the text wraps where the export wraps. The templates' 44-46px page
 * padding stands in for the PDF's 1cm margin.
 */
export const SHEET_PAGE_WIDTH_PX = A4_WIDTH_PT / PX_TO_PT;
export const SHEET_PAGE_HEIGHT_PX = (SHEET_PAGE_WIDTH_PX * 297) / 210;
/**
 * The iframe is 1024px wide (resume.css): the CV stylesheet's breakpoints read the viewport, not the
 * element, so the sheet gets a desktop viewport of its own and never sees the window. The sheet is
 * the left A4 width of it; the rest is cropped. No scrollbar: it would take width from that viewport.
 */
/** The marker tells our document from the initial about:blank one, which srcDoc replaces. */
/**
 * The chrome-less ("plain") CV fixes itself at 210mm; the sheet sets the width, so it fills it.
 * `min-height: 100vh` on the page would make the content as tall as the iframe, so a CV could never
 * measure shorter than the one before it.
 */
const SHEET_SRC_DOC =
  "<!doctype html><html><head><style>.resume-editor-basic--plain,.resume-editor-basic--plain.resume-view-page,.resume-editor-basic--plain .resume{width:100%!important}.resume-view-page,.resume{min-height:0!important}html{overflow:hidden!important}</style></head><body data-a4-sheet></body></html>";

type A4SheetProps = {
  children: React.ReactNode;
  /** `first-page`: a fixed A4-proportioned window on the top of the CV. `flow`: the whole CV, as tall as it is. */
  mode?: "first-page" | "flow";
  actualSize?: boolean;
  className?: string;
  title?: string;
  /** Thumbnails nobody interacts with leave the tab order; interactive previews keep their controls reachable. */
  decorative?: boolean;
  /** Inline editor highlights need the fixed HTML frame at every width. */
  inlineEditor?: boolean;
  /** An element of the surrounding frame that receives the CV controls, so they sit outside the sheet. */
  toolbarHost?: HTMLElement | null;
  /** For a sheet that is the page itself: a link opens in the window, not inside the sheet. */
  linksLeaveSheet?: boolean;
};

function syncHost(target: Document) {
  const source = document;
  for (const { name, value } of Array.from(source.documentElement.attributes)) {
    target.documentElement.setAttribute(name, value);
  }
  target.body.className = source.body.className;
}

function observeStyles(target: Document) {
  const copies = new Map<Element, Element>();
  function sync() {
    const styles = document.head.querySelectorAll('link[rel~="stylesheet"], style');
    const current = new Set(styles);
    for (const [source, copy] of copies) {
      if (!current.has(source)) {
        copy.remove();
        copies.delete(source);
      }
    }
    // Preserve cascade order without reloading unchanged stylesheets.
    let previous: Element | undefined;
    for (const source of styles) {
      let copy = copies.get(source);
      if (!copy || !copy.isEqualNode(source)) {
        const replacement = source.cloneNode(true) as Element;
        if (copy) copy.replaceWith(replacement);
        copies.set(source, replacement);
        copy = replacement;
      }
      if (!previous) {
        if (!copy.parentNode) target.head.append(copy);
      } else if (previous.nextElementSibling !== copy) {
        previous.after(copy);
      }
      previous = copy;
    }
  }
  const observer = new MutationObserver(sync);
  observer.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true });
  sync();
  return () => {
    observer.disconnect();
    for (const copy of copies.values()) copy.remove();
  };
}

/**
 * Lays its children out as one A4 sheet whatever the window is, then scales the sheet to the width
 * it is given. Previews use this, and so does a public LiveCV wider than a phone (PublicResumeSheet).
 */
export function A4Sheet(props: A4SheetProps) {
  const desktop = useDesktopSheet();
  if (!desktop && props.mode === "flow" && !props.inlineEditor && !props.linksLeaveSheet) {
    return (
      <A4SheetToolbarContext.Provider value={props.toolbarHost ?? null}>
        <SheetPagesContext.Provider value="phone">
          <div className="cv-phone-preview">{props.children}</div>
        </SheetPagesContext.Provider>
      </A4SheetToolbarContext.Provider>
    );
  }
  return <DesktopSheet {...props} />;
}

function DesktopSheet({ children, mode = "first-page", actualSize = false, className, title = "CV preview", decorative = false, toolbarHost = null, linksLeaveSheet = false }: A4SheetProps) {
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
    doc.body.style.margin = "0";
    doc.body.style.background = "#ffffff";
    doc.body.style.setProperty("--app-header-height", "0px");
    // Menus outside the sheet close on an outside click; the sheet's clicks never reach their document.
    doc.onmousedown = () => document.dispatchEvent(new MouseEvent("mousedown"));
    // Nor does Escape: hand it to the frame, and ask an owning <dialog> to close as it would natively.
    doc.onkeydown = (event) => {
      if (event.key !== "Escape") return;
      const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
      frame?.dispatchEvent(escape);
      if (!escape.defaultPrevented) frame?.closest("dialog")?.dispatchEvent(new Event("cancel", { cancelable: true }));
    };
    // A view transition can pause ResizeObserver until its new snapshot is taken.
    // Same fractional layout width the observer reads: clientWidth rounds, and the observer ignores the difference.
    if (hostRef.current) setScale(parseFloat(getComputedStyle(hostRef.current).width) / SHEET_PAGE_WIDTH_PX);
    setBody(doc.body);
  }, []);

  useLayoutEffect(() => {
    if (body) return observeStyles(body.ownerDocument);
  }, [body]);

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
      <div className={actualSize ? "a4-sheet a4-sheet--actual" : "a4-sheet"}>
        <div
          ref={hostRef}
          className={className ? `a4-sheet__page ${className}` : "a4-sheet__page"}
          // Once the height is known the CSS aspect ratio must go: with it the height sets a min-content width.
          style={scale > 0 ? { height: sheetHeight * scale, aspectRatio: "auto" } : undefined}
        >
          <iframe
            ref={attach}
            className="a4-sheet__frame"
            title={title}
            srcDoc={linksLeaveSheet ? SHEET_SRC_DOC.replace("<head>", '<head><base target="_top">') : SHEET_SRC_DOC}
            onLoad={(event) => attach(event.currentTarget)}
            tabIndex={decorative ? -1 : undefined}
            aria-hidden={decorative || undefined}
            style={{ height: sheetHeight, transform: `scale(${scale})`, visibility: scale > 0 && body ? "visible" : "hidden" }}
          />
          {body
            ? createPortal(
                <div ref={setContent} className="a4-sheet__content">
                  <SheetPagesContext.Provider value={mode}>{children}</SheetPagesContext.Provider>
                </div>,
                body,
              )
            : null}
        </div>
      </div>
    </A4SheetToolbarContext.Provider>
  );
}
