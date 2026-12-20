import { createElement } from "react";
import layout, { type SafeNode } from "@react-pdf/layout";
import { Font, pdf } from "@react-pdf/renderer";
import type { ResumeDocument } from "../resume-schema";
import { applyResumeStyleToTheme, type ResumeStyleSettings } from "../resume-style";
import { CvPdfDocument } from "./CvPdfDocument";
import { loadPdfFonts } from "./engine-react-pdf";
import { cvBasicDotTheme } from "./theme";

export type SheetInput = { resume: ResumeDocument; locale: string; style: ResumeStyleSettings };
type Point = { x: number; y: number };
type Rect = Point & { width: number; height: number };
export type SheetItem =
  | (Rect & { kind: "box"; fill?: string; radius?: number; rotation?: number; stroke?: string; thickness?: number })
  | (Point & { kind: "text"; text: string; width: number; family: string; size: number; weight: number; level?: number; letterSpacing?: number; fill?: string; contact?: number })
  | (Rect & { kind: "qr"; index: number; viewSize: number; paths: { d: string; fill: string }[] });

export type SheetPage = { width: number; height: number; items: SheetItem[] };

// The PDF engine and the preview use the same laid-out pages. Send only drawing
// coordinates to the UI, never the font objects or the renderer's React tree.
function collect(node: SafeNode, origin: Point, items: SheetItem[], clipBottom = Infinity) {
  if (node.type !== "VIEW" && node.type !== "TEXT" && node.type !== "SVG" && node.type !== "PAGE") return;
  const { box, style } = node;
  if (!box || style.display === "none") return;
  const x = origin.x + box.left;
  const y = origin.y + box.top;
  if (y >= clipBottom) return;
  const { width, height } = box;

  if (node.type === "TEXT") {
    const lines = node.lines ?? [];
    const firstY = lines[0]?.box?.y ?? 0;
    const contact = node.props.id?.match(/^contact-(\d+)$/);
    const level = node.props.id === "heading-name" ? 1 : node.props.id?.startsWith("heading-section-") ? 2 : undefined;
    for (const line of lines) {
      if (!line.string || !line.box) continue;
      items.push({
        kind: "text", text: line.string,
        x: x + (box.paddingLeft ?? 0) - (node.alignOffset ?? 0) + line.box.x,
        y: y + (box.paddingTop ?? 0) + line.box.y - firstY + (line.ascent ?? 0),
        width: line.xAdvance ?? 0,
        family: String(style.fontFamily), size: Number(style.fontSize), weight: Number(style.fontWeight),
        letterSpacing: style.letterSpacing, level,
        fill: style.color, contact: contact ? Number(contact[1]) : undefined,
      });
    }
    return;
  }
  if (node.type === "SVG") {
    const paths = (node.children ?? []).flatMap(child =>
      child.type === "PATH" ? [{ d: child.props.d, fill: String(child.props.fill) }] : []);
    items.push({ kind: "qr", x, y, width, height, index: Number(node.props.id?.slice(3)),
      viewSize: node.props.viewBox!.maxX, paths });
    return;
  }

  const border = box.borderTopWidth || 0;
  if (style.backgroundColor || border) {
    const rotation = style.transform?.find(t => t.operation === "rotate")?.value[0];
    items.push({
      kind: "box", x, y, width, height, fill: style.backgroundColor,
      radius: Number(style.borderTopLeftRadius ?? 0), rotation, stroke: style.borderTopColor, thickness: border,
    });
  }
  // The CV uses full outlines, bottom rules and a left sidebar separator.
  if (!border && box.borderBottomWidth) {
    items.push({ kind: "box", x, y: y + height - box.borderBottomWidth,
      width, height: box.borderBottomWidth, fill: style.borderBottomColor });
  }
  if (!border && box.borderLeftWidth) {
    items.push({ kind: "box", x, y, width: box.borderLeftWidth, height, fill: style.borderLeftColor });
  }
  const bottom = style.overflow === "hidden" ? y + height - (box.borderBottomWidth ?? 0) : clipBottom;
  for (const child of node.children ?? []) collect(child, { x, y }, items, bottom);
}

export async function layoutSheets({ resume, locale, style }: SheetInput): Promise<SheetPage[]> {
  const theme = applyResumeStyleToTheme(cvBasicDotTheme, style);
  await loadPdfFonts(theme.typography);
  const instance = pdf(createElement(CvPdfDocument, { resume, locale, theme }));
  // @react-pdf/layout 4.6 accepts the font store as its second argument at
  // runtime, just as renderer passes it. Its declaration omits this argument.
  const layoutWithFonts: (doc: Parameters<typeof layout>[0], fonts: typeof Font) => ReturnType<typeof layout> = layout;
  const document = await layoutWithFonts(instance.container.document, Font);
  return document.children.map(page => {
    const items: SheetItem[] = [];
    collect(page, { x: 0, y: 0 }, items);
    return { width: page.box!.width, height: page.box!.height, items };
  });
}
