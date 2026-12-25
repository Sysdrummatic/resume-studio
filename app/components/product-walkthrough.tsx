"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { EVENTS, Joyride, type Step, type TooltipRenderProps } from "react-joyride";
import { useAppI18n } from "./app-i18n-provider";
import { Button } from "./design-system/primitives";
import { formatAppMessage } from "../i18n/locale";
import type { WalkthroughStepCopy } from "../i18n/types";
import "./product-walkthrough.css";
import { CANCEL_GUIDE_EVENT } from "./guide-catalog";

export function walkthroughStep(anchor: string, copy: WalkthroughStepCopy): Step {
  return {
    id: anchor,
    // The editor has separate desktop and mobile section controls. Never target a hidden one.
    target: () => Array.from(document.querySelectorAll<HTMLElement>(`[data-walkthrough="${anchor}"]`))
      .find((element) => element.getClientRects().length > 0) ?? null,
    title: copy.title,
    content: copy.text,
  };
}

function WalkthroughTooltip({ index, size, isLastStep, step, tooltipProps, backProps, primaryProps, skipProps }: TooltipRenderProps) {
  const { dictionary } = useAppI18n();
  const copy = dictionary.walkthroughs.controls;
  const titleId = useId();
  const bodyId = useId();
  return (
    <div {...tooltipProps} aria-labelledby={titleId} aria-describedby={bodyId} className="product-walkthrough" data-testid="walkthrough-tooltip">
      <p className="ocv-meta product-walkthrough__progress">
        {formatAppMessage(copy.progress, { current: index + 1, total: size })}
      </p>
      <h2 id={titleId} className="ocv-subheading">{step.title}</h2>
      <div id={bodyId} className="ocv-body product-walkthrough__body">{step.content}</div>
      <div className="product-walkthrough__actions">
        <Button size="small" {...skipProps}>{copy.skip}</Button>
        {index > 0 && <Button size="small" {...backProps}>{copy.back}</Button>}
        <Button variant="primary" size="small" {...primaryProps}>{isLastStep ? copy.last : copy.next}</Button>
      </div>
    </div>
  );
}

export default function ProductWalkthrough({ steps, onEnd, inDialog = false }: {
  steps: Step[];
  onEnd: () => void;
  inDialog?: boolean;
}) {
  const { dictionary } = useAppI18n();
  const copy = dictionary.walkthroughs.controls;
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const findDialog = useCallback((element: HTMLSpanElement | null) => {
    if (element) setDialog(element.closest("dialog"));
  }, []);

  useEffect(() => {
    if (inDialog && !dialog) return;
    const parentDialog = dialog;
    const active = document.activeElement;
    const restoreTo = active instanceof HTMLElement && (!parentDialog || parentDialog.contains(active))
      ? active : parentDialog?.querySelector<HTMLElement>("h2");
    return () => {
      requestAnimationFrame(() => {
        if (restoreTo?.isConnected && (!parentDialog || parentDialog.open)) restoreTo.focus({ preventScroll: true });
      });
    };
  }, [inDialog, dialog]);

  useEffect(() => {
    // Let Escape end the tour before it can cancel the native dialog under it.
    function handleKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onEnd();
    }
    window.addEventListener("keydown", handleKey, true);
    window.addEventListener(CANCEL_GUIDE_EVENT, onEnd);
    return () => {
      window.removeEventListener("keydown", handleKey, true);
      window.removeEventListener(CANCEL_GUIDE_EVENT, onEnd);
    };
  }, [onEnd]);

  return (
    <>
      {inDialog && <span ref={findDialog} hidden />}
      {(!inDialog || dialog) && (
        <Joyride
          continuous
          run
          scrollToFirstStep
          steps={steps}
          portalElement={dialog ?? undefined}
          tooltipComponent={WalkthroughTooltip}
          locale={{ back: copy.back, last: copy.last, next: copy.next, skip: copy.skip }}
          options={{
            arrowColor: "var(--ocv-raise)",
            blockTargetInteraction: true,
            buttons: ["skip", "back", "primary"],
            dismissKeyAction: false,
            overlayClickAction: false,
            overlayColor: "rgb(0 0 0 / 0.63)",
            skipBeacon: true,
            scrollDuration: 0,
            scrollOffset: 96,
            spotlightPadding: 5,
            spotlightRadius: 8,
            width: "min(360px, calc(100vw - 32px))",
            // The mobile editor drawer is above the sticky header (z-index 1400).
            zIndex: inDialog ? 110 : 2000,
          }}
          onEvent={({ type }) => {
            if (type === EVENTS.TOUR_END) onEnd();
          }}
        />
      )}
    </>
  );
}
