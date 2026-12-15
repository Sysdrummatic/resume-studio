"use client";

import { createContext, useSyncExternalStore } from "react";

export const SheetPagesContext = createContext<"first-page" | "flow" | "phone" | null>(null);

/** Where an A4 sheet's controls go: an element of the surrounding frame, in the app document. */
export const A4SheetToolbarContext = createContext<HTMLElement | null>(null);

/** Below this the sheet's text is too small to read, so the CV reflows instead. */
const SHEET_QUERY = "(min-width: 768px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(SHEET_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useDesktopSheet() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(SHEET_QUERY).matches, () => false);
}
