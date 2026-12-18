import { layoutSheets, type SheetInput } from "./sheet-layout";

self.onmessage = async ({ data }: MessageEvent<SheetInput>) => {
  try {
    self.postMessage(await layoutSheets(data));
  } catch {
    // The host keeps the original HTML preview when layout or font loading fails.
    self.postMessage(null);
  }
};
