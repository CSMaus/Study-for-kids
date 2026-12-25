// the illustrated map of the atlas (castle-atlas/land.ts, pix.ts, sketch.ts, village.ts, fort.ts): in the walk the atlas is opened, shut and opened again (so the pictures of the land drawn
// in free moments are on its pages), each spread is shot, and the labels of every page are measured: none may stand past its page, be cut by the map's frame, or lie over another label
// or over a thing it keeps off (a house, the castle, a bridge). LEAF=1 also shoots a leaf of the whole map turned by the hand, step by step from its corner past the middle.
// shots go to shots/<ATLAS_OUT or atlas-art>/.
//   CDP_PORT=9400 node scripts/browser/atlas-art.mjs     ONLY=day-1280, LANGS=en,ru,fr,ko (default en), LEAF=1
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = process.env.ATLAS_OUT || "atlas-art";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const limit = setTimeout(() => {
  console.error("RED atlas-art gave up after 1200 s");
  process.exit(1);
}, 1200000);

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const A = `document.querySelector('[data-slot="castle-atlas"][data-part="layer"]')`;
const PHASE = `${A}?.getAttribute("data-phase") ?? "gone"`;
const SHOWN = `document.querySelector('[data-slot="castle-atlas"] [data-part="pages"] > [data-part="spread"]:not([data-asleep])')?.getAttribute("data-spread")`;
const TURNING = `!!document.querySelector('[data-slot="castle-atlas"] [data-part="turning"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 60) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(60);
  }
  return false;
};
const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};

let red = 0;
const say = (ok, line) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${line}`);
};

// the labels of the spread shown, measured on the screen: past the page, cut by the frame of the map, over one another, over a thing kept off
const MEASURE = `(() => {
  const spread = document.querySelector('[data-slot="castle-atlas"] [data-part="pages"] > [data-part="spread"]:not([data-asleep])');
  const out = [];
  const seen = {};
  let judged = 0;
  const r = (e) => e.getBoundingClientRect();
  const meet = (a, b, p = 0) => a.left + p < b.right && b.left + p < a.right && a.top + p < b.bottom && b.top + p < a.bottom;
  for (const svg of spread.querySelectorAll('svg[data-part="page"]')) {
    const page = r(svg);
    const labels = [...svg.querySelectorAll('[data-part="labels"] text, text[data-k="label"]')].filter((t) => t.textContent.trim());
    // a group is measured by its shapes (a ribbon's tails stand beside its words, not over them); a house's shadow on the ground is no thing a label keeps off
    const things = [...svg.querySelectorAll('[data-ob="box"]')]
      .filter((e) => !e.closest('[data-part="labels"]') && e.tagName !== "text" && !e.hasAttribute("data-room-of"))
      .flatMap((e) => (e.tagName === "g" ? [...e.querySelectorAll("path, rect, circle, polygon, image")].map((s) => Object.assign(s, { __of: e })) : [e]));
    const frame = svg.querySelector('g.map ~ rect[data-ob="stroke"]');
    const fr = frame ? r(frame) : null;
    const boxes = labels.map((t) => ({ t, b: r(t) }));
    // the names of the whole map stand on its picture of the land, not in the margin of the page
    const land = svg.querySelector("g.map > image");
    if (land) {
      const L = r(land);
      for (const { t, b } of boxes) if (t.closest('[data-part="labels"]') && (b.left < L.left - 1 || b.right > L.right + 1 || b.top < L.top - 1 || b.bottom > L.bottom + 1)) out.push("off the map: " + t.textContent.trim());
    }
    for (const { t, b } of boxes) {
      const word = t.textContent.trim().slice(0, 30);
      if (b.left < page.left - 0.5 || b.right > page.right + 0.5 || b.top < page.top - 0.5 || b.bottom > page.bottom + 0.5) out.push("past the page: " + word);
      // a name on the map cut by its frame (half in, half out)
      if (fr && t.closest('[data-part="labels"]') && meet(b, fr) && (b.left < fr.left - 1 || b.right > fr.right + 1 || b.top < fr.top - 1 || b.bottom > fr.bottom + 1)) out.push("cut by the frame: " + word);
      for (const th of things) {
        const c = r(th);
        if (c.width < 1 || c.height < 1) continue;
        if (meet(b, c, 1.5)) out.push("over a thing: " + word + " / " + ((th.__of ?? th).getAttribute("data-sign") || (th.__of ?? th).getAttribute("data-site") || (th.__of ?? th).getAttribute("data-part") || (th.__of ?? th).outerHTML.slice(0, 90)) + " " + JSON.stringify([Math.round(c.left), Math.round(c.top), Math.round(c.right), Math.round(c.bottom)]) + " label " + JSON.stringify([Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]));
      }
    }
    // a name stands by its own place: its middle nearer its place than any other named place, and not farther than NEAR px from its edge. on the whole map the places are
    // [data-place], on the plan of the castle the rooms ([data-room] of the spread)
    const NEAR = Math.max(28, page.width * 0.045);
    const ptBox = (x, y, q) => Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom));
    const union = (els) => els.map(r).reduce((a, q) => (a ? { left: Math.min(a.left, q.left), top: Math.min(a.top, q.top), right: Math.max(a.right, q.right), bottom: Math.max(a.bottom, q.bottom) } : { left: q.left, top: q.top, right: q.right, bottom: q.bottom }), null);
    const spreadEl = svg.closest('[data-part="spread"]');
    const placesOf = (attr, root) => {
      const m = new Map();
      for (const e of root.querySelectorAll("[" + attr + "]")) m.set(e.getAttribute(attr), [...(m.get(e.getAttribute(attr)) ?? []), e]);
      return new Map([...m].map(([k, v]) => [k, union(v)]).filter(([, v]) => v && v.right - v.left > 0));
    };
    const judge = (kind, places, owned) => {
      seen[kind] = (seen[kind] ?? 0) + places.size;
      for (const { t, b } of boxes) {
        const id = owned(t);
        if (!id || !places.has(id)) continue;
        const cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2;
        const mine = ptBox(cx, cy, places.get(id));
        const edge = Math.hypot(Math.max(places.get(id).left - b.right, 0, b.left - places.get(id).right), Math.max(places.get(id).top - b.bottom, 0, b.top - places.get(id).bottom));
        judged++;
        // nearer its own place by half again than any other (a name between two places is read as either)
        const closer = [...places].filter(([k, q]) => k !== id && ptBox(cx, cy, q) <= mine * 1.5 + 2).map(([k]) => k);
        if (closer.length) out.push(kind + " name nearer another place: " + t.textContent.trim() + " (" + id + ") nearer " + closer.join(","));
        if (edge > NEAR) out.push(kind + " name far from its place: " + t.textContent.trim() + " " + Math.round(edge) + " px");
      }
    };
    judge("map", placesOf("data-place", svg), (t) => t.getAttribute("data-for"));
    if (svg.closest('[data-page="castle"]') || svg.querySelector('[data-floor]'))
      judge("room", placesOf("data-room", svg.closest('[data-page]') ?? spreadEl), (t) => (t.closest('[data-part="labels"]') && t.getAttribute("data-k") !== "note" ? t.getAttribute("data-owner") : null));
    // where a map fades into its page (the soft edge on a phone), the seen part ends where the fade begins: no name, house, bridge or the camp stands in the fade
    const softG = svg.querySelector('linearGradient[id^="softG"]');
    const pageM = svg.getScreenCTM();
    if (softG && pageM && svg.querySelector('[mask^="url(#soft"]')) {
      const fadeAt = new DOMPoint(parseFloat(softG.getAttribute("x1")), 0).matrixTransform(pageM).x;
      for (const { t, b } of boxes) if (t.closest('[data-part="labels"]') && b.right > fadeAt + 1) out.push("in the fade by the edge of the map: " + t.textContent.trim().slice(0, 30) + " (" + Math.round(b.right - fadeAt) + " px)");
      for (const e of svg.querySelectorAll('g.map [data-site], g.map [data-training], g.map [data-part="bridge"]')) {
        const q = r(e);
        if (q.width > 0 && q.right > fadeAt + 1) out.push("in the fade by the edge of the map: " + (e.getAttribute("data-site") || e.getAttribute("data-training") || e.getAttribute("data-part")) + " (" + Math.round(q.right - fadeAt) + " px)");
      }
    }
    // the names of the rooms are read on the screen: not under 11 px
    for (const { t } of boxes) {
      if (!t.closest('[data-part="labels"]') || !t.getAttribute("data-owner") || t.getAttribute("data-k") === "note" || !svg.closest('[data-page="castle"]')) continue;
      const tm = t.getScreenCTM();
      const px = parseFloat(t.getAttribute("font-size")) * (tm ? Math.hypot(tm.a, tm.b) : 1);
      if (px < 11) out.push("room name too small: " + t.textContent.trim() + " " + px.toFixed(1) + " px");
    }
    // the plan of the castle keeps clear of the top of its page
    const plan = svg.closest('[data-page="castle"]') && svg.querySelector("g.map");
    if (plan && r(plan).top - page.top < 14) out.push("the plan touches the top of the page: " + Math.round(r(plan).top - page.top) + " px");
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (meet(boxes[i].b, boxes[j].b, 1)) out.push("over another label: " + boxes[i].t.textContent.trim().slice(0, 20) + " / " + boxes[j].t.textContent.trim().slice(0, 20));
    // the warning of the old map stays on its ribbon and inside the page
    const dr = svg.parentElement.querySelector('[data-part="dragons"]');
    if (dr) {
      const text = r(dr.querySelector("text")), rib = r(dr.querySelectorAll("path")[2]);
      if (text.left < rib.left || text.right > rib.right) out.push("dragons past the ribbon");
      if (text.left < page.left || text.right > page.right) out.push("dragons past the page");
    }
  }
  return JSON.stringify({ labels: spread.querySelectorAll('[data-part="labels"] text').length + " (places " + JSON.stringify(seen) + ", names judged " + judged + ")", bad: [...new Set(out)] });
})()`;

async function walk(tab, night, lang) {
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("${lang}"); return "ok"; })()`);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk`, 30000);
  // the free moments in which the pictures of the land are drawn
  await pause(4000);
}

async function openBook(tab) {
  await key(tab, "m", "KeyM", 77);
  await until(tab, `(${PHASE}) === "open"`, 6000);
  await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-page="world"] [data-part="labels"]')`, 8000);
}
async function shutBook(tab) {
  await key(tab, "m", "KeyM", 77);
  await until(tab, `(${PHASE}) === "gone"`, 6000);
  await pause(400);
}

try {
  const langs = (process.env.LANGS || "en").split(",");
  for (const [night, w, h, mobile] of [
    [false, 1280, 800, false],
    [true, 1280, 800, false],
    [false, 844, 390, true],
    [true, 844, 390, true],
  ].filter(([night, w]) => !process.env.ONLY || process.env.ONLY.split(",").includes(`${night ? "night" : "day"}-${w}`)))
    for (const lang of langs) {
      const name = `${night ? "night" : "day"}-${w}-${lang}`;
      const tab = await openTab(w, h, { mobile });
      if (mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
      await walk(tab, night, lang);
      await openBook(tab);
      await pause(1500);
      await shutBook(tab);
      await openBook(tab);
      await pause(1200);
      const pic = await tab.evaluate(`!!document.querySelector('[data-slot="castle-atlas"] [data-page="world"] image')`);
      say(pic, `${name} the whole map has its picture of the land: ${pic}`);
      await tab.shoot(`${DIR}${name}-world.png`);
      let m = JSON.parse(await tab.evaluate(MEASURE));
      say(m.bad.length === 0, `${name} world: ${m.labels} labels; ${m.bad.length ? m.bad.join("; ") : "none past the page, cut, or over a label or a thing"}`);
      const hold = await tab.evaluate(`document.documentElement.hasAttribute("data-scene-held")`);
      say(hold, `${name} the game's picture is held while the book is open: ${hold}`);
      // what holding the picture saves: the main thread's busy time and the drawings of the world in 3 s with the book open, held and (the mark taken off and kept off) not held
      if (process.env.GAIN && lang === langs[0]) {
        await tab.send("Performance.enable");
        const busy = async () => {
          const m = (await tab.send("Performance.getMetrics")).result.metrics;
          return m.find((x) => x.name === "TaskDuration").value * 1000;
        };
        // the draw calls the world's canvas makes are counted on its own context
        await tab.evaluate(`(() => { const c = [...document.querySelectorAll("canvas")].find((c) => c.__info); const gl = c && (c.getContext("webgl2") || c.getContext("webgl")); if (!gl || gl.__counted) return "no"; gl.__counted = true; window.__calls = 0; for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) { const o = gl[f]; if (o) gl[f] = function (...a) { window.__calls++; return o.apply(this, a); }; } return "ok"; })()`);
        const span = async () => {
          const b0 = await busy();
          await tab.evaluate(`window.__calls = 0; "ok"`);
          await pause(3000);
          const b1 = await busy();
          return { ms: Math.round(b1 - b0), draws: await tab.evaluate(`window.__calls`) };
        };
        const held = await span();
        await tab.evaluate(`window.__unhold = new MutationObserver(() => document.documentElement.removeAttribute("data-scene-held")); window.__unhold.observe(document.documentElement, { attributes: true }); document.documentElement.removeAttribute("data-scene-held"); "ok"`);
        const free = await span();
        await tab.evaluate(`window.__unhold.disconnect(); document.documentElement.setAttribute("data-scene-held", ""); "ok"`);
        console.log(`    gain ${name}: 3 s with the book open, held: main thread busy ${held.ms} ms, draw calls of the world ${held.draws}; not held: ${free.ms} ms, ${free.draws} draw calls`);
      }
      const spreads = mobile ? ["village", "castle"] : ["detail"];
      for (const s of spreads) {
        await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="${s === "detail" ? "village" : s}"]').click(); "ok"`);
        await until(tab, `(${SHOWN}) === "${s}" && !(${TURNING})`, 5000);
        await pause(900);
        await tab.shoot(`${DIR}${name}-${s}.png`);
        m = JSON.parse(await tab.evaluate(MEASURE));
        say(m.bad.length === 0, `${name} ${s}: ${m.labels} labels; ${m.bad.length ? m.bad.join("; ") : "none past the page, cut, or over a label or a thing"}`);
      }
      // the hint of the key at the foot of the window is wholly seen, not under the book
      if (!mobile) {
        const hint = await tab.evaluate(`(() => { const h = document.querySelector('[data-slot="castle-atlas"] [data-part="hint"]'); if (!h) return "none"; const range = document.createRange(); range.selectNodeContents(h); const a = range.getBoundingClientRect(); const els = [...document.querySelectorAll('[data-slot="castle-atlas"] [data-part="book"], [data-slot="castle-atlas"] [data-part="book"] *')]; const hit = els.some((e) => { if (getComputedStyle(e).visibility === "hidden" || getComputedStyle(e).display === "none") return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; }); return JSON.stringify({ top: Math.round(a.top), bottom: Math.round(a.bottom), win: innerHeight, under: hit }); })()`);
        say(hint !== "none" && !JSON.parse(hint).under && JSON.parse(hint).bottom <= h, `${name} the hint of the key is wholly seen: ${hint}`);
      }
      // the leaf of the whole map, turned by the hand from its corner: a frame at each step
      if (process.env.LEAF && !mobile && lang === langs[0]) {
        await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="world"]').click(); "ok"`);
        await until(tab, `(${SHOWN}) === "world" && !(${TURNING})`, 5000);
        await pause(600);
        const b = JSON.parse(await tab.evaluate(`JSON.stringify(document.querySelector('[data-slot="castle-atlas"] [data-part="pages"]').getBoundingClientRect())`));
        const from = [b.x + b.width - 8, b.y + b.height - 8];
        const to = [b.x + b.width * 0.12, b.y + b.height * 0.55];
        const mouse = (type, [x, y]) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "mouse" });
        await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0], y: from[1] });
        await mouse("mousePressed", from);
        const steps = 24;
        let n = 0;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          // eased along a curve, as a hand lifts and sweeps a leaf
          const at = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * Math.sin(t * Math.PI * 0.5) - Math.sin(t * Math.PI) * b.height * 0.12];
          await mouse("mouseMoved", at);
          await pause(24);
          if (i % 3 === 0) {
            await pause(40);
            const seen = await tab.evaluate(TURNING);
            await tab.shoot(`${DIR}${name}-leaf-${String(++n).padStart(2, "0")}.png`);
            if (!seen) say(false, `${name} the leaf is not drawn at step ${i}`);
          }
        }
        await mouse("mouseReleased", to);
        await until(tab, `!(${TURNING})`, 3000);
        say((await tab.evaluate(SHOWN)) === "detail", `${name} the leaf taken by the hand turned over: ${await tab.evaluate(SHOWN)} (${n} frames of it)`);
      }
      const errors = tab.lines.filter((l) => /error|Error/.test(l) && !/tanstack|React DevTools|favicon/.test(l));
      say(errors.length === 0, `${name} no errors of the page${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);
      await tab.close();
    }
} finally {
  clearTimeout(limit);
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
