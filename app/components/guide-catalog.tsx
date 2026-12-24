"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";
import { Button, Modal } from "./design-system/primitives";
import { useAppI18n } from "./app-i18n-provider";
import "./guide-catalog.css";

const GUIDE_GROUPS = [
  { scope: "editor", ids: ["experience", "import", "languages", "history"] },
  { scope: "dashboard", ids: ["create", "appearance", "publish", "update", "share", "lifecycle", "library"] },
] as const;
export type GuideScope = typeof GUIDE_GROUPS[number]["scope"];
export type GuideId = typeof GUIDE_GROUPS[number]["ids"][number];
const GUIDE_PATHS = { editor: "/master-resume", dashboard: "/dashboard" } as const;
const GUIDE_EVENT = "ocv:request-guide";
export const CANCEL_GUIDE_EVENT = "ocv:cancel-guide";

export function guideScope(id: unknown): GuideScope | undefined {
  return GUIDE_GROUPS.find(group => group.ids.some(candidate => candidate === id))?.scope;
}

/** Consume a named guide once, without reloading or dropping unrelated URL state. */
export function useGuideRequest(scope: GuideScope, enabled: boolean, ready: boolean, onStart: (id: GuideId) => void) {
  const pendingRef = useRef<GuideId | null>(null);
  const start = useEffectEvent((id: GuideId) => onStart(id));
  useEffect(() => {
    if (!enabled) return;
    const url = new URL(window.location.href);
    const requested = url.searchParams.get("guide");
    if (guideScope(requested) === scope) {
      pendingRef.current = requested as GuideId;
      url.searchParams.delete("guide");
      window.history.replaceState(window.history.state, "", url);
    }
    const run = () => {
      if (!ready || !pendingRef.current) return;
      const id = pendingRef.current;
      pendingRef.current = null;
      start(id);
    };
    const request = (event: Event) => {
      const id: unknown = (event as CustomEvent<unknown>).detail;
      if (guideScope(id) !== scope) return;
      pendingRef.current = id as GuideId;
      run();
    };
    window.addEventListener(GUIDE_EVENT, request);
    run();
    return () => window.removeEventListener(GUIDE_EVENT, request);
  }, [scope, enabled, ready]);
}

/** A persistent, compact help launcher, with the same catalogue inside each workspace. */
export default function GuideCatalog({ scope, icon = false }: { scope?: GuideScope; icon?: boolean }) {
  const { dictionary, locale } = useAppI18n();
  const copy = dictionary.walkthroughs;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function choose(id: GuideId) {
    const target = guideScope(id);
    if (!target) return;
    setOpen(false);
    const current = scope ?? GUIDE_GROUPS.find(group => GUIDE_PATHS[group.scope] === window.location.pathname)?.scope;
    if (current === target) {
      // The catalogue is unmounted before the next modal/tour opens. Preserve the current editor buffers.
      window.setTimeout(() => {
        trigger.current?.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent(GUIDE_EVENT, { detail: id }));
      }, 0);
    } else {
      // Explicit navigation; a real page navigation respects the editor's existing beforeunload guard.
      window.location.assign(`${GUIDE_PATHS[target]}?${new URLSearchParams({ guide: id, lang: locale })}`);
    }
  }

  return (
    <>
      <button ref={trigger} type="button" className={icon ? "ocv-icon-btn" : "ocv-btn ocv-btn--small"}
        aria-label={icon ? copy.catalog.help : copy.catalog.all} title={icon ? copy.catalog.help : undefined}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => {
          window.dispatchEvent(new Event(CANCEL_GUIDE_EVENT));
          setOpen(true);
        }}>
        {icon ? <CircleHelp className="ocv-icon" aria-hidden="true" strokeWidth={1.75} /> : copy.catalog.all}
      </button>
      {open && <Modal open onClose={() => {
        setOpen(false);
        window.requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
      }} title={copy.title} description={copy.description} closeLabel={copy.catalog.close}>
        <div className="guide-catalog">
          {GUIDE_GROUPS.map(group => (
            <section key={group.scope} aria-label={copy.catalog[group.scope]}>
              <h3 className="ocv-subheading">{copy.catalog[group.scope]}</h3>
              <ul>
                {group.ids.map(id => <li key={id}><Button onClick={() => choose(id)}>{copy[id].launch}</Button></li>)}
              </ul>
            </section>
          ))}
        </div>
      </Modal>}
    </>
  );
}
