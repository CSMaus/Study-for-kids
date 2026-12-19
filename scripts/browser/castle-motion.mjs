// the rows of the dragon's motion (docs/story-pack-k2-cas/30-DRAGON.md, section 9, point 8): twelve pictures a row, taken one after another in real time from the page that plays the motion,
// each labelled with the time since the first, put in a sheet of twelve (montage). the browser has no real screen, so each picture takes 100 to 300 ms to take: the times on the labels are the real ones.
// usage: node castle-motion.mjs     out: shots/castle-q1/motion-<name>.jpg and raw/motion-<name>-<n>.jpg
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

limit(600000, "castle-motion");
mkdirSync(`${DIR}raw/`, { recursive: true });
// the rows of the task Q2 (the names are those given on the command line, none given means all): the half circle of the arrival and the arrival from the wide view, the flight meadow to tower,
// the flight tower to meadow from its start and from its second 2 (the middle). the picture is the whole page, 1200 x 700, so that a dragon that leaves the left part is seen.
const ROWS = [
  ["leave", "/castle-dragon?state=leave&view=main", 450],
  ["circle", "/castle-dragon?state=circle&view=wide", 650],
  ["arrive", "/castle-dragon?state=arrive&view=main", 450],
  ["land", "/castle-dragon?state=arrive&t=3.9&play=1&view=main", 250],
  ["sleep", "/castle-dragon?state=sleep&from=lie&view=main", 300],
  ["stretch", "/castle-dragon?state=stretch&from=sleep&view=main", 600],
  ["hop", "/castle-dragon?mode=world&play=1", 450],
  ["hop-back", "/castle-dragon?mode=world&play=1&back=1", 450],
  ["circle-wide", "/castle-dragon?state=circle&view=wide&play=1", 650],
  ["arrive-wide", "/castle-dragon?state=arrive&view=wide&play=1", 450],
  ["circle-above", "/castle-dragon?state=circle&view=above&play=1", 650],
  ["meadow-tower", "/castle-dragon?mode=world&play=1&back=1", 450],
  ["tower-meadow", "/castle-dragon?mode=world&play=1", 450],
  ["tower-meadow-mid", "/castle-dragon?mode=world&play=1&t=2", 450],
];
const WANT = process.argv.slice(2);
const tab = await openTab(1200, 700);
for (const [name, url, gap] of ROWS.filter((r) => WANT.length === 0 || WANT.includes(r[0]))) {
  await tab.goto(url, 600);
  const t0 = Date.now();
  const labels = [];
  const files = [];
  for (let i = 0; i < 12; i++) {
    const file = `${DIR}raw/motion-${name}-${String(i).padStart(2, "0")}.jpg`;
    const s = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 72, clip: { x: 0, y: 0, width: 1200, height: 700, scale: 1 } });
    writeFileSync(file, Buffer.from(s.result.data, "base64"));
    files.push(file);
    labels.push(`${name} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await pause(gap);
  }
  const args = [];
  files.forEach((f, i) => args.push("-label", labels[i], f));
  const out = `${DIR}motion-${name}.jpg`;
  const r = spawnSync("montage", [...args, "-tile", "4x", "-geometry", "480x280+3+3", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", "-pointsize", "14", "-background", "white", "-quality", "80", out], { encoding: "utf8", timeout: 120000 });
  console.log(r.status === 0 ? `sheet ${out}` : `RED montage ${r.stderr}`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
