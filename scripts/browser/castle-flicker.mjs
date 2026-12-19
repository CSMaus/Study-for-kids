// the pair of pictures for the flicker (docs/story-pack-k2-cas/90-ACCEPTANCE.md, section 5, last paragraph): each view of the fly-round is taken twice, the second time after the camera was turned by
// about a thousandth of a radian (a drag of 0.1 px by the orbit controls: 2 pi * 0.1 / height of the picture), and the two are compared: the pixels that changed by more than 16 % (40 of 255) are counted
// by ImageMagick `compare` and a picture of them is kept. a view is also taken twice with no move, for the noise of the browser. the browser has a graphics card through ANGLE Metal but no real screen, so
// the result is called "the check by a pair of pictures", not "no flicker". a turn by a thousandth moves the edges too: the count includes the edges, so it is read with the picture of the difference
// (speckle on a large smooth face is the finding; a thin line along an edge is not).
// usage: node castle-flicker.mjs <place...>   places: rooms (throne ... nest) and outer; out: shots/castle-q1/flicker/<place>-<view>-{a,b,diff}.png and flicker-<place>.log
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

const OUT = `${DIR}flicker/`;
mkdirSync(OUT, { recursive: true });
const places = process.argv.slice(2);
limit(60000 + places.length * 150000, "castle-flicker");
const tab = await openTab(1200, 800);
const W = 1200;
const centre = async () => JSON.parse(await tab.evaluate(`(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`));
const nudge = async (dx) => {
  const [x, y] = await centre();
  await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
  await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + dx, y, button: "left", buttons: 1 });
  await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x + dx, y, button: "left", buttons: 0, clickCount: 1 });
  await pause(1500);
};
const compare = (a, b, diff) => {
  const r = spawnSync("compare", ["-metric", "AE", "-fuzz", "16%", a, b, diff], { encoding: "utf8", timeout: 60000 });
  return Number((r.stderr || "").trim().split(" ")[0]) || 0;
};
const lines = [];
const jobs = [];
for (const p of places) {
  if (p === "outer") for (const c of ["front", "side", "top", "gate", "court"]) jobs.push([`outer-${c}`, `/castle-outer?stage=20&annexes=all&camera=${c}&still=1`]);
  else for (const v of ["main", "door", "near", "top"]) jobs.push([`${p}-${v}`, `/castle-gallery?room=${p}&view=${v}&still=1`]);
}
for (const [name, url] of jobs) {
  await tab.goto(url, 5500);
  const a = `${OUT}${name}-a.png`, a2 = `${OUT}${name}-a2.png`, b = `${OUT}${name}-b.png`;
  await tab.shoot(a);
  await tab.shoot(a2);
  await nudge(0.1);
  await tab.shoot(b);
  const noise = compare(a, a2, `${OUT}${name}-noise.png`);
  const moved = compare(a, b, `${OUT}${name}-diff.png`);
  const line = `${name}: pixels over 16% with no move ${noise}, after a turn of about 0.001 rad ${moved} of ${W * 800} (${((100 * moved) / (W * 800)).toFixed(2)} %)`;
  lines.push(line);
  console.log(line);
}
writeFileSync(`${DIR}flicker-${places.join("-")}.log`, `${lines.join("\n")}\nconsole: ${[...new Set(tab.lines)].join(" / ") || "none"}\n`);
await tab.close();
process.exit(0);
