"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import type { AppDictionary } from "../../i18n/types";
import {
  AT,
  INTRO_SECONDS,
  STAGE_COUNT,
  applyMotion,
  airSway,
  buildScene,
  captionOpacity,
  clamp,
  feelAir,
  entryInk,
  pickTiming,
  PAPER,
  lerp,
  fogAt,
  follow,
  FOLLOW,
  paceAt,
  matrix3d,
  objectMatrix,
  placeBrowserFrame,
  pressFramed,
  pressedPose,
  tugToward,
  turnToward,
  samplePose,
  smooth,
  toScreen,
  viewAt,
  worldMatrix,
  type Clock,
  type Scene,
  type Thing,
  type Vec3,
  type View,
} from "./scene-model";
import { VERSION_PICKS } from "./scene-cv";
import { BASE, DEPTH_OF, K, SceneBox } from "./scene-faces";
import styles from "../../landing.module.css";

type Props = {
  rootRef: RefObject<HTMLElement | null>;
  locale: string;
  features: AppDictionary["landing"]["features"];
  openFeature: number | null;
  setOpenFeature: (index: number | null) => void;
  setActive: (index: number) => void;
};

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
/* the share of lp-trace-frame (landing.module.css) during which the window is whole: drawn by 23%, erasing from 64% */
const WHOLE_FROM = 0.23;
const WHOLE_UNTIL = 0.64;
/** how close to a stage the timeline counts as resting there */
const SETTLED = 0.002;

type Layout = "wide" | "stacked" | "side";

function layoutFor(width: number, height: number): Layout {
  if (window.innerWidth <= window.innerHeight) return "stacked";
  /* any short landscape window, phone or computer: the wide layout needs more than 560px of height */
  if (window.innerHeight <= 560 && width >= height) return "side";
  return window.innerWidth <= 767 ? "stacked" : "wide";
}

const PHONE_QUERY = "(max-width: 767px), (orientation: landscape) and (max-height: 560px)";

export default function LandingScene({ rootRef, locale, features, openFeature, setOpenFeature, setActive }: Props) {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE_QUERY).matches);
  const featureCount = features.items.length;
  const objects = useMemo(() => buildScene(false, phone, featureCount), [phone, featureCount]);
  const openRef = useRef<number | null>(null);

  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const resize = () => setPhone(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);

  useEffect(() => {
    openRef.current = openFeature;
  }, [openFeature]);

  /*
   * The frame loop (ADR 0026, amended for #290): the page snaps stage by stage, the timeline position
   * follows the scroll as the mockup's does (slower in SLOW_SEGMENTS), and every frame poses the scene there.
   * The loop sleeps once a stage has settled and nothing restless is on screen, off screen,
   * and on a hidden tab. Row geometry is cached outside the frame loop.
   */
  useEffect(() => {
    const root = rootRef.current;
    const stageEl = root?.querySelector<HTMLElement>("[data-stage-root]");
    const veilEl = root?.querySelector<HTMLElement>("[data-veil]");
    const lens = root?.querySelector<HTMLElement>("[data-lens]");
    const world = root?.querySelector<HTMLElement>("[data-world]");
    const card = root?.querySelector<HTMLElement>("[data-feature-card]");
    const nextEl = root?.querySelector<HTMLElement>("[data-next]");
    const railEl = root?.querySelector<HTMLElement>("[data-rail]");
    if (!root || !stageEl || !veilEl || !lens || !world || !card || !nextEl || !railEl) return;

    type Box = {
      el: HTMLElement;
      last: Record<string, string>;
    };
    const boxes = new Map<string, Box>();
    root.querySelectorAll<HTMLElement>("[data-obj]").forEach((el) => {
      boxes.set(el.dataset.obj as string, { el, last: {} });
    });
    // The exported PNG crops are also the landing targets for the flying strips.
    const print = boxes.get("sheet-0")!.el;
    const rows = VERSION_PICKS.fe.picks.map((id) => ({
      el: print.querySelector<HTMLElement>(`[data-entry="${id}"]`),
      x: 0, y: 0, width: 0, ink: "", flash: "",
    }));
    function measureRows() {
      for (const row of rows) {
        const el = row.el;
        if (!el) continue;
        let x = el.offsetWidth / 2;
        let y = el.offsetHeight / 2;
        for (let parent: HTMLElement | null = el; parent && parent !== print; parent = parent.offsetParent as HTMLElement | null) {
          x += parent.offsetLeft;
          y += parent.offsetTop;
        }
        row.x = (x / BASE.sheet[0] - 0.5) * PAPER[0];
        row.y = (0.5 - y / BASE.sheet[1]) * PAPER[1];
        row.width = (el.offsetWidth / BASE.sheet[0]) * PAPER[0];
      }
    }

    function assemble() {
      const page = scene.sheets[0].pose;
      if (page.alpha <= 0) return;
      scene.picks.forEach(({ pose }, index) => {
        const row = rows[index];
        if (!row.el) {
          pose.alpha = 0;
          return;
        }
        const { fly, land } = pickTiming(index);
        const ink = entryInk(index, clock.progress);
        const opacity = fixed(ink);
        const flash = fixed(ink * (1 - smooth((clock.progress - land - 0.06) / 0.07)));
        if (row.ink !== opacity) {
          row.el.style.opacity = opacity;
          row.ink = opacity;
        }
        if (row.flash !== flash) {
          row.el.style.setProperty("--flash", flash);
          row.flash = flash;
        }
        if (pose.alpha <= 0 || clock.progress < fly) return;
        const align = smooth((clock.progress - fly) / (land - fly));
        pose.position[0] += row.x * align;
        pose.position[1] = lerp(pose.position[1], page.position[1] + row.y, align);
        pose.size[0] = lerp(pose.size[0], row.width, align);
        pose.size[1] = lerp(pose.size[1], Math.min(row.width / 5, 0.34), align);
      });
    }

    const captionEls = [...root.querySelectorAll<HTMLElement>("[data-caption]")];
    const historyList = root.querySelector<HTMLOListElement>("[data-history]")!;
    const dates = [...historyList.querySelectorAll("li")];
    const slots = root.querySelectorAll<HTMLElement>("[data-slot]");

    const reduced = window.matchMedia(REDUCED_QUERY);
    const clock: Clock = { time: 0, intro: 1, progress: 0, orbitFlow: 1 };
    let scene: Scene = objects;
    stageEl.toggleAttribute("data-lite", phone);
    let lensOffset = 0;
    let layout: Layout | undefined;
    let width = 0;
    let lastCamera = "";
    let height = 0;
    let stageWidth = 0;
    let stageHeight = 0;
    let scrollOrigin = 0;
    let slotHeight = 1;
    let target = 0;
    let frame = 0;
    let last = 0;
    let running = false;
    let inView = true;
    let shownStage = -1;
    let hovered = -1;
    let trace = "";
    let drawing: CSSAnimation | undefined;
    let pressing = false;
    let fade = 0;
    let pendingStage: number | null = null;
    let captions: { reach: number; right: number }[] = [];
    let railBottom = 0;
    let railLeft = 0;
    let footerLift = 0;
    let cardSize = { open: null as number | null, w: 0, h: 0 };
    const pointer = { x: 0, y: 0 };
    const gaze = { x: 0, y: 0 };
    /* Start: a CV held with the mouse; the CVs turn toward the pointer (client px) while it is held */
    const grab = { held: false, tug: 0, x: 0, y: 0 };

    const fixed = (value: number) => String(Number(value.toFixed(3)));
    function setFade(el: HTMLElement, opacity: number) {
      const value = fixed(opacity);
      if (el.style.opacity !== value) el.style.opacity = value;
      const inert = opacity <= 0.5;
      if (el.inert !== inert) el.inert = inert;
      if (value === "0" && el.style.transform) el.style.transform = "";
      return value !== "0";
    }

    const set = (box: Box, name: string, value: string) => {
      if (box.last[name] === value) return;
      box.last[name] = value;
      if (name === "transform") box.el.style.transform = value;
      else if (name === "opacity") box.el.style.opacity = value;
      else box.el.style.setProperty(name, value);
    };

    /* Cache untransformed caption and navigation bounds after layout and font changes. */
    function measureLayout() {
      stageWidth = stageEl!.clientWidth;
      stageHeight = stageEl!.clientHeight;
      const stickyTop = parseFloat(getComputedStyle(stageEl!).top) || 0;
      scrollOrigin = root!.getBoundingClientRect().top + window.scrollY - stickyTop;
      slotHeight = Math.max(1, slots.length > 1 ? slots[1].offsetTop - slots[0].offsetTop : window.innerHeight);
      measureRows();
      captions = captionEls.map((el) => ({
        reach: el.offsetHeight + (parseFloat(getComputedStyle(el).bottom) || 0),
        right: el.offsetLeft + el.offsetWidth,
      }));
      railBottom = railEl!.offsetTop + railEl!.offsetHeight;
      railLeft = railEl!.offsetLeft > stageWidth / 2 ? railEl!.offsetLeft : stageWidth;
    }

    function fit() {
      if (!stageWidth || !stageHeight) return false;
      const nextLayout = layoutFor(stageWidth, stageHeight);
      let top = 0;
      let bandHeight = stageHeight;
      if (nextLayout === "stacked") {
        /* as in the mockup: the band above the text of the stages on either side, eased between them */
        const i = Math.min(captions.length - 2, Math.floor(clock.progress));
        const reach = lerp(captions[i].reach, captions[i + 1].reach, smooth(clock.progress - i));
        top = railBottom + 6;
        bandHeight = Math.round(Math.max(1, stageHeight - reach - footerLift - 14 - top));
        veilEl!.style.transform = `translateY(${Math.round(stageHeight - reach - footerLift - 10)}px)`;
      }
      // Move the centre of projection without resizing the lens or laying out its subtree.
      lensOffset = top + (bandHeight - stageHeight) / 2;
      const narrow = stageWidth / stageHeight < 0.8;
      if (narrow !== scene.narrow) scene = buildScene(narrow, phone, featureCount);
      if (nextLayout !== layout) {
        layout = nextLayout;
        stageEl!.dataset.layout = layout;
      }
      width = stageWidth;
      height = bandHeight;
      return true;
    }

    function measureTarget() {
      const scroll = window.scrollY - scrollOrigin;
      // Only give up space when the footer actually scrolls over the pinned phone stage.
      footerLift = phone && layout === "stacked" ? Math.max(0, scroll - AT.go * slotHeight) : 0;
      return clamp(scroll / slotHeight, 0, STAGE_COUNT - 1);
    }

    function paintHistory(view: View) {
      const distance = clock.progress - AT.history;
      // Fade before the feature carousel folds the pages back together.
      if (!setFade(historyList, smooth(1 - Math.abs(distance) / (distance > 0 ? 0.21 : 0.34)))) return;
      const points = [scene.snaps[1], scene.snaps[0], scene.sheets[0]].map(({ pose }) => {
        const [x, y, z] = pose.position;
        return toScreen(view, width, height, x + pose.size[0] / 2, y + pose.size[1] * 0.36, z)!;
      });
      // Dates sit right of the cascade: a leader to an older page stays above the newer ones.
      const axis = Math.round(Math.max(...points.map(([x]) => x)) + 20);
      const top = (stageHeight - height) / 2 + lensOffset;
      dates.forEach((date, index) => {
        const [x, y] = points[index];
        const next = points[index + 1];
        date.style.transform = `translate(${axis}px, ${Math.round(top + y)}px)`;
        date.style.setProperty("--leader", String(axis - Math.round(x)));
        if (next) date.style.setProperty("--step", String(Math.round(next[1]) - Math.round(y)));
      });
    }

    function paintThing(thing: Thing, view: View) {
      const box = boxes.get(thing.key);
      if (!box) return;
      const pose = pressedPose(thing);
      const visible = pose.alpha > 0.012;
      set(box, "opacity", visible ? fixed(pose.alpha) : "0");
      if (!visible) return;
      const base: Vec3 = [BASE[thing.kind][0], BASE[thing.kind][1], DEPTH_OF[thing.kind] * K];
      set(box, "transform", matrix3d(objectMatrix(pose, base, K, scene.lite ? undefined : airSway(thing))));
      if (!scene.lite && thing.sheet) {
        const haze = fogAt(view, pose.position, pose.dim, thing.haze);
        set(box, "--fog", fixed(Math.round(Math.max(0, haze - 0.07) * 32) / 32));
      }
      if (thing.flat !== undefined) {
        const pressed = thing.flat > 0.5 ? "1" : "";
        if (box.last.pressed !== pressed) {
          box.last.pressed = pressed;
          box.el.toggleAttribute("data-pressed", pressed === "1");
        }
      }
      if (thing.kind === "card") {
        set(box, "--edge", pose.edges > 0.5 ? "1" : "0");
        set(box, "--sel", pose.selected > 0.5 ? "1" : "0");
      } else if (thing.kind === "tile") {
        const lit = thing.index === hovered || thing.index === openRef.current;
        set(box, "--edge", lit ? "1" : "0");
        set(box, "--fog", fixed(fogAt(view, pose.position, pose.dim, thing.haze)));
      }
    }

    /* 1 while the browser window stands whole round its sheet, read from the CSS animation that draws it */
    function windowWhole() {
      if (trace !== "cycle" && trace !== "once") return 0;
      if (!drawing || drawing.playState === "idle") {
        drawing = boxes
          .get("frame")
          ?.el.getAnimations({ subtree: true })
          .find((a): a is CSSAnimation => a instanceof CSSAnimation && /lp-trace-(frame|once)/.test(a.animationName));
      }
      /* reduced motion draws the window whole, without an animation */
      if (!drawing) return 1;
      const share = drawing.effect?.getComputedTiming().progress ?? 0;
      if (trace === "once") return share >= 1 ? 1 : 0;
      return share >= WHOLE_FROM && share < WHOLE_UNTIL ? 1 : 0;
    }

    function lookAtPointer(thing: Thing, view: View, stageBox: DOMRect) {
      const point = toScreen(view, width, height, ...thing.pose.position);
      if (!point) return;
      const top = stageBox.top + (stageHeight - height) / 2 + lensOffset;
      turnToward(thing.pose, [(grab.x - stageBox.left - point[0]) / height, (grab.y - top - point[1]) / height], grab.tug);
    }

    function render(dt: number) {
      const stageBox = grab.tug ? stageEl!.getBoundingClientRect() : null;
      if (!fit()) return;
      clock.time += dt;
      const view = viewAt(scene, clock.progress, width, height, gaze, layout === "stacked", { captions, railLeft });
      const camera = matrix3d(worldMatrix(view, K));
      if (camera !== lastCamera) {
        world!.style.transform = camera;
        lastCamera = camera;
      }
      const perspective = `${view.focal.toFixed(1)}px`;
      if (lens!.style.perspective !== perspective) lens!.style.perspective = perspective;
      const x = view.shiftX * width * 0.5;
      const y = lensOffset - view.shiftY * height * 0.5;
      lens!.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      const held = hovered >= 0 || openRef.current !== null;
      clock.orbitFlow += ((held ? 0 : 1) - clock.orbitFlow) * (1 - Math.exp(-dt * 9));
      scene.things.forEach((thing) => {
        if (thing.kind === "frame") return;
        samplePose(thing, clock.progress);
        if (thing.pose.alpha <= 0) {
          if (thing.lastPosition) {
            thing.lastPosition = undefined;
            thing.airSpeed.fill(0);
            thing.air.fill(0);
          }
          return;
        }
        applyMotion(thing, dt, clock);
        if (stageBox && thing.kind === "card") lookAtPointer(thing, view, stageBox);
        if (thing.sheet && !scene.lite) feelAir(thing, dt);
      });
      assemble();
      let nextTrace: string = placeBrowserFrame(scene, clock.progress);
      /* the window is drawn only once the CV has come to rest in the middle (CSS then waits one more second) */
      if (nextTrace === "cycle" && Math.abs(clock.progress - AT.livecv) > SETTLED) nextTrace = "wait";
      if (scene.lite && nextTrace === "cycle") nextTrace = "once";
      if (nextTrace !== trace) {
        trace = nextTrace;
        drawing = undefined;
        boxes.get("frame")?.el.setAttribute("data-trace", trace);
      }
      const whole = windowWhole();
      pressing = pressFramed(scene, clock.progress, whole, dt) || (trace === "once" && !whole);
      scene.things.forEach((thing) => paintThing(thing, view));
      paintHistory(view);

      /* the open feature card grows out of its tile and stays on it */
      const open = openRef.current;
      const tile = open === null ? undefined : scene.tiles[open];
      if (tile) {
        const centre = toScreen(view, width, height, ...tile.pose.position);
        if (centre) {
          if (cardSize.open !== open) cardSize = { open, w: card!.offsetWidth, h: card!.offsetHeight };
          const left = clamp(centre[0] - cardSize.w / 2, 16, width - cardSize.w - 16);
          const top = clamp(centre[1] - cardSize.h / 2, 16, height - cardSize.h - 16);
          card!.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`;
        }
      }

      /* captions fade and travel with the timeline. The first one is never held back for the opening
         vortex: DESIGN.md → Motion keeps hero copy and CTAs visible while only the scene animates. */
      const travel = layout === "wide" ? Math.min(150, height * 0.2) : Math.min(64, stageHeight * 0.09);
      captionEls.forEach((el, index) => {
        const opacity = captionOpacity(clock.progress, index, scene.lite);
        if (!setFade(el, opacity)) return;
        const offset = reduced.matches ? 0 : clamp((index - clock.progress) * 2.3, -1, 1) * travel;
        el.style.transform = `translate3d(0, ${(offset - footerLift).toFixed(1)}px, 0)`;
      });
      const stage = Math.round(clock.progress);
      if (stage !== shownStage) {
        shownStage = stage;
        stageEl!.dataset.stage = String(stage);
        setActive(stage);
        if (stage !== AT.feats) setOpenFeature(null);
      }
    }

    /* motion that keeps going while a stage rests: drift, orbits, the vortex, the air settling */
    function restless() {
      const stage = Math.round(clock.progress);
      const airMoving = !scene.lite && scene.things.some(({ airSpeed }) =>
        Math.abs(airSpeed[0]) + Math.abs(airSpeed[1]) + Math.abs(airSpeed[2]) > 0.002
      );
      return (
        clock.progress !== target ||
        clock.intro < 1 ||
        (!scene.lite && (stage === AT.start || stage === AT.livecv)) ||
        (stage === AT.feats && scene.tiles.length > 0) ||
        airMoving ||
        pressing ||
        grab.held ||
        grab.tug > 0 ||
        Math.abs(gaze.x - pointer.x) + Math.abs(gaze.y - pointer.y) > 0.001
      );
    }

    function tick(now: number) {
      if (!running) return;
      // The first frame timestamp can precede performance.now() in the scroll event that woke us.
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      target = measureTarget();
      clock.progress = follow(clock.progress, target, dt, FOLLOW * paceAt(clock.progress, target, scene.lite));
      clock.intro = clamp(clock.intro + dt / INTRO_SECONDS);
      gaze.x += (pointer.x - gaze.x) * 0.05;
      gaze.y += (pointer.y - gaze.y) * 0.05;
      grab.tug = tugToward(grab.tug, grab.held, dt);
      render(dt);
      if (restless()) frame = window.requestAnimationFrame(tick);
      else running = false;
    }

    /* reduced motion: a static frame per stage and a crossfade between them */
    function stillFrame(force = false) {
      const next = Math.round(measureTarget());
      if (!force && next === pendingStage) return;
      window.clearTimeout(fade);
      pendingStage = null;
      if (next === clock.progress && shownStage >= 0) {
        if (force || next === AT.go) render(0);
        lens!.style.opacity = "";
        return;
      }
      pendingStage = next;
      lens!.style.opacity = "0";
      fade = window.setTimeout(() => {
        pendingStage = null;
        clock.progress = next;
        clock.intro = 1;
        render(0);
        lens!.style.opacity = "";
      }, shownStage < 0 ? 0 : 200);
    }

    function wake() {
      if (!inView || document.hidden) return;
      if (reduced.matches) {
        stillFrame();
        return;
      }
      if (running) return;
      running = true;
      last = performance.now();
      frame = window.requestAnimationFrame(tick);
    }

    /* Traced outlines pause with the frame loop off screen and on a hidden tab. */
    const idle = () => {
      stageEl.dataset.idle = inView && !document.hidden ? "run" : "paused";
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      idle();
      if (inView) wake();
      else {
        running = false;
        window.cancelAnimationFrame(frame);
      }
    });
    observer.observe(stageEl);

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = stageEl.getBoundingClientRect();
      pointer.x = (event.clientX - rect.left) / rect.width - 0.5;
      pointer.y = (event.clientY - rect.top) / rect.height - 0.5;
      const tileEl = (event.target as HTMLElement).closest<HTMLElement>("[data-tile]");
      hovered = tileEl && stageEl.dataset.stage === String(AT.feats) ? Number(tileEl.dataset.tile) : -1;
      if (!grab.held) stageEl.dataset.pointing = hovered >= 0 ? "tile" : "";
      wake();
    };
    /* Start: press on a CV and drag; letting go (or losing the pointer) lets the CVs turn back */
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "touch" || event.button !== 0 || reduced.matches) return;
      if (stageEl.dataset.stage !== String(AT.start)) return;
      if (!(event.target as HTMLElement).closest('[data-kind="card"]')) return;
      event.preventDefault();
      stageEl.setPointerCapture(event.pointerId);
      grab.held = true;
      grab.x = event.clientX;
      grab.y = event.clientY;
      stageEl.dataset.pointing = "grab";
      wake();
    };
    const onGrabMove = (event: PointerEvent) => {
      if (!grab.held) return;
      grab.x = event.clientX;
      grab.y = event.clientY;
    };
    const onLetGo = () => {
      if (!grab.held) return;
      grab.held = false;
      stageEl.dataset.pointing = "";
      wake();
    };
    const onPointerLeave = () => {
      pointer.x = 0;
      pointer.y = 0;
      hovered = -1;
      wake();
    };
    const onVisibility = () => {
      idle();
      if (document.hidden) running = false;
      else wake();
    };
    /* reduced motion switched on in an open tab: the loop stops now and the still frame takes over */
    const onMotion = () => {
      drawing = undefined;
      window.clearTimeout(fade);
      pendingStage = null;
      clock.intro = 1;
      lens!.style.opacity = "";
      if (!reduced.matches) return onLayout();
      running = false;
      window.cancelAnimationFrame(frame);
      stillFrame(true);
    };
    const onLayout = () => {
      measureLayout();
      cardSize = { open: null, w: 0, h: 0 };
      if (reduced.matches) stillFrame(true);
      else {
        render(0);
        wake();
      }
    };

    measureLayout();
    fit();
    target = measureTarget();
    clock.progress = Math.round(target * 1000) / 1000;
    clock.intro = reduced.matches || stageEl.hasAttribute("data-ready") || clock.progress > 0.5 ? 1 : 0;
    render(0);
    nextEl.style.opacity = "1";
    stageEl.dataset.ready = "";
    wake();

    // A window resize can fire before the media queries and viewport units have settled.
    const sizes = new ResizeObserver(onLayout);
    sizes.observe(stageEl);
    captionEls.forEach((el) => sizes.observe(el));
    window.addEventListener("scroll", wake, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    stageEl.addEventListener("pointermove", onPointerMove, { passive: true });
    stageEl.addEventListener("pointerleave", onPointerLeave);
    stageEl.addEventListener("pointerdown", onPointerDown);
    stageEl.addEventListener("pointermove", onGrabMove, { passive: true });
    stageEl.addEventListener("pointerup", onLetGo);
    stageEl.addEventListener("pointercancel", onLetGo);
    stageEl.addEventListener("lostpointercapture", onLetGo);
    reduced.addEventListener("change", onMotion);
    /* fonts can settle after this effect was torn down (React runs it twice in development): a late call must not start a second loop */
    let disposed = false;
    document.fonts?.ready.then(() => !disposed && onLayout()).catch(() => undefined);

    return () => {
      disposed = true;
      running = false;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(fade);
      observer.disconnect();
      sizes.disconnect();
      window.removeEventListener("scroll", wake);
      document.removeEventListener("visibilitychange", onVisibility);
      stageEl.removeEventListener("pointermove", onPointerMove);
      stageEl.removeEventListener("pointerleave", onPointerLeave);
      stageEl.removeEventListener("pointerdown", onPointerDown);
      stageEl.removeEventListener("pointermove", onGrabMove);
      stageEl.removeEventListener("pointerup", onLetGo);
      stageEl.removeEventListener("pointercancel", onLetGo);
      stageEl.removeEventListener("lostpointercapture", onLetGo);
      reduced.removeEventListener("change", onMotion);
    };
  }, [locale, featureCount, objects, phone, rootRef, setActive, setOpenFeature]);

  const onSceneClick = (event: MouseEvent) => {
    const tile = (event.target as HTMLElement).closest<HTMLElement>("[data-tile]");
    setOpenFeature(tile ? Number(tile.dataset.tile) : null);
  };

  return (
    <div className={styles.lens} data-lens data-crossfade>
      <div className={styles.world} data-world data-scene aria-hidden="true" onClick={onSceneClick}>
        <div className={styles.floor} data-floor>
          <i className={styles.gridPlane} />
        </div>
        {objects.things.map((thing) => (
          <SceneBox
            key={thing.key}
            thing={thing}
            paperLocale={locale}
            feature={thing.kind === "tile" ? features.items[thing.index] : undefined}
          />
        ))}
      </div>
    </div>
  );
}
