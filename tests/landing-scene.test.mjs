import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register("./helpers/ts-extension-resolve.mjs", import.meta.url);

const model = await import("../app/components/landing/scene-model.ts");
const { buildSceneCv, versionSections, LIVE_URL, versionPath } = await import("../app/components/landing/scene-cv.ts");
const {
  STAGE_IDS, STAGE_COUNT, AT, buildScene, buildLabels, samplePose, applyMotion, viewAt, toScreen,
  worldMatrix, follow, FOLLOW, BROWSER, paceAt, entryCount, pickedEntries, placeBrowserFrame,
} = model;

const LAYOUTS = [
  { narrow: false, lite: false },
  { narrow: true, lite: true },
  { narrow: false, lite: true },
];
const poseAt = (thing, progress) => {
  samplePose(thing, progress);
  return thing.pose;
};

test("the story keeps the mockup's nine stages, in order (epic #190 decision 3)", () => {
  assert.deepEqual(STAGE_IDS, ["start", "livecv", "base", "pick", "ready", "versions", "history", "feats", "go"]);
  assert.equal(STAGE_COUNT, 9);
});

test("the timeline follows the scroll as in the mockup, half as slow again: no lean, no cut", () => {
  assert.ok(Math.abs(follow(0, 1, 1 / 60) - FOLLOW) < 1e-9, "FOLLOW of the way per 60Hz frame");
  const framesTo90 = (f) => Math.ceil(Math.log(0.1) / Math.log(1 - f));
  const ratio = framesTo90(FOLLOW) / framesTo90(0.1);
  assert.ok(ratio > 1.45 && ratio < 1.55, `transitions last 50% longer than the mockup's (${ratio.toFixed(2)}x)`);
  let at120 = 0;
  for (let i = 0; i < 2; i += 1) at120 = follow(at120, 1, 1 / 120);
  assert.ok(Math.abs(at120 - FOLLOW) < 1e-9, "the same speed on a 120Hz screen");
  let p = 0;
  let frames = 0;
  for (; p !== 1 && frames < 200; frames += 1) p = follow(p, 1, 1 / 60);
  assert.equal(p, 1, "comes to rest on the target once it is within .0004");
  assert.ok(frames > 60, "an eased catch-up, not a jump");
  let q = 0;
  for (let i = 0; i < 10; i += 1) q = follow(q, 3, 1 / 60);
  assert.ok(follow(q, 0, 1 / 60) < q, "a new target turns it round mid-flight");
  assert.ok(follow(0, 5, 1 / 60) < 1, "a far target is not skipped to");
});

test("every object has a sorted track and a finite pose anywhere on the timeline, in every layout", () => {
  for (const { narrow, lite } of LAYOUTS) {
    const scene = buildScene(narrow, lite, 11);
    for (const thing of scene.things) {
      for (let i = 1; i < thing.keys.length; i += 1) assert.ok(thing.keys[i].at >= thing.keys[i - 1].at, thing.key);
      for (let progress = 0; progress <= 8; progress += 0.25) {
        const pose = poseAt(thing, progress);
        for (const value of [...pose.position, ...pose.rotation, ...pose.size, pose.alpha, pose.dim]) {
          assert.ok(Number.isFinite(value), `${thing.key} at ${progress}`);
        }
      }
    }
  }
});

test("phones get a lighter base and no 3D tiles; the desktop keeps the mockup's twelve", () => {
  assert.equal(entryCount(false), 12);
  assert.equal(entryCount(true), 8);
  assert.equal(pickedEntries(false).length, 6);
  assert.equal(pickedEntries(true).length, 6);
  for (const { narrow, lite } of LAYOUTS) {
    const scene = buildScene(narrow, lite, 11);
    assert.equal(scene.cards.length, entryCount(lite));
    assert.equal(scene.picks.length, pickedEntries(lite).length);
    assert.equal(scene.tiles.length, lite ? 0 : 11);
    for (const label of buildLabels(lite)) assert.ok(scene[label.on[0]][label.on[1]], label.key);
  }
});

test("the objects play the story the captions tell", () => {
  const scene = buildScene(false, false, 11);
  const alpha = (thing, stage) => poseAt(thing, AT[stage]).alpha;
  const hero = scene.cards[3];
  assert.equal(poseAt(hero, AT.start).texture, 1, "start: CV files");
  assert.ok(poseAt(hero, AT.livecv).position[2] > 3, "LiveCV?: the hero file steps up front");
  for (const card of scene.cards) {
    const base = poseAt(card, AT.base);
    assert.equal(base.texture, 1, "the print stays visible in the stack");
    assert.ok(base.edges > 0.99);
    assert.equal(alpha(card, "pick"), 1, "the base stays whole when entries are picked");
  }
  const teal = scene.cards.filter((card) => poseAt(card, AT.pick).selected > 0.99).map((card) => card.index);
  assert.deepEqual(teal, pickedEntries(false));
  assert.equal(alpha(scene.sheets[0], "pick"), 0, "no LiveCV before it is built");
  assert.equal(alpha(scene.sheets[0], "ready"), 1);
  assert.equal(alpha(scene.sheets[1], "versions"), 1, "more versions from the same base");
  assert.equal(alpha(scene.sheets[1], "history"), 0);
  assert.equal(alpha(scene.snaps[0], "history"), 1, "snapshots on the time axis");
  for (const tile of scene.tiles) assert.equal(alpha(tile, "feats"), 1);
  for (const card of scene.cards) assert.equal(alpha(card, "feats"), 0, "the base leaves before the features");
});

test("the browser window traces round the hero in LiveCV? and once round the built LiveCV", () => {
  const scene = buildScene(false, false, 11);
  const at = (progress) => {
    scene.things.forEach((thing) => samplePose(thing, progress));
    return placeBrowserFrame(scene, progress);
  };
  assert.equal(at(AT.start), "off");
  assert.equal(at(AT.livecv), "cycle");
  assert.equal(at(AT.ready), "once");
  assert.equal(at(AT.versions), "once");
  assert.equal(at(AT.history), "off");
  assert.equal(at(AT.go), "once", "the window is drawn round the published LiveCV and stays (#331)");
});

test("no two resting sheets share a shape (#331)", () => {
  const scene = buildScene(false, false, 11);
  const shapes = [...scene.cards, ...scene.sheets, ...scene.snaps].map((thing) => {
    const { top, bottom, twist } = model.restShape(thing);
    return `${top.toFixed(2)}|${bottom.toFixed(2)}|${twist.toFixed(2)}`;
  });
  assert.equal(new Set(shapes).size, shapes.length);
  const tops = scene.cards.map((card) => Math.sign(model.restShape(card).top));
  assert.ok(tops.includes(1) && tops.includes(-1), "margins curl both ways");
});

test("a sheet in a whole browser window is pressed flat and gets its shape back after (#331)", () => {
  const scene = buildScene(false, false, 11);
  const live = scene.sheets[0];
  live.air = [0.05, 0.03, 0.04];
  scene.things.forEach((thing) => samplePose(thing, AT.ready));
  assert.ok(model.pressFramed(scene, AT.ready, 1, 1 / 60), "still pressing");
  for (let frame = 0; frame < 120; frame++) model.pressFramed(scene, AT.ready, 1, 1 / 60);
  assert.equal(live.flat, 1);
  assert.deepEqual(Object.values(model.paperBend(live)).map(Math.abs), [0, 0, 0]);
  assert.deepEqual(model.airSway(live).map(Math.abs), [0, 0, 0]);
  assert.equal(model.pressFramed(scene, AT.ready, 1, 1 / 60), false, "settled");
  model.pressFramed(scene, AT.ready, 0, 0);
  assert.equal(live.flat, 0, "a still frame jumps back");
  assert.notEqual(model.paperBend(live).top, 0);
  /* in LiveCV? the hero file is the one pressed; the LiveCV keeps its shape */
  model.pressFramed(scene, AT.livecv, 1, 0);
  assert.equal(scene.cards[3].flat, 1);
  assert.equal(live.flat, 0);
});

test("a pressed CV is a rigid tile filling the browser window's screen, a loose one keeps its own pose (#331)", () => {
  const scene = buildScene(false, false, 11);
  scene.things.forEach((thing) => samplePose(thing, AT.ready));
  const live = scene.sheets[0];
  placeBrowserFrame(scene, AT.ready);
  live.flat = 0;
  assert.equal(model.pressedPose(live), live.pose, "a loose sheet is painted as posed");
  live.flat = 1;
  const tile = model.pressedPose(live);
  const frame = scene.frame.pose;
  const screen = model.browserScreen(frame.size);
  assert.ok(Math.abs(tile.size[0] - screen.width) < 1e-9 && Math.abs(tile.size[1] - screen.height) < 1e-9, "fills the screen");
  const facing = model.modelMatrix([0, 0, 0], frame.rotation, [1, 1, 1]);
  const along = (k) => tile.position.reduce((sum, v, i) => sum + (v - frame.position[i]) * facing[k * 4 + i], 0);
  assert.ok(Math.abs(along(0)) < 1e-9, "centred across");
  assert.ok(Math.abs(along(1) - screen.centre) < 1e-9, "centred under the title bar");
  assert.ok(along(2) > 0 && along(2) < 0.05, "just in front of the window, not floating ahead of it: " + along(2));
});

test("Start shows three described CVs: frontend in front, AI on the left behind it, platform on the right", () => {
  for (const { narrow, lite } of LAYOUTS) {
    const scene = buildScene(narrow, lite, 11);
    const at = (card) => poseAt(card, AT.start).position;
    const described = scene.cards.filter((card) => card.face !== "doc");
    assert.deepEqual(described.map((card) => card.face).sort(), ["ai", "fe", "pf"]);
    const [hero, ai, pf] = ["fe", "ai", "pf"].map((face) => described.find((card) => card.face === face));
    assert.ok(at(ai)[0] < at(hero)[0] && at(ai)[2] < at(hero)[2], "AI is to the left of and behind the front CV");
    assert.ok(at(pf)[0] > at(hero)[0], "platform is to the right");
  }
});

test("on Start the plain files stay small and behind the described CVs, and no two sheets cut into each other", () => {
  /* a sheet's reach along each axis at rest: its half size turned by its tilt, plus the sway drift adds */
  const reach = (pose) => {
    const [rx, ry] = pose.rotation.map(Math.abs);
    const [w, h] = [pose.size[0] / 2, pose.size[1] / 2];
    const slack = 0.1;
    return {
      x: [pose.position[0] - w * Math.cos(ry) - slack, pose.position[0] + w * Math.cos(ry) + slack],
      y: [pose.position[1] - h - slack, pose.position[1] + h + slack],
      z: [pose.position[2] - w * Math.sin(ry + 0.05) - h * Math.sin(rx + 0.03) - slack,
        pose.position[2] + w * Math.sin(ry + 0.05) + h * Math.sin(rx + 0.03) + slack],
    };
  };
  const overlap = (a, b) => a[0] < b[1] && b[0] < a[1];
  for (const { narrow, lite } of LAYOUTS) {
    const cards = buildScene(narrow, lite, 11).cards.map((card) => ({ card, pose: structuredClone(poseAt(card, AT.start)) }));
    const described = cards.filter(({ card }) => card.face !== "doc");
    const files = cards.filter(({ card }) => card.face === "doc");
    const smallest = Math.min(...described.map(({ pose }) => pose.size[0]));
    const nearest = Math.min(...described.map(({ pose }) => pose.position[2]));
    for (const { card, pose } of files) {
      assert.ok(pose.size[0] < smallest * 0.7, `file ${card.index} is small`);
      assert.ok(pose.position[2] < nearest, `file ${card.index} is behind the described CVs`);
    }
    cards.forEach((a, i) => cards.slice(i + 1).forEach((b) => {
      const [ra, rb] = [reach(a.pose), reach(b.pose)];
      const crossing = overlap(ra.x, rb.x) && overlap(ra.y, rb.y) && overlap(ra.z, rb.z);
      assert.ok(!crossing, `cards ${a.card.index} and ${b.card.index} cut into each other`);
    }));
  }
});

test("dragged CVs turn gently toward the pointer and come back when let go", () => {
  const pose = () => ({ rotation: [0.1, -0.2, 0.05] });
  const rest = pose();
  model.turnToward(rest, [0.4, -0.3], 0);
  assert.deepEqual(rest.rotation, [0.1, -0.2, 0.05], "not tugged: unchanged");
  const right = pose();
  model.turnToward(right, [0.4, 0], 1);
  assert.ok(right.rotation[1] > -0.2, "a pointer to the right turns the front to the right");
  const below = pose();
  model.turnToward(below, [0, 0.4], 1);
  assert.ok(below.rotation[0] > 0.1, "a pointer below tips the front down");
  const far = pose();
  model.turnToward(far, [50, 50], 1);
  assert.ok(Math.abs(far.rotation[1] + 0.2) <= 0.5 && Math.abs(far.rotation[0] - 0.1) <= 0.5, "gently: never more than a small turn");
  assert.equal(model.tugToward(1, false, 0), 0, "a still frame lets go at once");
  assert.ok(model.tugToward(0, true, 1 / 60) > 0 && model.tugToward(0, true, 1 / 60) < 1, "eases in");
});

test("phone cards follow the timeline without idle drift or orbit in either orientation", () => {
  for (const narrow of [false, true]) {
    const { cards } = buildScene(narrow, true, 6);
    for (const progress of [AT.start, 0.5, AT.livecv, 1.5]) {
      for (const card of cards) {
        const poseAtTime = (time) => {
          samplePose(card, progress);
          applyMotion(card, 1 / 60, { time, intro: 1, progress, orbitFlow: 1 });
          return [...card.pose.position, ...card.pose.rotation];
        };
        assert.deepEqual(poseAtTime(0), poseAtTime(10), `${card.key} at ${progress}`);
      }
    }
    const desktop = buildScene(narrow, false, 6).cards[0];
    samplePose(desktop, AT.start);
    assert.ok(desktop.pose.drift > 0);
    samplePose(desktop, AT.livecv);
    assert.ok(desktop.pose.orbit > 0);
  }
});

test("the opening vortex starts tight and opens into the hovering files", () => {
  const scene = buildScene(false, false, 11);
  const card = scene.cards[0];
  const clock = { time: 0, intro: 0, progress: 0, orbitFlow: 1 };
  samplePose(card, 0);
  applyMotion(card, 0, clock);
  const tight = Math.hypot(card.pose.position[0], card.pose.position[2] + 1.5);
  clock.intro = 1;
  samplePose(card, 0);
  applyMotion(card, 0, clock);
  const open = Math.hypot(card.pose.position[0], card.pose.position[2] + 1.5);
  assert.ok(tight < open * 0.5, `the spiral starts close to its axis (${tight} < ${open})`);
});

test("the CSS camera lands every point exactly where the mockup's projection does", () => {
  const K = 100;
  const width = 1440;
  const height = 836;
  const scene = buildScene(false, false, 11);
  for (const stage of [0, 2, 5, 8]) {
    const view = viewAt(scene, stage, width, height, { x: 0, y: 0 });
    const m = worldMatrix(view, K);
    for (const point of [[0, 0, 0], [1.5, 0.6, 0.2], [-3, 1, -4]]) {
      const css = [point[0] * K, -point[1] * K, point[2] * K, 1];
      const v = [0, 1, 2, 3].map((row) => m[row] * css[0] + m[4 + row] * css[1] + m[8 + row] * css[2] + m[12 + row] * css[3]);
      const scale = view.focal / (view.focal - v[2]);
      const x = width / 2 + v[0] * scale + view.shiftX * width * 0.5;
      const y = height / 2 + v[1] * scale - view.shiftY * height * 0.5;
      const expected = toScreen(view, width, height, ...point);
      assert.ok(Math.abs(x - expected[0]) < 0.5 && Math.abs(y - expected[1]) < 0.5, `stage ${stage} point ${point}: ${x},${y} vs ${expected}`);
    }
  }
});

test("the sheets print the public sample CV: three LiveCVs pick different entries", () => {
  const resume = {
    first_name: "Ariana", family_name: "Holt",
    contact: [{ label: "Location", value: "Portland, OR" }, { label: "Email", value: "ariana@example.com", link: "mailto:x" }],
    experience: [
      { role: "Senior Developer", company: "Nova Labs", period: "2022-03 – present", highlights: ["Built a platform"] },
      { role: "Developer", company: "Interlink", period: "2019-07 – 2022-02", highlights: ["Tools"] },
      { role: "Engineer", company: "Harbor", period: "2016-01 – 2019-06", highlights: ["Robots"] },
    ],
    education: [
      { school: "NYIT, master's in computer science", degree: "", period: "2014-09 – 2015-12", detail: "" },
      { school: "OSU, bachelor's in computer science", degree: "", period: "2010-09 – 2014-06", detail: "" },
    ],
    courses: [{ year: 2025, name: "AI Systems – Gradient" }, { year: 2024, name: "Architecture – Reforge" }, { year: 2023, name: "Data – Stanford" }],
    skills: [{ name: "Development", level: 5 }, { name: "System Design", level: 4 }, { name: "Testing", level: 4 }],
    tech_stack: ["Python", "TypeScript", "React", "Node.js", "PostgreSQL", "Docker"],
  };
  const cv = buildSceneCv(resume, { experience_heading: "Experience" }, { fe: "Frontend", pf: "Platform", ai: "AI" });
  assert.equal(cv.name, "Ariana Holt");
  assert.equal(cv.entries.find((e) => e.id === "r1").when, "2022 – present", "dates shrink to their year, words stay");
  assert.equal(cv.entries.find((e) => e.id === "e1").title, "Master's in computer science");
  assert.equal(cv.entries.find((e) => e.id === "s1").title, "TypeScript, React, Node.js");
  const fe = versionSections(cv, "fe").flatMap((section) => section.entries.map((entry) => entry.id));
  const ai = versionSections(cv, "ai").flatMap((section) => section.entries.map((entry) => entry.id));
  assert.deepEqual(fe, ["r1", "r2", "e1", "k2", "s1", "s3"]);
  assert.notDeepEqual(fe, ai);
  assert.equal(LIVE_URL, `opencivera.com${versionPath("fe")}`);
});

test("the scene modules stay pure and no animation library is installed (decisions 2 and 6)", () => {
  for (const file of ["scene-model.ts", "scene-cv.ts"]) {
    const source = readFileSync(`app/components/landing/${file}`, "utf8");
    assert.doesNotMatch(source, /document\.|window\.|from "(motion|framer-motion|gsap|three)/, file);
  }
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const name of ["three", "motion", "framer-motion", "gsap", "@react-three/fiber"]) {
    assert.equal(name in deps, false, `${name} is not a dependency`);
  }
});

test("the last stage shows no PDF, YAML and TXT chips in the scene: the copy beside it lists them", () => {
  for (const { narrow, lite } of LAYOUTS) {
    assert.deepEqual(buildScene(narrow, lite, 11).things.filter((thing) => thing.key.startsWith("format")), []);
  }
});

test("some transitions are slower: the base building up, the picks going into the LiveCV, the tiles coming and going", () => {
  const slow = [[AT.livecv, AT.base], [AT.pick, AT.ready], [AT.history, AT.feats], [AT.feats, AT.go]];
  for (const [from, to] of slow) {
    assert.ok(paceAt(from + 0.4, to) < 0.7, "forward " + from + "->" + to);
    assert.ok(paceAt(to - 0.4, from) < 0.7, "backward " + to + "->" + from);
  }
  assert.equal(paceAt(AT.start + 0.4, AT.livecv), 1, "the others keep their pace");
  assert.ok(paceAt(AT.base + 0.4, AT.pick) < 0.7);
  assert.ok(follow(0, 1, 1 / 60, FOLLOW * 0.55) < follow(0, 1, 1 / 60), "a slower pace closes less of the way per frame");
});

test("phone selection and assembly finish in about 2 and 2.5 seconds in both directions", () => {
  for (const [from, to, seconds] of [
    [AT.base, AT.pick, 2], [AT.pick, AT.base, 2],
    [AT.pick, AT.ready, 2.5], [AT.ready, AT.pick, 2.5],
  ]) {
    for (const hz of [30, 60, 120]) {
      let p = from;
      let frames = 0;
      while (p !== to && frames < 6 * hz) {
        const next = follow(p, to, 1 / hz, FOLLOW * paceAt(p, to, true));
        assert.ok(Math.abs(to - next) < Math.abs(to - p), "always approaches the target");
        p = next;
        frames++;
      }
      assert.equal(p, to);
      assert.ok(Math.abs(frames / hz - seconds) < 0.15, `${from} → ${to} at ${hz} Hz took ${frames / hz}s`);
    }
  }
  for (const [position, target] of [[AT.start, AT.livecv], [AT.base, AT.history], [AT.ready, AT.versions]]) {
    assert.equal(paceAt(position, target, true), paceAt(position, target), "other segments and long flings keep their pace");
  }
});

test("phone captions hand over at the midpoint without lingering on a blank frame", () => {
  for (const stage of [AT.base, AT.pick]) {
    for (let i = 0; i <= 100; i++) {
      const progress = stage + i / 100;
      const outgoing = model.captionOpacity(progress, stage, true);
      const incoming = model.captionOpacity(progress, stage + 1, true);
      assert.ok(!outgoing || !incoming, "titles do not overlap");
      if (i !== 50) assert.ok(Math.max(outgoing, incoming) > 0);
      if (Math.abs(i - 50) >= 3) assert.ok(Math.max(outgoing, incoming) > 0.1);
    }
  }
  assert.equal(model.captionOpacity(AT.base + 0.45, AT.base, false), 0);
  assert.equal(model.captionOpacity(AT.start, AT.start, true), 1);
  assert.equal(model.captionOpacity(AT.start + 0.45, AT.start, true), 0);
});

test("the first strip gives way to its printed row while the last strip is still visible", () => {
  const scene = buildScene(false, false, 11);
  const pick = scene.picks[0];
  const at = (progress) => {
    samplePose(pick, progress);
    return { ...pick.pose, position: [...pick.pose.position] };
  };
  const landed = at(model.pickTiming(0).land);
  const done = at(AT.ready);
  assert.ok(landed.alpha > 0.9, "still there once it has landed");
  assert.equal(landed.selected, 1);
  assert.equal(at(AT.pick + 0.5).alpha, 0);
  assert.equal(poseAt(scene.picks.at(-1), AT.pick + 0.5).alpha, 1);
  assert.ok(Math.hypot(...landed.position.map((v, i) => v - done.position[i])) < 0.01, "it has already reached its row");
  assert.equal(done.alpha, 0, "gone when the LiveCV is ready");
});

test("the browser window sits far enough behind the CV that a swaying sheet never cuts into it", () => {
  assert.ok(BROWSER.behind >= 0.2, "behind " + BROWSER.behind);
});

test("the feature tiles hide as slowly as they come out", () => {
  /* frames the timeline spends inside a window, travelling from one stage to the next at 60Hz */
  const framesIn = (from, to, low, high) => {
    let p = from;
    let frames = 0;
    for (let i = 0; i < 2000 && p !== to; i += 1) {
      p = follow(p, to, 1 / 60, FOLLOW * paceAt(p, to));
      if (p > low && p < high) frames += 1;
    }
    return frames;
  };
  /* the tiles move in the last ~half slot before the features and the first ~half slot after them */
  const out = framesIn(AT.history, AT.feats, AT.feats - 0.56, AT.feats - 0.02);
  const hide = framesIn(AT.feats, AT.go, AT.feats + 0.02, AT.feats + 0.56);
  const ratio = hide / out;
  assert.ok(ratio > 0.9 && ratio < 1.1, "hide " + hide + " frames, come out " + out + " frames");
  const back = framesIn(AT.feats, AT.history, AT.feats - 0.56, AT.feats - 0.02);
  assert.ok(back / out > 0.8 && back / out < 1.25, "scrolling back up, they hide as slowly too (" + back + ")");
});

test("every layout extracts six paper strips, staggered, and fills the matching LiveCV rows", () => {
  for (const { narrow, lite } of LAYOUTS) {
    const { cards, picks, sheets } = buildScene(narrow, lite, 6);
    assert.ok(cards.every((card) => poseAt(card, AT.base).size[2] < 0.04), "thin paper in the base");
    assert.equal(picks.length, 6);
    const starts = pickedEntries(lite);
    assert.ok(starts.every((i) => cards[i]));
    picks.forEach((pick, i) => {
      const strip = poseAt(pick, AT.pick);
      assert.ok(strip.size[0] > strip.size[1] * 4, "a horizontal strip");
      assert.ok(strip.position[0] < poseAt(cards[starts[i]], AT.pick).position[0], "pulled clear of the stack");
      assert.equal(strip.alpha, 1);
      const at = model.pickTiming(i);
      if (i) assert.ok(at.land > model.pickTiming(i - 1).land);
      const landing = poseAt(pick, at.land);
      const page = poseAt(sheets[0], at.land);
      assert.ok(page.alpha > 0.99);
      assert.ok(Math.abs(landing.position[0] - page.position[0]) < page.size[0] / 2);
      assert.ok(Math.abs(landing.position[1] - page.position[1]) < page.size[1] / 2);
      assert.equal(model.entryInk(i, AT.pick), 0);
      assert.equal(model.entryInk(i, AT.ready), 1);
      assert.equal(poseAt(pick, AT.ready).alpha, 0);
    });
  }
});

test("inertia follows travel, settles after braking and resets for a still frame", () => {
  for (const fps of [20, 60, 120]) {
    const sheet = buildScene(false, false, 6).sheets[0];
    samplePose(sheet, AT.ready);
    model.feelAir(sheet, 0);
    for (let frame = 0; frame < fps / 2; frame++) {
      sheet.pose.position[0] += 3 / fps;
      sheet.pose.position[2] += 1 / fps;
      model.feelAir(sheet, 1 / fps);
    }
    const moving = model.paperBend(sheet);
    assert.ok(moving.twist < 0);
    assert.notEqual(moving.top, moving.bottom);
    model.feelAir(sheet, 1 / fps);
    const rest = model.restShape(sheet).twist;
    assert.ok(Math.abs(model.paperBend(sheet).twist - rest) > 0.01, "trails the stop");
    for (let frame = 0; frame < fps * 3; frame++) model.feelAir(sheet, 1 / fps);
    assert.ok(Math.abs(model.paperBend(sheet).twist - rest) < 0.001);
    sheet.pose.position[1] += 2;
    model.feelAir(sheet, 1 / fps);
    model.feelAir(sheet, 0);
    assert.deepEqual(sheet.air, [0, 0, 0]);
    assert.deepEqual(sheet.airSpeed, [0, 0, 0]);
  }
});
