// the walk in the browser, the bot of the fix task F (shots/castle-f-w1/castle-bot.mjs) moved here for the task Q2, on the common part castle-cdp.mjs (port 9391, output folder shots/$CASTLE_OUT).
// it goes by the keys, as a child does, and steers by where the child is (`window.__walk`, development only). the way: the village, the path, the bridge, the gate, the court past the fountain, the vestibule, the
// stair, the gallery from end to end, the bedroom, and back to the village; then the vestibule, the throne hall, the greenhouse, back to the hall, the tower of the stargazer, back to the hall.
// each door gives a line: the seconds from the touch of the door to the place clear (the limit is 1.5 s) and whether the fog of the door was whole while the place was made.
// a picture that is nearly one colour (its jpeg is under 6 kB) is "inside a wall". a leg that does not come to its end in time, or in which the child does not move for 4 s, is named.
// usage: node castle-walkbot.mjs [width]     out: shots/<CASTLE_OUT>/bot-<leg>-<n>.jpg, one line a leg
import { writeFileSync } from "node:fs";
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

const width = Number(process.argv[2]) || 1200;
limit(600000, "castle-walkbot");
const tab = await openTab(width, width <= 600 ? 844 : 800, { mobile: width <= 600 });
const CODE = { KeyW: ["w", 87], KeyQ: ["q", 81], KeyE: ["e", 69] };
const held = new Set();
const key = (type, code) => tab.send("Input.dispatchKeyEvent", { type, code, key: CODE[code][0], windowsVirtualKeyCode: CODE[code][1] });
const keys = async (want) => {
  for (const code of [...held]) if (!want.has(code)) { held.delete(code); await key("keyUp", code); }
  for (const code of want) if (!held.has(code)) { held.add(code); await key("keyDown", code); }
};
const where = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
const call = async (expr) => JSON.parse((await tab.evaluate(`JSON.stringify(${expr} ?? null)`)) ?? "null");
const jpeg = async (file) => {
  const s = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 60 });
  const data = Buffer.from(s.result.data, "base64");
  writeFileSync(file, data);
  return data.length;
};
const turn = (d) => ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

const report = [];
const entries = [];
let doorAt = 0;
const flats = [];
let shotNo = 0;
async function goTo(x, z, leg, until, radius = 0.45) {
  let last = await where();
  let still = 0;
  for (let t = 0; t < 1500; t++) {
    const w = await where();
    if (until && until(w)) { doorAt = Date.now(); return true; }
    if (w.phase !== "walk") { await keys(new Set()); await pause(100); continue; }
    const dx = x - w.x, dz = z - w.z;
    if (Math.hypot(dx, dz) < radius) return true;
    const d = turn(Math.atan2(dx, dz) - w.yaw);
    const want = new Set();
    if (Math.abs(d) > 0.06) want.add(d > 0 ? "KeyQ" : "KeyE");
    if (Math.abs(d) < 0.5) want.add("KeyW");
    await keys(want);
    await pause(60);
    if (Math.hypot(w.x - last.x, w.z - last.z) < 0.02 && Math.abs(turn(w.yaw - last.yaw)) < 0.01) still += 0.06; else { still = 0; last = w; }
    if (still > 4) {
      await jpeg(`${DIR}bot-${leg}-stuck.jpg`);
      return `stuck at ${w.place} ${w.x.toFixed(2)},${w.z.toFixed(2)} floor ${w.floor} yaw ${w.yaw.toFixed(2)} (to the point ${d.toFixed(2)} rad) going to ${x.toFixed(2)},${z.toFixed(2)}`;
    }
    if (t % 70 === 0) {
      const size = await jpeg(`${DIR}bot-${leg}-${++shotNo}.jpg`);
      if (size < 6000) flats.push(`${leg} ${shotNo}`);
    }
  }
  return "time";
}

async function wayTo(goal) {
  if (goal.door) {
    const doors = await call(`window.__walk.doors()`);
    const d = doors.find((x) => x.id === goal.door);
    const cands = [];
    for (let x = d.zone.x0; x <= d.zone.x1; x += 0.25) for (let z = d.zone.z0; z <= d.zone.z1; z += 0.25) cands.push([x, z]);
    cands.sort((a, b) => Math.hypot(a[0] - d.at[0], a[1] - d.at[2]) - Math.hypot(b[0] - d.at[0], b[1] - d.at[2]));
    for (const [x, z] of cands) {
      const way = await call(`window.__walk.route(${x}, ${z}, ${d.floor}, 1)`);
      if (way) return way;
    }
    return null;
  }
  return call(`window.__walk.route(${goal.x}, ${goal.z}, ${goal.floor}, 1)`);
}

async function leg(name, goal) {
  const start = await where();
  const was = start.place;
  const way = await wayTo(goal);
  if (!way) { report.push(`${name}: NO WAY from ${start.place} ${start.x.toFixed(1)},${start.z.toFixed(1)} to ${JSON.stringify(goal)}`); return false; }
  const t0 = Date.now();
  let replanned = 0;
  let current = way;
  for (let i = 0; i < current.length; i++) {
    const [x, z] = current[i];
    const done = await goTo(x, z, name, goal.door ? (w) => w.place !== was || w.phase !== "walk" : null, 0.3);
    if (done !== true) {
      if (String(done).startsWith("stuck") && replanned < 6) {
        replanned++;
        const again = await wayTo(goal);
        if (again) { current = again; i = -1; continue; }
      }
      report.push(`${name}: RED ${done} (point ${i + 1} of ${current.length}, replanned ${replanned} times)`);
      await keys(new Set());
      return false;
    }
    const w = await where();
    if (goal.door && (w.place !== was || w.phase !== "walk")) break;
  }
  if (replanned) report.push(`${name}: way asked for again ${replanned} times`);
  await keys(new Set());
  if (goal.door) {
    let thick = false;
    for (let t = 0; t < 600; t++) {
      const w = await where();
      if (w.fog >= 1) thick = true;
      if (w.place !== was && w.phase === "walk") break;
      await pause(15);
    }
    const w2 = await where();
    entries.push(`${was} -> ${w2.place}: ${((Date.now() - doorAt) / 1000).toFixed(2)} s from the touch of the door to the place clear, fog whole in between: ${thick}`);
  }
  const w = await where();
  const size = await jpeg(`${DIR}bot-${name}-end.jpg`);
  if (size < 6000) flats.push(`${name} end`);
  report.push(`${name}: ok, now ${w.place} at ${w.x.toFixed(1)},${w.z.toFixed(1)} floor ${w.floor}, ${((Date.now() - t0) / 1000).toFixed(1)} s, last picture ${size} bytes`);
  return true;
}

await tab.goto("/castle-walk?stages=20&annexes=all&done=1", 9000);
await tab.evaluate(`document.querySelector('[data-part="surface"]')?.focus()`);
const spawns = async () => {
  for (let t = 0; t < 60; t++) {
    const s = await call(`window.__walk.spawns()`);
    const w = await where();
    if (w.phase === "walk" && (s.village || w.place !== "world")) return s;
    await pause(100);
  }
  return call(`window.__walk.spawns()`);
};
let ok = true;
ok = ok && (await leg("1-village-to-vestibule-door", { door: "entry" }));
ok = ok && (await leg("2-vestibule-to-gallery-east", await (async () => { const s = await spawns(); return { x: s["gallery-east"][0], z: s["gallery-east"][1], floor: s["gallery-east"][2] }; })()));
ok = ok && (await leg("3-gallery-end-to-end", await (async () => { const s = await spawns(); return { x: s["gallery-west"][0], z: s["gallery-west"][1], floor: s["gallery-west"][2] }; })()));
ok = ok && (await leg("4-gallery-to-bedroom-door", { door: "gallery-west" }));
if (ok) {
  const w = await where();
  const seats = await call(`window.__walk.seats()`);
  const chests = await call(`window.__walk.chests()`);
  const far = (chests[0] ?? seats[0])?.at;
  if (far) {
    let goal = null;
    for (const r of [1.5, 2, 2.5, 3]) {
      for (let a = 0; a < 16 && !goal; a++) {
        const x = far[0] + Math.cos((a * Math.PI) / 8) * r, z = far[2] + Math.sin((a * Math.PI) / 8) * r;
        if (await call(`window.__walk.route(${x}, ${z}, ${far[1]}, 2)`)) goal = { x, z, floor: far[1] };
      }
      if (goal) break;
    }
    ok = goal ? await leg("5-bedroom-across", goal) : false;
    if (!goal) report.push("5-bedroom-across: NO WAY to any point round the chest");
  }
  else report.push(`5-bedroom: nothing to walk to in ${w.place}`);
}
ok = ok && (await leg("6-bedroom-back-to-door", { door: "gallery-west" }));
ok = ok && (await leg("7-gallery-to-vestibule-entry-door", { door: "entry" }));
if (ok) {
  const here = await where();
  const s = await spawns();
  if (!s.village) { report.push(`8-court-to-village: the child is in ${here.place}, not in the world`); ok = false; }
  else ok = await leg("8-court-to-village", { x: s.village[0], z: s.village[1], floor: s.village[2] });
}
ok = ok && (await leg("9-village-to-vestibule-door", { door: "entry" }));
ok = ok && (await leg("10-vestibule-to-portal", { door: "portal" }));
ok = ok && (await leg("11-throne-to-greenhouse-door", { door: "hall-west" }));
ok = ok && (await leg("12-greenhouse-back-to-hall", { door: "hall-west" }));
ok = ok && (await leg("13-throne-to-tower-door", { door: "hall-east" }));
ok = ok && (await leg("14-tower-back-to-hall", { door: "hall-east" }));
report.push(`libraries held now: ${JSON.stringify(await call(`window.__walk.libs()`))}`);
for (const l of report) console.log(l);
console.log(flats.length ? `RED pictures that are one colour (inside a wall): ${flats.join(", ")}` : "no picture of one colour");
for (const l of entries) console.log(`door ${l}`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await keys(new Set());
await tab.close();
process.exit(0);
