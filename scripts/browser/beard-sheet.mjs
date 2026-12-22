// every beard and every moustache at every length, on the hero in the editor, put side by side: node scripts/browser/beard-sheet.mjs
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT, needs the dev server on :1273. a new game opens the editor (less motion is asked for, so the hero stands still,
// turned a little to show its face); the hair is made black and short, then each shape is chosen by the buttons of the editor (the beards with no moustache, the moustaches with no beard,
// and a few pairs) and the head is shot close. the shots are put in a grid (a row a shape, a column a length) on an empty page and that is shot.
// out: shots/hero/beards/<part>-<shape>-<length>.png and shots/hero/beards/sheet-<beards|moustaches|pairs>.png
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { PORT, limit, openTab, pause } from "./castle-cdp.mjs";

limit(600000, "beard-sheet");
const OUT = new URL("../../shots/hero/beards/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const LOOK = JSON.parse(readFileSync(new URL("../../src/game/look.json", import.meta.url), "utf8"));
const LENGTHS = Object.keys(LOOK.lengths);
const BEARDS = Object.keys(LOOK.beards).filter((b) => b !== "none");
const MOUSTACHES = Object.keys(LOOK.moustaches).filter((m) => m !== "none");
const PAIRS = [["wide", "handlebar"], ["bushy", "brush"], ["goatee", "droopy"], ["square", "thin"], ["sparse", "pencil"], ["chinstrap", "droopy"], ["narrow", "handlebar"]];

const browser = await launchBrowser({ port: PORT });
const tab = await openTab(1280, 800, { reduced: true });
const press = (selector) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "none"; el.click(); return "ok"; })()`);
const choose = async (part, id) => {
  if ((await press(`[data-look="${part}"]`)) !== "ok") return "none";
  await pause(80);
  const ok = await press(`[data-look="${part}.${id}"]`);
  await pause(80);
  return ok;
};

await tab.goto("/castle", 1500);
await tab.evaluate(`localStorage.clear(); "ok"`);
await tab.goto("/castle", 6000);
await press('[data-game="start.play"]');
for (let i = 0; i < 60 && (await tab.evaluate(`window.__game?.state()`)) !== "pause.hero"; i++) await pause(500);
await pause(2000);
await choose("hair", "black");
await press('[data-look="style.short"]');
// a chestnut beard on black hair, so the shape is seen against the hair; the length and colour lists come with the first beard
await choose("beard", "wide");
await choose("beardColour", "chestnut");
await pause(300);
const r = await tab.evaluate(`(() => { const c = document.querySelector('[data-game="look.preview"] canvas'); const r = c.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
// the head: the upper part of the picture
const clip = { x: r[0] + r[2] * 0.12, y: r[1] + r[3] * 0.06, width: r[2] * 0.76, height: r[3] * 0.38, scale: 2 };
const shot = async (file) => {
  await pause(450);
  const s = await tab.send("Page.captureScreenshot", { format: "png", clip });
  writeFileSync(file, Buffer.from(s.result.data, "base64"));
  return file;
};

const sheets = { beards: [], moustaches: [], pairs: [] };
let missing = 0;
const set = async (beard, moustache, length) => {
  for (const [part, id] of [["beard", beard], ["moustache", moustache], ["beardLength", length]]) {
    if ((await choose(part, id)) === "ok") continue;
    missing++;
    console.log(`нет ${part}.${id}`);
  }
};
for (const beard of BEARDS) {
  const row = [];
  for (const length of LENGTHS) {
    await set(beard, "none", length);
    row.push(await shot(`${OUT}beard-${beard}-${length}.png`));
  }
  sheets.beards.push([beard, row]);
}
for (const moustache of MOUSTACHES) {
  const row = [];
  for (const length of LENGTHS) {
    await set("none", moustache, length);
    row.push(await shot(`${OUT}moustache-${moustache}-${length}.png`));
  }
  sheets.moustaches.push([moustache, row]);
}
for (const [beard, moustache] of PAIRS) {
  const row = [];
  for (const length of LENGTHS) {
    await set(beard, moustache, length);
    row.push(await shot(`${OUT}pair-${beard}-${moustache}-${length}.png`));
  }
  sheets.pairs.push([`${beard} + ${moustache}`, row]);
}
// a colour of its own, and a light one on dark hair
await choose("beardColour", "golden");
await set("bushy", "handlebar", "long");
await shot(`${OUT}pair-golden-bushy-handlebar-long.png`);

const page = await openTab(1600, 2400);
for (const [name, rows] of Object.entries(sheets)) {
  const cells = rows
    .map(([shape, files]) => `<div class="name">${shape}</div>${files.map((f) => `<img src="data:image/png;base64,${readFileSync(f).toString("base64")}">`).join("")}`)
    .join("");
  const head = `<div></div>${LENGTHS.map((l) => `<div class="name">${l}</div>`).join("")}`;
  const html = `<body style="margin:0;background:#1d1838;color:#eee;font:20px sans-serif"><div style="display:grid;grid-template-columns:160px repeat(${LENGTHS.length},1fr);gap:4px;padding:6px;align-items:center">${head}${cells}</div><style>img{width:100%}.name{padding:4px}</style></body>`;
  const tree = await page.send("Page.getFrameTree");
  await page.send("Page.setDocumentContent", { frameId: tree.result.frameTree.frame.id, html });
  await pause(800);
  const height = await page.evaluate(`document.body.scrollHeight`);
  const s = await page.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1600, height, scale: 1 }, captureBeyondViewport: true });
  writeFileSync(`${OUT}sheet-${name}.png`, Buffer.from(s.result.data, "base64"));
  console.log(`${OUT}sheet-${name}.png`);
}
await page.close();
await tab.close();
await browser.stop();
console.log(missing ? `не найдено кнопок: ${missing}` : "готово");
process.exit(missing ? 1 : 0);
