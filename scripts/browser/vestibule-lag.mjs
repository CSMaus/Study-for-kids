// the weight of the castle's vestibule and of two other rooms in the walk, before and after a change: the calls to draw and the triangles of a frame (the median, the hero turned to the south
// windows and to the north wall), the time of the GPU per frame (EXT_disjoint_timer_query_webgl2 when the browser has it), the long frames (over 40 ms) in the first 14 s after one comes into
// the vestibule and after one comes back into it from the library, the cost of the picture of the small map (its drawing and the reading of its pixels), and the time the page spends in the
// functions named below (a sampling profile of CDP). pictures of the three rooms by day and by evening are kept for the eye: shots/vestibule-lag/<tag>-<room>-<day|evening>.png
//   CDP_PORT=9394 node scripts/browser/vestibule-lag.mjs before
// it starts its own browser with no window by the common rules (browser.mjs) on its port when none answers there, and stops only that one. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser, browserOnPort } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { openTab, pause, limit } = await import("./castle-cdp.mjs");
const TAG = process.argv[2] ?? "run";
const ONLY = process.argv.slice(3);
const OUT = new URL("../../shots/vestibule-lag/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
limit(600000, "vestibule-lag");

const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

// kept on the page beside the counter of castle-cdp.mjs: the GPU time of each frame, the reading of pixels, the drawing into the picture of the small map (a viewport of 512 by 512)
const HOOK = `(() => {
  const L = (window.__lag = { gpu: [], reads: [], shots: [], inShot: null, gl: null });
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    const c = get.call(this, kind, ...a);
    if (kind === "webgl2" && c && !L.gl) L.gl = c;
    return c;
  };
  const proto = WebGL2RenderingContext.prototype;
  const per = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);
  const vp = proto.viewport;
  proto.viewport = function (x, y, w, h) {
    if (w === 512 && h === 512) { if (!L.inShot) L.inShot = { t: performance.now(), draws: 0, tris: 0, read: 0 }; }
    else if (L.inShot) { L.shots.push(L.inShot); L.inShot = null; }
    return vp.call(this, x, y, w, h);
  };
  for (const [name, tris] of [["drawElements", (a) => per(a[0], a[1])], ["drawElementsInstanced", (a) => per(a[0], a[1]) * a[4]], ["drawArrays", (a) => per(a[0], a[2])]]) {
    const f = proto[name];
    proto[name] = function (...a) {
      if (L.inShot) { L.inShot.draws++; L.inShot.tris += tris(a); }
      // the time of a frame's drawing on the GPU: what was before is finished at its first call, and the whole of it at the next animation frame
      if (L.sync && L.frameT0 === null) {
        this.finish();
        const t0 = (L.frameT0 = performance.now());
        // the callback that draws ends before a microtask runs: the drawing of the frame is finished there
        queueMicrotask(() => { this.finish(); L.gpu.push([t0, performance.now() - t0]); });
      }
      return f.apply(this, a);
    };
  }
  L.sync = false;
  L.frameT0 = null;
  const rp = proto.readPixels;
  proto.readPixels = function (...a) {
    const t0 = performance.now();
    const r = rp.apply(this, a);
    const ms = performance.now() - t0;
    L.reads.push([t0, ms, a[2], a[3]]);
    if (L.inShot) L.inShot.read += ms;
    return r;
  };
  const tick = () => {
    L.frameT0 = null;
    if (L.gpu.length > 4000) L.gpu.splice(0, 1000);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

/** the functions whose time is told, by their name in the code */
const WATCH = ["createDragon", "buildRig", "rigSteps", "copyRig", "has", "geometries", "backdropOf", "backdropSteps", "tint", "take", "makeStatuette", "realizeRoomSteps", "realizeRoom", "turn", "send", "readRenderTargetPixels", "render"];

const tab = await openTab(1200, 800);

/** when the page does not answer for 10 s, a second connection to it stops it in the debugger and the frames of its stack are told; the run ends there */
async function hung(what) {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const target = list.find((t) => t.type === "page" && t.url.includes("localhost:1273"));
  if (!target) return console.log(`HUNG at ${what}: no page to stop`);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  const got = new Promise((r) => ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.method === "Debugger.paused") r(m.params.callFrames.slice(0, 16).map((f) => `${f.functionName || "(anonymous)"} ${f.url.replace(/^.*\/src\//, "src/").replace(/\?.*$/, "")}:${f.location.lineNumber + 1}`));
  }));
  ws.send(JSON.stringify({ id: 1, method: "Debugger.enable" }));
  ws.send(JSON.stringify({ id: 2, method: "Debugger.pause" }));
  const stack = await Promise.race([got, pause(8000).then(() => ["(the page did not stop: the wait is outside its script, e.g. on the GPU)"])]);
  console.log(`HUNG at ${what}; the stack:\n  ${stack.join("\n  ")}`);
}
const evaluate0 = tab.evaluate;
tab.evaluate = async (expression) => {
  const answer = await Promise.race([evaluate0(expression), pause(10000).then(() => "__NO_ANSWER__")]);
  if (answer === "__NO_ANSWER__") {
    await hung(expression.slice(0, 80));
    await own?.stop();
    process.exit(3);
  }
  return answer;
};
await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
await tab.send("Profiler.enable");
await tab.send("Profiler.setSamplingInterval", { interval: 200 });

const WALKING = `window.__walk && window.__walk.where().phase === "walk"`;
const until = async (expression, most = 40000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
  }
  return false;
};
const where = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
const key = (type) => tab.send("Input.dispatchKeyEvent", { type, code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
const now = async () => tab.evaluate(`performance.now()`);

/** the hero is walked by the key "forward" to a point, turned each tenth of a second to the next point of the way; it stops when a door took it, when it is there, or after `most` ms */
async function walkTo(x, z, floor, most = 40000) {
  const from = await where();
  await key("keyDown");
  try {
    for (let t = 0; t < most; t += 100) {
      const w = await where();
      if (w.place !== from.place || w.phase !== "walk") return "door";
      if (Math.hypot(w.x - x, w.z - z) <= 0.3) return "there";
      const way = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.route(${x}, ${z}, ${floor}, 2))`));
      if (!way) return "no way";
      const next = way.length > 1 ? way[1] : way[0];
      await tab.evaluate(`window.__walk.turn(${Math.atan2(next[0] - w.x, next[1] - w.z)}, 0); "ok"`);
      await pause(100);
    }
  } finally {
    await key("keyUp");
  }
  return "late";
}

/** the hero walks east and west for `span` ms, a second each way */
async function sway(span) {
  await key("keyDown");
  try {
    for (let t = 0; t < span; t += 1000) {
      await tab.evaluate(`window.__walk.turn(${(t / 1000) % 2 ? -Math.PI / 2 : Math.PI / 2}, 0); "ok"`);
      await pause(1000);
    }
  } finally {
    await key("keyUp");
  }
}

/** through a door: the hero walks to a point a little inside the room before it, then forward into it until the place is another */
async function through(door) {
  const w = await where();
  const dx = door.at[0] - w.x;
  const dz = door.at[2] - w.z;
  const across = Math.abs(dx) > Math.abs(dz);
  const before = across ? [door.at[0] - Math.sign(dx) * 2, door.at[2]] : [door.at[0], door.at[2] - Math.sign(dz) * 2];
  const got = await walkTo(before[0], before[1], door.floor);
  if (got === "door") return "door";
  await tab.evaluate(`window.__walk.turn(${across ? Math.atan2(Math.sign(dx), 0) : Math.atan2(0, Math.sign(dz))}, 0); "ok"`);
  await key("keyDown");
  try {
    for (let t = 0; t < 8000; t += 100) {
      const now2 = await where();
      if (now2.place !== w.place || now2.phase !== "walk") return `door after ${got}`;
      await pause(100);
    }
  } finally {
    await key("keyUp");
  }
  return `stuck after ${got}`;
}

/** the frames, the GPU times, the readings and the pictures of the map since a moment of the page */
async function since(mark, span) {
  return JSON.parse(
    await tab.evaluate(`(() => {
      const m = ${mark}, end = m + ${span};
      const f = window.__q1.frames.filter((x) => x[0] >= m && x[0] <= end);
      const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
      const long = gaps.filter((g) => g > 40);
      const gpu = window.__lag.gpu.filter((x) => x[0] >= m && x[0] <= end).map((x) => x[1]).sort((a, b) => a - b);
      const shots = window.__lag.shots.filter((x) => x.t >= m && x.t <= end);
      const reads = window.__lag.reads.filter((x) => x[0] >= m && x[0] <= end && x[2] === 512);
      const med = (v) => (v.length ? v[Math.floor(v.length / 2)] : 0);
      const r1 = (v) => Math.round(v * 10) / 10;
      return JSON.stringify({
        frames: f.length, long: long.length, longest: Math.round(Math.max(0, ...gaps)), longList: long.map(Math.round).slice(0, 12),
        longAt: gaps.map((g, i) => [Math.round(f[i][0] - m), Math.round(g)]).filter((x) => x[1] > 30).slice(0, 16),
        gpuMed: r1(med(gpu)), gpuP90: r1(gpu.length ? gpu[Math.floor(gpu.length * 0.9)] : 0),
        shots: shots.length, shotDraws: med(shots.map((s) => s.draws).sort((a, b) => a - b)), shotTris: Math.round(med(shots.map((s) => s.tris).sort((a, b) => a - b))),
        readMs: r1(reads.length ? reads.reduce((a, x) => a + x[1], 0) / reads.length : 0), readMax: r1(Math.max(0, ...reads.map((x) => x[1]))), reads: reads.length,
      });
    })()`),
  );
}

/** the draws and the triangles of the frames of the next `ms`, the median of those that drew */
async function weight(ms = 2500) {
  const m = await tab.measure(ms);
  return { draws: m.draws, tris: m.tris };
}

/** the inclusive time of the watched functions in a profile, in ms */
function times(profile) {
  const parent = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const out = Object.fromEntries(WATCH.map((n) => [n, 0]));
  // the long tasks: runs of samples with no idle between them, over 40 ms, with the functions that took most of each (inclusive, the generic ones of the page left out)
  const GENERIC = new Set(["(root)", "(program)", "(idle)", "(garbage collector)", "", "advance", "frame", "tick", "loop", "render", "renderScene", "renderObjects", "renderObject", "renderBufferDirect", "turn", "work", "step", "next"]);
  const tasks = [];
  let task = null;
  profile.samples.forEach((id, i) => {
    const dt = (profile.timeDeltas[i] ?? 0) / 1000;
    const seen = new Set();
    const idle = byId.get(id).callFrame.functionName === "(idle)";
    if (idle) {
      if (task && task.ms > 40) tasks.push(task);
      task = null;
    } else {
      task ??= { ms: 0, fns: new Map() };
      task.ms += dt;
    }
    for (let at = id; at !== undefined; at = parent.get(at)) {
      const name = byId.get(at).callFrame.functionName;
      if (name in out && !seen.has(name)) out[name] += dt;
      if (task && !seen.has(name) && !GENERIC.has(name)) task.fns.set(name, (task.fns.get(name) ?? 0) + dt);
      seen.add(name);
    }
  });
  if (task && task.ms > 40) tasks.push(task);
  const long = tasks.map((t) => `${Math.round(t.ms)} ms: ${[...t.fns].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => `${n} ${Math.round(v)}`).join(", ")}`);
  return { ...Object.fromEntries(Object.entries(out).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v)])), long };
}

const SIDES = [["south", 0], ["north", Math.PI]];
const result = { tag: TAG };

/* ---------- the weight of a frame in three rooms, and their pictures by day and by evening ---------- */
for (const room of ["vestibule", "library", "throne"]) {
  if (ONLY.length && !ONLY.includes(room)) continue;
  for (const evening of [false, true]) {
    await tab.goto(`/castle-walk?place=${room}&stages=20&annexes=all&done=1${evening ? "&evening=1" : ""}`, 500);
    await until(WALKING);
    await pause(4000);
    const spawn = await where();
    for (const [side, yaw] of SIDES) {
      await tab.evaluate(`window.__walk.put(${spawn.x}, ${spawn.z}, ${yaw}, 0.05, ${spawn.floor}); "ok"`);
      await pause(800);
      if (!evening) {
        await tab.evaluate(`window.__lag.sync = true; "ok"`);
        const m0 = await now();
        const w = await weight();
        const s = await since(m0, 2500);
        await tab.evaluate(`window.__lag.sync = false; "ok"`);
        result[`${room}-${side}`] = { ...w, gpuMed: s.gpuMed, gpuP90: s.gpuP90 };
        console.log(`${TAG} ${room} ${side}: draws ${w.draws} triangles ${w.tris} gpu ${s.gpuMed} ms (p90 ${s.gpuP90})`);
      }
      if (side === "south") await tab.shoot(`${OUT}${TAG}-${room}-${evening ? "evening" : "day"}.png`);
    }
    // from the north of the middle of the room, turned to its south wall (the windows of the vestibule), and to the east
    for (const [name, yaw] of [["mid-south", 0], ["mid-east", Math.PI / 2]]) {
      const stood = await tab.evaluate(`window.__walk.put(0.5, -5, ${yaw}, 0.12, 0)`);
      await pause(800);
      if (stood) await tab.shoot(`${OUT}${TAG}-${room}-${name}-${evening ? "evening" : "day"}.png`);
    }
  }
}

/* ---------- from outside into the vestibule by the castle's entrance (the key F): the long frames from the moment the hero goes in until 6 s after; once after a wait near the door (the
   vestibule made ahead), once at once (it is made under the screen of the passage) ---------- */
if (ONLY.includes("outside")) {
  const SPAN = 6000;
  for (const [name, wait] of [["ready", 9000], ["cold", 300]]) {
    await tab.goto(`/castle-walk?place=world&by=village&stages=20&annexes=all&done=1`, 500);
    await until(WALKING);
    await pause(4000);
    const doors = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors())`));
    const entry = doors.find((d) => d.to === "vestibule");
    if (!entry) {
      console.log(`${TAG} outside ${name}: no door to the vestibule in ${JSON.stringify(doors.map((d) => [d.id, d.to]))}`);
      continue;
    }
    let stood = false;
    for (const [dx, dz] of [[0, 2.5], [0, -2.5], [2.5, 0], [-2.5, 0]]) {
      stood = await tab.evaluate(`window.__walk.put(${entry.at[0] + dx}, ${entry.at[2] + dz}, ${Math.atan2(-dx, -dz)}, 0, ${entry.floor})`);
      if (stood) break;
    }
    await pause(wait);
    await tab.send("Profiler.start");
    const p0 = await now();
    const m = await now();
    const went = await tab.evaluate(`window.__walk.go(${JSON.stringify(entry.id)})`);
    await until(`window.__walk.where().place === "vestibule"`, 20000);
    const inside = await now();
    await pause(SPAN);
    const run = await since(m, SPAN + (inside - m));
    const p = (await tab.send("Profiler.stop")).result.profile;
    // what the page did in each long frame: the samples of the profile in its time (the start of the profile taken as the moment p0 of the page), by inclusive time
    const parent = new Map();
    const byId = new Map(p.nodes.map((n) => [n.id, n]));
    for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const inFrames = run.longAt.map(([at, gap]) => {
      const from = m + at - p0;
      const fns = new Map();
      let t = 0;
      p.samples.forEach((id, i) => {
        t += (p.timeDeltas[i] ?? 0) / 1000;
        if (t < from || t > from + gap) return;
        const seen = new Set();
        for (let x = id; x !== undefined; x = parent.get(x)) {
          const fn = byId.get(x).callFrame;
          const nm = `${fn.functionName || "(anon)"}@${fn.url.replace(/^.*\/src\//, "").replace(/\?.*$/, "")}:${fn.lineNumber + 1}`;
          if (!seen.has(nm)) fns.set(nm, (fns.get(nm) ?? 0) + (p.timeDeltas[i + 1] ?? 0) / 1000);
          seen.add(nm);
        }
      });
      return `${at}+${gap}: ${[...fns].filter(([n]) => !n.startsWith("(root)") && !n.startsWith("(program)")).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([n, v]) => `${n} ${Math.round(v)}`).join(", ")}`;
    });
    console.log(inFrames.join("\n"));
    result[`outside-${name}`] = { stood, went, intoMs: Math.round(inside - m), ...run, profile: times(p) };
    console.log(`${TAG} outside ${name}: ${JSON.stringify(result[`outside-${name}`])}`);
    await tab.shoot(`${OUT}${TAG}-outside-${name}.png`);
  }
}

/* ---------- into the vestibule, and back from the library: the long frames of the first 14 s, the small map, the profile ---------- */
if (!ONLY.length || ONLY.includes("enter")) {
  const SPAN = 14000;
  await tab.send("Profiler.start");
  await tab.goto(`/castle-walk?place=vestibule&stages=20&annexes=all&done=1&evening=1`, 200);
  await until(WALKING);
  const m1 = await now();
  // the hero walks east and west in the hall, a second each way, so the small map is taken again as it would be (and the hero stays in the room)
  await sway(SPAN);
  const enter = await since(m1, SPAN);
  const p1 = (await tab.send("Profiler.stop")).result.profile;
  result.enter = { ...enter, profile: times(p1) };
  console.log(`${TAG} enter vestibule: ${JSON.stringify(result.enter)}`);

  // to the library by its door, a while there, and back
  const spawn = await where();
  await tab.evaluate(`window.__walk.put(${spawn.x}, ${spawn.z}, 0, 0, ${spawn.floor}); "ok"`);
  const doors = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors())`));
  const toLib = doors.find((d) => d.to === "library");
  console.log(`${TAG} doors of the vestibule: ${JSON.stringify(doors.map((d) => [d.id, d.to, d.state, d.at, d.floor]))}; the hero at ${JSON.stringify(spawn)}`);
  let went = toLib ? await through(toLib) : "no door";
  await until(WALKING);
  const inLib = await where();
  console.log(`${TAG} to the library: ${went}, now in ${inLib.place}`);
  await pause(5000);
  const back = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors())`)).find((d) => d.to === "vestibule");
  await tab.send("Profiler.start");
  console.log(`${TAG} the door back: ${JSON.stringify(back)}`);
  let came = back ? await through(back) : "no door";
  await until(WALKING);
  const m2 = await now();
  const again = await where();
  await sway(SPAN);
  const ret = await since(m2, SPAN);
  const p2 = (await tab.send("Profiler.stop")).result.profile;
  result.back = { way: came, place: again.place, ...ret, profile: times(p2) };
  console.log(`${TAG} back in ${again.place} (${came}): ${JSON.stringify(result.back)}`);
}

for (const l of [...new Set(tab.lines)].slice(0, 20)) console.log(`console ${l}`);
writeFileSync(`${OUT}${TAG}.json`, JSON.stringify(result, null, 2));
console.log(`written ${OUT}${TAG}.json`);
await tab.close();
await own?.stop();
process.exit(0);
