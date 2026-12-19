// the walk of the whole series of the castle page by "next" and back by "back" (docs/story-pack-k2-cas/90-ACCEPTANCE.md, section 6), through the browser on port 9391.
// after each item: a picture, the counter, and what the list of parts that stand (window.__castle, development only) gained or lost; at the end: what stands, whether "back" to the start
// gives the counter and the parts of the start, the console. the pictures are put in sheets of ten (montage).
// usage: node castle-row.mjs <steps> <width> [settleMs]    out: shots/castle-q1/row-s<steps>-w<width>-<n>.jpg, raw/row-s<steps>-w<width>-<item>.png, row-s<steps>-w<width>.json
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

const [steps = "20", width = "1200", settle = "1800"] = process.argv.slice(2);
const w = Number(width);
limit(900000, "castle-row");
mkdirSync(`${DIR}raw/`, { recursive: true });
const tab = await openTab(w, w <= 600 ? 844 : 800, { mobile: w <= 600 });
await tab.goto(`/castle?view=1&steps=${steps}`, 7000);

const read = () => tab.evaluate(`(() => {
  const p = document.querySelector('[data-slot="castle"]'); if (!p) return null;
  const q = (s) => document.querySelector(s), c = window.__castle;
  return { step: Number(p.dataset.step), count: Number(p.dataset.count), text: q('[data-part="counter"]')?.textContent ?? '', nextOff: q('[data-castle="next"]')?.disabled ?? null, backOff: q('[data-castle="back"]')?.disabled ?? null,
    built: c ? JSON.stringify(c.built()) : null, marks: c ? JSON.stringify(c.marks()) : null, room: c ? JSON.stringify(c.room()) : null, label: document.querySelector('canvas')?.getAttribute('aria-label') ?? document.querySelector('[role="img"]')?.getAttribute('aria-label') ?? null };
})()`);
const click = (what) => tab.evaluate(`document.querySelector('[data-castle="${what}"]').click()`);
const names = (s) => { try { const v = JSON.parse(s); return Array.isArray(v) ? v.map(String) : Object.entries(v).map(([k, x]) => `${k}=${JSON.stringify(x)}`); } catch { return [String(s)]; } };
const diff = (a, b) => { const A = new Set(names(a)), B = new Set(names(b)); return { added: [...B].filter((x) => !A.has(x)), lost: [...A].filter((x) => !B.has(x)) }; };

const start = await read();
if (!start) { console.log("RED no castle panel", tab.lines.join(" / ")); await tab.close(); process.exit(1); }
const geometry = await tab.evaluate(`(() => { const side = document.querySelector('[data-slot="side"]').getBoundingClientRect(), stage = document.querySelector('[data-slot="stage"]').getBoundingClientRect();
  const small = [...document.querySelectorAll('[data-slot="side"] button, [data-slot="side"] a, [data-slot="side"] [role="slider"], [data-slot="side"] input')].map((b) => { const r = b.getBoundingClientRect(); return [(b.textContent || b.getAttribute('aria-label') || b.tagName).trim().slice(0, 14), Math.round(r.width), Math.round(r.height)]; }).filter((x) => x[1] < 44 || x[2] < 44);
  return { panelShare: Number((side.height / Math.max(1, stage.height)).toFixed(3)), panelWidth: Math.round(side.width), overflowX: document.documentElement.scrollWidth > innerWidth, under44: small }; })()`);
console.log(`w${w} steps ${steps} start: ${JSON.stringify({ step: start.step, count: start.count, text: start.text })} geometry ${JSON.stringify(geometry)}`);

const rows = [{ ...start, shot: "" }];
const name = (n) => `${DIR}raw/row-s${steps}-w${w}-${String(n).padStart(2, "0")}.png`;
await tab.shoot(name(0));
let guard = 0;
while (guard++ < 60 && !rows[rows.length - 1].nextOff) {
  await click("next");
  await pause(Number(settle));
  const r = await read();
  await tab.shoot(name(r.step));
  const d = diff(rows[rows.length - 1].built, r.built), m = diff(rows[rows.length - 1].marks, r.marks);
  rows.push({ ...r, d, m });
  console.log(`item ${String(r.step).padStart(2)} | ${r.text} | built +${JSON.stringify(d.added)} -${JSON.stringify(d.lost)} | marks +${m.added.length} -${m.lost.length} | room ${r.room}`);
}
const last = rows[rows.length - 1];
console.log(`end: step ${last.step} of ${last.count}, next ${last.nextOff ? "off" : "ON"}, built ${names(last.built).length} parts`);
const endShot = `${DIR}raw/row-s${steps}-w${w}-end.png`;
await tab.shoot(endShot);

guard = 0;
let back = await read();
while (guard++ < 60 && !back.backOff) { await click("back"); await pause(Math.min(Number(settle), 900)); back = await read(); }
console.log(`back to the start: step ${back.step}, counter "${back.text}" (start "${start.text}"), counter same ${back.text === start.text}, built same ${back.built === start.built}, marks same ${back.marks === start.marks}`);
await tab.shoot(`${DIR}raw/row-s${steps}-w${w}-back.png`);
console.log(`console lines ${tab.lines.length}`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
writeFileSync(`${DIR}row-s${steps}-w${w}.json`, JSON.stringify({ start, geometry, rows: rows.map((r) => ({ step: r.step, text: r.text, d: r.d, m: r.m && { added: r.m.added.length, lost: r.m.lost.length }, room: r.room })), back: { text: back.text, builtSame: back.built === start.built, marksSame: back.marks === start.marks }, console: tab.lines }, null, 1));

// sheets of ten
for (let first = 0; first < rows.length; first += 10) {
  const args = [];
  for (const r of rows.slice(first, first + 10)) args.push("-label", `${r.step}: ${r.text}`.slice(0, 60), name(r.step));
  const out = `${DIR}row-s${steps}-w${w}-${first / 10 + 1}.jpg`;
  const res = spawnSync("montage", [...args, "-tile", w <= 600 ? "5x" : "5x", "-geometry", w <= 600 ? "230x498+3+3" : "420x280+3+3", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", "-pointsize", "13", "-background", "white", "-quality", "80", out], { encoding: "utf8", timeout: 120000 });
  console.log(res.status === 0 ? `sheet ${out}` : `RED montage ${res.stderr}`);
}
await tab.close();
process.exit(0);
