// a page for the owner to choose the colours of the atlas herself (23.12.2026): the atlas is opened in the game by day and by night (1280x800), as atlas-shots.mjs does, and its drawing
// is taken whole, with the styles of the page, into one file, .local/atlas/palette.html. there every colour of the atlas has a picker, named as the palette names it
// (ui-kit/src/components/castle-atlas/palette.ts), the hero and the beacons among them; a choice repaints the atlas at once. the game is not changed: only read.
//   CDP_PORT=9392 node scripts/browser/atlas-palette-page.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9392;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "atlas-palette";
const { openTab, pause } = await import("./castle-cdp.mjs");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const ROOT = new URL("../../", import.meta.url).pathname;
const OUT = `${ROOT}.local/atlas/palette.html`;

/** the names of the colours, from the palette file: group → name → hex */
function paletteNames() {
  const src = readFileSync(`${ROOT}ui-kit/src/components/castle-atlas/palette.ts`, "utf8");
  const groups = {};
  const re = /export const (\w+)(?::\s*[\w<>, ]+)?\s*=\s*\{([\s\S]*?)\n\};/g;
  for (let m; (m = re.exec(src)); ) {
    const names = {};
    for (const n of m[2].matchAll(/(\w+):\s*"(#[0-9a-fA-F]{6})"/g)) names[n[1]] = n[2].toLowerCase();
    for (const t of m[2].matchAll(/(\w+):\s*\{([^}]*)\}/g)) for (const n of t[2].matchAll(/(\w+):\s*"(#[0-9a-fA-F]{6})"/g)) names[`${t[1]}.${n[1]}`] = n[2].toLowerCase();
    groups[m[1]] = names;
  }
  return groups;
}

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const ATLAS = `document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 250) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(250);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  const r = await import("/src/castle/state/rules.ts");
  let s = previewState("built");
  s = r.openChest(s, "throne"); s = r.findIn(s, "throne"); s = r.openChest(s, "bedroom");
  storeCastle(s);
  await (await import("/src/i18n.ts")).default.changeLanguage("ru");
  return "seeded";
})()`;

/** the atlas as it stands on the page: its markup, with every fill, stroke and stop colour written onto the element as the browser computed it, so the file needs no game */
const TAKE = `(() => {
  const layer = document.querySelector('[data-slot="castle-atlas"][data-part="layer"]');
  if (!layer) return null;
  const hex = (c) => { const m = String(c).match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/); return m ? "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("") : null; };
  for (const el of layer.querySelectorAll("*")) {
    const cs = getComputedStyle(el);
    for (const prop of ["fill", "stroke", "stop-color", "color", "background-color", "border-color"]) {
      const h = hex(cs.getPropertyValue(prop));
      if (h && !(prop === "background-color" && /rgba\\(0, 0, 0, 0\\)/.test(cs.getPropertyValue(prop)))) el.setAttribute("data-c-" + prop, h);
    }
  }
  const css = [...document.styleSheets].map((s) => { try { return [...s.cssRules].map((r) => r.cssText).join("\\n"); } catch { return ""; } }).join("\\n");
  return JSON.stringify({ html: layer.outerHTML, css });
})()`;

const taken = {};
try {
  for (const night of [false, true]) {
    const tab = await openTab(1280, 800, {});
    const q = night ? "?night=1" : "";
    await tab.goto(`/castle${q}`, 3000);
    await tab.evaluate(SEED);
    await tab.goto(`/castle${q}`, 3000);
    await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
    for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
      await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
      await until(tab, `(${STATE}).startsWith("walk")`, 30000);
    }
    await pause(2500);
    await tab.evaluate(`document.querySelector('[data-game="hud.map"]')?.click(); "ok"`);
    const shown = await until(tab, ATLAS, 10000);
    await pause(2500);
    const raw = await tab.evaluate(TAKE);
    console.log(`${shown && raw ? "ok " : "RED"} ${night ? "night" : "day"}: ${raw ? raw.length : 0} chars`);
    taken[night ? "night" : "day"] = raw ? JSON.parse(raw) : null;
    await tab.close();
  }
} finally {
  if (own) await own.stop();
}

const names = paletteNames();
const SETS = { day: ["DAY", "DAY_ENT", "DAY_MARKS", "MARKS", "ROOM_WASH"], night: ["NIGHT", "NIGHT_ENT", "MARKS", "ROOM_LIGHT"] };
const fix = (css) => css.replace(/url\((["']?)\//g, "url($1http://localhost:1273/");
const data = JSON.stringify({ names, sets: SETS, day: taken.day, night: taken.night });

const page = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><title>Атлас: подбор цветов</title>
<style>${fix((taken.day?.css ?? "") + "\n" + (taken.night?.css ?? ""))}</style>
<style>
  html, body { margin: 0; height: 100%; background: #1b1830; font-family: system-ui, sans-serif; color: #eee; }
  #wrap { display: grid; grid-template-columns: 1fr 360px; height: 100vh; }
  #stage { position: relative; overflow: hidden; transform: translateZ(0); z-index: 0; }
  #side { position: relative; z-index: 1; }
  #stage [data-slot="castle-atlas"][data-part="layer"] { position: absolute !important; left: 0 !important; top: 0 !important; width: 100vw !important; height: 100vh !important; zoom: calc((100vw - 360px) / 100vw); }
  #side { overflow: auto; padding: 12px; background: #262240; border-left: 1px solid #3b3660; }
  #side h2 { font-size: 15px; margin: 14px 0 6px; color: #f4c86a; }
  .row { display: flex; align-items: center; gap: 8px; margin: 3px 0; font-size: 12px; }
  .row input[type=color] { width: 40px; height: 26px; border: 0; padding: 0; background: none; cursor: pointer; }
  .row code { color: #aaa; font-size: 11px; }
  .row.changed span { color: #9fe0a8; font-weight: 600; }
  .mode { display: flex; gap: 6px; }
  .mode button, #copy, #reset { flex: 1; padding: 8px; border-radius: 8px; border: 1px solid #5b5490; background: #312c57; color: #fff; cursor: pointer; font-size: 14px; }
  .mode button[aria-pressed=true] { background: #7a68dc; }
  #out { width: 100%; height: 110px; margin-top: 8px; background: #14112f; color: #ddd; font-size: 11px; }
  .hint { font-size: 12px; color: #bbb; margin: 6px 0; }
</style></head>
<body><div id="wrap"><div id="stage"></div><div id="side">
  <div class="mode"><button data-m="day">День</button><button data-m="night">Ночь</button></div>
  <p class="hint">Меняй цвет — атлас перекрашивается сразу. Сначала идут человечек и маячки, потом земля, потом остальное. Готовые цвета — кнопка внизу.</p>
  <div id="list"></div>
  <button id="reset">Вернуть исходные цвета этого режима</button>
  <button id="copy" style="margin-top:6px">Показать выбранные цвета</button>
  <textarea id="out" readonly></textarea>
</div></div>
<script>
const D = ${data};
const PROPS = ["fill", "stroke", "stop-color", "color", "background-color", "border-color"];
const chosen = { day: {}, night: {} };
let mode = "night";
const FIRST = ["hero", "heroLight", "heroGlow", "heroRim", "heroShade", "beacon", "beaconCore", "beaconRim", "beaconGlow", "tip", "tipText", "grass", "grassLine", "grassWash", "court", "paper", "paper0", "paper1", "paper2", "parch0", "parch1", "parch2"];
function draw() {
  for (const b of document.querySelectorAll(".mode button")) b.setAttribute("aria-pressed", String(b.dataset.m === mode));
  const t = D[mode];
  const stage = document.getElementById("stage");
  stage.innerHTML = t ? t.html : "<p style='padding:20px'>Атлас в этом режиме не снялся</p>";
  // the colours used on the page, and the names the palette gives them
  const used = new Set();
  for (const el of stage.querySelectorAll("*")) for (const p of PROPS) { const h = el.getAttribute("data-c-" + p); if (h) used.add(h); }
  const byHex = {};
  for (const g of D.sets[mode]) for (const [n, h] of Object.entries(D.names[g] || {})) if (used.has(h)) (byHex[h] ||= []).push(n);
  for (const h of used) byHex[h] ||= ["(без имени)"];
  const rank = (ns) => { const i = Math.min(...ns.map((n) => { const k = FIRST.indexOf(n); return k < 0 ? 999 : k; })); return i; };
  const list = document.getElementById("list");
  list.innerHTML = "";
  const groups = [["Человечек и маячки", (ns) => ns.some((n) => /^(hero|beacon|tip)/.test(n))], ["Земля и бумага", (ns) => ns.some((n) => /grass|court|paper|parch/.test(n))], ["Остальное", () => true]];
  const placed = new Set();
  for (const [title, test] of groups) {
    const hs = Object.keys(byHex).filter((h) => !placed.has(h) && test(byHex[h])).sort((a, b) => rank(byHex[a]) - rank(byHex[b]));
    if (!hs.length) continue;
    const h2 = document.createElement("h2"); h2.textContent = title; list.append(h2);
    for (const h of hs) {
      placed.add(h);
      const row = document.createElement("label"); row.className = "row";
      const inp = document.createElement("input"); inp.type = "color"; inp.value = chosen[mode][h] || h;
      const name = document.createElement("span"); name.textContent = byHex[h].join(", ");
      const code = document.createElement("code"); code.textContent = h;
      if (chosen[mode][h]) row.classList.add("changed");
      inp.addEventListener("input", () => { chosen[mode][h] = inp.value; row.classList.add("changed"); paint(); });
      row.append(inp, name, code); list.append(row);
    }
  }
  paint();
}
function paint() {
  const map = chosen[mode];
  for (const el of document.getElementById("stage").querySelectorAll("*")) for (const p of PROPS) {
    const h = el.getAttribute("data-c-" + p);
    if (!h) continue;
    if (map[h]) el.style.setProperty(p, map[h], "important"); else el.style.removeProperty(p);
  }
}
for (const b of document.querySelectorAll(".mode button")) b.addEventListener("click", () => { mode = b.dataset.m; draw(); });
document.getElementById("reset").addEventListener("click", () => { chosen[mode] = {}; draw(); });
document.getElementById("copy").addEventListener("click", () => {
  const lines = [];
  for (const m of ["day", "night"]) for (const [from, to] of Object.entries(chosen[m])) lines.push((m === "day" ? "день" : "ночь") + ": " + from + " → " + to);
  document.getElementById("out").value = lines.join("\\n") || "Пока ничего не изменено";
});
draw();
</script></body></html>`;
writeFileSync(OUT, page);
console.log(`written ${OUT}`);
process.exit(0);
