// the tab "Пример" of the sandbox, checked in the browser and shot for a look by eye (the owner's brief of 23.12.2026, .local/sandbox-panel.md). it fails (exit 1, lines RED) when:
//   - the panel scrolls on a screen held across (1280x800, 844x390);
//   - a button, a tab or a switch is smaller than 40 px (44 on a phone);
//   - a chosen choice and one not chosen look alike (their computed styles are the same);
//   - the buttons of the steps or the card over the picture cover a thing of the scene, or a thing leaves the picture;
//   - two numbers over the scene lie over one another;
//   - a count is on the picture at one step and not at the next while its things stay (33 − 29, 20 − 12);
//   - the sheet of the random examples does not do what it says: the tabs of the actions, the tiles, "Все", "Готово", the short line, "Случайный" drawing from what is ticked,
//     the choice kept when the sheet is opened again; by the mouse and by touch.
// every way of every example below is walked step by step at the three sizes, with the motion reduced so each step stands at once; then the shots are taken with the motion as it is.
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9396 when not given), needs the dev server on :1273.
//   node scripts/browser/sandbox-example.mjs [out-folder] [only]     out: shots/<out-folder>/ (default sandbox-example); only: "check", "shots" or a name of a shot
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(3600000, "sandbox-example");
const OUT = new URL(`../../shots/${process.argv[2] ?? "sandbox-example"}/`, import.meta.url).pathname;
const ONLY = process.argv[3] ?? "";
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false, across: true },
  { name: "across", width: 844, height: 390, mobile: true, across: true },
  // the game is held across only (the owner, 23.12.2026): a phone held upright is asked to turn, so it is not checked here
].filter((s) => !process.env.SIZE || s.name === process.env.SIZE);
/** the examples walked through every way that fits them: small, with a ten crossed, the largest a child can type */
// PART=1 or PART=2 walks one half of them, so a run stays within ten minutes
const ALL_EXAMPLES = ["9+4", "7+7", "38+27", "99+99", "1+2+3+4", "7+7+7+7", "15-7", "20-12", "33-29", "52-27", "48-23", "100-1", "3*4", "5*4", "9*9", "23*4", "2*3*4", "12:3", "14:3", "72:3", "81:9", "99:9"];
// PART=0 walks none of them: only the panel and the sheet of ranges
// EXAMPLES="33-29,24:4" walks only these
const EXAMPLES = process.env.EXAMPLES ? process.env.EXAMPLES.split(",") : process.env.PART === "0" ? [] : process.env.PART ? ALL_EXAMPLES.filter((_, i) => i % 2 === Number(process.env.PART) - 1) : ALL_EXAMPLES;

/**
 * the widest gap, in blocks, between the things of one step of a solution ("solve"): more, and the scene reads as things scattered over the sand. the owner, 24.12.2026: related heaps
 * stand at most 2 blocks apart (it was 3, measured on x and z alone). a drawn cube is a hair smaller than its block, so two empty blocks measure up to 2.06: the room is 0.1
 */
const SPREAD_GAP = Number(process.env.SPREAD_GAP) || 2;
const SPREAD_ROOM = 0.1;
/** the widest gap of each example and way over all its steps, printed at the end of "solve" (the line "разрыв") */
const widest = new Map();

let red = 0;
const note = (line) => {
  red++;
  console.log(`RED ${line}`);
};

/* ---------- what is asked of the page ---------- */
const typeInto = (text) =>
  `(() => { const field =[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); if (!field) return "no field"; field.focus(); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); for (const key of ${JSON.stringify(text)}) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return field.innerText; })()`;
const enter = `(() => { const field = [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); field?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); return field ? "ok" : "no field"; })()`;
/** the middle of the first element that is seen and matches, in the pixels of the page; or null */
const centreOf = (selector, text = null) =>
  `(() => { const all = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0); const words = (e) => e.innerText.trim().replace(/\\s+/g, " "); const el = ${text === null ? "all[0]" : `all.find((e) => (e.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(text)}) || words(e) === ${JSON.stringify(text)} || words(e).startsWith(${JSON.stringify(text)}))`}; if (!el) return null; el.scrollIntoView({ block: "nearest", inline: "nearest" }); const r = el.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`;
const steps = `(() => { const s = document.querySelector('[data-slot="sandbox"][data-part="steps"]'); return s ? JSON.stringify([+s.dataset.step, +s.dataset.count]) : "[0,0]"; })()`;
const stepLine = `document.querySelector('[data-part="step-line"]')?.innerText ?? ""`;
const exampleLine = `document.querySelector('[data-part="example-line"]')?.innerText ?? ""`;

/** a real press at a point: by the mouse, or by a finger */
async function pressAt(tab, [x, y], touch) {
  if (touch) {
    await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await pause(40);
    await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }
}
/** a press on what matches, found by its name; false when there is none to press */
async function press(tab, selector, text, touch) {
  const at = await tab.evaluate(centreOf(selector, text));
  if (!at) return false;
  await pause(60);
  const again = JSON.parse((await tab.evaluate(centreOf(selector, text))) ?? at);
  await pressAt(tab, again, touch);
  return true;
}
/** the die of the random example: the round button of the panel named so (a bare data-part="round" is also the game's button back to the map) */
const DICE = '[data-slot="side"] [data-slot="sandbox"][data-part="round"][aria-label="Случайный пример"]';

/* ---------- the checks, run in the page ---------- */
/** the panel: whether it scrolls, the targets smaller than asked, the choices whose chosen look is the look of the others */
const panelCheck = (least) => `(() => {
  const out = { scrolls: [], small: [], alike: [] };
  const side = document.querySelector('[data-slot="side"]');
  for (const el of [side, ...side.querySelectorAll("*")]) {
    const cs = getComputedStyle(el);
    const scrollY = /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    if (scrollY) out.scrolls.push((el.dataset.part ?? el.dataset.slot ?? el.tagName) + " " + el.scrollHeight + ">" + el.clientHeight);
  }
  const targets = [...document.querySelectorAll('[data-slot="side"] button, [data-slot="side"] [role="tab"], [data-slot="sandbox"][data-part="steps"] button')].filter((el) => el.offsetParent !== null);
  for (const el of targets) {
    const r = el.getBoundingClientRect();
    // the check of an action in the sheet of the random examples stays 32 px: the tab of the action and its check are pressed apart, and the action is ~50 px wide (решение владельца 24.12.2026)
    if (el.dataset.part === "op-check" && Math.min(r.width, r.height) >= 31.5) continue;
    if (Math.min(r.width, r.height) < ${least} - 0.5) out.small.push((el.getAttribute("aria-label") ?? el.innerText.trim()).slice(0, 30) + " " + Math.round(r.width) + "x" + Math.round(r.height));
  }
  // what stands in its place (the owner, 23.12.2026: things stuck out of their buttons, buttons pressed into the edges): every part of a button inside the button, every button at
  // least 4 px inside the panel, and the panel never wider than itself
  out.fit = [];
  const sr = side.getBoundingClientRect();
  const name = (el) => (el.getAttribute("aria-label") ?? el.innerText ?? el.dataset.part ?? el.tagName).trim().replace(/\\s+/g, " ").slice(0, 24);
  if (side.scrollWidth > side.clientWidth + 1) out.fit.push("панель шире себя " + side.scrollWidth + ">" + side.clientWidth);
  for (const box of side.querySelectorAll("*")) {
    const cs = getComputedStyle(box);
    if (/(auto|scroll)/.test(cs.overflowX) && box.scrollWidth > box.clientWidth + 1) out.fit.push("прокрутка вбок: " + (box.dataset.part ?? box.tagName));
    // a text cut with dots or hidden past its box (a name of a card, a summary): every word must be read whole
    if (box.offsetParent !== null && box.clientWidth > 2 && box.clientHeight > 2 && box.children.length === 0 && box.textContent.trim() && cs.overflowX !== "visible" && (box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1)) out.fit.push("текст обрезан: «" + box.textContent.trim().slice(0, 24) + "»");
    // a word broken in its middle ("Subtractio n", 23.12.2026): a word of one piece that lies on more than one line
    if (box.offsetParent !== null && box.children.length === 0) {
      for (const node of box.childNodes) {
        if (node.nodeType !== 3) continue;
        for (const m of node.textContent.matchAll(/\\S{2,}/g)) {
          const range = document.createRange();
          range.setStart(node, m.index);
          range.setEnd(node, m.index + m[0].length);
          const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
          if (tops.size > 1) out.fit.push("слово разорвано: «" + m[0] + "»");
        }
      }
    }
  }
  for (const el of targets) {
    if (!side.contains(el)) continue;
    const r = el.getBoundingClientRect();
    // a panel that scrolls (the tab "Строить" on a phone) is measured by all it holds
    const top = sr.top - side.scrollTop;
    const bottom = side.scrollHeight > side.clientHeight + 1 ? top + side.scrollHeight : sr.bottom;
    if (r.left < sr.left + 4 - 0.5 || r.right > sr.right - 4 + 0.5 || r.top < top + 4 - 0.5 || r.bottom > bottom - 4 + 0.5) out.fit.push("у края панели: " + name(el) + " " + [r.left - sr.left, sr.right - r.right, r.top - top, bottom - r.bottom].map(Math.round).join("/"));
    for (const part of el.querySelectorAll("*")) {
      const p = part.getBoundingClientRect();
      if (p.width === 0 || p.height === 0 || getComputedStyle(part).visibility === "hidden") continue;
      if (p.left < r.left - 0.5 || p.right > r.right + 0.5 || p.top < r.top - 0.5 || p.bottom > r.bottom + 0.5) out.fit.push("вылезает из «" + name(el) + "»: " + (part.dataset.part ?? part.tagName));
    }
  }
  const look = (el) => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.backgroundImage, cs.borderTopColor, cs.boxShadow, cs.color].join("|"); };
  for (const box of document.querySelectorAll('[data-slot="sandbox"][data-part="choices"]')) {
    const on = [...box.querySelectorAll('[aria-pressed="true"]')];
    const off = [...box.querySelectorAll('[aria-pressed="false"]')];
    for (const a of on) for (const b of off) if (look(a) === look(b)) out.alike.push(a.innerText.trim().slice(0, 20) + " / " + b.innerText.trim().slice(0, 20));
  }
  return JSON.stringify(out);
})()`;

/**
 * the scene against the picture: each thing shown as a box on the screen (its corners as the camera sees them), each number as a circle; the boxes that leave the picture, the boxes
 * under the buttons of the steps or the card over the picture, and the numbers that lie over another
 */
const sceneCheck = `(async () => {
  const canvas = document.querySelector("canvas");
  if (!canvas?.__camera || !canvas.__scene) return JSON.stringify({ none: true });
  const { screenOf } = await import("/src/world/cameras.ts");
  const cam = canvas.__camera();
  const cr = canvas.getBoundingClientRect();
  const screen = screenOf({ position: cam.position, target: cam.target, fov: cam.fov }, cr.width, cr.height);
  const scene = canvas.__scene();
  const shapes = scene.getObjectByName("example-shapes");
  const signs = scene.getObjectByName("example-signs");
  const out = { things: 0, off: [], under: [], over: [], signs: 0, nums: [], least: null, hidden: [] };
  if (!shapes) return JSON.stringify(out);
  const rectOf = (el) => { if (!el || el.offsetParent === null) return null; const r = el.getBoundingClientRect(); return r.width > 0 ? { l: r.left - cr.left, t: r.top - cr.top, r: r.right - cr.left, b: r.bottom - cr.top, name: el.dataset.part ?? el.dataset.slot ?? el.getAttribute("aria-label") } : null; };
  const covers = [rectOf(document.querySelector('[data-slot="sandbox"][data-part="steps"]')), rectOf(document.querySelector('[data-slot="stage-say"]'))].filter(Boolean);
  // everything the page lays over the picture, for the numbers: the line of the example, the buttons of the steps, the camera's buttons and every other button over the world
  const world = canvas.closest('[data-slot="stage-world"]') ?? document;
  const overs = [...covers, rectOf(world.querySelector('[data-slot="camera-tools"]')), ...[...world.querySelectorAll("button")].map(rectOf)].filter(Boolean);
  shapes.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    for (let i = 0; i < o.count; i++) {
      const e =o.instanceMatrix.array.slice(i * 16, i * 16 + 16);
      const scale = Math.hypot(e[0], e[1], e[2]);
      if (scale < 0.01) continue;
      const pts = [];
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        const w = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
        const s = screen(w); if (s) pts.push(s);
      }
      if (pts.length < 8) continue;
      out.things++;
      const box = { l: Math.min(...pts.map((p) => p.x)), r: Math.max(...pts.map((p) => p.x)), t: Math.min(...pts.map((p) => p.y)), b: Math.max(...pts.map((p) => p.y)) };
      const where = [e[12], e[13], e[14]].map((v) => v.toFixed(1)).join(",");
      if (box.l < -1 || box.t < -1 || box.r > cr.width + 1 || box.b > cr.height + 1) out.off.push(where);
      // a little room is left at the edge of a box: the corners of a box seen at a slant are outside the block itself
      const inset = 0.18 * Math.min(box.r - box.l, box.b - box.t);
      for (const c of covers) if (box.l + inset < c.r && box.r - inset > c.l && box.t + inset < c.b && box.b - inset > c.t) out.under.push(c.name + "@" + where);
    }
  });
  if (signs) {
    const tanV = Math.tan((cam.fov * Math.PI) / 360);
    const discs = [];
    for (const s of signs.children) {
      if (!s.visible || s.scale.x < 0.05) continue;
      const p = screen([s.position.x, s.position.y, s.position.z]);
      if (!p) continue;
      const r = ((s.scale.x * 58) / 128 / (p.depth * tanV)) * (cr.height / 2);
      discs.push({ x: p.x, y: p.y, r });
    }
    out.signs = discs.length;
    // the size of the smallest number on the screen (its circle, top to bottom), and the numbers a thing of the page lies over or that leave the picture
    out.least = discs.length ? Math.min(...discs.map((d) => 2 * d.r)) : null;
    for (const d of discs) {
      const at = Math.round(d.x) + "," + Math.round(d.y);
      if (d.x - d.r < 0 || d.y - d.r < 0 || d.x + d.r > cr.width || d.y + d.r > cr.height) out.hidden.push("край@" + at);
      else for (const c of overs) if (d.x + d.r > c.l && d.x - d.r < c.r && d.y + d.r > c.t && d.y - d.r < c.b) { out.hidden.push(c.name + "@" + at); break; }
    }
    for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) {
      const a = discs[i], b = discs[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < (a.r + b.r) * 0.9) out.over.push(Math.round(a.x) + "," + Math.round(a.y) + " / " + Math.round(b.x) + "," + Math.round(b.y));
    }
  }
  return JSON.stringify(out);
})()`;

/**
 * the showing of a solution, step by step (the owner, 23.12.2026: "тексты вылезают за пределы кнопок при показе решения", "некоторые элементы слишком далеко по песочнице
 * разносятся"): every text of a frame (a button, a tab, the line over the picture, the buttons of the steps, the hint, the camera's buttons, the words on the ground) lies inside its
 * frame, with 1 px of room; the frames over the picture lie inside it and not over one another; and the things of the solution stand on the bed of sand, close to one another,
 * filling the picture rather than lost in it
 */
const solveCheck = `(async () => {
  const out = { text: [], over: [], words: [], spread: null };
  const seen = (el) => { if (!el || !el.isConnected) return false; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const name = (el) => ((el.getAttribute("aria-label") || el.innerText || el.dataset.part || el.dataset.slot || el.tagName) + "").trim().replace(/\\s+/g, " ").slice(0, 32);
  const kind = (el) => el.dataset.part || el.dataset.slot || el.getAttribute("role") || el.tagName.toLowerCase();
  const FRAMES = ['[data-slot="stage-say"]', '[data-slot="sandbox"][data-part="steps"]', '[data-slot="sandbox"][data-part="step-button"]', '[data-slot="sandbox"][data-part="toast"]', '[data-slot="tool"]', '[data-slot="tool-tip"]', '[data-slot="stage-label"]', '[data-slot="side"] button', '[data-slot="side"] [role="tab"]', '[data-slot="side"] [data-part="op-tab"]', '[data-slot="side"] [data-slot="example-pad"][data-part="field"]'];
  const frames = [...new Set(FRAMES.flatMap((s) => [...document.querySelectorAll(s)]))].filter(seen);
  for (const f of frames) {
    const r = f.getBoundingClientRect();
    const inside = (q) => q.left >= r.left - 1 && q.right <= r.right + 1 && q.top >= r.top - 1 && q.bottom <= r.bottom + 1;
    const walker = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
    const marks = [...f.querySelectorAll('[data-part="check"], [data-part="op-box"]')].filter(seen).map((m) => ({ m, q: m.getBoundingClientRect() }));
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || !seen(node.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // a check mark of a chosen thing over its words (the check lay over "по" of "Разложить по ящикам", 23.12.2026)
      for (const { m, q: mq } of marks) {
        if (m.contains(node)) continue;
        if ([...range.getClientRects()].some((q) => Math.min(q.right, mq.right) - Math.max(q.left, mq.left) > 1 && Math.min(q.bottom, mq.bottom) - Math.max(q.top, mq.top) > 1)) out.text.push(kind(f) + " «" + name(f) + "»: галочка на «" + node.textContent.trim().slice(0, 24) + "»");
      }
      const bad = [...range.getClientRects()].filter((q) => q.width > 0.5 && !inside(q));
      if (bad.length) {
        const q = bad[0];
        out.text.push(kind(f) + " «" + name(f) + "»: «" + node.textContent.trim().slice(0, 24) + "» за рамкой на " + Math.round(Math.max(r.left - q.left, q.right - r.right, r.top - q.top, q.bottom - r.bottom)) + " px");
      }
    }
    for (const el of [f, ...f.querySelectorAll("*")]) {
      if (!seen(el)) continue;
      const cs = getComputedStyle(el);
      if (el !== f && !inside(el.getBoundingClientRect()) && (el.childElementCount === 0 || el.tagName === "svg")) out.text.push(kind(f) + " «" + name(f) + "»: " + kind(el) + " за рамкой");
      if ((cs.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1) || (cs.overflowY !== "visible" && el.scrollHeight > el.clientHeight + 1)) {
        if (el.textContent.trim() && !/(auto|scroll)/.test(cs.overflowX + cs.overflowY)) out.text.push(kind(f) + " «" + name(f) + "»: текст обрезан (" + el.scrollWidth + "x" + el.scrollHeight + " в " + el.clientWidth + "x" + el.clientHeight + ")");
      }
    }
  }
  // the frames over the picture: inside it, and none over another
  const world = document.querySelector('[data-slot="stage-world"]');
  const wr = world?.getBoundingClientRect();
  const tops = ['[data-slot="stage-say"]', '[data-slot="sandbox"][data-part="steps"]', '[data-slot="sandbox"][data-part="toast"]', '[data-slot="camera-tools"]', '[data-slot="game-menu"][data-part="hud"]'].map((s) => [...document.querySelectorAll(s)].filter(seen)).flat();
  const boxes = tops.map((el) => ({ el, r: el.getBoundingClientRect() }));
  if (wr) for (const b of boxes) if (b.el.closest('[data-slot="stage-world"]') && (b.r.left < wr.left - 1 || b.r.right > wr.right + 1 || b.r.top < wr.top - 1 || b.r.bottom > wr.bottom + 1)) out.over.push(kind(b.el) + " выходит за картинку");
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i].r, b = boxes[j].r;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > 1 && h > 1) out.over.push(kind(boxes[i].el) + " на " + kind(boxes[j].el) + " (" + Math.round(w) + "x" + Math.round(h) + ")");
  }
  // the scene
  const canvas = document.querySelector("canvas");
  if (!canvas?.__camera || !canvas.__scene) return JSON.stringify(out);
  const { screenOf } = await import("/src/world/cameras.ts");
  const cam = canvas.__camera();
  const cr = canvas.getBoundingClientRect();
  const screen = screenOf({ position: cam.position, target: cam.target, fov: cam.fov }, cr.width, cr.height);
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  const scene = canvas.__scene();
  const cs = getComputedStyle(canvas);
  const band = (k) => parseFloat(cs.getPropertyValue("--world-keep-" + k)) || 0;
  const free = { l: band("left"), t: band("top"), r: cr.width - band("right"), b: cr.height - band("bottom") };
  const rel = (el) => { const q = el.getBoundingClientRect(); return { l: q.left - cr.left, t: q.top - cr.top, r: q.right - cr.left, b: q.bottom - cr.top }; };
  const covers = boxes.map((b) => rel(b.el));
  const discs = [];
  const signs = scene.getObjectByName("example-signs");
  for (const s of signs?.children ?? []) {
    if (!s.visible || s.scale.x < 0.05) continue;
    const p = screen([s.position.x, s.position.y, s.position.z]);
    if (p) { const rr = ((s.scale.x * 58) / 128 / (p.depth * tanV)) * (cr.height / 2); discs.push({ l: p.x - rr, r: p.x + rr, t: p.y - rr, b: p.y + rr }); }
  }
  const hit = (a, b, room = 0) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > room && Math.min(a.b, b.b) - Math.max(a.t, b.t) > room;
  // the words on the ground: the whole word on its canvas, the word inside the picture, over no number, no button and no other word
  const probe = document.createElement("canvas").getContext("2d");
  probe.font = "bold 76px sans-serif";
  const words = [];
  for (const s of scene.getObjectByName("example-words")?.children ?? []) {
    const text = s.userData.text ?? "?";
    const img = s.material.map?.image;
    const tw = probe.measureText(text).width + 14;
    if (img && tw > img.width) out.words.push("«" + text + "» обрезано на холсте (" + Math.round(tw) + " > " + img.width + ")");
    const p = screen([s.position.x, s.position.y, s.position.z]);
    if (!p || !img) continue;
    const hgt = (s.scale.y / (p.depth * tanV)) * (cr.height / 2);
    const wid = hgt * (s.scale.x / s.scale.y) * Math.min(1, tw / img.width);
    const box = { l: p.x - wid / 2, r: p.x + wid / 2, t: p.y - hgt * 0.32, b: p.y + hgt * 0.32, text };
    if (box.l < 0 || box.t < 0 || box.r > cr.width || box.b > cr.height) out.words.push("«" + text + "» за краем картинки");
    for (const c of covers) if (hit(box, c)) { out.words.push("«" + text + "» под кнопкой или строкой"); break; }
    for (const d of discs) if (hit(box, d, 2)) { out.words.push("«" + text + "» на числе"); break; }
    for (const w of words) if (hit(box, w, 1)) out.words.push("«" + text + "» на «" + w.text + "»");
    words.push(box);
  }
  // how the things of the solution stand: on the bed, close, filling the picture
  const shapes = scene.getObjectByName("example-shapes");
  const bed = scene.getObjectByName("example-bed");
  const things = [];
  shapes?.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox;
    for (let i = 0; i < o.count; i++) {
      const e = o.instanceMatrix.array.slice(i * 16, i * 16 + 16);
      if (Math.hypot(e[0], e[1], e[2]) < 0.01) continue;
      const w = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, sl: Infinity, sr: -Infinity, st: Infinity, sb: -Infinity };
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        const v = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
        w.x0 = Math.min(w.x0, v[0]); w.x1 = Math.max(w.x1, v[0]); w.z0 = Math.min(w.z0, v[2]); w.z1 = Math.max(w.z1, v[2]);
        const s = screen(v); if (s) { w.sl = Math.min(w.sl, s.x); w.sr = Math.max(w.sr, s.x); w.st = Math.min(w.st, s.y); w.sb = Math.max(w.sb, s.y); }
      }
      things.push(w);
    }
  });
  if (things.length) {
    const gap = (lo, hi) => { const iv = things.map((t) => [t[lo], t[hi]]).sort((a, b) => a[0] - b[0]); let end = iv[0][1], most = 0; for (const [a, b] of iv) { if (a > end) most = Math.max(most, a - end); end = Math.max(end, b); } return most; };
    const all = { x0: Math.min(...things.map((t) => t.x0)), x1: Math.max(...things.map((t) => t.x1)), z0: Math.min(...things.map((t) => t.z0)), z1: Math.max(...things.map((t) => t.z1)) };
    const sc = { l: Math.min(...things.map((t) => t.sl)), r: Math.max(...things.map((t) => t.sr)), t: Math.min(...things.map((t) => t.st)), b: Math.max(...things.map((t) => t.sb)) };
    let offBed = 0, bedRect = null;
    if (bed?.visible) {
      bedRect = { x0: bed.position.x - bed.scale.x / 2, x1: bed.position.x + bed.scale.x / 2, z0: bed.position.z - bed.scale.z / 2, z1: bed.position.z + bed.scale.z / 2 };
      for (const t of things) { const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2; if (cx < bedRect.x0 - 0.3 || cx > bedRect.x1 + 0.3 || cz < bedRect.z0 - 0.3 || cz > bedRect.z1 + 0.3) offBed++; }
    }
    // the widest gap a look has to jump between the things of the step, straight across the ground: the longest link of the shortest tree joining their footprints (as
    // src/lib/example/spread.ts measures the steps as data). the gaps of the shadows on x and on z alone missed two heaps apart along the slant
    const between = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1));
    const near = things.map((t) => between(things[0], t));
    const joined = things.map((_, i) => i === 0);
    let link = 0, linkAt = null;
    const from = things.map(() => 0);
    for (let k = 1; k < things.length; k++) {
      let pick = -1;
      for (let i = 0; i < things.length; i++) if (!joined[i] && (pick < 0 || near[i] < near[pick])) pick = i;
      if (near[pick] > link) { link = near[pick]; const a = things[from[pick]], b = things[pick]; linkAt = [a, b].map((t) => ((t.x0 + t.x1) / 2).toFixed(1) + "," + ((t.z0 + t.z1) / 2).toFixed(1)).join(" ↔ "); }
      joined[pick] = true;
      for (let i = 0; i < things.length; i++) if (!joined[i]) { const d = between(things[pick], things[i]); if (d < near[i]) { near[i] = d; from[i] = pick; } }
    }
    const fw = free.r - free.l, fh = free.b - free.t;
    out.spread = { n: things.length, link: +link.toFixed(2), linkAt, gapX: +gap("x0", "x1").toFixed(2), gapZ: +gap("z0", "z1").toFixed(2), wide: +(all.x1 - all.x0).toFixed(1), deep: +(all.z1 - all.z0).toFixed(1), offBed, bed: bedRect && { w: +(bedRect.x1 - bedRect.x0).toFixed(1), d: +(bedRect.z1 - bedRect.z0).toFixed(1) }, fillW: +((sc.r - sc.l) / fw).toFixed(2), fillH: +((sc.b - sc.t) / fh).toFixed(2), cut: sc.l < -1 || sc.t < -1 || sc.r > cr.width + 1 || sc.b > cr.height + 1 || discs.some((d) => d.l < -1 || d.t < -1 || d.r > cr.width + 1 || d.b > cr.height + 1), least: discs.length ? +Math.min(...discs.map((d) => d.r - d.l)).toFixed(1) : null };
  }
  return JSON.stringify(out);
})()`;

async function checkScene(tab, label) {
  const s = JSON.parse(await tab.evaluate(sceneCheck));
  if (s.none) return note(`${label}: нет мира`);
  if (s.off.length) note(`${label}: вне картинки ${s.off.length} (${s.off.slice(0, 3).join(" ")})`);
  if (s.under.length) note(`${label}: закрыто кнопками или карточкой ${s.under.length} (${s.under.slice(0, 3).join(" ")})`);
  if (s.over.length) note(`${label}: числа друг на друге ${s.over.length} (${s.over.slice(0, 2).join(" ; ")})`);
  return s;
}

/* ---------- the walk ---------- */
const browser = await launchBrowser({ port: PORT });
try {
  // what the camera holds, for a look when a picture is too small or cut: node scripts/browser/sandbox-example.mjs x probe (EXAMPLE=33-29 SIZE=upright)
  // the sheet of the random examples step by step with a shot after each press: node scripts/browser/sandbox-example.mjs x ranges-probe
  if (ONLY === "ranges-probe") {
    const tab = await openTab(1280, 800, { reduced: true });
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
    await tab.goto("/sandbox", 5000);
    const say = async (name) => console.log(name, JSON.stringify({ url: await tab.evaluate("location.pathname"), line: await tab.evaluate(exampleLine), summary: await tab.evaluate(`document.querySelector('[data-part="settings-summary"]')?.innerText ?? null`), sheet: await tab.evaluate(`!!document.querySelector('[data-sheet="ranges"]')`) }));
    const sheet = `[data-sheet="ranges"]`;
    console.log("settings", await press(tab, '[data-part="settings"]', null, false));
    await pause(300);
    await say("open");
    console.log("mul", await press(tab, `${sheet} [data-part="choice"][data-kind="tile"]`, "Умножение", false));
    await pause(200);
    console.log("7", await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, "7", false));
    await pause(200);
    await tab.shoot(`${OUT}probe-1.png`);
    console.log("done", await press(tab, `${sheet} [data-part="main"]`, "Готово", false));
    await pause(300);
    await say("closed");
    console.log("dice", await press(tab, DICE, null, false));
    await pause(600);
    await say("dice");
    await tab.shoot(`${OUT}probe-2.png`);
    console.log(tab.lines.join("\n"));
    await tab.close();
  }
  // the action and the bound kept (the owner, 23.12.2026): addition to ten chosen, then "Случайный" three times, a shot after each: node scripts/browser/sandbox-example.mjs x kept
  if (ONLY === "kept") {
    const tab = await openTab(844, 390, { mobile: true, reduced: true });
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
    await tab.goto("/sandbox", 5000);
    const sheet = `[data-sheet="ranges"]`;
    const summary = `document.querySelector('[data-part="settings-summary"]')?.innerText ?? ""`;
    await press(tab, '[data-part="settings"]', null, true);
    await pause(300);
    await press(tab, `${sheet} [data-part="choice"][data-kind="tile"]`, "Сложение", true);
    await pause(150);
    // addition: only "до 10" ticked
    const on = async () => JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('${sheet} [data-kind="tiles"] [aria-pressed="true"]')].map((b) => b.innerText.trim().split("\\n")[0]))`));
    for (const label of await on()) if (label !== "до 10") await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, label, true);
    if (!(await on()).includes("до 10")) await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, "до 10", true);
    await pause(200);
    console.log("ticked", JSON.stringify(await on()));
    await tab.shoot(`${OUT}0-sheet.png`);
    await press(tab, `${sheet} [data-part="main"]`, "Готово", true);
    await pause(300);
    console.log("summary", await tab.evaluate(summary));
    for (let k = 1; k <= 3; k++) {
      await press(tab, DICE, null, true);
      await pause(900);
      const head = await tab.evaluate(exampleLine);
      const m = head.match(/^(\d+) \+ (\d+) = \?$/);
      if (!m || Number(m[1]) + Number(m[2]) > 10) note(`«Случайный» ${k}: «${head}» не сложение до 10`);
      console.log(`random ${k}`, head);
      await tab.shoot(`${OUT}${k}-random.png`);
    }
    await press(tab, '[data-part="settings"]', null, true);
    await pause(300);
    const tabOn = await tab.evaluate(`document.querySelector('${sheet} [aria-pressed="true"][aria-label="Сложение"]') ? "yes" : "no"`);
    if (tabOn !== "yes") note("лист открылся не на сложении");
    console.log("reopened on addition", tabOn, JSON.stringify(await on()));
    await tab.shoot(`${OUT}4-reopened.png`);
    await tab.close();
  }
  // the box of each step and of all the steps of a way, for a look at what the camera has to hold: EXAMPLE=33-29 WAY=subBorrow node scripts/browser/sandbox-example.mjs x extents
  if (ONLY === "extents") {
    const tab = await openTab(844, 390, { mobile: true, reduced: true });
    await tab.goto("/sandbox", 5000);
    const box = (b) => (b ? ["x", "y", "z"].map((k) => `${k}${b[k][0]}..${b[k][1]}`).join(" ") : "-");
    const got = JSON.parse(
      await tab.evaluate(`(async () => { const S = await import("/src/lib/example/session.ts"); const St = await import("/src/lib/example/steps.ts");
        let s = S.submit(S.typed(S.newSession(), ${JSON.stringify(process.env.EXAMPLE ?? "33-29")})); ${process.env.WAY ? `s = S.chooseWay(s, ${JSON.stringify(process.env.WAY)});` : ""}
        const steps = S.stepsOf(s); return JSON.stringify({ way: s.wayId ?? JSON.stringify(s.fault), all: St.extentOfSteps(steps), per: steps.map((st) => St.extentOfSteps([st])) }); })()`),
    );
    console.log(got.way, "all", box(got.all));
    got.per.forEach((b, i) => console.log(`  ${i + 1}`, box(b)));
    await tab.close();
  }
  if (ONLY === "probe") {
    for (const size of SIZES) {
      const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced: true });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
      await tab.goto("/sandbox", 5000);
      await tab.evaluate(typeInto(process.env.EXAMPLE ?? "33-29"));
      await tab.evaluate(enter);
      await pause(1500);
      console.log(size.name, await tab.evaluate(`(() => { const c = document.querySelector("canvas"); const s = getComputedStyle(c); return JSON.stringify({ cam: c.__camera(), info: c.__info?.(), keep: ["top","bottom","left","right"].map((k) => s.getPropertyValue("--world-keep-" + k)), canvas: [c.clientWidth, c.clientHeight] }); })()`));
      await tab.close();
    }
  }
  /* ---------- "solve": every step of every way of every example, at both sizes, in the language UI_LANG (ru when not given): the texts in their frames, the frames over the picture
     apart, the words on the ground whole, the things of the solution on the bed and close (solveCheck); a shot of each step that is RED; the measures of each step in
     shots/<out>/solve-<lang>.jsonl ---------- */
  if (ONLY === "solve") {
    const LANG = process.env.UI_LANG || "ru";
    const rows = [];
    const slug = (s) => s.replace(/[^\p{L}\p{N}+-]+/gu, "_").slice(0, 60);
    for (const size of SIZES) {
      const reduced = process.env.REDUCED !== "0";
      const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced });
      if (size.mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(LANG) });
      for (const text of EXAMPLES) {
        // a fresh page for each example: after many showings the picture of a long walk stood still in the shots (the scene went on, the canvas did not); NIGHT=1 shows the sandbox by night
        await tab.goto(process.env.NIGHT === "1" ? "/sandbox?night=1" : "/sandbox", 4000);
        await tab.evaluate(typeInto(text));
        await tab.evaluate(enter);
        await pause(300);
        // a tap on the picture, as a child goes on to the next step: it took the camera from its home, and from then on the camera did not follow the ways shown (24.12.2026)
        const middle = JSON.parse(await tab.evaluate(`(() => { const r = document.querySelector('[data-slot="stage-world"] canvas').getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`));
        await pressAt(tab, middle, size.mobile);
        await pause(400);
        // WAY_NAME="Снежное поле" walks only the ways whose card says it
        const ways = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-part="choice"][data-kind="card"]')].map((b) => b.innerText.trim().replace(/\\s+/g, " ")))`)).filter((w) => !process.env.WAY_NAME || w.includes(process.env.WAY_NAME));
        if (!ways.length) note(`${LANG} ${size.name} ${text}: нет способов`);
        for (const way of ways) {
          await press(tab, '[data-part="choice"][data-kind="card"]', way, size.mobile);
          await pause(250);
          let [n, m] = JSON.parse(await tab.evaluate(steps));
          // the picture of the scene, to see it change after a step (with less motion it stood on the first step to the end, 23.12.2026): the canvas's part of the screen, small
          const canvasBox = JSON.parse(await tab.evaluate(`(() => { const c = document.querySelector('[data-slot="stage-world"] canvas'); const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.left, y: r.top, width: r.width, height: r.height, scale: 0.25 }); })()`));
          // only the canvas: what lies over it (the hint that comes and goes, the buttons of the steps) is hidden for the shot
          const picture = async () => {
            await tab.evaluate(`(() => { const s = document.createElement("style"); s.id = "solve-hide"; s.textContent = '[data-part="toast"], [data-part="steps"], [data-slot="stage-say"], [data-slot="camera-tools"], [data-slot="game-menu"] { visibility: hidden !important; }'; document.head.append(s); return "ok"; })()`);
            await pause(50);
            const data = (await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 60, clip: canvasBox })).result?.data ?? null;
            await tab.evaluate(`(document.getElementById("solve-hide")?.remove(), "ok")`);
            return data;
          };
          for (let k = 0; k < 60; k++) {
            await pause(Number(process.env.STEP_WAIT) || 260);
            if (reduced) {
              // the picture as it stands, then as it is drawn when the screen is made to change (one pixel narrower and back: every part of the world is told the frame then). with less
              // motion nothing moves, so the two are one picture; when they differ, the picture had not followed the step (72 : 3 stood on its first step to the end, 23.12.2026)
              const now = await picture();
              await tab.send("Emulation.setDeviceMetricsOverride", { width: size.width - 1, height: size.height, deviceScaleFactor: 1, mobile: size.mobile });
              await pause(150);
              await tab.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: size.mobile });
              await pause(250);
              const drawn = await picture();
              if (now !== null && drawn !== null && now !== drawn) note(`${LANG} ${size.name} ${text} «${way}» шаг ${n}/${m}: картинка не сменилась после шага`);
            }
            const label = `${LANG} ${size.name} ${text} «${way}» шаг ${n}/${m}`;
            const s = JSON.parse(await tab.evaluate(solveCheck));
            const before = red;
            for (const t of [...new Set(s.text)]) note(`${label}: ${t}`);
            for (const o of [...new Set(s.over)]) note(`${label}: налезает: ${o}`);
            for (const w of [...new Set(s.words)]) note(`${label}: слово на земле: ${w}`);
            const sp = s.spread;
            if (sp) {
              // the line of the step, so a shot of one run is set beside the shot of the same step of another (.local/sandbox/before-after.html)
              rows.push({ lang: LANG, size: size.name, text, way, step: n, of: m, line: (await tab.evaluate(stepLine)).trim(), ...sp });
              if (sp.offBed) note(`${label}: мимо площадки ${sp.offBed} из ${sp.n}`);
              if (sp.cut) note(`${label}: верх столбца или число вне кадра после шага`);
              if (sp.link > SPREAD_GAP + SPREAD_ROOM) note(`${label}: разрыв между предметами ${sp.link} блока (${sp.linkAt})`);
              const key = `${size.name} ${text} «${way}»`;
              if (!widest.has(key) || widest.get(key).link < sp.link) widest.set(key, { link: sp.link, step: `${n}/${m}` });
              if (size.mobile && sp.least !== null && sp.least < 17.95) note(`${label}: число мельче 18 px (${sp.least})`);
            }
            await checkScene(tab, label);
            if (red > before && process.env.NUDGE) {
              await tab.evaluate(`window.dispatchEvent(new Event("resize"))`);
              await pause(600);
            }
            if (red > before || process.env.SHOOT_ALL) await tab.shoot(`${OUT}solve-${LANG}-${size.name}-${slug(text)}-${slug(way)}-${String(n).padStart(2, "0")}.png`);
            if (n >= m) break;
            // ROTATE=1: after the first step the camera is turned by hand (a drag over the picture); from then on it goes back to the scene only when something left the picture,
            // and the check after each step (верх столбца или число вне кадра) says whether it did (the owner, 24.12.2026: the camera did not always follow the columns)
            if (process.env.ROTATE && n === 1) {
              const [cx, cy] = middle;
              await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", clickCount: 1 });
              for (let d = 1; d <= 8; d++) {
                await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx + d * 12, y: cy - d * 2, button: "left", buttons: 1 });
                await pause(16);
              }
              await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx + 96, y: cy - 16, button: "left", clickCount: 1 });
              await pause(400);
            }
            if (!(await press(tab, '[data-part="step-button"][data-kind="next"]', null, size.mobile))) break;
            await pause(120);
            [n, m] = JSON.parse(await tab.evaluate(steps));
          }
          if (n !== m) note(`${LANG} ${size.name} ${text} «${way}»: не дошёл до конца (${n}/${m})`);
          if (reduced) {
            // with less motion a scene that stands is not drawn again: frames that drew in two seconds of standing
            await tab.evaluate(`window.__q1.drawn = 0; "ok"`);
            await pause(2000);
            const drew = await tab.evaluate(`window.__q1.drawn`);
            if (drew > 6) note(`${LANG} ${size.name} ${text} «${way}»: стоящая картинка рисуется снова и снова (${drew} кадров за 2 с)`);
          }
        }
      }
      for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"))) note(`console ${size.name}: ${l.slice(0, 300)}`);
      await tab.close();
    }
    writeFileSync(`${OUT}solve-${LANG}${process.env.PART ? "-" + process.env.PART : ""}.jsonl`, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    // the measure of the rule, with its numbers: the widest gap of every example and way, the worst step
    for (const [key, w] of widest) console.log(`разрыв ${w.link > SPREAD_GAP + SPREAD_ROOM ? "RED" : "ok "} ${w.link.toFixed(2)} ${key} шаг ${w.step}`);
  }
  if (ONLY === "" || ONLY === "check") {
    for (const size of SIZES) {
      // the owner, 23.12.2026: the panel was too big; a target is 44 px on a phone, 40 on a computer (it was 64 and 56)
      const least = size.mobile ? 44 : 40;
      const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced: true });
      if (size.mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
      await tab.goto("/sandbox", 5000);
      const panel = async (label) => {
        const p = JSON.parse(await tab.evaluate(panelCheck(least)));
        if (size.across && p.scrolls.length) note(`${size.name} ${label}: панель прокручивается: ${p.scrolls.join(", ")}`);
        if (p.small.length) note(`${size.name} ${label}: мелкие кнопки: ${p.small.slice(0, 6).join(", ")}`);
        if (p.alike.length) note(`${size.name} ${label}: выбранное как невыбранное: ${p.alike.slice(0, 3).join(", ")}`);
        if (p.fit.length) note(`${size.name} ${label}: не на месте: ${[...new Set(p.fit)].slice(0, 8).join("; ")}`);
      };
      // the page opens on "Пример", first of the two tabs
      const tabs = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[role="tab"]')].map((t) => [t.innerText.trim(), t.getAttribute("aria-selected")]))`));
      if (tabs[0]?.[0] !== "Пример" || tabs[0]?.[1] !== "true") note(`${size.name}: страница открылась не на «Пример»: ${JSON.stringify(tabs)}`);
      await panel("пусто");
      for (const text of EXAMPLES) {
        await tab.evaluate(typeInto(text));
        await tab.evaluate(enter);
        await pause(300);
        const ways = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-part="choice"][data-kind="card"]')].map((b) => b.innerText.trim().replace(/\\s+/g, " ")))`));
        if (!ways.length) note(`${size.name} ${text}: нет способов`);
        await panel(text);
        for (const way of ways) {
          await press(tab, '[data-part="choice"][data-kind="card"]', way, size.mobile);
          await pause(250);
          let [n, m] = JSON.parse(await tab.evaluate(steps));
          for (let k = 0; k < 60; k++) {
            await pause(220);
            await checkScene(tab, `${size.name} ${text} ${way} шаг ${n}/${m}`);
            await panel(`${text} ${way} шаг ${n}`);
            if (n >= m) break;
            if (!(await press(tab, '[data-part="step-button"][data-kind="next"]', null, size.mobile))) break;
            await pause(120);
            [n, m] = JSON.parse(await tab.evaluate(steps));
          }
          if (n !== m) note(`${size.name} ${text} ${way}: не дошёл до конца (${n}/${m})`);
        }
      }
      // the counts of "Занять десяток" stay on the picture from step to step (the owner: 33 − 29 lost its numbers at the second step)
      for (const text of ["33-29", "20-12"]) {
        await tab.evaluate(typeInto(text));
        await tab.evaluate(enter);
        await pause(300);
        await press(tab, '[data-part="choice"][data-kind="card"]', "Занять десяток", size.mobile);
        await pause(300);
        let [n, m] = JSON.parse(await tab.evaluate(steps));
        for (let k = 0; k < 30 && n <= m; k++) {
          const s = JSON.parse(await tab.evaluate(sceneCheck));
          if (s.things > 0 && s.signs === 0) note(`${size.name} ${text}: шаг ${n}: числа пропали`);
          if (n >= m) break;
          await press(tab, '[data-part="step-button"][data-kind="next"]', null, size.mobile);
          await pause(300);
          [n, m] = JSON.parse(await tab.evaluate(steps));
        }
      }
      // the sheet of the random examples, by the mouse and by touch
      for (const touch of [false, true]) {
        const how = `${size.name} ${touch ? "палец" : "мышь"}`;
        const summary = async () => tab.evaluate(`document.querySelector('[data-part="settings-summary"]')?.innerText ?? ""`);
        const sheetOpen = async () => tab.evaluate(`!!document.querySelector('[data-sheet="ranges"]')`);
        if (!(await press(tab, '[data-part="settings"]', null, touch)) || !(await sheetOpen())) {
          note(`${how}: лист «Какие примеры давать» не открылся`);
          continue;
        }
        await pause(200);
        await panel("лист");
        const sheet = `[data-sheet="ranges"]`;
        const allOn = async () => tab.evaluate(`document.querySelector('${sheet} [role="switch"]')?.getAttribute("aria-checked")`);
        const ticked = async () => Number(await tab.evaluate(`document.querySelectorAll('${sheet} [data-part="choices"][data-kind="tiles"] [aria-pressed="true"]').length`));
        // every tab is looked at and shows its own tiles. since 23.12.2026 (the owner) addition and subtraction share one tab, "Сложение и вычитание", with one set of bounds,
        // and a tab is looked at by its own button (data-part="op-look"), apart from the check of each action on it; the tabs were tiles of their own, one an action
        // pressed low in the middle, as a child presses the word: the check of an action is the corner at the top right, and on the narrow tab of one action its middle is the check
        const TAB = '[data-part="op-look"]';
        const look = async (op) => {
          const at = await tab.evaluate(`(() => { const el = document.querySelector('${sheet} ${TAB}[aria-label="${op}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.bottom - 8]); })()`);
          if (!at) return false;
          await pressAt(tab, JSON.parse(at), touch);
          return true;
        };
        for (const op of ["Сложение и вычитание", "Умножение", "Деление"]) {
          if (!(await look(op))) note(`${how}: нет вкладки «${op}»`);
          await pause(150);
          const chosen = await tab.evaluate(`document.querySelector('${sheet} ${TAB}[aria-pressed="true"][aria-label="${op}"]') ? "yes" : "no"`);
          if (chosen !== "yes") note(`${how}: вкладка «${op}» не выбралась`);
          const name = await tab.evaluate(`document.querySelectorAll('${sheet} [data-part="group"]')[1]?.getAttribute("aria-label") ?? ""`);
          const ask = { "Сложение и вычитание": "До какого числа считаем?", Умножение: "На что умножаем?", Деление: "На что делим?" }[op];
          if (name !== ask) note(`${how}: плитки не той вкладки: «${name}» вместо «${ask}»`);
        }
        // multiplication: all on, then one tile off, then all off and two on; division and the rest: all off
        await look("Умножение");
        await pause(150);
        if ((await allOn()) === "true") await press(tab, `${sheet} [role="switch"]`, "Все", touch);
        await pause(100);
        await press(tab, `${sheet} [role="switch"]`, "Все", touch);
        await pause(150);
        if ((await allOn()) !== "true") note(`${how}: «Все» не включилось`);
        const all = await ticked();
        await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, null, touch);
        await pause(150);
        if ((await ticked()) !== all - 1) note(`${how}: плитка не снялась (${await ticked()} из ${all})`);
        if ((await allOn()) !== "false") note(`${how}: «Все» осталось включённым без одной плитки`);
        await press(tab, `${sheet} [role="switch"]`, "Все", touch);
        await pause(150);
        await press(tab, `${sheet} [role="switch"]`, "Все", touch);
        await pause(150);
        if ((await ticked()) !== 0) note(`${how}: «Все» не сняло плитки`);
        await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, "На что умножаем? \u00b7 7", touch);
        await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, "На что умножаем? \u00b7 8", touch);
        await pause(150);
        if ((await ticked()) !== 2) note(`${how}: не поставились две плитки (${await ticked()})`);
        for (const op of ["Сложение и вычитание", "Деление"]) {
          await look(op);
          await pause(150);
          if ((await allOn()) !== "true") await press(tab, `${sheet} [role="switch"]`, "Все", touch);
          await pause(100);
          await press(tab, `${sheet} [role="switch"]`, "Все", touch);
          await pause(150);
          if ((await ticked()) !== 0) note(`${how}: в «${op}» остались плитки`);
        }
        // the random example is of the actions whose check is on (now multiplication alone); the sheet opens again on the tab looked at last
        await look("Умножение");
        await pause(150);
        await press(tab, `${sheet} [data-part="main"]`, "Готово", touch);
        await pause(200);
        if (await sheetOpen()) note(`${how}: «Готово» не закрыло лист`);
        const line = await summary();
        if (line !== "\u00b7 на 7-8") note(`${how}: короткая строка «${line}» вместо «· на 7-8»`);
        for (let k = 0; k < 12; k++) {
          await press(tab, DICE, null, touch);
          await pause(120);
          const head = await tab.evaluate(exampleLine);
          const m = head.match(/^(\d+) \u00b7 (\d+) = \?$/);
          if (!m || !(["7", "8"].includes(m[1]) || ["7", "8"].includes(m[2]))) {
            note(`${how}: «Случайный» дал «${head}» не из отмеченного`);
            break;
          }
        }
        const after = await summary();
        if (after !== "\u00b7 на 7-8") note(`${how}: после «Случайного» короткая строка «${after}»`);
        // the choice is kept when the sheet is opened again
        await press(tab, '[data-part="settings"]', null, touch);
        await pause(200);
        const opened = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('${sheet} [data-kind="tiles"] [aria-pressed="true"]')].map((b) => b.getAttribute("aria-label")))`));
        if (opened.length !== 2) note(`${how}: сразу после открытия отмечено ${opened.join(" | ")}`);
        await look("Умножение");
        await pause(150);
        const kept = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('${sheet} [data-kind="tiles"] [aria-pressed="true"]')].map((b) => b.innerText.trim().split(/\\s/)[1]))`));
        if (kept.join(",") !== "7,8") note(`${how}: после нового открытия отмечено ${kept.join(",")}`);
        // back as it was: addition and subtraction up to twenty (one tab, its tiles choose both actions at once)
        await look("Умножение");
        await press(tab, `${sheet} [role="switch"]`, "Все", touch);
        await press(tab, `${sheet} [role="switch"]`, "Все", touch);
        await look("Сложение и вычитание");
        await pause(100);
        await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, "До какого числа считаем? до 10", touch);
        await press(tab, `${sheet} [data-kind="tiles"] [data-part="choice"]`, "До какого числа считаем? 11\u201320", touch);
        await press(tab, `${sheet} [data-part="main"]`, "Готово", touch);
        await pause(200);
        const back = await summary();
        if (!back.startsWith("+ ответ до 20")) note(`${how}: строка после возврата «${back}»`);
      }
      // the pad of figures opens over the panel on a touch of the field, and the scene is still clear of it
      if (size.mobile) {
        await press(tab, '[data-slot="example-pad"][data-part="field"]', null, true);
        await pause(300);
        if (!(await tab.evaluate(`!!document.querySelector('[data-sheet="pad"]') && getComputedStyle(document.querySelector('[data-sheet="pad"]')).display !== "none"`))) note(`${size.name}: цифры не открылись от касания поля`);
        await panel("цифры");
        await press(tab, '[data-sheet="pad"] [data-part="round"]', null, true);
      }
      const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
      for (const l of lines) note(`console ${size.name}: ${l.slice(0, 300)}`);
      await tab.close();
    }
  }

  /* ---------- "fit": every sheet of the panel in its place, at both sizes, and a shot of each (shots/<out>/fit-…) ---------- */
  if (ONLY === "fit") {
    for (const size of SIZES) {
      const least = size.mobile ? 44 : 40;
      const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced: true });
      if (size.mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
      await tab.goto("/sandbox", 5000);
      const look = async (label) => {
        const p = JSON.parse(await tab.evaluate(panelCheck(least)));
        // "Строить" may scroll on a phone: it holds more than 390 px has room for (sandbox-panel.css)
        if (p.scrolls.length && !(label === "build" && size.mobile)) note(`${size.name} ${label}: панель прокручивается: ${p.scrolls.join(", ")}`);
        if (p.small.length) note(`${size.name} ${label}: мелкие кнопки: ${p.small.slice(0, 6).join(", ")}`);
        if (p.fit.length) note(`${size.name} ${label}: не на месте: ${[...new Set(p.fit)].slice(0, 8).join("; ")}`);
        await tab.shoot(`${OUT}fit-${label}-${size.name}.png`);
      };
      await look("empty");
      for (const text of ["9+4", "33-29", "6*4", "24:4"]) {
        await tab.evaluate(typeInto(text));
        await tab.evaluate(enter);
        await pause(500);
        await look(text.replace(/[*:]/g, (c) => (c === "*" ? "x" : "div")));
        if (!(await press(tab, '[data-part="settings"]', null, false))) {
          note(`${size.name} ${text}: лист не открылся`);
          continue;
        }
        await pause(400);
        await look(`ranges-${text.replace(/[*:]/g, (c) => (c === "*" ? "x" : "div"))}`);
        await press(tab, '[data-sheet="ranges"] [data-part="main"]', "Готово", false);
        await pause(300);
      }
      if (size.mobile && (await press(tab, '[data-slot="example-pad"][data-part="field"]', null, true))) {
        await pause(400);
        await look("pad");
        await press(tab, '[data-sheet="pad"] [data-part="round"]', null, true);
        await pause(300);
      }
      // the field by hand, as the owner asked (23.12.2026): the caret into the middle of "33-29", the first 3 made a 4, the sign made a +, and the example shown; by a finger
      // on the pad, which opens on a touch of the field, with no input anywhere (the system's keyboard never comes)
      {
        const pad = '[data-sheet="pad"]';
        if (process.env.HAND) console.log(`  before: ${await tab.evaluate(`[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].map((f) => f.getAttribute("aria-label") + " seen " + (f.offsetParent !== null)).join(" || ")`)}`);
        await tab.evaluate(typeInto("33-29"));
        if (process.env.HAND) console.log(`  typed: ${await tab.evaluate(`[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].map((f) => f.getAttribute("aria-label")).join(" || ")`)}`);
        // a finger on the phone, the mouse on the wide screen
        const finger = size.mobile;
        await press(tab, '[data-slot="example-pad"][data-part="field"]', null, finger);
        await pause(400);
        if (!(await tab.evaluate(`!!document.querySelector('${pad} [data-part="keys"]') && getComputedStyle(document.querySelector('${pad} [data-part="keys"]')).display !== "none"`))) note(`${size.name}: клавиатура не видна после касания поля`);
        const inputs = await tab.evaluate(`document.querySelectorAll('[data-slot="side"] input, [data-slot="side"] textarea, [data-slot="side"] [contenteditable]:not([contenteditable="false"]), [data-slot="side"] [role="textbox"]').length`);
        if (inputs !== 0) note(`${size.name}: в панели есть поле системной клавиатуры (${inputs})`);
        const edge = JSON.parse(await tab.evaluate(`(() => { const c = document.querySelector('${pad} [data-part="char"][data-i="0"]'); const r = c.getBoundingClientRect(); return JSON.stringify([r.right - 1, r.top + r.height / 2]); })()`));
        await pressAt(tab, edge, finger);
        await pause(250);
        const caretAt = await tab.evaluate(`[...document.querySelector('${pad} [data-part="text"]').children].findIndex((c) => c.dataset.part === "caret")`);
        if (caretAt !== 1) note(`${size.name}: курсор встал не в середину «33» (${caretAt})`);
        await look("cursor");
        const key = async (name) => {
          if (!(await press(tab, `${pad} [data-part="key"]`, name, finger))) note(`${size.name}: нет клавиши «${name}»`);
          await pause(120);
        };
        for (const k of ["Стереть", "4", "Курсор вправо", "Курсор вправо", "Стереть", "+"]) {
          await key(k);
          if (process.env.HAND) console.log(`  ${k}: ${await tab.evaluate(`[...document.querySelectorAll('${pad} [data-part="field"]')].map((f) => f.outerHTML.slice(0, 300)).join(" || ")`)}`);
        }
        // the signs of the field only (the field may hold more than its text: the caret, the gap)
        const typed = await tab.evaluate(`[...document.querySelectorAll('${pad} [data-slot="example-pad"][data-part="field"] [data-part="char"]')].map((c) => c.textContent).join("").replace(/\\s/g, "")`);
        if (typed !== "43+29") note(`${size.name}: после правки в поле «${typed}» вместо «43+29»`);
        await look("pad");
        await key("Показать");
        await pause(500);
        const head = await tab.evaluate(exampleLine);
        if (head !== "43 + 29 = ?") note(`${size.name}: показан «${head}» вместо «43 + 29 = ?»`);
        console.log(`hand ${size.name}: «${typed}» → «${head}»`);
        // the sheet of the actions and the tiles of multiplication
        await press(tab, '[data-part="settings"]', null, finger);
        await pause(500);
        await look("types");
        await press(tab, '[data-sheet="ranges"] [data-part="choice"][data-kind="tile"]', "Умножение", finger);
        await pause(300);
        await look("tiles-mul");
        await press(tab, '[data-sheet="ranges"] [data-part="choice"][data-kind="tile"]', "Деление", finger);
        await pause(300);
        await look("tiles-div");
        await press(tab, '[data-sheet="ranges"] [data-part="main"]', "Готово", finger);
        await pause(300);
      }
      // the numbers over the blocks are read on a phone (the owner, 23.12.2026: on 844x390 the blocks were tiny and their numbers could not be read): every step of these ways, each
      // circle of a number at least 18 px across on 844x390, and none under the line of the example, the buttons or the picture's edge
      const SIGN_LEAST = 18;
      const signWalks = [
        ["9+4", "Башенки"],
        ["11+2", "Башенки"],
        ["7+13", "Десятки и единицы"],
        ["33-29", "Занять десяток"],
        ["9-4", "Убрать"],
        ["6*4", "Стенка"],
        ["24:4", "Раздать поровну"],
      ];
      /** the shots the brief asks for: the example, its way and the step (0 the first, -1 the last, 0.5 the middle) */
      const signShots = { "9+4": 0, "11+2": -1, "33-29": 0.5, "24:4": 0 };
      for (const [text, way] of signWalks) {
        await tab.evaluate(typeInto(text));
        await tab.evaluate(enter);
        await pause(400);
        if (!(await press(tab, '[data-part="choice"][data-kind="card"]', way, size.mobile))) {
          note(`${size.name} ${text}: нет способа «${way}»`);
          continue;
        }
        await pause(700);
        let [n, m] = JSON.parse(await tab.evaluate(steps));
        const sizes = [];
        for (let k = 0; k < 60; k++) {
          await pause(500);
          const s = await checkScene(tab, `${size.name} ${text} ${way} шаг ${n}/${m}`);
          if (s?.least != null) {
            sizes.push(Math.round(s.least * 10) / 10);
            if (size.mobile && s.least < SIGN_LEAST - 0.05) note(`${size.name} ${text} ${way} шаг ${n}/${m}: число мельче ${SIGN_LEAST} px (${s.least.toFixed(1)})`);
          }
          if (s?.hidden?.length) note(`${size.name} ${text} ${way} шаг ${n}/${m}: число закрыто ${s.hidden.length} (${s.hidden.slice(0, 3).join(" ")})`);
          const want = signShots[text];
          if (size.mobile && want !== undefined && (want === -1 ? n >= m : want === 0.5 ? n === Math.ceil(m / 2) : n === 1)) await tab.shoot(`${OUT}${text.replace(/[*:]/g, (c) => (c === "*" ? "x" : "div"))}-${want === -1 ? "last" : want === 0.5 ? "mid" : "first"}-${size.name}.png`);
          if (n >= m) break;
          if (!(await press(tab, '[data-part="step-button"][data-kind="next"]', null, size.mobile))) break;
          await pause(150);
          [n, m] = JSON.parse(await tab.evaluate(steps));
        }
        console.log(`signs ${size.name} ${text} ${way}: ${sizes.join(" ")}`);
      }
      await press(tab, '[role="tab"]', "Строить", false);
      await pause(1200);
      await look("build");
      await tab.close();
    }
  }

  /* ---------- the shots, with the motion as it is ---------- */
  if (ONLY !== "check" && ONLY !== "probe" && ONLY !== "ranges-probe" && ONLY !== "kept" && ONLY !== "fit" && ONLY !== "extents" && ONLY !== "solve") {
    for (const size of SIZES) {
      const tab = await openTab(size.width, size.height, { mobile: size.mobile });
      if (size.mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
      await tab.goto("/sandbox", 5000);
      const want = (name) => ONLY === "" || ONLY === "shots" || name.includes(ONLY);
      const shot = async (name) => {
        const file = `${OUT}${name}-${size.name}.png`;
        await tab.shoot(file);
        console.log(`shot ${file}`);
      };
      const show = async (text, way) => {
        await tab.evaluate(typeInto(text));
        await tab.evaluate(enter);
        await pause(400);
        if (way && !(await press(tab, '[data-part="choice"][data-kind="card"]', way, false))) note(`${size.name} ${text}: нет способа «${way}»`);
        await pause(1600);
      };
      const next = async () => {
        await press(tab, '[data-part="step-button"][data-kind="next"]', null, false);
        await pause(2600);
      };
      if (want("empty")) await shot("empty");
      if (want("typed")) {
        await tab.evaluate(typeInto("9+4"));
        await pause(300);
        await shot("typed");
        await tab.evaluate(enter);
        await pause(1800);
        await shot("shown");
      }
      // every step of the owner's examples: 9 + 4 by towers, both numbers split, ice and fire
      const walks = [
        ["towers-9+4", "9+4", "Башенки", true],
        // each number on its own cube, none in the air (the owner, 23.12.2026: 11 + 2 read 1, 3, 5 … and "10" over the tower)
        ["towers-11+2", "11+2", "Башенки", true],
        // ice and fire in every way of taking away (the owner, 23.12.2026)
        ["take-9-4", "9-4", "Убрать", true],
        ["compare-9-4", "9-4", "Сравнить", true],
        ["window-9-4", "9-4", "Окно в стенке", true],
        ["jumpback-33-29", "33-29", "Прыжки назад", true],
        ["borrow-20-12", "20-12", "Занять десяток", true],
        ["borrow-33-29", "33-29", "Занять десяток", true],
        ["borrow-52-27", "52-27", "Занять десяток", true],
        ["tens-7+13", "7+13", "Десятки и единицы", true],
        ["tens-17+13", "17+13", "Десятки и единицы", true],
        ["tens-38+27", "38+27", "Десятки и единицы", true],
        // the record of a product both ways at the end, and the turn that flips it
        ["mul-3*4", "3*4", "Стенка", true],
        ["rotate-3*4", "3*4", "Повернуть", true],
        ["div-12:3", "12:3", "Раздать поровну", true],
      ];
      for (const [name, text, way, here] of walks) {
        if (!here || !want(name)) continue;
        await show(text, way);
        let [n, m] = JSON.parse(await tab.evaluate(steps));
        for (let k = 0; k < 40; k++) {
          console.log(`  ${name} ${n}/${m} «${await tab.evaluate(stepLine)}»`);
          await shot(`${name}-${String(n).padStart(2, "0")}`);
          if (n >= m) break;
          await next();
          [n, m] = JSON.parse(await tab.evaluate(steps));
        }
      }
      if (want("mid")) {
        await show("7+7", "Через десяток");
        await next();
        await shot("mid");
        await next();
        await next();
        await next();
        await shot("end");
      }
      if (want("star")) {
        await show("5*4", "Звёздочка");
        await tab.evaluate(`(() => { const b = document.querySelector('[data-part="step-button"][data-kind="next"]'); b?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); return "ok"; })()`);
        await pause(1200);
        await shot("star");
      }
      if (want("ranges")) {
        await press(tab, '[data-part="settings"]', null, false);
        await pause(500);
        await shot("ranges");
        await press(tab, '[data-sheet="ranges"] [data-part="main"]', "Готово", false);
        await pause(300);
      }
      if (want("pad")) {
        await press(tab, '[data-slot="example-pad"][data-part="field"]', null, true);
        await pause(500);
        await shot("pad");
        await press(tab, '[data-sheet="pad"] [data-part="round"]', null, true);
        await pause(300);
      }
      if (want("build")) {
        await press(tab, '[role="tab"]', "Строить", false);
        await pause(1500);
        await shot("build");
      }
      for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"))) note(`console ${size.name}: ${l.slice(0, 300)}`);
      await tab.close();
    }
  }
} catch (err) {
  note(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
console.log(`shots ${OUT}`);
process.exit(red ? 1 : 0);
