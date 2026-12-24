"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "../localized-link";
import RotatingWord from "../rotating-word";
import type { AppDictionary } from "../../i18n/types";
import dynamic from "next/dynamic";
import { PHONE_QUERY, REDUCED_QUERY } from "./media-queries";
import ShortWindowScreen from "./short-window-screen";
import styles from "../../landing.module.css";

type Landing = AppDictionary["landing"];
type Props = Pick<Landing, "hero" | "story" | "features" | "cta"> & {
  locale: string;
};

const CARD_ID = "lp-feature-card";
const FORMATS = ["PDF", "YAML", "TXT"];
/* The scene is decoration: when its chunk cannot be loaded, the page stays without it. */
const LandingScene = dynamic(
  () =>
    import("./landing-scene").catch((error: unknown) => {
      console.error("Landing scene failed to load", error);
      return { default: () => null };
    }),
  { ssr: false },
);

export default function LandingStory({ hero, story, features, cta, locale }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const last = active === story.stages.length;
  const showFeatures = story.stages[active - 1]?.id === "feats";
  const [openFeature, setOpenFeature] = useState<number | null>(null);
  const [simple, setSimple] = useState(false);
  const simplify = useCallback(() => setSimple(true), []);
  const featureListRef = useRef<HTMLUListElement>(null);
  /* the feature button that opened the card: it gets the focus back when the card closes */
  const openerRef = useRef<HTMLElement | null>(null);

  /* phones: the feature cards drift slowly while the features are on screen; a finger takes over and they drift on after a pause */
  useEffect(() => {
    const list = featureListRef.current;
    if (!list || !showFeatures) return;
    const phone = window.matchMedia(PHONE_QUERY);
    const reduced = window.matchMedia(REDUCED_QUERY);
    const SPEED = 22;
    let frame = 0;
    let last = performance.now();
    let position = list.scrollLeft;
    let direction = 1;
    let heldUntil = 0;
    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (now < heldUntil || list.matches(":focus-within")) {
        delete list.dataset.drift;
        position = list.scrollLeft;
        return;
      }
      const max = list.scrollWidth - list.clientWidth;
      if (max <= 0) return;
      if (!list.hasAttribute("data-drift")) list.dataset.drift = "";
      position += direction * SPEED * dt;
      if (position >= max) direction = -1;
      if (position <= 0) direction = 1;
      position = Math.min(max, Math.max(0, position));
      list.scrollLeft = position;
    };
    const hold = () => {
      heldUntil = performance.now() + 4000;
    };
    const syncDrift = () => {
      window.cancelAnimationFrame(frame);
      delete list.dataset.drift;
      if (!phone.matches) return;
      if (reduced.matches || document.hidden) return;
      position = list.scrollLeft;
      last = performance.now();
      frame = window.requestAnimationFrame(tick);
    };
    const events = ["pointerdown", "touchstart", "wheel", "focusin"] as const;
    events.forEach((name) => list.addEventListener(name, hold, { passive: true }));
    phone.addEventListener("change", syncDrift);
    reduced.addEventListener("change", syncDrift);
    document.addEventListener("visibilitychange", syncDrift);
    syncDrift();
    return () => {
      window.cancelAnimationFrame(frame);
      delete list.dataset.drift;
      phone.removeEventListener("change", syncDrift);
      reduced.removeEventListener("change", syncDrift);
      document.removeEventListener("visibilitychange", syncDrift);
      events.forEach((name) => list.removeEventListener(name, hold));
    };
  }, [showFeatures]);
  const captions = useMemo(
    () => [{ id: "start", label: story.start_label }, ...story.stages.map(({ id, label }) => ({ id, label }))],
    [story],
  );

  const scrollToStage = useCallback((stage: number) => {
    const root = rootRef.current;
    const slot = root?.querySelectorAll<HTMLElement>("[data-slot]")[stage];
    const stageRoot = root?.querySelector<HTMLElement>("[data-stage-root]");
    if (!root || !slot || !stageRoot) return;
    const stickyTop = parseFloat(getComputedStyle(stageRoot).top) || 0;
    const top = root.getBoundingClientRect().top + window.scrollY + slot.offsetTop - stickyTop;
    window.scrollTo({ top, behavior: window.matchMedia(REDUCED_QUERY).matches ? "auto" : "smooth" });
  }, []);

  /* Until the scene is ready (slow or failed chunk) the scroll slots pick the caption on screen. */
  useEffect(() => {
    const stageEl = rootRef.current?.querySelector<HTMLElement>("[data-stage-root]");
    const slots = [...(rootRef.current?.querySelectorAll("[data-slot]") ?? [])];
    const observer = new IntersectionObserver(
      (entries) => {
        if (stageEl?.hasAttribute("data-ready")) return observer.disconnect();
        const shown = entries.find((entry) => entry.isIntersecting);
        if (shown) setActive(slots.indexOf(shown.target));
      },
      /* a line across the middle of the screen: exactly one slot crosses it */
      { rootMargin: "-50% 0px -50% 0px" },
    );
    slots.forEach((slot) => observer.observe(slot));
    return () => observer.disconnect();
  }, []);

  /* Back lifts above the footer only while the footer is on screen (landing.module.css → .nextBack). */
  useEffect(() => {
    const stageEl = rootRef.current?.querySelector<HTMLElement>("[data-stage-root]");
    const footer = rootRef.current?.parentElement?.querySelector("footer");
    if (!stageEl || !footer) return;
    /* at rest on the last stage the footer touches the viewport edge, which already counts as
       intersecting; a few visible pixels mean the visitor is really scrolling it in */
    const observer = new IntersectionObserver(
      ([entry]) => {
        stageEl.dataset.footer = entry.intersectionRatio >= 0.05 ? "in" : "out";
      },
      { threshold: [0, 0.05] },
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (openFeature !== null) return;
    const opener = openerRef.current;
    openerRef.current = null;
    const current = document.activeElement;
    const lost = !current || current === document.body || document.getElementById(CARD_ID)?.contains(current);
    if (opener?.isConnected && lost) opener.focus({ preventScroll: true });
  }, [openFeature]);

  useEffect(() => {
    if (openFeature === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenFeature(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openFeature]);

  /* Faded captions are inert, so this fires for the caption on screen; the rail reaches the other stages. */
  const onCaptionFocus = (stage: number) => {
    if (stage !== active) scrollToStage(stage);
  };

  const feature = openFeature === null ? null : features.items[openFeature];

  return (
    <section ref={rootRef} className={styles.story} aria-label={story.aria_label}>
      <div className={styles.stage} data-stage-root data-stage="0" data-layout="wide" data-simple={simple || undefined}>
        <nav className={styles.rail} aria-label={story.rail_label} data-rail>
          <ol>
            {captions.map((caption, index) => (
              <li key={caption.id} className={index === active ? styles.railOn : undefined}>
                <button
                  type="button"
                  aria-label={caption.label}
                  aria-current={index === active ? "step" : undefined}
                  onClick={() => scrollToStage(index)}
                >
                  <span>{caption.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <LandingScene
          rootRef={rootRef}
          features={features}
          locale={locale}
          openFeature={openFeature}
          setOpenFeature={setOpenFeature}
          setActive={setActive}
        />
        <div className={styles.veil} data-veil aria-hidden="true" />
        <div className={styles.captions}>
          {captions.map((caption, index) => {
            const onFocus = () => onCaptionFocus(index);
            if (caption.id === "start") {
              return (
                <article
                  key="start"
                  className={`${styles.caption} ${styles.captionStart}`}
                  data-caption
                  data-on={active === index || undefined}
                  data-stage="start"
                  data-crossfade
                  onFocus={onFocus}
                >
                  <h1 className={styles.title}>
                    {hero.title.map((line) => (
                      <span key={line}>{line} </span>
                    ))}
                    <span>
                      {hero.title_prefix} <RotatingWord words={hero.rotating_words} paused={active !== 0} />
                    </span>{" "}
                    <span>{hero.title_suffix}</span>
                  </h1>
                  <p className={styles.lead}>{hero.lead}</p>
                  <div className={styles.actions}>
                    <Link href="/login?mode=signup" className={`${styles.button} ${styles.buttonPrimary}`}>
                      {hero.primary_action}
                    </Link>
                    <Link href="/resume" className={styles.button}>
                      {hero.secondary_action}
                    </Link>
                  </div>
                  <p className={styles.free}>{hero.free_note}</p>
                </article>
              );
            }
            const stage = story.stages[index - 1];
            const article = (
              <article key={stage.id} className={styles.caption} data-caption data-on={active === index || undefined} data-stage={stage.id} data-crossfade onFocus={onFocus}>
                <h2 className={styles.title}>{stage.title}</h2>
                <p className={styles.lead}>{stage.body}</p>
                {stage.id === "feats" ? (
                  <ul ref={featureListRef} className={styles.featureList} aria-label={features.list_label}>
                    {features.items.map((item, featureIndex) => (
                      <li key={item.title}>
                        <button
                          type="button"
                          className={styles.featureButton}
                          data-feature={featureIndex}
                          aria-expanded={openFeature === featureIndex}
                          aria-controls={CARD_ID}
                          onClick={(event) => {
                            openerRef.current = event.currentTarget;
                            setOpenFeature(openFeature === featureIndex ? null : featureIndex);
                          }}
                        >
                          <b>{item.title}</b>
                          <span>{item.tag}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {stage.id === "go" ? (
                  <>
                    <p className={styles.formats} aria-label={story.formats_label}>
                      {FORMATS.map((format) => (
                        <span key={format}>{format}</span>
                      ))}
                    </p>
                    <div className={styles.actions}>
                      <Link href="/login?mode=signup" className={`${styles.button} ${styles.buttonPrimary}`}>
                        {cta.primary_action}
                      </Link>
                    </div>
                    <p className={styles.free}>{hero.free_note}</p>
                  </>
                ) : null}
              </article>
            );
            if (stage.id !== "history") return article;
            return [
              article,
              <ol key="dates" className={styles.history} data-history aria-label={stage.label}>
                {[...story.scene.snapshots].reverse().map((date, i, dates) => (
                  <li key={date}>
                    <b>{date}</b>
                    {i === dates.length - 1 ? story.scene.published : story.scene.saved}
                    <i aria-hidden="true" />
                  </li>
                ))}
              </ol>,
            ];
          })}
        </div>

        <article id={CARD_ID} className={styles.featureCard} data-feature-card hidden={!feature} aria-live="polite">
          {feature ? (
            <>
              <button type="button" className={styles.iconButton} aria-label={features.close} onClick={() => setOpenFeature(null)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              <p className={styles.tag}>{feature.tag}</p>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </>
          ) : null}
        </article>

        <ShortWindowScreen copy={story.short_screen} locale={locale} onSimplify={simplify} />
        <button
          type="button"
          className={`${styles.next} ${last ? styles.nextBack : ""}`}
          onClick={() => scrollToStage(last ? 0 : active + 1)}
        >
          <svg className={styles.nextRing} aria-hidden="true">
            <rect pathLength={1} />
          </svg>
          <span>{last ? story.back : story.next}</span>
          <svg className={styles.nextIcon} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        <button type="button" className={styles.faqButton} data-faq-open>
          {story.faq}
        </button>
      </div>
      {/* Scroll slots: one per stage. Snap points, and the distances the scroll position is measured in. */}
      {captions.map(({ id }) => (
        <span key={id} className={styles.slot} data-slot aria-hidden="true" />
      ))}
    </section>
  );
}
