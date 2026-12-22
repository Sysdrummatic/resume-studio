import type { AppDictionary } from "../../i18n/types";
import { BROWSER, PAPER, SHEET, STRIP, TILE_RATIO, type Thing, type Vec3 } from "./scene-model";
import { LIVE_URL, VERSION_PICKS } from "./scene-cv";
import prints from "./scene-prints.module.css";
import styles from "../../landing.module.css";

/** px per scene unit inside the world element */
export const K = 100;
export const FORMATS = ["PDF", "YAML", "TXT"];
const TILE_WIDTH = 2;

/* element sizes in px; a box's transform maps them onto the size the model gives. Printed faces are
   laid out at twice the world scale so their text stays sharp when the camera comes close. */
const SHARP = 2;
export const BASE: Record<Thing["kind"], Vec3> = {
  card: [SHEET[0] * K * SHARP, SHEET[1] * K * SHARP, SHEET[2] * K],
  pick: [STRIP[0] * K * SHARP, STRIP[1] * K * SHARP, STRIP[2] * K],
  sheet: [PAPER[0] * K * SHARP, PAPER[1] * K * SHARP, PAPER[2] * K],
  snap: [PAPER[0] * K * SHARP, PAPER[1] * K * SHARP, PAPER[2] * K],
  tile: [TILE_WIDTH * K * SHARP, TILE_WIDTH * TILE_RATIO * K * SHARP, 3],
  frame: [PAPER[0] * BROWSER.grow[0] * K * SHARP, PAPER[1] * BROWSER.grow[1] * K * SHARP, 2],
};
/* The decorative login cards retain their original backing. */
export const DEPTH_OF: Record<Thing["kind"], number> = { card: 0.22, pick: STRIP[2], sheet: 0.03, snap: 0.03, tile: 0.03, frame: 0.02 };
/* faces of a box and their normals in the box's own axes (front is +z) */
export const FACES: Array<{ name: string; normal: Vec3 }> = [
  { name: "front", normal: [0, 0, 1] },
  { name: "back", normal: [0, 0, -1] },
  { name: "right", normal: [1, 0, 0] },
  { name: "left", normal: [-1, 0, 0] },
  { name: "top", normal: [0, 1, 0] },
  { name: "bottom", normal: [0, -1, 0] },
];

/* the DOM for one box of the scene; all poses are written by the frame loop, never rendered */
export function SceneBox({
  thing,
  loginFace,
  feature,
  paperLocale,
}: {
  paperLocale?: string;
  thing: Pick<Thing, "key" | "kind" | "tone" | "index" | "face">;
  loginFace?: React.ReactNode;
  feature?: AppDictionary["landing"]["features"]["items"][number];
}) {
  if (paperLocale && ["card", "sheet", "snap", "pick"].includes(thing.kind)) {
    const locale = paperLocale === "pl" ? "pl" : "en";
    const assemble = thing.key === "sheet-0";
    const version = thing.face === "pf" || thing.face === "ai" ? thing.face : "fe";
    const print = thing.face === "doc" ? "doc" : `${locale}-${assemble ? "base" : version}`;
    return (
      <div className={styles.box} data-obj={thing.key} data-kind={thing.kind} data-paper={version}>
        {thing.kind === "pick" ? (
          <div className={prints.print} data-print={`${locale}-strips`} data-strip={VERSION_PICKS.fe.picks[thing.index]} />
        ) : (
          <div className={styles.leaf} data-face="front" data-tear={(thing.index + (thing.kind === "card" ? 0 : 1)) % 3}>
            <i className={styles.marginTop} data-margin="top" />
            <div className={styles.printArea}>
              <i className={prints.print} data-print={print} />
              {assemble && VERSION_PICKS.fe.picks.map((id) => (
                <i className={prints.print} key={id} data-print={`${locale}-fe`} data-entry={id} />
              ))}
              {thing.kind === "card" ? <i className={styles.indexMark} /> : null}
              <i className={styles.layerLight} data-paper-light />
              <i className={styles.layerFog} data-paper-fog />
            </div>
            <i className={styles.marginFoot} data-margin="bottom" />
            <i className={styles.marginTip} data-margin="bottom" />
          </div>
        )}
      </div>
    );
  }
  const solid = thing.kind === "card";
  /* thin boxes never turn their back far enough to show it: one face, half the layer memory */
  const faces = solid ? FACES : FACES.slice(0, 1);
  const front = (() => {
    if (loginFace) return loginFace;
    if (thing.face === "web") return <WebFace />;
    if (thing.face === "tile" && feature) return <TileFace feature={feature} />;
    return null;
  })();
  return (
    <div
      className={styles.box}
      data-obj={thing.key}
      data-kind={thing.kind}
      data-tone={thing.tone}
      data-tile={thing.kind === "tile" ? thing.index : undefined}
    >
      {faces.map(({ name }) => (
        <div key={name} className={styles.face} data-face={name}>
          {thing.kind === "card" || thing.kind === "pick" || thing.kind === "sheet" || thing.kind === "snap" ? (
            <>
              <i className={styles.layerSlab} />
              <i className={styles.layerSel} />
            </>
          ) : null}
          {name === "front" || name === "back" ? <div className={styles.layerPaper}>{name === "front" ? front : null}</div> : null}
          {solid || thing.kind === "tile" ? (
            <>
              <i className={styles.layerEdge} />
              <i className={styles.layerEdgeSel} />
            </>
          ) : null}
          <i className={styles.layerLight} />
          <i className={styles.layerFog} />
        </div>
      ))}
      {thing.kind === "frame" ? <i className={styles.trace} /> : null}
    </div>
  );
}

/** a browser window with an address bar; the CV sheet sits in front of its page area */
export function WebFace() {
  return (
    <div className={styles.web}>
      <div className={styles.webBar}>
        <i />
        <i />
        <i />
        <span className={styles.webUrl}>{LIVE_URL}</span>
      </div>
    </div>
  );
}

/** one feature as on its card: tag, title and the first line of the description */
export function TileFace({ feature }: { feature: AppDictionary["landing"]["features"]["items"][number] }) {
  return (
    <div className={styles.tileFace}>
      <span className={styles.tileTag}>{feature.tag}</span>
      <b className={styles.tileTitle}>{feature.title}</b>
      <span className={styles.tileAbout}>{feature.description}</span>
    </div>
  );
}
