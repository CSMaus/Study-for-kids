// every frame of a passage of cubes through the atlas, from a real point of start (not from where the hero already stands at the place gone to): a screencast with no frame left out
// (everyNthFrame 1), each frame kept as a file with its moment and the phase of the passage then, and a sheet of all of them made by the browser itself (one picture to look at).
//   CDP_PORT=9490 node scripts/browser/travel-frames.mjs          (ONLY=square-sandbox,square-camp,camp-sandbox; SIZES=1280,844; TIMES=day,night; TAG=before)
// the frames go to shots/travel-frames/<tag>/<case>-<w>-<time>/, the sheets beside them as <case>-<w>-<time>.png
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9490;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = `travel-frames/${process.env.TAG ?? "now"}`;
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit((Number(process.env.LIMIT_S) || 900) * 1000, "travel-frames");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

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
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("en");
  return "seeded";
})()`;

/** the passages: the beacon pressed first (the point of start), and the beacon whose passage is recorded */
const CASES = [
  { id: "square-sandbox", from: "to-square", to: "to-sandbox" },
  { id: "square-camp", from: "to-square", to: "to-camp" },
  { id: "camp-sandbox", from: "to-camp", to: "to-sandbox" },
  { id: "square-castle", from: "to-square", to: "to-castle" },
  { id: "square-room", from: "to-square", to: "room-vestibule" },
  { id: "room-square", from: "room-bedroom", to: "to-square" },
];
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const sizes = [[1280, 800, false], [844, 390, true]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => (process.env.TIMES ?? "day").split(",").includes(t));

const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};

async function walk(tab, night) {
  // TRAVEL=portal|tornado picks the middle of the passage, CHEAP=1 the cheap way of a weak device
  const q = [night ? "night=1" : "", process.env.TRAVEL ? `travel=${process.env.TRAVEL}` : "", process.env.CHEAP ? "cheap=1" : "", process.env.MARK ? "mark=1" : ""].filter(Boolean).join("&");
  const url = `/castle${q ? `?${q}` : ""}`;
  // STILL=1: the system asks for less motion
  if (process.env.STILL) await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await tab.goto(url, 3000);
  await tab.evaluate(SEED);
  await tab.goto(url, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  if (process.env.THIRD) await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
}

const travelOf = `(() => { const all = [...document.querySelectorAll("canvas")].filter((c) => typeof c.__travel === "function"); const c = all.find((x) => { const t = x.__travel(); return t && t.phase !== "idle"; }) ?? all[all.length - 1]; return c?.__travel?.() ?? null; })()`;
const settled = `(() => { const w = window.__walk?.where?.(); const t = ${travelOf}; return w && w.phase === "walk" && ${STATE} === "walk" && (!t || t.phase === "idle"); })()`;

async function atlasReady(tab, beacon) {
  await key(tab, "m", "KeyM", 77);
  await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-part="layer"]')?.getAttribute("data-phase") === "open"`, 15000);
  await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="${beacon.startsWith("room-") ? "castle" : "village"}"]')?.click(); "ok"`);
  // (the spread of the village has the village on the left and the castle's rooms on the right: a beacon of either is pressed)
  return until(tab, `!document.querySelector('[data-slot="castle-atlas"] [data-part="pages"][data-turning]') && document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-beacon="${beacon}"]')`, 15000);
}
const pressOf = (beacon) => `document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-beacon="${beacon}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }))`;

/** the page keeps the phase of the passage of every frame of its own, by the moment of the page */
const PHASES = `(() => { window.__ph = []; window.__st = []; let last = ""; const tick = (now) => { const t = ${travelOf}; window.__ph.push([now, t ? t.phase : "none", t ? Math.round(t.g * 1000) : 0]); if (t && t.phase !== last) { last = t.phase; window.__st.push(t); } if (window.__ph.length < 1500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return "ok"; })()`;

async function record(tab, c, name) {
  if (!(await atlasReady(tab, c.from))) return { error: `atlas did not open on ${c.from}` };
  await tab.evaluate(`${pressOf(c.from)}; "ok"`);
  await pause(600);
  await until(tab, settled, 20000);
  await pause(2500);
  const where0 = await tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`);
  if (!(await atlasReady(tab, c.to))) return { error: `atlas did not open on ${c.to}` };
  await pause(400);
  const frames = [];
  tab.hook.onEvent = (m) => {
    if (m.method !== "Page.screencastFrame") return;
    frames.push({ at: m.params.metadata.timestamp * 1000, data: m.params.data });
    tab.send("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => {});
  };
  await tab.send("Page.startScreencast", { format: "jpeg", quality: 85, everyNthFrame: 1 });
  await pause(300);
  const origin = await tab.evaluate(`performance.timeOrigin`);
  await tab.evaluate(PHASES);
  const pressAt = await tab.evaluate(`(() => { const t = performance.now(); ${pressOf(c.to)}; return t; })()`);
  await pause(500);
  await until(tab, settled, 15000);
  await pause(800);
  await tab.send("Page.stopScreencast");
  tab.hook.onEvent = null;
  const where1 = await tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`);
  const phases = JSON.parse(await tab.evaluate(`JSON.stringify(window.__ph)`));
  const stats = JSON.parse(await tab.evaluate(`JSON.stringify(window.__st)`));
  console.log(`  stats: ${JSON.stringify(stats.map((s) => ({ phase: s.phase, blocks: s.blocks, heroes: s.heroes, full: s.full, readMs: s.readMs, stepMs: s.stepMs, layers: s.layers })))}`);
  const press = origin + pressAt;
  const dir = `${DIR}${name}/`;
  mkdirSync(dir, { recursive: true });
  const kept = frames.filter((f) => f.at >= press - 100);
  const list = kept.map((f, i) => {
    const ms = Math.round(f.at - press);
    // the phase the page had at the frame's moment (the last frame of the page at or before it)
    let ph = "?";
    let g = 0;
    for (const [t, p, gg] of phases) if (origin + t <= f.at) ((ph = p), (g = gg));
    const file = `${String(i).padStart(3, "0")}.jpg`;
    writeFileSync(`${dir}${file}`, Buffer.from(f.data, "base64"));
    return { file, ms, ph, g };
  });
  writeFileSync(`${dir}frames.json`, JSON.stringify({ from: JSON.parse(where0), to: JSON.parse(where1), frames: list }, null, 1));
  return { dir, list, from: where0, to: where1 };
}

/** a sheet of all the frames, laid out by the browser and shot: COLS across, each with its number, moment and phase */
async function sheet(tab, name, all, w, h) {
  // in parts of 48 frames (6 across), so each frame is large enough to be seen in the sheet
  const cols = 6;
  const per = 48;
  const cw = 260;
  const ch = Math.round((cw * h) / w);
  for (let part = 0; part * per < all.length; part++) {
    const list = all.slice(part * per, (part + 1) * per);
    const rows = Math.ceil(list.length / cols);
    const html = `<!DOCTYPE html><html><body style="margin:0;background:#111;color:#eee;font:12px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:2px">${list
      .map((f) => `<div><img src="${name}/${f.file}" style="width:${cw}px;height:${ch}px;display:block"><div>${f.file.slice(0, 3)} ${f.ms}ms ${f.ph}</div></div>`)
      .join("")}</div></body></html>`;
    const file = `${DIR}${name}-p${part}.html`;
    writeFileSync(file, html);
    const t = await openTab(cols * (cw + 2), rows * (ch + 18) + 4);
    await t.goto(`file://${file}`, 1200);
    await t.shoot(`${DIR}${name}-p${part}.png`);
    await t.close();
  }
}

try {
  for (const [w, h, mobile] of sizes) {
    for (const time of times) {
      const tab = await openTab(w, h, { mobile });
      await walk(tab, time === "night");
      for (const c of CASES) {
        if (wanted && !wanted.includes(c.id)) continue;
        const name = `${c.id}-${w}-${time}`;
        const r = await record(tab, c, name);
        if (r.error) {
          console.log(`${name}: ERROR ${r.error}`);
          continue;
        }
        await sheet(tab, name, r.list, w, h);
        console.log(`${name}: ${r.list.length} frames, from ${r.from} to ${r.to}; phases ${[...new Set(r.list.map((f) => f.ph))].join(",")}`);
      }
      console.log(`  console: ${[...new Set(tab.lines)].filter((l) => !/tanstack/i.test(l)).slice(0, 6).join(" | ") || "clean"}`);
      await tab.close();
    }
  }
} finally {
  await own?.stop();
}
process.exit(0);
