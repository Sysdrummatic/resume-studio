import { VERSION_PICKS, versionSections, type SceneCv, type SceneCvVersionKey } from "./scene-cv";
import styles from "../../landing.module.css";

/* The offline PNG export and the simpler login cards share these templates. */

/** an anonymous CV file: a name bar, a subtitle and lines of grey text */
export function DocFace() {
  return (
    <div className={styles.doc}>
      <i />
      <i />
      {Array.from({ length: 15 }, (_, line) => (
        <i key={line} />
      ))}
    </div>
  );
}

/** The strip and its destination share the same sample entry ID. */
export function EntryStrip({ cv, index }: { cv: SceneCv; index: number }) {
  const id = VERSION_PICKS.fe.picks[index];
  const entry = cv.entries.find((item) => item.id === id);
  if (!entry) return null;
  const role = entry.type === "role";
  return (
    <div className={styles.strip} data-strip={id}>
      <div>
        <span>{role ? entry.title : cv.headings[entry.type]}</span>
        <b>{role ? entry.org || entry.title : entry.title}</b>
      </div>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="m7 12 3.2 3.2L17 8.5" />
      </svg>
    </div>
  );
}

export function CvFace({ cv, version, assemble = false }: { cv: SceneCv; version: SceneCvVersionKey; assemble?: boolean }) {
  return (
    <div className={styles.cv}>
      <span className={styles.monogram}>{cv.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}</span>
      <b className={styles.cvName}>{cv.name}</b>
      <span className={styles.cvRole}>{cv.versions[version].title}</span>
      <span className={styles.cvContact}>{cv.contact}</span>
      {versionSections(cv, version).map((section) => (
        <div key={section.type} className={styles.cvSection} data-type={section.type}>
          <span className={styles.cvHeading}>{section.heading}</span>
          {section.entries.map((entry) => (
            <div key={entry.id} className={styles.cvEntry} data-entry={assemble ? entry.id : undefined}>
              <span className={styles.cvTitle}>
                <span>{entry.title}</span>
                {entry.when ? <span className={styles.cvWhen}>{entry.when}</span> : null}
              </span>
              {entry.org ? <span className={styles.cvOrg}>{entry.org}</span> : null}
              {entry.line ? <span className={styles.cvLine}>{entry.line}</span> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
