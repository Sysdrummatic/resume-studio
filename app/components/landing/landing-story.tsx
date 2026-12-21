"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "../localized-link";
import RotatingWord from "../rotating-word";
import type { AppDictionary } from "../../i18n/types";
import {
  AT,
  INTRO_SECONDS,
  LAST_SLOT,
  STAGE_COUNT,
  applyMotion,
  airSway,
  buildLabels,
  buildScene,
  clamp,
  distanceFrom,
  faceLight,
  feelAir,
  paperBend,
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
  type LabelSpec,
  type Scene,
  type Thing,
  type Vec3,
  type View,
} from "./scene-model";
import { VERSION_PICKS, versionPath, type SceneCv } from "./scene-cv";
import ShortWindowScreen from "./short-window-screen";
import { BASE, DEPTH_OF, FACES, FORMATS, K, SceneBox } from "./scene-faces";
import styles from "../../landing.module.css";

type Landing = AppDictionary["landing"];
type Props = Pick<Landing, "hero" | "story" | "features" | "cta"> & {
  cv: SceneCv;
  locale: string;
};

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
/* the share of lp-trace-frame (landing.module.css) during which the window is whole: drawn by 23%, erased by 87% */
const WHOLE_FROM = 0.23;
const WHOLE_UNTIL = 0.87;
const CAPTION_TRAVEL = 46;
const FLOOR_Y = -3.6;
const CARD_ID = "lp-feature-card";
/** how close to a stage the timeline counts as resting there */
const SETTLED = 0.002;


type Layout = "wide" | "stacked" | "side";

function layoutFor(width: number, height: number): Layout {
  if (window.innerWidth <= window.innerHeight) return "stacked";
  /* any short landscape window, phone or computer: the wide layout needs more than 560px of height */
  if (window.innerHeight <= 560 && width >= height) return "side";
  return window.innerWidth <= 767 ? "stacked" : "wide";
}


/* the floor: the mockup's grid of lines, laid flat under the scene */
const GRID_LINES = Array.from({ length: 25 }, (_, i) => -24 + i * 2);
/* dust: seeded, so the server and the client place it the same way */
const DUST = (() => {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 70 }, () => ({
    x: (random() - 0.5) * 30,
    y: (random() - 0.5) * 16,
    z: (random() - 0.5) * 26 - 4,
    size: 0.4 + random() * 1.2,
  }));
})();

export default function LandingStory({ hero, story, features, cta, cv, locale }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [openFeature, setOpenFeature] = useState<number | null>(null);
  const [simple, setSimple] = useState(false);
  const simplify = useCallback(() => setSimple(true), []);
  const featureListRef = useRef<HTMLUListElement>(null);
  /* the feature button that opened the card: it gets the focus back when the card closes */
  const openerRef = useRef<HTMLElement | null>(null);

  /* phones: the feature cards drift slowly while the features are on screen; a finger takes over and they drift on after a pause */
  useEffect(() => {
    const list = featureListRef.current;
    if (!list || active !== AT.feats) return;
    const phone = window.matchMedia("(max-width: 767px), (orientation: landscape) and (max-height: 560px)");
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
      position = clamp(position, 0, max);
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
  }, [active]);
  const openRef = useRef<number | null>(null);
  const featureCount = features.items.length;
  const captions = useMemo(
    () => [{ id: "start", label: story.start_label }, ...story.stages.map(({ id, label }) => ({ id, label }))],
    [story],
  );
  /* the server renders the desktop scene; phones hide what their scene leaves out */
  const superset = useMemo(() => buildScene(false, false, featureCount), [featureCount]);
  const labels = useMemo(() => buildLabels(false), []);
  const picked = superset.picks.length;
  const pickedText = (story.scene.picked[new Intl.PluralRules(locale).select(picked)] ?? story.scene.picked.other).replace("{count}", String(picked));

  const labelContent: Record<string, ReactNode> = {
    base: <b>{story.scene.base}</b>,
    picked: <b>{pickedText}</b>,
    "version-0": (
      <>
        <b>{versionPath("fe")}</b>PL, EN
      </>
    ),
    "version-1": (
      <>
        <b>{versionPath("pf")}</b>EN
      </>
    ),
    "version-2": (
      <>
        <b>{versionPath("ai")}</b>PL
      </>
    ),
    "snapshot-3": (
      <>
        <b>{story.scene.snapshots[0]}</b>
        {story.scene.published}
      </>
    ),
    "snapshot-2": (
      <>
        <b>{story.scene.snapshots[1]}</b>
        {story.scene.saved}
      </>
    ),
    "snapshot-1": (
      <>
        <b>{story.scene.snapshots[2]}</b>
        {story.scene.saved}
      </>
    ),
  };

  const scrollToStage = useCallback((stage: number) => {
    const root = rootRef.current;
    const slot = root?.querySelectorAll<HTMLElement>("[data-slot]")[stage];
    const stageRoot = root?.querySelector<HTMLElement>("[data-stage-root]");
    if (!root || !slot || !stageRoot) return;
    const stickyTop = parseFloat(getComputedStyle(stageRoot).top) || 0;
    const top = root.getBoundingClientRect().top + window.scrollY + slot.offsetTop - stickyTop;
    window.scrollTo({ top, behavior: window.matchMedia(REDUCED_QUERY).matches ? "auto" : "smooth" });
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
      faces: Array<{ el: HTMLElement; normal: Vec3; light: string }>;
      paperLayers?: Record<string, HTMLElement[]>;
      last: Record<string, string>;
    };
    const boxes = new Map<string, Box>();
    root.querySelectorAll<HTMLElement>("[data-obj]").forEach((el) => {
      const faces = [...el.querySelectorAll<HTMLElement>("[data-face]")].map((face) => ({
        el: face,
        normal: FACES.find((f) => f.name === face.dataset.face)?.normal ?? ([0, 0, 1] as Vec3),
        light: "",
      }));
      // Changing inherited properties on the entire sheet also restyles all its printed text.
      const margins = [...el.querySelectorAll<HTMLElement>("[data-margin]")];
      const light = el.querySelector<HTMLElement>("[data-paper-light]");
      const fog = el.querySelector<HTMLElement>("[data-paper-fog]");
      const paperLayers = light && fog ? {
        "--curl-top": margins.filter(node => node.dataset.margin === "top"),
        "--curl-bottom": margins.filter(node => node.dataset.margin === "bottom"),
        "--twist": margins,
        "--light": [...margins, light],
        "--fog": [...margins, fog],
        "--paper": [light],
      } : undefined;
      boxes.set(el.dataset.obj as string, { el, faces, paperLayers, last: {} });
    });
    // Cache untransformed row positions. A locale or font can change line wraps.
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

    const labelEls = new Map<string, HTMLElement>();
    root.querySelectorAll<HTMLElement>("[data-label]").forEach((el) => labelEls.set(el.dataset.label as string, el));
    const captionEls = [...root.querySelectorAll<HTMLElement>("[data-caption]")];
    const slots = root.querySelectorAll<HTMLElement>("[data-slot]");
    const dustEls = [...root.querySelectorAll<HTMLElement>("[data-dust]")];

    /* the static parts of the world: the floor grid and the dust */
    root.querySelectorAll<HTMLElement>("[data-grid-x]").forEach((el) => {
      el.style.transform = `translate3d(${Number(el.dataset.gridX) * K}px, ${-FLOOR_Y * K}px, ${-8 * K}px) rotateX(90deg)`;
    });
    root.querySelectorAll<HTMLElement>("[data-grid-z]").forEach((el) => {
      el.style.transform = `translate3d(0px, ${-FLOOR_Y * K}px, ${(Number(el.dataset.gridZ) * 0.9 - 8) * K}px) rotateX(90deg)`;
    });
    dustEls.forEach((el) => {
      const dot = DUST[Number(el.dataset.dust)];
      el.style.transform = `translate3d(${dot.x * K}px, ${-dot.y * K}px, ${dot.z * K}px) scale(${dot.size.toFixed(2)})`;
      el.style.animationDuration = `${(40 / (0.2 + dot.size * 0.25)).toFixed(1)}s`;
      el.style.animationDelay = `${(-dot.size * 37).toFixed(1)}s`;
    });

    const reduced = window.matchMedia(REDUCED_QUERY);
    const clock: Clock = { time: 0, intro: 1, progress: 0, orbitFlow: 1 };
    let scene: Scene = superset;
    let sceneLabels: LabelSpec[] = labels;
    let layout: Layout = "wide";
    let width = 0;
    let height = 0;
    let stageWidth = 0;
    let stageHeight = 0;
    let scrollOrigin = 0;
    let slotHeight = 1;
    let dustView: View | undefined;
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
    let cardSize = { open: null as number | null, w: 0, h: 0 };
    const labelWidths = new Map<string, number>();
    const pointer = { x: 0, y: 0 };
    const gaze = { x: 0, y: 0 };
    /* Start: a CV held with the mouse; the CVs turn toward the pointer (client px) while it is held */
    const grab = { held: false, tug: 0, x: 0, y: 0 };

    const fixed = (value: number) => String(Number(value.toFixed(3)));
    const set = (box: Box, name: string, value: string) => {
      if (box.last[name] === value) return;
      box.last[name] = value;
      if (name === "transform") box.el.style.transform = value;
      else if (name === "opacity") box.el.style.opacity = value;
      else if (box.paperLayers?.[name]) {
        for (const layer of box.paperLayers[name]) layer.style.setProperty(name, value);
      } else box.el.style.setProperty(name, value);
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
      labelEls.forEach((el, key) => labelWidths.set(key, el.offsetWidth));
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
        bandHeight = Math.round(Math.max(1, stageHeight - reach - 14 - top));
        const veil = `${Math.round(reach + 10)}px`;
        if (veilEl!.style.getPropertyValue("--veil") !== veil) veilEl!.style.setProperty("--veil", veil);
      }
      if (width !== stageWidth || height !== bandHeight || layout !== nextLayout) {
        lens!.style.top = `${top}px`;
        lens!.style.height = `${bandHeight}px`;
      }
      const narrow = stageWidth / stageHeight < 0.8;
      const lite = window.innerWidth <= 767 || nextLayout === "side";
      if (narrow !== scene.narrow || lite !== scene.lite) {
        scene = buildScene(narrow, lite, featureCount);
        sceneLabels = buildLabels(lite);
        const keys = new Set(scene.things.map((thing) => thing.key));
        boxes.forEach((box, key) => {
          box.el.hidden = !keys.has(key);
          box.last = {};
        });
      }
      if (nextLayout !== layout) {
        layout = nextLayout;
        stageEl!.dataset.layout = layout;
      }
      width = stageWidth;
      height = bandHeight;
      return true;
    }

    function measureTarget() {
      return clamp((window.scrollY - scrollOrigin) / slotHeight, 0, STAGE_COUNT - 1);
    }

    function paintThing(thing: Thing, view: View) {
      const box = boxes.get(thing.key);
      if (!box) return;
      const pose = pressedPose(thing);
      const visible = pose.alpha > 0.012;
      set(box, "opacity", visible ? fixed(pose.alpha) : "0");
      if (!visible) return;
      const size: Vec3 = [pose.size[0], pose.size[1], pose.size[2]];
      const base: Vec3 = [BASE[thing.kind][0], BASE[thing.kind][1], DEPTH_OF[thing.kind] * K];
      set(box, "transform", matrix3d(objectMatrix({ ...pose, size }, base, K, airSway(thing))));
      const lit = thing.kind === "tile" && (thing.index === hovered || thing.index === openRef.current);
      if (thing.sheet) {
        const bend = paperBend(thing);
        set(box, "--curl-top", fixed(bend.top));
        set(box, "--curl-bottom", fixed(bend.bottom));
        set(box, "--twist", fixed(bend.twist));
        set(box, "--flat", fixed(thing.flat ?? 0));
        /* past halfway the paper's torn edges, grain and shadow give way to a rigid tile */
        const pressed = (thing.flat ?? 0) > 0.5 ? "1" : "";
        if (box.last.pressed !== pressed) {
          box.last.pressed = pressed;
          box.el.toggleAttribute("data-pressed", pressed === "1");
        }
      }
      set(box, "--sel", fixed(pose.selected));
      set(box, "--paper", fixed(pose.texture));
      set(box, "--edge", fixed(lit ? 1 : pose.edges));
      set(box, "--fog", fixed(fogAt(view, pose.position, pose.dim, thing.haze)));
      box.faces.forEach((face) => {
        const shade = fixed(clamp((1 - faceLight(pose, face.normal)) * 0.75));
        if (face.light !== shade) {
          face.light = shade;
          if (box.paperLayers) set(box, "--light", shade);
          else face.el.style.setProperty("--light", shade);
        }
      });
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

    function lookAtPointer(thing: Thing, view: View, lensBox: DOMRect) {
      const point = toScreen(view, width, height, ...thing.pose.position);
      if (!point) return;
      turnToward(thing.pose, [(grab.x - lensBox.left - point[0]) / height, (grab.y - lensBox.top - point[1]) / height], grab.tug);
    }

    function updateDust(view: View) {
      const previous = dustView;
      if (previous && previous.fogNear === view.fogNear && previous.fogFar === view.fogFar &&
          view.eye.every((value, i) => value === previous.eye[i])) return;
      dustView = view;
      dustEls.forEach((el, index) => {
        const dot = DUST[index];
        const opacity = fixed(0.7 * (1 - fogAt(view, [dot.x, dot.y, dot.z], 1, 1)));
        if (el.style.opacity !== opacity) el.style.opacity = opacity;
      });
    }

    function render(dt: number) {
      if (!fit()) return;
      clock.time += dt;
      const view = viewAt(scene, clock.progress, width, height, gaze, layout === "stacked", { captions, railLeft });
      lens!.style.perspective = `${view.focal.toFixed(1)}px`;
      lens!.style.transform = `translate(${(view.shiftX * width * 0.5).toFixed(1)}px, ${(-view.shiftY * height * 0.5).toFixed(1)}px)`;
      world!.style.transform = matrix3d(worldMatrix(view, K));
      const held = hovered >= 0 || openRef.current !== null;
      clock.orbitFlow += ((held ? 0 : 1) - clock.orbitFlow) * (1 - Math.exp(-dt * 9));
      const lensBox = grab.tug ? lens!.getBoundingClientRect() : null;
      scene.things.forEach((thing) => {
        if (thing.kind === "frame") return;
        samplePose(thing, clock.progress);
        applyMotion(thing, dt, clock);
        if (lensBox && thing.kind === "card") lookAtPointer(thing, view, lensBox);
        if (thing.sheet) feelAir(thing, dt);
      });
      assemble();
      let nextTrace: string = placeBrowserFrame(scene, clock.progress);
      /* the window is drawn only once the CV has come to rest in the middle (CSS then waits one more second) */
      if (nextTrace === "cycle" && Math.abs(clock.progress - AT.livecv) > SETTLED) nextTrace = "wait";
      if (nextTrace !== trace) {
        trace = nextTrace;
        drawing = undefined;
        boxes.get("frame")?.el.setAttribute("data-trace", trace);
      }
      const whole = windowWhole();
      pressing = pressFramed(scene, clock.progress, whole, dt) || (trace === "once" && !whole);
      scene.things.forEach((thing) => paintThing(thing, view));
      updateDust(view);

      /* labels: a point beside an object, projected to the screen every frame */
      sceneLabels.forEach((label) => {
        const el = labelEls.get(label.key);
        const thing = scene[label.on[0]][label.on[1]];
        if (!el) return;
        if (!thing) {
          el.style.opacity = "0";
          return;
        }
        const pose = thing.pose;
        const yaw = pose.rotation[1];
        const [dx, dy, dz] = label.offset;
        const point = toScreen(
          view, width, height,
          pose.position[0] + dx * Math.cos(yaw) + dz * Math.sin(yaw),
          pose.position[1] + dy,
          pose.position[2] - dx * Math.sin(yaw) + dz * Math.cos(yaw),
        );
        const opacity =
          !point || (label.wideOnly && scene.lite)
            ? 0
            : clamp(1 - distanceFrom(clock.progress, label.from, label.to) * 2.6) * clamp(pose.alpha * 1.6);
        el.style.opacity = fixed(opacity);
        /* faded labels (the link among them) cannot be clicked or reached with Tab */
        el.inert = opacity <= 0.5;
        if (opacity && point) {
          let x = point[0];
          if (scene.lite || label.key === "picked") {
            const w = labelWidths.get(label.key) ?? 0;
            const share = label.anchor === "end" ? -1 : label.anchor === "above" || label.anchor === "middle" ? -0.5 : 0;
            const min = label.key === "picked" && layout === "wide" ? captions[AT.pick].right + 16 : 8;
            x = clamp(x + w * share, min, railLeft - w - 8) - w * share;
          }
          /* the labels sit inside the lens, which already carries the lens shift */
          x -= view.shiftX * width * 0.5;
          el.style.transform = `translate3d(${x.toFixed(1)}px, ${(point[1] + view.shiftY * height * 0.5).toFixed(1)}px, 0)`;
        }
      });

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
      captionEls.forEach((el, index) => {
        const opacity = clamp(1 - distanceFrom(clock.progress, index) * 2.3);
        el.style.opacity = fixed(opacity);
        el.style.transform = reduced.matches ? "" : `translate3d(0, ${((index - clock.progress) * CAPTION_TRAVEL).toFixed(1)}px, 0)`;
        /* a caption that has faded out is out of the Tab order too (the rail reaches every stage) */
        el.inert = opacity <= 0.5;
      });
      nextEl!.style.opacity = "1";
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
      const airMoving = scene.things.some((thing) => Math.abs(thing.airSpeed[0]) + Math.abs(thing.airSpeed[1]) + Math.abs(thing.airSpeed[2]) > 0.002);
      return (
        clock.progress !== target ||
        clock.intro < 1 ||
        stage === AT.start ||
        stage === AT.livecv ||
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
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      target = measureTarget();
      clock.progress = follow(clock.progress, target, dt, FOLLOW * paceAt(clock.progress, target));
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
        if (force) render(0);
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

    /* the CSS loops (dust, traced outlines) idle with the frame loop: off screen and on a hidden tab */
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
    clock.intro = reduced.matches || clock.progress > 0.5 ? 1 : 0;
    render(0);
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
  }, [cv, featureCount, labels, superset]);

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

  const onSceneClick = (event: MouseEvent) => {
    const tile = (event.target as HTMLElement).closest<HTMLElement>("[data-tile]");
    setOpenFeature(tile ? Number(tile.dataset.tile) : null);
  };

  /* Faded captions are inert, so this fires for the caption on screen; the rail reaches the other stages. */
  const onCaptionFocus = (stage: number) => {
    if (stage !== active) scrollToStage(stage);
  };

  const feature = openFeature === null ? null : features.items[openFeature];

  return (
    <section ref={rootRef} className={styles.story} aria-label={story.aria_label}>
      <div className={styles.stage} data-stage-root data-stage="0" data-layout="wide" data-simple={simple || undefined}>
        <div className={styles.lens} data-lens data-crossfade>
          <div className={styles.world} data-world data-scene aria-hidden="true" onClick={onSceneClick}>
            {GRID_LINES.map((g) => (
              <i key={`x${g}`} className={styles.gridZ} data-grid-x={g} />
            ))}
            {GRID_LINES.map((g) => (
              <i key={`z${g}`} className={styles.gridX} data-grid-z={g} />
            ))}
            {DUST.map((_, index) => (
              <i key={index} className={styles.dust} data-dust={index} />
            ))}
            {superset.things.map((thing) => (
              <SceneBox
                key={thing.key}
                thing={thing}
                paper
                cv={cv}
                feature={thing.kind === "tile" ? features.items[thing.index] : undefined}
              />
            ))}
          </div>
          <div className={styles.labels} aria-hidden="true">
            {labels.map((label) => (
              <div key={label.key} className={styles.label} data-label={label.key} data-anchor={label.anchor ?? "start"}>
                {labelContent[label.key]}
              </div>
            ))}
          </div>
        </div>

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
            return (
              <article key={stage.id} className={styles.caption} data-caption data-stage={stage.id} data-crossfade onFocus={onFocus}>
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

        <ShortWindowScreen copy={story.short_screen} name={cv.name} onSimplify={simplify} />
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

        <button
          type="button"
          className={`${styles.next} ${active === LAST_SLOT ? styles.nextBack : ""}`}
          data-next
          onClick={() => scrollToStage(active === LAST_SLOT ? 0 : active + 1)}
        >
          <svg className={styles.nextRing} aria-hidden="true">
            <rect pathLength={1} />
          </svg>
          <span>{active === LAST_SLOT ? story.back : story.next}</span>
          <svg className={styles.nextIcon} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>

        <button type="button" className={styles.faqButton} data-faq-open>
          {story.faq}
        </button>
      </div>
      {/* Scroll slots: one per stage. Snap points, and the distances the scroll position is measured in. */}
      {Array.from({ length: STAGE_COUNT }, (_, index) => (
        <span key={index} className={styles.slot} data-slot aria-hidden="true" />
      ))}
    </section>
  );
}
