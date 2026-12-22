// the colours of the hero as they are drawn: in the editor of the hero, in the village and in rooms of the castle (by day): node scripts/browser/hero-colours.mjs [tag]
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT, needs the dev server on :1273. the top (and the hair) is given a colour of the palette, the picture is shot, and the
// pixels of the top are read: which pixels are the top is found by drawing it white and then black (the pixels that change), so nothing of the scene around is read. for each colour it prints the
// colour chosen, the median of the pixels of the top and the mean of its lightest tenth (the face the light falls on), with their hue, saturation and lightness.
// the editor is the real page of the game (/castle, a new game opens the editor); the village and the rooms are the page of development /castle-walk, the look given through window.__walk.look.
// out: shots/hero-colours/<place>-<colour>-<tag>.png and the numbers on the console
import { mkdirSync, readFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { PORT, limit, openTab, pause } from "./castle-cdp.mjs";

limit(600000, "hero-colours");
const OUT = new URL("../../shots/hero-colours/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const TAG = process.argv[2] ?? "now";
const LOOK = JSON.parse(readFileSync(new URL("../../src/game/look.json", import.meta.url), "utf8"));
const TOPS = ["white", "pink", "peach", "mint", "lilac", "yellow", "red", "navy", "black"];
const HAIRS = ["pink", "mint", "platinum", "black"];
const PLACES = (process.env.PLACES ?? "editor,world,vestibule,throne,kitchen").split(",");
const W = 1280;
const H = 800;

const browser = await launchBrowser({ port: PORT });

// SHEET=mint,pink: no measuring; the shots already taken of these colours of the top are put side by side, the editor and the village and the rooms before and after, in shots/hero-colours/sheet-<colour>.png
if (process.env.SHEET) {
  const { existsSync } = await import("node:fs");
  const tab = await openTab(1800, 1100);
  for (const name of process.env.SHEET.split(",")) {
    const cells = [["editor", "before"], ["world", "before"], ["vestibule", "before"], ["throne", "before"], ["kitchen", "before"], ["editor", "before"], ["world", "after"], ["vestibule", "after"], ["throne", "after"], ["kitchen", "after"]]
      .map(([place, tag]) => [place, tag, `${OUT}${place}-shirt-${name}-${tag}.png`])
      .map(([place, tag, file]) => `<figure><img src="data:image/png;base64,${existsSync(file) ? readFileSync(file).toString("base64") : ""}"><figcaption>${place} ${tag}</figcaption></figure>`);
    const html = `<body style="margin:0;background:#222;color:#eee;font:16px sans-serif"><p style="margin:6px">top ${name} ${LOOK.palettes.top[name]} <span style="display:inline-block;width:60px;height:16px;background:${LOOK.palettes.top[name]}"></span></p><div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px">${cells.join("")}</div><style>img{width:100%;max-height:480px;object-fit:contain}figure{margin:0}</style></body>`;
    // a page made of data cannot be gone to at the top of a tab: the empty page is given the sheet as its document
    const tree = await tab.send("Page.getFrameTree");
    await tab.send("Page.setDocumentContent", { frameId: tree.result.frameTree.frame.id, html });
    await pause(1500);
    await tab.shoot(`${OUT}sheet-${name}.png`);
  }
  await tab.close();
  await browser.stop();
  process.exit(0);
}

// in the page: the shot is read by a canvas; the mask is the pixels that differ between the shot with the part white and with it black
const READER = `window.__hc = {
  async read(b64) { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; },
  async white(b64) { this.w = await this.read(b64); return "ok"; },
  async black(b64) { const b = await this.read(b64); const w = this.w; const m = new Uint8Array(b.length / 4); let n = 0; for (let i = 0; i < m.length; i++) { const d = Math.abs(w[i*4] - b[i*4]) + Math.abs(w[i*4+1] - b[i*4+1]) + Math.abs(w[i*4+2] - b[i*4+2]); if (d > 150) { m[i] = 1; n++; } } this.m = m; return n; },
  async colour(b64) { const p = await this.read(b64); const px = []; for (let i = 0; i < this.m.length; i++) if (this.m[i]) px.push([p[i*4], p[i*4+1], p[i*4+2]]); if (!px.length) return null; const med = [0, 1, 2].map((k) => px.map((q) => q[k]).sort((a, b) => a - b)[Math.floor(px.length / 2)]); const lum = (q) => 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; const top = [...px].sort((a, b) => lum(b) - lum(a)).slice(0, Math.max(1, Math.floor(px.length / 10))); const lit = [0, 1, 2].map((k) => Math.round(top.reduce((s, q) => s + q[k], 0) / top.length)); return { n: px.length, med, lit }; },
}; "ok"`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hsl = ([r, g, b]) => {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, Math.round(l * 100)];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [Math.round(((h * 60) + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
};
const fmt = (c) => `rgb(${c.join(",").padEnd(11)}) hsl(${hsl(c).join(",")})`;
const results = [];

async function measure(tab, place, part, names, setColour, clip) {
  const shot = async (file) => {
    const s = await tab.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } });
    if (file) (await import("node:fs")).writeFileSync(file, Buffer.from(s.result.data, "base64"));
    return s.result.data;
  };
  const ev = (call, b64) => tab.evaluate(`window.__hc.${call}(${JSON.stringify(b64)})`);
  await tab.evaluate(READER);
  await setColour("#ffffff", "white");
  await ev("white", await shot());
  await setColour("#000000", "black");
  const n = await ev("black", await shot());
  console.log(`${place} ${part}: ${n} пикселей`);
  for (const name of names) {
    const chosen = LOOK.palettes[part === "shirt" ? "top" : part][name];
    await setColour(chosen, name);
    const c = await ev("colour", await shot(`${OUT}${place}-${part}-${name}-${TAG}.png`));
    if (!c) continue;
    results.push({ place, part, name, chosen, ...c });
    console.log(`${place.padEnd(9)} ${part.padEnd(5)} ${name.padEnd(9)} выбран ${fmt(hex(chosen))}  медиана ${fmt(c.med)}  светлая сторона ${fmt(c.lit)}`);
  }
}

for (const place of PLACES) {
  const tab = await openTab(W, H);
  if (place === "editor") {
    // the editor of a new game: the colour is chosen by the buttons of the editor (any hex for the mask is not in the palette: the mask is made with the white and the black of the palette)
    await tab.goto("/castle", 1500);
    await tab.evaluate(`localStorage.clear(); "ok"`);
    await tab.goto("/castle", 6000);
    await tab.evaluate(`document.querySelector('[data-game="start.play"]')?.click(); "ok"`);
    for (let i = 0; i < 40 && (await tab.evaluate(`window.__game?.state()`)) !== "pause.hero"; i++) await pause(500);
    await pause(2000);
    const r = await tab.evaluate(`(() => { const c = document.querySelector('[data-game="look.preview"] canvas'); const r = c.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })()`);
    const clip = { x: r[0], y: r[1], width: r[2], height: r[3] };
    const choose = (part) => async (_hexValue, name) => {
      // the hair has no white: the mask is made with the platinum
      const key = part === "hair" && name === "white" ? "platinum" : name;
      await tab.evaluate(`document.querySelector('[data-look="${part}"]')?.click(); "ok"`);
      await pause(100);
      const ok = await tab.evaluate(`(() => { const el = document.querySelector('[data-look="${part}.${key}"]'); if (!el) return "none"; el.click(); return "ok"; })()`);
      if (ok !== "ok") console.log(`нет кнопки ${part}.${key}`);
      await pause(500);
    };
    await measure(tab, place, "shirt", TOPS, choose("top"), clip);
    await measure(tab, place, "hair", HAIRS, choose("hair"), clip);
  } else {
    // EVENING=1: the walk by evening, to see that the hero dims with the room
    await tab.goto(`/castle-walk?place=${place}&stages=20&annexes=all&done=1${process.env.EVENING === "1" ? "&evening=1" : ""}`, 9000);
    for (let i = 0; i < 40 && !(await tab.evaluate(`!!window.__walk && window.__walk.where().phase === "walk"`)); i++) await pause(500);
    // the third person: the hero is seen from behind
    for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code: "KeyV", key: "v", windowsVirtualKeyCode: 86 });
    await pause(2500);
    const clip = { x: W * 0.25, y: H * 0.2, width: W * 0.5, height: H * 0.8 };
    await tab.shoot(`${OUT}${place}-whole-${TAG}.png`);
    const give = (key) => async (value) => {
      await tab.evaluate(`window.__walk.look({ colours: { ${key}: ${JSON.stringify(value)} } }); "ok"`);
      // the village is drawn only when something moves: the view is turned to the first person and back, so the picture is drawn again with the new colour
      for (let i = 0; i < 2; i++) {
        for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code: "KeyV", key: "v", windowsVirtualKeyCode: 86 });
        await pause(250);
      }
      await pause(1500);
    };
    await measure(tab, place, "shirt", TOPS, give("shirt"), clip);
    await measure(tab, place, "hair", HAIRS, give("hair"), clip);
  }
  if (tab.lines.length) console.log(tab.lines.slice(-5).join("\n"));
  await tab.close();
}
await browser.stop();
console.log(JSON.stringify(results));
process.exit(0);
