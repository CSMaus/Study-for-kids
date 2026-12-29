// how the walk feels under the hand, at the size of a computer (1512x860 with two points of the screen for one of the page): the time of every frame while the hero stands, turns and walks,
// the place of the camera on every frame while an animal is stroked and while the child builds on the sand, and what the processor is busy with. numbers, not pictures:
//   CDP_PORT=9398 node scripts/browser/feel.mjs
//   PARTS=stand,turn,walk,pet,build (default: these five; also ways, places, rooms, poses)  SIZE=1512x860   DPR=2   TOP=14 the lines of the profile   QUALITY=low   LOOK=classic
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "feel";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(300000, "feel");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const [W, H] = (process.env.SIZE ?? "1512x860").split("x").map(Number);
const DPR = Number(process.env.DPR ?? 2);
const parts = (process.env.PARTS ?? "stand,turn,walk,pet,build").split(",");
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
  storeCastle(previewState("all"));
  await (await import("/src/i18n.ts")).default.changeLanguage(${JSON.stringify(process.env.LANGUAGE_OF ?? "en")});
  return "seeded";
})()`;
// on every frame: its time, the time the drawing took, where the camera stands and looks
const RECORD = `(() => {
  const canvas = [...document.querySelectorAll("canvas")].find((c) => c.__camera);
  const r = (window.__feel = { on: false, rows: [] });
  const tick = (t) => { if (r.on) { const c = canvas.__camera(); const h = window.__walk?.where(); r.rows.push([t, ...c.position, ...c.target, c.fov, h?.x ?? 0, h?.z ?? 0, h?.floor ?? 0]); } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return "recording at " + canvas.width + "x" + canvas.height;
})()`;
const key = (tab, type, k, code, vk) => tab.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });

/** records while `act` goes; gives the rows and prints the time of the frames, and what the processor did */
async function record(tab, name, ms, act = async () => {}) {
  // PLAIN=1: only the frames are timed, and nobody looks at the processor (the profile itself may hold a frame)
  const plain = process.env.PLAIN === "1";
  if (!plain) await tab.send("Profiler.enable");
  if (!plain) await tab.send("Profiler.start");
  await tab.evaluate(`window.__feel.rows = []; window.__feel.on = true; "ok"`);
  const from = Date.now();
  await act();
  await pause(Math.max(0, ms - (Date.now() - from)));
  const rows = JSON.parse(await tab.evaluate(`window.__feel.on = false; JSON.stringify(window.__feel.rows)`));
  const profile = plain ? { nodes: [], samples: [], timeDeltas: [], startTime: 0, endTime: 0 } : (await tab.send("Profiler.stop")).result.profile;
  const gaps = rows.slice(1).map((r, i) => r[0] - rows[i][0]);
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = (q) => (sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0).toFixed(1);
  const info = await tab.evaluate(`JSON.stringify((() => { const i = [...document.querySelectorAll("canvas")].find((c) => c.__info).__info(); return { calls: i.calls, triangles: i.triangles, geometries: i.geometries, textures: i.textures, programs: i.programs, warm: i.warm, hidden: i.hidden }; })())`);
  console.log(`${name}: ${gaps.length} frames, middle ${at(0.5)} ms, 95% ${at(0.95)} ms, worst ${at(1)} ms, over 25 ms: ${gaps.filter((g) => g > 25).length}; ${info}`);
  const own = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  // LONG=1: when each long frame came and where the hero was, and the functions that worked in it, the longest first
  if (process.env.LONG === "1") {
    const above = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) above.set(c, n.id);
    const ends = [];
    profile.timeDeltas.reduce((t, d, i) => (ends[i] = t + d), profile.startTime);
    // (the clock of the page and the clock of the profile begin apart: the profile's own is laid by the end of both)
    const shift = profile.endTime / 1000 - rows[rows.length - 1][0];
    gaps.forEach((g, i) => {
      if (g <= 20) return;
      const [from, to] = [(rows[i][0] + shift) * 1000 - 30000, (rows[i + 1][0] + shift) * 1000 + 30000];
      const work = new Map();
      profile.samples.forEach((id, k) => {
        if (ends[k] < from || ends[k] > to || profile.timeDeltas[k] < 3000) return;
        // (with who called it, three deep)
        const chain = [];
        for (let n = id; n && chain.length < 4; n = above.get(n)) {
          const f = byId.get(n).callFrame;
          chain.push(`${f.functionName || "(no name)"} ${f.url.split("/").pop().split("?")[0]}:${f.lineNumber + 1}`);
        }
        const label = chain.join(" < ");
        work.set(label, (work.get(label) ?? 0) + profile.timeDeltas[k] / 1000);
      });
      console.log(`   long ${g.toFixed(0)} ms at ${(rows[i][0] - rows[0][0]).toFixed(0)} ms, hero ${rows[i].slice(8, 11).map((v) => v.toFixed(1)).join(" ")}: ${[...work].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l, ms]) => `${ms.toFixed(0)} ${l}`).join(", ")}`);
    });
  }
  profile.samples.forEach((id, i) => {
    const f = byId.get(id).callFrame;
    const label = `${f.functionName || "(no name)"} ${f.url.split("/").slice(-2).join("/").split("?")[0]}:${f.lineNumber + 1}`;
    own.set(label, (own.get(label) ?? 0) + profile.timeDeltas[i]);
  });
  // the shaders first drawn with while this went on (each is a halt of a tenth of a second): the end of the key of each tells the stuff and its settings
  const made = await tab.evaluate(`(() => { const list = [...document.querySelectorAll("canvas")].find((c) => c.__info).__info().shaders(); const old = window.__programs ?? new Map(); const now = new Map(list.map((p) => [p.id, p.name + " " + p.key.slice(0, 60) + " ... " + p.key.slice(-260)])); window.__programs = now; return old.size ? [...now].filter(([id]) => !old.has(id)).map(([, k]) => k).join("\\n") : "(first look: " + now.size + " shaders)"; })()`);
  // (the keys are long: they are told with WHAT=1, else only how many)
  if (process.env.LONG === "1" && made) console.log(process.env.WHAT === "1" ? `   new shaders:\n${made}` : `   new shaders: ${made.split("\n").length}`);
  // LONG=1: what the processor did in the longest unbroken piece of work of one function or its callees is not told by the sums: the functions at the top of the stack in slices of 25 ms and more
  if (process.env.LONG === "1") {
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const tops = new Map();
    profile.samples.forEach((id, i) => {
      if (profile.timeDeltas[i] < 0) return;
      for (let n = id, seen = new Set(); n; n = parent.get(n)) {
        const f = byId.get(n).callFrame;
        const label = `${f.functionName || "(no name)"} ${f.url.split("/").slice(-2).join("/").split("?")[0]}:${f.lineNumber + 1}`;
        if (seen.has(label)) continue;
        seen.add(label);
        const t = tops.get(label) ?? { sum: 0, first: i, last: -10, run: 0, most: 0 };
        t.run = i - t.last <= 2 ? t.run + profile.timeDeltas[i] : profile.timeDeltas[i];
        t.last = i;
        t.most = Math.max(t.most, t.run);
        tops.set(label, t);
      }
    });
    for (const [label, t] of [...tops].filter(([, t]) => t.most > 20000).sort((a, b) => b[1].most - a[1].most).slice(0, 24)) console.log(`   ${(t.most / 1000).toFixed(0)} ms at once  ${label}`);
  }
  const frames = Math.max(1, gaps.length);
  for (const [label, us] of [...own].sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.TOP ?? 14))) console.log(`   ${(us / 1000 / frames).toFixed(2)} ms a frame  ${label}`);
  return rows;
}
/** how smooth the way of the camera is: the largest step of a frame, and the largest change of the step from one frame to the next (a jerk) */
function smooth(name, rows) {
  const step = rows.slice(1).map((r, i) => Math.hypot(r[1] - rows[i][1], r[2] - rows[i][2], r[3] - rows[i][3]) / Math.max(1, (r[0] - rows[i][0]) / 16.7));
  const jerk = step.slice(1).map((s, i) => Math.abs(s - step[i]));
  const turns = rows.slice(1).map((r, i) => { const d = (a) => { const v = [a[4] - a[1], a[5] - a[2], a[6] - a[3]]; const l = Math.hypot(...v) || 1; return v.map((x) => x / l); }; const [a, b] = [d(rows[i]), d(r)]; return (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI; });
  console.log(`   camera ${name}: largest step ${Math.max(0, ...step).toFixed(3)} blocks a frame, largest jerk ${Math.max(0, ...jerk).toFixed(3)}, largest turn ${Math.max(0, ...turns).toFixed(2)} degrees a frame`);
  // the frames about the largest jerk: the time, the place, the step
  const worst = jerk.indexOf(Math.max(0, ...jerk));
  if (jerk[worst] > 0.02) console.log(rows.slice(Math.max(0, worst - 2), worst + 6).map((r, i) => `      ${(r[0] - rows[0][0]).toFixed(0)} ms  at ${r.slice(1, 4).map((v) => v.toFixed(2)).join(" ")}  to ${r.slice(4, 7).map((v) => v.toFixed(2)).join(" ")}  hero ${r.slice(8, 11).map((v) => v.toFixed(2)).join(" ")}  step ${(step[Math.max(0, worst - 2) + i - 1] ?? 0).toFixed(3)}`).join("\n"));
  if (process.env.ROWS === "1") console.log(rows.map((r, i) => `${(r[0] - rows[0][0]).toFixed(0)} ${r.slice(1).map((v) => v.toFixed(2)).join(" ")} ${i ? step[i - 1].toFixed(3) : ""}`).join("\n"));
}

/**
 * WHAT=1: of what the triangles of a frame are made: every mesh tells when it is drawn, in the picture and in the map of shadows, for half a second; each is counted by its own triangles and
 * copies, the dearest first (its name or those of its parents, the triangles of one copy, how many copies, how far its middle is from the camera)
 */
const WHAT = `(async () => {
  const canvas = [...document.querySelectorAll("canvas")].find((c) => c.__scene);
  const seen = new Map();
  const back = [];
  canvas.__scene().traverse((o) => {
    if (!o.isMesh) return;
    const row = { o, eye: 0, sun: 0, far: 0 };
    seen.set(o, row);
    for (const [name, kind] of [["onBeforeRender", "eye"], ["onBeforeShadow", "sun"]]) {
      const own = Object.prototype.hasOwnProperty.call(o, name);
      const was = o[name];
      o[name] = function (...a) { if (kind === "eye") { const told = was.apply(this, a); if (o.count === 0 || o.geometry.drawRange.count === 0) return told; row.eye++; const s = o.boundingSphere ?? o.geometry.boundingSphere; const c = a[2].position; if (s) { const m = s.center.clone().applyMatrix4(o.matrixWorld); row.far = Math.hypot(m.x - c.x, m.z - c.z); } return told; } row[kind]++; return was.apply(this, a); };
      back.push(() => { if (own) o[name] = was; else delete o[name]; });
    }
  });
  let frames = 0;
  await new Promise((done) => { const from = performance.now(); const tick = () => { frames++; performance.now() - from > 500 ? done() : requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  back.forEach((f) => f());
  const label = (o) => { const names = []; for (let p = o; p; p = p.parent) if (p.name) names.push(p.name); return (names.slice(0, 3).join(" < ") || "(no name)") + " [" + ([].concat(o.material)[0].name || [].concat(o.material)[0].type) + "]"; };
  const rows = [...seen.values()].filter((r) => r.eye || r.sun).map((r) => { const g = r.o.geometry; const one = r.o.isBatchedMesh ? r.o._multiDrawCounts.slice(0, r.o._multiDrawCount).reduce((s, n) => s + n, 0) / 3 : Math.min((g.index ?? g.attributes.position).count, g.drawRange.count) / 3; const copies = r.o.isInstancedMesh ? r.o.count : 1; return { label: label(r.o), one, copies, all: one * copies, eye: r.eye, sun: r.sun, far: r.far }; }).sort((a, b) => b.all - a.all);
  const sum = (k) => rows.filter((r) => r[k]).reduce((s, r) => s + r.all, 0);
  // the same by kinds: the things of one model stand in many pieces
  const kinds = new Map();
  for (const r of rows) { const id = Math.round(r.one) < 13000 && r.copies > 0 ? r.label + " of " + Math.round(r.one) : r.label; const k = kinds.get(id) ?? { all: 0, eye: 0, far: 1e9 }; if (r.eye) { k.all += r.all; k.eye++; k.far = Math.min(k.far, r.far); } kinds.set(id, k); }
  const byKind = [...kinds].sort((a, b) => b[1].all - a[1].all).slice(0, 34).map(([id, k]) => "   kind " + Math.round(k.all / 1000) + "k in " + k.eye + " meshes, nearest " + Math.round(k.far) + "  " + id).join("\\n") + "\\n";
  const suns = new Map();
  for (const r of rows) if (r.sun) { const id = r.label + (Math.round(r.one) < 13000 ? " of " + Math.round(r.one) : ""); const k = suns.get(id) ?? [0, 0]; suns.set(id, [k[0] + r.all, k[1] + 1]); }
  const bySun = [...suns].sort((a, b) => b[1][0] - a[1][0]).slice(0, 16).map(([id, k]) => "   sun " + Math.round(k[0] / 1000) + "k in " + k[1] + " meshes  " + id).join("\\n") + "\\n";
  return byKind + bySun + frames + " frames; in the picture " + rows.filter((r) => r.eye).length + " meshes, " + Math.round(sum("eye") / 1000) + " thousand triangles; in the shadow " + rows.filter((r) => r.sun).length + " meshes, " + Math.round(sum("sun") / 1000) + " thousand\\n" + rows.slice(0, 26).map((r) => "   " + Math.round(r.all / 1000) + "k = " + Math.round(r.one) + " x " + r.copies + (r.eye ? "  picture" : "") + (r.sun ? "  shadow" : "") + "  far " + Math.round(r.far) + "  " + r.label).join("\\n");
})()`;

let red = 0;
try {
  const tab = await openTab(W, H);
  // a page that is loaded anew in the middle of a measure is told with who asked for it: the server of development (its message names the file) or the page itself
  await tab.send("Network.enable");
  await tab.send("Page.enable");
  const began = Date.now();
  tab.hook.onEvent = (m) => {
    const said = m.method === "Network.webSocketFrameReceived" ? m.params.response.payloadData : "";
    if (/full-reload|"update"|"error"/.test(said)) console.log(`   ${Date.now() - began} ms the server says: ${said.slice(0, 400)}`);
    if (m.method === "Page.frameRequestedNavigation" || m.method === "Page.frameScheduledNavigation") console.log(`   ${Date.now() - began} ms the page is loaded anew: ${m.params.reason}`);
    if (m.method === "Inspector.targetCrashed") console.log(`   ${Date.now() - began} ms the page fell`);
  };
  await tab.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
  await tab.goto("/castle", 3000);
  await tab.evaluate(SEED);
  // NIGHT=1: by night
  await tab.goto(process.env.NIGHT === "1" ? "/castle?night=1" : "/castle", 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk && window.__walk.where().phase === "walk"`);
  await tab.evaluate(`window.__game?.set("camera", "third"); ${process.env.QUALITY ? `window.__game?.set("quality", ${JSON.stringify(process.env.QUALITY)});` : ""} "ok"`);
  await pause(4000);
  // a mouse that is taken, as the game has it on a computer: the headless shell gives none, so the page is told it has one
  await tab.evaluate(`Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => document.body }); document.dispatchEvent(new Event("pointerlockchange")); "ok"`);
  console.log(await tab.evaluate(RECORD));
  const mouse = (x, y, times, every) => tab.evaluate(`(async () => { for (let n = 0; n < ${times}; n++) { document.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, movementX: ${x}, movementY: ${y} })); await new Promise((r) => setTimeout(r, ${every})); } return "ok"; })()`);
  await tab.evaluate(`window.__walk.put(0, 20, ${Math.PI}, -0.1, 0)`);
  await pause(1500);
  if (parts.includes("stand")) await record(tab, "stands on the square", 3000);
  if (parts.includes("turn")) smooth("turn", await record(tab, "turns by the mouse", 3000, () => mouse(6, 0, 300, 8)));
  if (parts.includes("walk")) {
    // the bodies the camera meets on the way over the meadow (how many, and the thin ones), as the place has them
    await tab.evaluate(`window.__walk.put(-30, 10, ${Math.PI / 2}, -0.05, 0)`);
    await pause(1000);
    smooth("walk", await record(tab, "walks over the meadow", 4000, async () => {
      await key(tab, "keyDown", "w", "KeyW", 87);
      await pause(3800);
      await key(tab, "keyUp", "w", "KeyW", 87);
    }));
  }
  // PARTS=ways: every stair and path of the dwelling of the dragons (mountain.ts, WAYS) is gone by the key W, up and then down: RED when the hero does not come to its end
  if (parts.includes("ways")) {
    const { ways, front } = JSON.parse(await tab.evaluate(`(async () => { const m = await import("/src/castle/outer/dragons/mountain.ts"); return JSON.stringify({ ways: m.WAYS, front: m.MOUNTAIN_FRONT }); })()`));
    for (const w of ways)
      for (const [from, to] of [[w.from, w.to], [w.to, w.from]]) {
        const [x0, z0, x1, z1] = [front - from[0], from[1], front - to[0], to[1]];
        const name = `way ${from.join(" ")} to ${to.join(" ")}`;
        // (a thing may stand on the very end of a way: the hero is put a little along it then)
        const put = await tab.evaluate(`[0, 0.05, 0.1, 0.15, 0.2].some((t) => [0, 0.5, 1].some((d) => window.__walk.put(${x0} + (${x1 - x0}) * t, ${z0} + (${z1 - z0}) * t, ${Math.atan2(x1 - x0, z1 - z0)}, -0.1, ${from[2]} + d * Math.sign(${to[2] - from[2]}))))`);
        await pause(300);
        await key(tab, "keyDown", "w", "KeyW", 87);
        const long = Math.hypot(x1 - x0, z1 - z0);
        // looked at in every frame, and steered to the end as a player steers: between two rare looks the hero ran past it
        const came = put && (await tab.evaluate(`new Promise((done) => { const end = performance.now() + ${3000 + long * 500}; const look = () => { const h = window.__walk.where(); const [dx, dz] = [${x1} - h.x, ${z1} - h.z]; if (Math.hypot(dx, dz) < 1.5 && Math.abs(h.floor - ${to[2]}) < 1.1) return done(true); if (performance.now() > end) return done(false); window.__walk.turn(Math.atan2(dx, dz), -0.1); requestAnimationFrame(look); }; look(); })`));
        await key(tab, "keyUp", "w", "KeyW", 87);
        const h = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
        if (!came) red++;
        console.log(`${came ? "ok " : "RED"} ${name} (put ${put}): at u ${(front - h.x).toFixed(1)} z ${h.z.toFixed(1)} floor ${h.floor.toFixed(1)}`);
      }
  }
  // PARTS=breaks: what breaks off while the hero goes or turns, at a crawl and at a walk (SPEEDS=0.15,0.6,2,5 blocks a second): every frame is laid beside the ones before and after it,
  // by small squares of the screen. `blink`: a square that is other for one frame and comes back; `jump`: a square that changes at once, much more than in the frames round it. the worst
  // are told with their place on the screen, and the three frames of each are kept (shots/feel/break-*.jpg). ONLY= the places whose name begins so
  if (parts.includes("breaks")) {
    const W = -Math.PI / 2;
    const PLACES = [["village", -20, 18, W], ["gate", -58, 0, W], ["road", -76, 0, W], ["castle", 4, -20, Math.PI], ["square", 0, 32, Math.PI], ["dragons", -147, 0, W], ["bend", -110, 14, W]];
    const speeds = (process.env.SPEEDS ?? "0.15,0.6,2,5").split(",").map(Number);
    for (const [name, x, z, yaw] of PLACES.filter((p) => p[0].startsWith(process.env.ONLY ?? "")))
      for (const speed of speeds)
        for (const way of (process.env.HOW ?? "walk,turn").split(",")) {
          await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, -0.05, 0)`);
          await pause(1200);
          const told = JSON.parse(await tab.evaluate(`(async () => {
            const canvas = [...document.querySelectorAll("canvas")].find((c) => c.__camera);
            // (the very points of the screen: a picture made smaller loses some of them, and an edge that creeps seemed to jump. give a small SIZE, as 960x540, with DPR=1)
            const [w, h, cell] = [canvas.width - (canvas.width % 10), canvas.height - (canvas.height % 10), 10];
            const small = Object.assign(document.createElement("canvas"), { width: w, height: h });
            const pen = small.getContext("2d", { willReadFrequently: true });
            const [cols, rows] = [w / cell, h / cell];
            const frames = [];
            const events = [];
            const from = performance.now();
            let last = from;
            let gone = 0;
            const far = (a, b) => { const out = new Float32Array(cols * rows); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y * w + x) * 4; out[Math.floor(y / cell) * cols + Math.floor(x / cell)] += Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]); } for (let i = 0; i < out.length; i++) out[i] /= cell * cell * 3; return out; };
            // (MAP=1: the small map is drawn anew all the while, as when the hero climbs or the day turns to night)
            const again = ${process.env.MAP === "1"} ? setInterval(() => window.__mapAgain(), 700) : 0;
            await new Promise((done) => {
              const tick = () => {
                const now = performance.now();
                pen.drawImage(canvas, 0, 0);
                const data = pen.getImageData(0, 0, w, h);
                const f = { data, at: now - from, gone, step: frames.length ? far(data.data, frames[frames.length - 1].data.data) : new Float32Array(cols * rows) };
                frames.push(f);
                if (frames.length > 6) frames.shift();
                if (frames.length === 6) {
                  // (the frame looked at is the fourth: two steps before it and two after)
                  const [, b, c, d, e, g] = frames;
                  const over = far(e.data.data, c.data.data);
                  for (let i = 0; i < d.step.length; i++) {
                    const blink = Math.min(d.step[i], e.step[i]) - over[i];
                    const jump = d.step[i] - 2 * Math.max(b.step[i], c.step[i], e.step[i], g.step[i]);
                    const [kind, worth] = blink > jump ? ["blink", blink] : ["jump", jump];
                    if (worth > 5) events.push({ kind, worth, x: (i % cols) * cell, y: Math.floor(i / cols) * cell, at: d.at, gone: d.gone, shots: [c, d, e] });
                  }
                  // (only the worst keep their pictures)
                  if (events.length > 400) { events.sort((p, q) => q.worth - p.worth); events.length = 200; }
                }
                const dt = Math.min(0.05, (now - last) / 1000);
                last = now;
                gone += ${speed} * dt;
                ${way === "walk" ? `window.__walk.put(${x} + ${Math.sin(yaw)} * gone, ${z} + ${Math.cos(yaw)} * gone, ${yaw}, -0.05, 0);` : `window.__walk.turn(${yaw} + gone * 0.2, -0.05);`}
                now - from > ${Number(process.env.LASTS ?? 3500)} ? done() : requestAnimationFrame(tick);
              };
              requestAnimationFrame(tick);
            });
            clearInterval(again);
            events.sort((p, q) => q.worth - p.worth);
            const kept = [];
            for (const e of events) { if (kept.length >= 5) break; if (!kept.some((k) => Math.abs(k.at - e.at) < 60 && Math.hypot(k.x - e.x, k.y - e.y) < 60)) kept.push(e); }
            const picture = (e) => { const c = Object.assign(document.createElement("canvas"), { width: w * 3, height: h }); const p = c.getContext("2d"); e.shots.forEach((s, n) => p.putImageData(s.data, n * w, 0)); p.strokeStyle = "yellow"; for (let n = 0; n < 3; n++) p.strokeRect(n * w + e.x - 4, e.y - 4, cell + 8, cell + 8); return c.toDataURL("image/jpeg", 0.85); };
            return JSON.stringify({ many: events.length, times: new Set(events.map((e) => e.at)).size, kept: kept.map((e) => ({ kind: e.kind, worth: e.worth, x: e.x, y: e.y, at: e.at, gone: e.gone, picture: picture(e) })) });
          })()`));
          console.log(`${name}, ${way} ${speed}: ${told.many} squares in ${told.times} frames`);
          told.kept.forEach((e, n) => {
            const file = `${DIR}break-${name}-${way}-${speed}-${n}.jpg`;
            writeFileSync(file, Buffer.from(e.picture.split(",")[1], "base64"));
            console.log(`   ${e.kind} ${e.worth.toFixed(1)} at ${e.x},${e.y},${e.at.toFixed(0)} ms, gone ${e.gone.toFixed(2)}`);
          });
        }
  }
  // PARTS=places: the hero goes forward by the key in the dearest places of the world; where it came to is told (the stairs of the dragons are climbed: the floor goes up)
  if (parts.includes("places")) {
    const W = -Math.PI / 2;
    const PLACES = [["beach", 40, 10, -W, 0], ["court", -14, -44, Math.PI, 2], ["castle, the bridge", -11, -23, Math.PI, 0.3], ["castle, the south meadow", 8, -22, Math.PI + 0.5, 0], ["castle, the east side", 26, -40, Math.PI + 0.4, 0], ["castle, the north side", -10, -80, 0, 0], ["village", 0, 32, Math.PI, 0], ["the wicket gate", -60, 0, W, 0], ["dragons, the road", -78, 1, W, 0], ["dragons, the first stair", -156, 0.5, W, 0], ["dragons, the second stair", -180, 14.5, W, 3], ["dragons, the third stair", -202, 0, W, 7], ["dragons, the summit", -232.2, 3.5, -W, 18], ["dragons, springs", -185, 36, 4.9, 2], ["dragons, mine", -197, -22, Math.PI, 7], ["dragons, ledge", -202, -37, -W, 11]];
    // every title shown over the walk is written down (the name of a place, the whale seen from the shore). ONLY=beach takes the places whose name begins so
    await tab.evaluate(`(() => { window.__titles = []; new MutationObserver(() => { const t = document.querySelector('[data-game="place.title"]')?.textContent; if (t && !window.__titles.includes(t)) window.__titles.push(t); }).observe(document.body, { childList: true, subtree: true, characterData: true }); return "ok"; })()`);
    for (const [name, x, z, yaw, floor] of PLACES.filter((p) => p[0].startsWith(process.env.ONLY ?? ""))) {
      const put = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, -0.05, ${floor})`);
      await pause(900);
      const rows = await record(tab, `${name} (put ${put})`, 2600, async () => {
        await key(tab, "keyDown", "w", "KeyW", 87);
        await pause(2400);
        await key(tab, "keyUp", "w", "KeyW", 87);
      });
      const end = rows[rows.length - 1].slice(8, 11).map((v) => v.toFixed(1));
      console.log(`   went to ${end.join(" ")}`);
      // (where the camera stood on the way, ten times: a camera in a wall is seen here before it is seen in the picture)
      if (process.env.WAY === "1") for (let i = 0; i < 10; i++) { const r = rows[Math.floor((i / 9) * (rows.length - 1))]; console.log(`   hero ${r.slice(8, 11).map((v) => v.toFixed(2)).join(" ")}  camera ${r.slice(1, 4).map((v) => v.toFixed(2)).join(" ")}  to ${r.slice(4, 7).map((v) => v.toFixed(1)).join(" ")}`); }
      if (process.env.WHAT === "1") console.log(await tab.evaluate(WHAT));
      await tab.shoot(`${DIR}place-${name.replace(/[^a-z]+/g, "-")}.png`);
    }
    if (process.env.ONLY === "beach") await until(tab, `window.__titles.length > 0`, 32000);
    console.log(`titles: ${await tab.evaluate(`window.__titles.join(", ")`)}`);
    if (process.env.ONLY === "beach") await tab.shoot(`${DIR}whale-title.png`);
  }
  // PARTS=rooms: the hero looks round by the mouse in every room of the castle and in the hall under the stump; the way into each is timed too (the frames from the door to the walk again)
  if (parts.includes("rooms")) {
    // PROBE=1: what the making of the first room waits for: the free moments the page gives (how many, how many late, their time), and the asking whether the shaders are made
    if (process.env.PROBE === "1") {
      await tab.evaluate(`(() => {
        const p = (window.__probe = { idle: 0, late: 0, time: 0, work: 0, asked: 0, yes: 0, link: 0 });
        const own = window.requestIdleCallback.bind(window);
        window.requestIdleCallback = (run, o) => own((d) => { p.idle++; if (d.didTimeout) p.late++; p.time += d.timeRemaining(); const t = performance.now(); run(d); p.work += performance.now() - t; }, o);
        const gl = WebGL2RenderingContext.prototype;
        const [ask, link] = [gl.getProgramParameter, gl.linkProgram];
        gl.getProgramParameter = function (program, what) { const r = ask.call(this, program, what); if (what === 0x91b1) { p.asked++; if (r) p.yes++; } return r; };
        gl.linkProgram = function (program) { p.link++; return link.call(this, program); };
        window.__walk.go("entry");
      })(); "ok"`);
      for (let n = 0; n < 12; n++) {
        await pause(2500);
        console.log(await tab.evaluate(`JSON.stringify({ ...window.__probe, where: window.__walk.where().place + " " + window.__walk.where().phase, busy: window.__walk.busy() })`));
      }
      process.exit(0);
    }
    const walks = (place) => until(tab, `window.__walk.where().phase === "walk" && window.__walk.where().place ${place}`);
    // (a door is gone through both ways: into the room, and back to the one it is in)
    for (const [link, place, back] of [["entry", "vestibule"], ["portal", "throne"], ["hall-west", "greenhouse", "throne"], ["hall-east", "tower", "throne"], ["portal", "vestibule"], ["gallery-west", "bedroom", "vestibule"], ["gallery-east", "music", "vestibule"], ["niche-west", "kitchen", "vestibule"], ["niche-east", "library", "vestibule"], ["gallery-nest", "nest", "vestibule"], ["entry", "world"]]) {
      await record(tab, `into ${place}`, 3000, async () => {
        await tab.evaluate(`window.__walk.go("${link}"); "ok"`);
        if (!(await walks(`=== "${place}"`))) console.log(`RED never came into ${place}`);
      });
      if (place !== "world") await record(tab, `looks round in ${place}`, 2600, () => mouse(6, 0, 300, 8));
      if (!back) continue;
      await tab.evaluate(`window.__walk.go("${link}"); "ok"`);
      await walks(`=== "${back}"`);
      await pause(600);
    }
  }
  // PARTS=hall: only the way down into the hall under the stump
  if (parts.includes("rooms") || parts.includes("hall")) {
    const walks = (place) => until(tab, `window.__walk.where().phase === "walk" && window.__walk.where().place ${place}`);
    for (const x of [-14.2, -15.7]) {
      await tab.evaluate(`window.__walk.put(${x}, -18.5, ${-Math.PI / 2}, 0, 0)`);
      await key(tab, "keyDown", "w", "KeyW", 87);
      await pause(120);
      await key(tab, "keyUp", "w", "KeyW", 87);
      await pause(1500);
      await tab.evaluate(`window.__walk.put(${x}, -18.5, ${-Math.PI / 2}, 0, 0)`);
    }
    await until(tab, `document.querySelector('[data-walk="go"]')`, 6000);
    // PROBE=1: the shaders made in the hall itself, after it was made ready (each holds a frame), each beside the likest one that was made before
    if (process.env.PROBE === "1")
      await tab.evaluate(`(() => { const list = (window.__links = []); const gl = WebGL2RenderingContext.prototype; const link = gl.linkProgram; gl.linkProgram = function (p) { list.push(window.__walk.where().place); return link.call(this, p); }; return "ok"; })()`);
    if (process.env.PROBE === "1")
      setTimeout(async () => {
        const told = await tab.evaluate(`(() => {
          const all = [...document.querySelectorAll("canvas")].find((c) => c.__info).__info().shaders().sort((a, b) => a.id - b.id);
          const late = window.__links.filter((p) => p === "hall").length;
          const parts = (p) => p.key.split(",");
          const [old, now] = [all.slice(0, all.length - late), all.slice(all.length - late)];
          return "made ready " + (window.__links.length - late) + ", made in the hall " + late + "\\n" + now.map((p) => {
            const a = parts(p);
            const near = old.map((q) => { const b = parts(q); return { q, off: a.length === b.length ? a.map((v, i) => (v === b[i] ? null : i + ": " + b[i].slice(0, 60) + " -> " + v.slice(0, 60))).filter(Boolean) : null }; }).filter((x) => x.off).sort((x, y) => x.off.length - y.off.length)[0];
            return p.name + " " + a[0].slice(0, 30) + " | " + (near ? near.off.slice(0, 6).join("; ") : "nothing like it");
          }).join("\\n");
        })()`);
        console.log(told);
      }, 5000);
    await record(tab, "down into the hall", 3000, async () => {
      await key(tab, "keyDown", "f", "KeyF", 70);
      await key(tab, "keyUp", "f", "KeyF", 70);
      if (!(await walks(`=== "hall"`))) console.log("RED never came into the hall");
    });
    await record(tab, "looks round in the hall", 2600, () => mouse(6, 0, 300, 8));
    if (process.env.WHAT === "1") console.log(await tab.evaluate(WHAT));
  }
  // PARTS=poses: the hero runs, jumps and sits down on the nearest bench, a picture of each (shots/feel/pose-*.png)
  if (parts.includes("poses")) {
    await tab.evaluate(`window.__walk.put(0, 14, 1.2, 0.1, 0)`);
    await pause(700);
    await key(tab, "keyDown", "Shift", "ShiftLeft", 16);
    await key(tab, "keyDown", "w", "KeyW", 87);
    for (let n = 0; n < 3; n++) {
      await pause(180);
      await tab.shoot(`${DIR}pose-run-${n}.png`);
    }
    await key(tab, "keyDown", " ", "Space", 32);
    await pause(220);
    await tab.shoot(`${DIR}pose-jump.png`);
    for (const [k, code, n] of [[" ", "Space", 32], ["w", "KeyW", 87], ["Shift", "ShiftLeft", 16]]) await key(tab, "keyUp", k, code, n);
    await pause(700);
    const at = JSON.parse(await tab.evaluate(`import("/src/lib/villageMap.ts").then((m) => JSON.stringify(m.VILLAGE_SEATS[0]))`));
    console.log(`seat ${JSON.stringify(at)}: ${await until(tab, `document.querySelector('[data-walk="go"][data-go*="sit"]')`, 800)}`);
    await key(tab, "keyDown", "f", "KeyF", 70);
    await key(tab, "keyUp", "f", "KeyF", 70);
    await pause(1600);
    await tab.shoot(`${DIR}pose-sit.png`);
  }
  // PARTS=flyers: the dragons over the mountains from the meadow of the west, seven pictures one after another (shots/feel/flyers-*.png): the wings and the way they fly
  if (parts.includes("flyers")) {
    await tab.evaluate(`window.__walk.put(-34, 9, ${(3 * Math.PI) / 2}, 0.28, 0)`);
    await pause(1200);
    for (let n = 0; n < 4; n++) {
      // (only the sky, where they are)
      const { result } = await tab.send("Page.captureScreenshot", { format: "png", clip: { x: W * 0.15, y: H * 0.25, width: W * 0.5, height: H * 0.25, scale: 1 } });
      writeFileSync(`${DIR}flyers-${n}.png`, Buffer.from(result.data, "base64"));
      await pause(350);
    }
  }
  // PARTS=villagers: the hero comes to each villager, a picture of each while it speaks (shots/feel/villager-*.png), and tries to walk through the first
  if (parts.includes("villagers")) {
    const people = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__villagers())`));
    for (const { id } of await people()) {
      const v = (await people()).find((p) => p.id === id);
      await tab.evaluate(`window.__walk.put(${v.x}, ${v.z + 2.6}, ${Math.PI + 0.35}, 0, 0)`);
      await pause(2200);
      const now = (await people()).find((p) => p.id === id);
      const cloud = await tab.evaluate(`document.querySelector('[data-game="villager.say"]')?.textContent ?? null`);
      await tab.shoot(`${DIR}villager-${id}.png`);
      console.log(`${id}: line ${now.line}, cloud ${cloud}`);
      if (id === "west") {
        await key(tab, "keyDown", "w", "KeyW", 87);
        await pause(1200);
        await key(tab, "keyUp", "w", "KeyW", 87);
        await tab.shoot(`${DIR}villager-${id}-close.png`);
      }
      await tab.evaluate(`window.__walk.put(0, 40, 0, 0, 0)`);
      await pause(6500);
    }
  }
  // PARTS=animals: the hero comes to an animal of every coat, a picture of each (shots/feel/animal-*.png); it strokes the first cat and the first rabbit
  if (parts.includes("animals")) {
    const all = JSON.parse(await tab.evaluate(`JSON.stringify(window.__pets().filter((p) => p.placed && p.floor === 0).map((p) => ({ id: p.id, kind: p.kind, coat: p.coat })))`));
    const seen = new Set();
    for (const p of all) {
      const name = `${p.kind}-${p.coat}`;
      if (seen.has(name)) continue;
      const stroked = ![...seen].some((s) => s.startsWith(p.kind));
      seen.add(name);
      await tab.evaluate(`(() => { const p = window.__pets().find((p) => p.id === ${p.id}); const a = p.heading + Math.PI - 0.5; return window.__walk.put(p.x - Math.sin(a) * 1.7, p.z - Math.cos(a) * 1.7, a, 0.35, 0); })()`);
      await pause(900);
      await tab.shoot(`${DIR}animal-${name}.png`);
      if (stroked && (await until(tab, `document.querySelector('[data-walk="go"][data-go="walk.pet"]')`, 900))) {
        await key(tab, "keyDown", "f", "KeyF", 70);
        await key(tab, "keyUp", "f", "KeyF", 70);
        await pause(1300);
        await tab.shoot(`${DIR}animal-${name}-stroked.png`);
      }
      console.log(`${name} seen`);
    }
  }
  if (parts.includes("pet")) {
    const PROMPT = `document.querySelector('[data-walk="go"][data-go="walk.pet"]')`;
    const pets = JSON.parse(await tab.evaluate(`JSON.stringify(window.__pets().filter((p) => p.placed && p.floor === 0).map((p) => ({ id: p.id, kind: p.kind })))`));
    let found = false;
    for (const p of pets) {
      for (let n = 0; n < 6 && !found; n++) {
        const a = n * (Math.PI / 3);
        await tab.evaluate(`(() => { const p = window.__pets().find((p) => p.id === ${p.id}); return window.__walk.put(p.x - Math.sin(${a}) * 1.25, p.z - Math.cos(${a}) * 1.25, ${a}, 0.3, 0); })()`);
        found = await until(tab, PROMPT, 600);
      }
      if (found) { console.log(`strokes a ${p.kind}`); break; }
    }
    if (!found) { red++; console.log("RED no animal to stroke"); }
    await pause(250);
    smooth("pet", await record(tab, "strokes three times, the mouse moving a little", 6500, async () => {
      for (let n = 0; n < 3; n++) {
        await key(tab, "keyDown", "f", "KeyF", 70);
        await key(tab, "keyUp", "f", "KeyF", 70);
        // (what the key did is told: an animal that is stroked changes its mood)
        await pause(120);
        console.log(`   moods: ${await tab.evaluate(`window.__pets().map((p) => p.mood).filter((m) => m !== "roam").join(",") || "none"`)}`);
        await mouse(2, 0, 60, 16);
        await pause(900);
      }
    }));
  }
  if (parts.includes("build")) {
    const plot = JSON.parse(await tab.evaluate(`import("/src/lib/build/ground.ts").then((m) => JSON.stringify(m.BUILD_PLOTS[0]))`));
    const mid = (plot.x[0] + plot.x[1] + 1) / 2;
    for (const [z, yaw] of [[plot.z[1] + 2, Math.PI], [plot.z[0] - 1.2, 0]]) {
      await tab.evaluate(`window.__walk.put(${mid}, ${z}, ${yaw}, 0, 0)`);
      if (await until(tab, `document.querySelector('[data-game="build.prompt"]')`, 1500)) break;
    }
    smooth("build, going up", await record(tab, "the building opens", 2000, async () => { await tab.evaluate(`document.querySelector('[data-game="build.prompt"]')?.click(); "ok"`); }));
    if (!(await tab.evaluate(`!!document.querySelector('[data-build="surface"]')`))) { red++; console.log("RED the building did not open"); }
    const spot = `JSON.stringify((() => { const p = document.querySelector('[data-slot="build"][data-part="pointer"], [data-build="pointer"]'); const b = p?.getBoundingClientRect(); return b ? [b.left, b.top] : null; })())`;
    console.log(`pointer before ${await tab.evaluate(spot)}`);
    smooth("build, mouse", await record(tab, "the mouse over the plot", 3000, async () => { await mouse(4, 0, 100, 8); await mouse(-4, 1, 100, 8); }));
    console.log(`pointer after ${await tab.evaluate(spot)}`);
    smooth("build, turn", await record(tab, "a turn round the plot", 1800, async () => { await key(tab, "keyDown", "e", "KeyQ", 81); await key(tab, "keyUp", "e", "KeyQ", 81); }));
    await tab.shoot(`${DIR}build.png`);
  }
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console: ${l}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
process.exit(red ? 1 : 0);
