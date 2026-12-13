"use client";

import { createContext } from "react";

/**
 * Where an interactive A4 sheet wants its controls. The sheet is scaled, so controls drawn inside it
 * shrink with it, scroll away and listen on the wrong document; the renderer portals them here, into
 * a toolbar in the app document, instead. `null` outside a sheet and for decorative sheets.
 */
export const A4SheetToolbarContext = createContext<HTMLElement | null>(null);
