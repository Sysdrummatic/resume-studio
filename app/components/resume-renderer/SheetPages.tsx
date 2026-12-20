"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import type { SheetInput, SheetItem, SheetPage } from "../../lib/pdf/sheet-layout";
import { resumeStyleDataAttributes } from "../../lib/resume-style";
import { sanitizeExternalHref } from "../../lib/safe-url";

const qrProtocols = new Set(["http:", "https:"]);
const fontRules = ["SpaceGrotesk", "Geist", "GeistMono", "Fraunces"].flatMap(family =>
  ["Regular", "Medium", "Bold"].map((face, i) =>
    `@font-face{font-family:Sheet${family};font-weight:${[400, 500, 700][i]};src:url('/fonts/${family}-${face}.ttf') format('truetype')}`
  )
).join("\n");

function drawItem(item: SheetItem, index: number, resume: SheetInput["resume"], pageWidth: number) {
  const { x, y, width } = item;
  if (item.kind === "box") {
    const inset = (item.thickness ?? 0) / 2;
    // Chrome rounds the SVG and its scaled iframe separately. Bleed only edge-to-edge fills
    // into the clipped margin, keeping the page geometry and text positions unchanged.
    const bleed = x === 0 && width >= pageWidth - 0.01 && !inset ? 1 : 0;
    const radius = Math.min(item.radius ?? 0, width / 2, item.height / 2);
    return (
      <rect key={index} x={x + inset} y={y + inset} width={Math.max(0, width - inset * 2) + bleed}
        height={Math.max(0, item.height - inset * 2)} fill={item.fill ?? "none"}
        stroke={item.stroke} strokeWidth={item.thickness ?? 0} rx={Math.max(0, radius - inset)}
        transform={item.rotation ? `rotate(${item.rotation} ${x + width / 2} ${y + item.height / 2})` : undefined} />
    );
  }
  if (item.kind === "qr") {
    const qr = resume.qr_codes[item.index];
    const href = sanitizeExternalHref(qr?.value, qrProtocols);
    const symbol = (
      <svg x={x} y={y} width={width} height={item.height} viewBox={`0 0 ${item.viewSize} ${item.viewSize}`}
        role="img" aria-label={qr?.label || qr?.value}>
        {item.paths.map((path, i) => <path key={i} {...path} />)}
      </svg>
    );
    return href ? <a key={index} href={href} target="_blank" rel="noopener noreferrer">{symbol}</a> : <g key={index}>{symbol}</g>;
  }
  const link = item.contact === undefined ? undefined : sanitizeExternalHref(resume.contact[item.contact]?.link);
  const text = (
    <text key={index} x={x} y={y} fill={item.fill} fontFamily={`Sheet${item.family}`} fontSize={item.size}
      role={item.level ? "heading" : undefined} aria-level={item.level}
      fontWeight={item.weight} letterSpacing={item.letterSpacing} textLength={width || undefined} lengthAdjust="spacingAndGlyphs" xmlSpace="preserve">
      {item.text}
    </text>
  );
  return link ? <a key={index} href={link} target="_blank" rel="noopener noreferrer">{text}</a> : text;
}

type LayoutJob = {
  listeners: Set<() => void>;
  pages?: SheetPage[] | null;
};

// Mounted sheets share results by complete input. Drain different inputs in
// order on one worker, then release its font store and document data.
const activeLayouts = new Map<string, LayoutJob>();
let worker: Worker | undefined;
let running: LayoutJob | undefined;

function stopWorker() {
  worker?.terminate();
  worker = undefined;
  running = undefined;
}

function runNextLayout() {
  if (running) return;
  const next = Array.from(activeLayouts).find(([, job]) => job.pages === undefined);
  if (!next) {
    stopWorker();
    return;
  }
  const [key, job] = next;
  running = job;
  const finish = (pages: SheetPage[] | null) => {
    if (running !== job) return;
    running = undefined;
    job.pages = pages?.length ? pages : null;
    if (!job.pages) stopWorker();
    for (const listener of job.listeners) listener();
    queueMicrotask(runNextLayout);
  };
  try {
    worker ??= new Worker(new URL("../../lib/pdf/sheet.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<SheetPage[] | null>) => finish(data);
    worker.onerror = worker.onmessageerror = () => finish(null);
    worker.postMessage(JSON.parse(key));
  } catch {
    finish(null);
  }
}

function subscribeLayout(key: string, notify: () => void) {
  let job = activeLayouts.get(key);
  if (!job) {
    job = { listeners: new Set() };
    activeLayouts.set(key, job);
    queueMicrotask(runNextLayout);
  }
  job.listeners.add(notify);
  return () => {
    job.listeners.delete(notify);
    if (job.listeners.size) return;
    activeLayouts.delete(key);
    if (running === job) {
      stopWorker();
      queueMicrotask(runNextLayout);
    }
  };
}

function serverSnapshot() {
  return undefined;
}

export function SheetPages({ input, children, firstPageOnly, editing }: {
  input: SheetInput;
  children: ReactNode;
  firstPageOnly: boolean;
  editing: boolean;
}) {
  const key = JSON.stringify(input);
  const subscribe = useCallback((notify: () => void) => {
    if (!editing || activeLayouts.has(key)) return subscribeLayout(key, notify);
    // Keep HTML section feedback while typing. Avoid restarting the PDF worker on every keystroke.
    let release: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      release = subscribeLayout(key, notify);
      notify();
    }, 350);
    return () => {
      window.clearTimeout(timer);
      release?.();
    };
  }, [key, editing]);
  const result = useSyncExternalStore(subscribe, () => activeLayouts.get(key)?.pages, serverSnapshot);
  if (result === null && !firstPageOnly) {
    return (
      <>
        <p role="status" className="cv-layout-error">
          {input.locale === "pl"
            ? "Nie udało się wczytać układu A4. Wyświetlamy uproszczony podgląd."
            : "The A4 layout could not load. Showing a simplified preview."}
        </p>
        {children}
      </>
    );
  }
  if (!result) return children;
  const pages = firstPageOnly ? result.slice(0, 1) : result;
  return (
    <div className="cv-pages" {...resumeStyleDataAttributes(input.style)}>
      <style>{fontRules}</style>
      {pages.map(({ width, height, items }, page) => (
        <svg key={page} className="cv-paper" viewBox={`0 0 ${width} ${height}`} role="group">
          {items.map((item, index) => drawItem(item, index, input.resume, width))}
        </svg>
      ))}
    </div>
  );
}
