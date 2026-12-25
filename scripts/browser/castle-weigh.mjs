// the weight of every room of the castle in the walk (the owner's word of 22.12.2026: the simple blocks were chosen to be light, so every room is to be as light as its picture allows): for each room,
// on the page /castle-walk?place=<room>&stages=20&annexes=all&done=1, the calls to draw and the triangles of a frame (the median over 2 s, the hero at the place one comes in, turned as it comes
// in and turned round), and what the scene keeps (window.__walk.weigh(): meshes, see-through meshes, lights, materials, geometries and their bytes, pictures and their bytes, what the renderer
// holds). pictures by day and by evening from both turns are kept for the eye: shots/castle-weigh/<tag>-<room>-<day|evening>-<0|1>.png. then the hero goes through every door of the castle,
// room after room, twice, and what the renderer holds is told after each round (it may not grow). the numbers go to shots/castle-weigh/<tag>.json
//   CDP_PORT=9394 node scripts/browser/castle-weigh.mjs before            every room and the round
//   CDP_PORT=9394 node scripts/browser/castle-weigh.mjs after nest kitchen  only these rooms (no round)
//   CDP_PORT=9394 node scripts/browser/castle-weigh.mjs after round        only the round through the doors
// it starts its own browser with no window by the common rules (browser.mjs) on its port when none answers there, and stops only that one. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser, browserOnPort } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { openTab, pause, limit } = await import("./castle-cdp.mjs");
const TAG = process.argv[2] ?? "run";
const ONLY = process.argv.slice(3);
// WEIGH_DIR=1: the pictures go to shots/castle-weigh/<tag>/ with no tag in their names, so two runs can be compared with shot-diff.mjs
const OUT = new URL(`../../shots/castle-weigh/${process.env.WEIGH_DIR ? `${TAG}/` : ""}`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
limit(900000, "castle-weigh");

const ROOMS = ["vestibule", "library", "throne", "kitchen", "music", "bedroom", "greenhouse", "tower", "nest"];
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const tab = await openTab(1200, 800);
const result = { tag: TAG, rooms: {} };

const WALKING = `window.__walk && window.__walk.where().phase === "walk"`;
const until = async (expression, most = 40000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
  }
  return false;
};
const where = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
const weigh = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.weigh())`));

/* ---------- each room: its frame and what it keeps, by day; its pictures by day and by evening ---------- */
for (const room of ROOMS) {
  if (ONLY.length && !ONLY.includes(room)) continue;
  for (const evening of [false, true]) {
    await tab.goto(`/castle-walk?place=${room}&stages=20&annexes=all&done=1${evening ? "&evening=1" : ""}`, 500);
    if (!(await until(WALKING))) {
      console.log(`${TAG} ${room}: the walk did not begin`);
      continue;
    }
    await pause(3500);
    const spawn = await where();
    const turns = [spawn.yaw, spawn.yaw + Math.PI];
    for (let n = 0; n < turns.length; n++) {
      await tab.evaluate(`window.__walk.put(${spawn.x}, ${spawn.z}, ${turns[n]}, 0.05, ${spawn.floor}); "ok"`);
      await pause(900);
      if (!evening) {
        const m = await tab.measure(2000);
        const w = await weigh();
        result.rooms[`${room}-${n}`] = { draws: m.draws, frameTris: m.tris, worst: m.worst, ...w };
        console.log(`${TAG} ${room} turn ${n}: draws ${m.draws} triangles ${m.tris} | ${JSON.stringify(w)}`);
      }
      await tab.shoot(`${OUT}${process.env.WEIGH_DIR ? "" : `${TAG}-`}${room}-${evening ? "evening" : "day"}-${n}.png`);
    }
  }
}

/* ---------- through every door, room after room, twice: what the renderer holds after each round ---------- */
if (!ONLY.length || ONLY.includes("round")) {
  await tab.goto(`/castle-walk?place=vestibule&stages=20&annexes=all&done=1`, 500);
  await until(WALKING);
  await pause(3000);
  const rounds = [];
  /** through a door by its id, and the place one is in after it */
  const go = async (door) => {
    const went = await tab.evaluate(`window.__walk.go(${JSON.stringify(door)})`);
    if (!went) return null;
    await pause(300);
    await until(WALKING);
    await pause(700);
    return (await where()).place;
  };
  for (let round = 0; round < 3; round++) {
    // a walk over the rooms: from each room through each of its open doors into a room not yet seen in this round, and back by the paired door
    const seen = new Set(["vestibule"]);
    const visit = async (here) => {
      const doors = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors())`)).filter((d) => d.state === "open" && d.to !== "world" && !seen.has(d.to));
      for (const d of doors) {
        if (seen.has(d.to)) continue;
        seen.add(d.to);
        const there = await go(d.id);
        if (there !== d.to) continue;
        await visit(there);
        const back = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors())`)).find((x) => x.to === here && x.state === "open");
        if (back) await go(back.id);
      }
    };
    await visit("vestibule");
    await pause(1500);
    const w = await weigh();
    rounds.push({ rooms: [...seen], heldGeometries: w.heldGeometries, heldTextures: w.heldTextures, programs: w.programs, place: (await where()).place });
    console.log(`${TAG} round ${round}: ${JSON.stringify(rounds[rounds.length - 1])}`);
  }
  result.round = rounds;
  // the one shelf of textures of the page (src/world/shared.ts): after the walk through every room the renderer holds no more than this many (382 when each room had its own copies, 240 on 23.12.2026)
  const MOST_TEXTURES = 250;
  const most = Math.max(...rounds.map((r) => r.heldTextures ?? 0));
  console.log(`${most <= MOST_TEXTURES ? "ok " : "RED"} textures after the walk through every room: ${most} of at most ${MOST_TEXTURES}`);
  if (most > MOST_TEXTURES) process.exitCode = 1;
}

for (const l of [...new Set(tab.lines)].slice(0, 20)) console.log(`console ${l}`);
writeFileSync(`${OUT}${TAG}${ONLY.length ? `-${ONLY.join("-")}` : ""}.json`, JSON.stringify(result, null, 2));
console.log(`written ${OUT}${TAG}.json`);
await tab.close();
await own?.stop();
process.exit(process.exitCode ?? 0);
