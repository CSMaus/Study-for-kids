// the shore of the sea of the east and what is far beyond it (src/world/far.ts: the beach, the lagoon, the ridge of rock, the whale, the sea serpent, the dragons over the mountains of
// the west), looked at in the game itself, on the walk, with the child's own camera (behind the hero), at the phone's size:
//   CDP_PORT=9398 node scripts/browser/far-creatures.mjs
//   ONLY=day,dragons,night,still   (default: every part)   COST=0 leaves the measure of the cost out
//   SHEET_ONLY=1 makes the sheet again from the frames that are shot   WHALE=5 the first of the three frames of the whale on the sheet (of 16)
//   BY=1 prints under the cost what the calls of that frame are made of (by the kind of a thing, its names and its stuff). the cost is taken where the hero stands then: at the beach
//   only when the view `beach` is shot (VIEWS without it measures the start of the walk, by the village, which is another frame)
//   ONLY also takes whale (off by default in round 3: the whale is accepted)
// frames: shots/far-creatures/r3-<view>-<n>.png (round 3; the frames of round 2 are r2-<view>-<n>.png and are not written over); the sheet: shots/far-creatures/round3.png, in pairs.
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "far-creatures";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(600000, "far-creatures");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

// (SIZE=1280x800 takes the frames at the size of a computer)
const [W, H] = (process.env.SIZE ?? "844x390").split("x").map(Number);
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const wants = (id) => !wanted || wanted.includes(id);
// where the hero stands: [x, z, floor] (the first point it can stand on is taken), and the way it looks: 0 south, pi/2 east, pi north, 3pi/2 west; a positive pitch looks down
const EAST = Math.PI / 2;
const ROAD = [[30, 4, 0], [28, 8, 0], [32, 0, 0], [26, 12, 0], [34, -6, 0]];
const BEACH = [[52.5, 10, 0], [52.5, 12, 0], [52, 8, 0]];
const SWIM = [[70, 10, -1], [70, 12, -1], [68, 10, -1]];
const AT_RIDGE = [[72, 14, -1], [71, 14, -1], [72, 12, -1]];
const ROCK = [[71, 60, 0.5], [70, 60, 0.5], [72, 60, 0.5], [71, 59, 0.5]];
// (round 2: the whale swims behind the low rocks of the ridge, straight east of the beach)
const WHALE_FROM = [[52.5, 14, 0], [52.5, 12, 0], [52, 16, 0]];
const MOUTH = [[51, -22.4, 0], [50, -22.4, 0], [51, -21.8, 0], [49, -22, 0]];
const VILLAGE = [[-20, 20, 0], [-30, 10, 0], [-40, 0, 0], [-10, 30, 0]];
// round 3: close to a rock of the ridge; the village's road and square, where no house stands before the mountains; the way the sun stands (sky.ts, SKY_BODY_TURN)
const CLOSE = [[74.2, 14, -1], [74, 12, -1], [73.5, 14, -1]];
// (the castle stands north of the village's square and hides the north from there: the second point to the north and the point to the sun are west of it, on the open meadow)
const VILLAGE_WEST = [[-45, 5, 0], [-38, 12, 0]];
const VILLAGE_NORTH = [[0, -12, 0], [-45, 5, 0]];
const SUN_FROM = [[-45, 5, 0], [-43, 7, 0], [-47, 3, 0]];
const SOUTH_FROM = [[0, 40, 0], [2, 42, 0], [-4, 38, 0]];
const WEST_EDGE = [[-58, 20, 0], [-56, 22, 0], [-54, 18, 0]];
const WEST = (3 * Math.PI) / 2;
const SUN_TURN = 0.41;
// (in the frames a pitch over zero lifts the look and one under zero lowers it)
const UP = 0.14;
const shots = [];
const TO_SERPENT = 0.4;
const TO_DRAGONS = 4.36;
const WHALE_FRAMES = 6;

const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("${process.env.STATE ?? "built"}"));
  await (await import("/src/i18n.ts")).default.changeLanguage("${process.env.LANGUAGE_OF ?? "en"}");
  return "seeded";
})()`;

/** the game is opened and the walk begun from its menu, as a child begins it */
async function walk(tab, night) {
  const url = `/castle${night ? "?night=1" : ""}`;
  await tab.goto(url, 3000);
  await tab.evaluate(SEED);
  await tab.goto(url, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  const ok = await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
  return ok;
}

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
// the frames of round 2 are kept beside those of round 1 (`was`), which they are set against on the sheet
// (round 4, the painted backdrop of the mountains: PREFIX=r4 VIEWS=beach,west,north,night SHEET=0 writes r4-<view>-<n>.png of those views only and leaves the sheet of round 3 as it is)
const PREFIX = process.env.PREFIX ?? "r3";
const VIEWS = process.env.VIEWS ? process.env.VIEWS.split(",") : null;
const file = (id, n) => `${DIR}${PREFIX}-${id}-${n}.png`;
const was = (id, n) => `${DIR}r2-${id}-${n}.png`;

/** the hero is put, the camera comes behind it, and `count` frames are shot `gap` ms apart */
async function shoot(tab, id, tries, yaw, pitch, count, gap, from = 0) {
  if (VIEWS && !VIEWS.includes(id)) return;
  let put = false;
  for (const [x, z, floor] of tries) {
    put = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, ${floor})`);
    if (put === true) break;
  }
  await pause(Number(process.env.SETTLE ?? 3000));
  for (let n = 0; n < count; n++) {
    await tab.shoot(file(id, from + n));
    if (n < count - 1) await pause(gap);
  }
  const where = await tab.evaluate(`JSON.stringify((({ x, z, floor, yaw }) => ({ x, z, floor, yaw }))(window.__walk.where()))`);
  say(put === true, `${id}: ${count} frames from ${where}`);
}

/**
 * any places at all: VIEWS=at AT="x,z,floor,yaw,pitch;x,z,floor,yaw,pitch" (by night too, with ONLY=night: the frames are named at-night). LANGUAGE_OF=ru: in that language; STILL=1: with
 * less motion; SERIES=4 GAP=400: so many frames of every place, so many ms apart, numbered on. ROOMS=vestibule,throne,bedroom: the hero goes through these rooms first, door by door, and
 * the places are of the last of them; EYES=1: seen with the hero's own eyes
 */
async function intoRooms(tab) {
  if (process.env.EYES === "1") await tab.evaluate(`window.__game?.set("camera", "first"); "ok"`);
  // (a room that no door leads to is written with its link: nest:gallery-nest)
  for (const [room, link] of (process.env.ROOMS ?? "").split(",").filter(Boolean).map((r) => r.split(":"))) {
    const went = await tab.evaluate(`(() => { const d = ${link ? `{ id: "${link}" }` : `window.__walk.doors().find((d) => d.to === "${room}")`}; if (d) window.__walk.go(d.id); return d ? d.id : "no door: " + JSON.stringify(window.__walk.doors()); })()`);
    const there = await until(tab, `window.__walk.where().place === "${room}" && window.__walk.where().phase === "walk"`, 30000);
    say(there, `into ${room} by ${went}`);
  }
}
const SERIES = Number(process.env.SERIES ?? 1);
const GAP = Number(process.env.GAP ?? 400);
async function shootAt(tab, id) {
  if (VIEWS && !VIEWS.includes("at")) return;
  await intoRooms(tab);
  for (const [n, place] of (process.env.AT ?? "").split(";").filter(Boolean).entries()) {
    const [x, z, floor, yaw, pitch] = place.split(",").map(Number);
    VIEWS?.push(id);
    await shoot(tab, id, [[x, z, floor]], yaw, pitch, SERIES, GAP, n * SERIES);
  }
}

/** the cost of the frame where the hero stands: the calls to draw and the triangles (the median), and the frames with the processor four times slower */
async function cost(tab, name) {
  if (process.env.COST === "0") return;
  const plain = await tab.measure(1500);
  await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await pause(500);
  const slow = await tab.measure(4000);
  await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  console.log(`cost ${name}: draws ${plain.draws} tris ${plain.tris}; x4: mean ${slow.mean} ms worst ${slow.worst} ms over 50 ms: ${slow.slow} of ${slow.frames}`);
  if (process.env.BY === "1") console.log(await tab.evaluate(BY));
}
/** BY=1: what the calls of a frame are made of: every thing drawn in the scene of the world, grouped by its kind, the names above it and its stuff; calls and triangles for one frame */
const BY = `(async () => {
  const canvas = [...document.querySelectorAll("canvas")].find((c) => c.__scene);
  if (!canvas) return "by: no scene";
  const scene = canvas.__scene();
  const seen = new Map();
  let frames = 0;
  const nameOf = (o) => { const path = []; for (let p = o; p && path.length < 3; p = p.parent) if (p.name) path.push(p.name); return path.join("<"); };
  const hooked = [];
  scene.traverse((o) => {
    if (!o.isMesh && !o.isPoints && !o.isLine && !o.isSprite) return;
    const was = o.onAfterRender;
    hooked.push([o, was]);
    o.onAfterRender = function (r, s, cam, geometry, material, group) {
      const count = group ? group.count : geometry.index ? geometry.index.count : geometry.attributes.position ? geometry.attributes.position.count : 0;
      const key = [o.type, nameOf(o), material.type, material.name, material.map ? "map " + (material.map.name || material.map.uuid.slice(0, 4)) : "", material.color ? material.color.getHexString() : ""].join("|");
      const e = seen.get(key) ?? { calls: 0, tris: 0, things: new Set() };
      e.calls++;
      e.tris += (count / 3) * (o.isInstancedMesh ? o.count : 1);
      e.things.add(o.uuid);
      seen.set(key, e);
      return was.apply(this, arguments);
    };
  });
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function () { frames++; return before.apply(this, arguments); };
  await new Promise((r) => setTimeout(r, 1200));
  scene.onBeforeRender = before;
  for (const [o, was] of hooked) o.onAfterRender = was;
  const f = Math.max(frames, 1);
  const rows = [...seen].map(([key, e]) => [Math.round((e.calls / f) * 10) / 10, Math.round(e.tris / f), e.things.size, key]).sort((a, b) => b[0] - a[0]);
  return "by: frames " + frames + ", calls " + Math.round(rows.reduce((s, r) => s + r[0], 0)) + "\\n" + rows.slice(0, 70).map((r) => r.join("  ")).join("\\n");
})()`;

/**
 * SHADE=1: the shadow of the sun where the hero stands (the new look): how often its map was counted again over 90 frames, which things that throw a shadow changed their place or
 * their copies in those frames (they are what asks for the count), how many things throw and take it, and where the lamp stands
 */
const SHADE = `(async () => {
  const canvas = [...document.querySelectorAll("canvas")].find((c) => c.__scene && c.__info);
  if (!canvas) return "shade: no scene";
  const scene = canvas.__scene();
  const nameOf = (o) => { const path = []; for (let p = o; p && path.length < 4; p = p.parent) if (p.name) path.push(p.name); return (path.join("<") || o.type) + "|" + ((Array.isArray(o.material) ? o.material[0] : o.material)?.name || ""); };
  const keyOf = (o) => o.matrixWorld.elements.map((v) => v.toFixed(4)).join(",") + (o.isInstancedMesh ? "#" + o.instanceMatrix.version + "/" + o.count : "");
  const was = new Map();
  const moved = new Map();
  let casts = 0, takes = 0, lamp = "none";
  scene.traverse((o) => {
    if (o.isDirectionalLight) lamp = "sun casts " + o.castShadow + " map " + (o.shadow.map ? o.shadow.map.width : "none") + " at " + o.position.toArray().map((v) => v.toFixed(1)) + " to " + o.target.position.toArray().map((v) => v.toFixed(1)) + " power " + o.intensity;
    if (!o.isMesh) return;
    if (o.receiveShadow) takes++;
    if (o.castShadow) { casts++; was.set(o, keyOf(o)); }
  });
  const first = canvas.__info().shade;
  const FRAMES = 90;
  // (the cost of a frame with the count of the shadow in it and of one without, told apart by the counter)
  const split = { with: [0, 0, 0], without: [0, 0, 0] };
  let counted = first;
  for (let n = 0; n < FRAMES; n++) {
    await new Promise((r) => requestAnimationFrame(r));
    const info = canvas.__info();
    const row = info.shade !== counted ? split.with : split.without;
    counted = info.shade;
    row[0]++; row[1] += info.calls; row[2] += info.triangles;
    for (const [o, key] of was) { const now = keyOf(o); if (now !== key) { was.set(o, now); const e = o.matrixWorld.elements; const name = nameOf(o) + (o.isInstancedMesh ? " batch" : " @" + Math.round(e[12]) + "," + Math.round(e[14])); moved.set(name, (moved.get(name) ?? 0) + 1); } }
  }
  const hero = scene.getObjectByName("hero");
  const blades = scene.getObjectByName("grass")?.children[0];
  lamp += "; grass takes " + (blades ? blades.receiveShadow : "none");
  let heroCasts = 0;
  hero?.traverse((o) => { if (o.isMesh && o.castShadow) heroCasts++; });
  const rows = [...moved].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => "  " + n + "  " + k);
  return "shade: counted " + (canvas.__info().shade - first) + " times in " + FRAMES + " frames; throw " + casts + ", take " + takes + "; " + lamp + "; hero " + (hero ? "shown " + hero.visible + " at " + hero.position.toArray().map((v) => v.toFixed(1)) + " parts that throw " + heroCasts : "none") + "\\nframes with the count: " + split.with[0] + ", calls " + Math.round(split.with[1] / Math.max(1, split.with[0])) + ", triangles " + Math.round(split.with[2] / Math.max(1, split.with[0])) + "; without: " + split.without[0] + ", calls " + Math.round(split.without[1] / Math.max(1, split.without[0])) + ", triangles " + Math.round(split.without[2] / Math.max(1, split.without[0])) + "\\nmoved (frames of " + FRAMES + "):\\n" + rows.join("\\n");
})()`;
const SQUARE = [[0, 20, 0], [1, 20, 0], [0, 21, 0]];

try {
  if (process.env.SHEET_ONLY !== "1") {
    if (wants("day") || wants("dragons")) {
      const tab = await openTab(W, H, { mobile: true, reduced: process.env.STILL === "1" });
      say(await walk(tab, false), "day: the walk began");
      if (wants("day")) {
        await shoot(tab, "road", ROAD, EAST, 0, 1, 0);
        await shoot(tab, "beach", BEACH, EAST, 0.06, 2, 800);
        if (!VIEWS || VIEWS.includes("beach")) await cost(tab, "the beach, to the sea");
        if (process.env.SHADE === "1") console.log(`beach ${await tab.evaluate(SHADE)}`);
        // (the square of the village, to the north, looking a little down: where the shadows of the lamps, the houses and the hero lie on the tiles)
        if (VIEWS?.includes("square")) {
          await shoot(tab, "square", SQUARE, Math.PI, -0.22, 1, 0);
          await cost(tab, "the square of the village");
          if (process.env.SHADE === "1") console.log(`square ${await tab.evaluate(SHADE)}`);
        }
        // the castle from near: before the gate, under a tower of the corner, and in the court
        if (VIEWS?.includes("castle")) {
          await shoot(tab, "castle", [[-14, -26, 0], [-13, -26, 0], [-14, -25, 0]], Math.PI, 0.12, 1, 0, 0);
          await shoot(tab, "castle", [[4, -30, 0], [6, -28, 0], [8, -26, 0]], Math.PI + 0.35, 0.2, 1, 0, 1);
          await cost(tab, "the castle");
          await shoot(tab, "castle", [[-14, -46, 2], [-14, -45, 2], [-13, -47, 2]], Math.PI, 0.1, 1, 0, 2);
        }
        // the rest of the castle: the star tower from the south-east, the castle from behind, and a tower of the gate from the court, close by
        if (VIEWS?.includes("round")) {
          await shoot(tab, "round", [[26, -44, 0], [24, -42, 0], [28, -40, 0], [20, -40, 0]], Math.PI + 0.4, 0.25, 1, 0, 0);
          await shoot(tab, "round", [[-14, -80, 0], [-10, -78, 0], [-18, -82, 0], [-14, -76, 0]], 0, 0.15, 1, 0, 1);
          await shoot(tab, "round", [[-10, -45, 2], [-11, -46, 2], [-10, -47, 2]], 0, 0.1, 1, 0, 2);
        }
        // (any places at all: VIEWS=at AT="x,z,floor,yaw,pitch;x,z,floor,yaw,pitch")
        await shootAt(tab, "at");
        // (EVAL="an expression": counted on the page and printed)
        if (process.env.EVAL) console.log(await tab.evaluate(process.env.EVAL));
        await shoot(tab, "swim", SWIM, EAST, 0.04, 1, 0, 0);
        await shoot(tab, "swim", AT_RIDGE, EAST, 0, 1, 0, 1);
        // the mountain of the dragons: from the road, in the court, the mine, the springs, back from the summit
        await shoot(tab, "nests", [[-72, 0, 0]], -EAST, 0.05, 1, 0, 0);
        await shoot(tab, "nests", [[-108, 0.5, 0]], -EAST, 0.1, 1, 0, 1);
        await shoot(tab, "nests", [[-149, -24, 7]], Math.PI, 0.1, 1, 0, 2);
        await shoot(tab, "nests", [[-135.5, 36, 2]], -EAST, 0.15, 1, 0, 3);
        await shoot(tab, "nests", [[-184.2, 3.5, 18]], EAST, -0.1, 1, 0, 4);
        await shoot(tab, "close", CLOSE, EAST, 0, 1, 0, 0);
        await shoot(tab, "rock", ROCK, TO_SERPENT, -0.04, 3, 800);
        await shoot(tab, "rock", ROCK, TO_SERPENT, -0.45, 1, 0, 3);
        await shoot(tab, "mouth", MOUTH, EAST, 0.12, 1, 0, 0);
        await shoot(tab, "mouth", MOUTH, EAST + 0.9, 0.2, 1, 0, 1);
        await shoot(tab, "peaks", ROAD, EAST + 1, -0.1, 1, 0, 0);
        // round 3: the mountains from the village (to the west, to the north, to the sun in the north-north-west, to the south) and from the west edge of the walk
        VILLAGE_WEST.forEach((at, n) => shots.push(["west", [at], WEST, UP, n]));
        VILLAGE_NORTH.forEach((at, n) => shots.push(["north", [at], Math.PI, UP, n]));
        shots.push(["sun", SUN_FROM, Math.PI + SUN_TURN, UP, 0], ["south", SOUTH_FROM, 0, UP, 0], ["edge", WEST_EDGE, WEST, UP, 0]);
        for (const [id, tries, yaw, pitch, n] of shots) await shoot(tab, id, tries, yaw, pitch, 1, 0, n);
      }
      if (wants("whale")) await shoot(tab, "whale", WHALE_FROM, EAST, 0, WHALE_FRAMES, 5000);
      if (wants("dragons")) await shoot(tab, "dragons", VILLAGE, TO_DRAGONS, -0.12, 3, 500);
      for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console day: ${l}`);
      await tab.close();
    }
    if (wants("night")) {
      const tab = await openTab(W, H, { mobile: true });
      say(await walk(tab, true), "night: the walk began");
      await shootAt(tab, "at-night");
      await shoot(tab, "night", BEACH, EAST, 0.06, 1, 0, 0);
      await shoot(tab, "night", ROCK, TO_SERPENT, -0.04, 1, 0, 1);
      // (the settlement by night: from the meadow, and in the court with a dragon on its perch over it)
      if (VIEWS?.includes("nests")) {
        await shoot(tab, "nests", [[-72, 0, 0]], -EAST, 0.05, 1, 0, 10);
        await shoot(tab, "nests", [[-108, 0.5, 0]], -EAST, 0.1, 1, 0, 11);
      }
      if (VIEWS?.includes("dusk")) {
        await shoot(tab, "dusk", [[4, -30, 0], [6, -28, 0], [8, -26, 0]], Math.PI + 0.35, 0.2, 1, 0, 0);
        await shoot(tab, "dusk", SQUARE, Math.PI, -0.22, 1, 0, 1);
      }
      for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console night: ${l}`);
      await tab.close();
    }
    if (wants("still")) {
      const tab = await openTab(W, H, { mobile: true, reduced: true });
      say(await walk(tab, false), "less motion: the walk began");
      await shoot(tab, "still", BEACH, EAST, 0.06, 2, 4000);
      await tab.close();
    }
  }

  if (process.env.SHEET === "0") throw Object.assign(new Error("no sheet"), { quiet: true });
  /* the sheet: every frame at its own size, three in a row, with its words under it */
  // every line is a pair: the frame of round 1 (left) and the frame of round 2 from the same point (right); a frame that has no pair stands with another of round 2
  const pair = (id, n, words, m = n) => [[was(id, m), `было: ${words}`], [file(id, n), `стало: ${words}`]];
  const rows = [
    ["Горы с пляжа и с дороги (Г2)", [...pair("beach", 0, "с пляжа на восток"), ...pair("road", 0, "с дороги на восток"), ...pair("peaks", 0, "с дороги на юго-восток")]],
    ["Горы из деревни (Г2): на запад, на север, на солнце (северо-северо-запад), на юг, с западного края", [[file("west", 0), "стало: из деревни на запад, точка 1"], [file("west", 1), "стало: из деревни на запад, точка 2"], [file("north", 0), "стало: из деревни на север, точка 1"], [file("north", 1), "стало: из деревни на север, точка 2"], [file("sun", 0), "стало: на солнце из середины мира"], [file("south", 0), "стало: на юг"], [file("edge", 0), "стало: с западного края на запад"], [file("dragons", 0), "стало: драконы у пиков запада"]]],
    ["Скалы гряды вблизи (Г1)", [...pair("swim", 1, "у гряды"), [file("close", 0), "стало: скала гряды вплотную"], ...pair("swim", 0, "герой плывёт к гряде")]],
    ["Герой на низкой скале (Г3)", [...pair("rock", 2, "на скале, 1,6 с"), [file("rock", 3), "стало: на скале, взгляд вниз"], [file("rock", 0), "стало: на скале, 0,0 с"]]],
    ["Устье речки", [...pair("mouth", 0, "устье, вдоль речки на восток"), ...pair("mouth", 1, "устье, с берега наискось")]],
    ["Ночь (Г4): с пляжа, со скалы", [...pair("night", 0, "ночь: с пляжа"), ...pair("night", 1, "ночь: со скалы")]],
  ];
  const figure = ([path, words]) => (existsSync(path) ? `<figure><img src="file://${path}" width="${W}" height="${H}"><figcaption>${words}</figcaption></figure>` : `<figure><figcaption>нет кадра: ${words}</figcaption></figure>`);
  const parts = rows.map(([title, frames]) => {
    const lines = [];
    for (let i = 0; i < frames.length; i += 2) lines.push(`<section>${frames.slice(i, i + 2).map(figure).join("")}</section>`);
    return `<h2>${title}</h2>${lines.join("\n")}`;
  });
  const width = W * 2 + 48;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 18px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } h2 { font-size: 20px; margin: 14px 0 8px; } section { display: flex; gap: 16px; margin-bottom: 14px; align-items: flex-start; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>Берег моря на востоке: пляж, лагуна, гряда, змей, кит, драконы (кадры из игры, 844×390, камера за спиной героя)</h1>${parts.join("\n")}</body></html>`;
  const page = `${DIR}round3.html`;
  writeFileSync(page, html);
  const tab = await openTab(width, 800);
  await tab.goto(`file://${page}`, 2500);
  const tall = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
  await tab.send("Emulation.setDeviceMetricsOverride", { width, height: tall, deviceScaleFactor: 1, mobile: false });
  await pause(600);
  const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${DIR}round3.png`, Buffer.from(s.result.data, "base64"));
  console.log(`sheet ${DIR}round3.png ${width}x${tall}`);
  await tab.close();
} catch (err) {
  if (!err?.quiet) red++;
  if (!err?.quiet) console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
