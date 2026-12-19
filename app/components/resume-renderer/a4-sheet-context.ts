"use client";

import { createContext } from "react";

export const SheetPagesContext = createContext<"first-page" | "flow" | null>(null);

/** Where an A4 sheet's controls go: an element of the surrounding frame, in the app document. */
export const A4SheetToolbarContext = createContext<HTMLElement | null>(null);
