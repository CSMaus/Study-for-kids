// the hitches of the moves between places (a long task of the main thread is a frozen picture): each move is made as a player makes it, and for it are told the longest task, the long
// tasks (over 50 ms), the frames that took over 50 ms, and where the time of the main thread went (a sampling profile, by kind: the shaders made, the textures, the world built, React,
// three drawing, the modules brought). the moves:
//   start    the main menu → the walk in the village ("play")
//   castle   the village → the castle (the door of the gate)
//   room     the castle → a room (the vestibule → the next room)
//   back     the room → back (its door the other way)
//   sandbox  the village → the sandbox (its sign, the key F)
//   camp     the village → the camp (the building plot, the key F, the first example: the world of the training)
//   atlas    a room chosen on the atlas (the key M, then the room)
// at 1280x800 and 844x390 (a phone held sideways). its own browser with no window on CDP_PORT (9396 by default); the server of development on localhost:1273.
//   node scripts/browser/hitches.mjs [move ...]        only the moves named; SIZE=1280 or SIZE=844 for one size; TOP=1 adds the heaviest functions of each move; DEEP=1 names the
//   functions of three too; TASK_FNS=n how many functions of each long task are told; TASK_MS=n from how long a task is told by its functions (80 by default); NIGHT=1 the game at night
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { openTab, pause, limit } = await import("./castle-cdp.mjs");
limit(1200000, "hitches");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const LONG = 50;
const SETTLE = 3000;
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const WHERE = `(window.__walk ? JSON.stringify(window.__walk.where()) : "null")`;

const until = async (tab, expression, most = 40000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
  }
  return false;
};
const key = async (tab, code, k, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};

// the long tasks, kept from the start of every page
const WATCH = `(() => { const w = (window.__hitch = { long: [] }); try { new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); } catch {} })()`;

const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("ru");
  return "seeded";
})()`;

/** the kind of work of a sample, from its function and the functions under which it ran */
const SHADER = new Set(["compileShader", "linkProgram", "getProgramParameter", "getShaderParameter", "getProgramInfoLog", "getShaderInfoLog", "shaderSource", "attachShader", "createProgram", "useProgram"]);
const TEXTURE = new Set(["texImage2D", "texSubImage2D", "texStorage2D", "generateMipmap", "texImage3D", "texSubImage3D", "compressedTexImage2D"]);
const BUFFER = new Set(["bufferData", "bufferSubData"]);
function kindOf(node, parent) {
  const f = node.callFrame;
  if (SHADER.has(f.functionName)) return "shaders";
  if (TEXTURE.has(f.functionName)) return "textures";
  if (BUFFER.has(f.functionName)) return "buffers";
  if (f.functionName === "(garbage collector)") return "gc";
  if (f.functionName === "(program)") return "browser";
  if (f.functionName === "(idle)") return null;
  // the code the sample ran in (a call of the browser's own is counted to the code that made it): three drawing, React, the project's own (the world built, the rest of the app)
  let n = node;
  while (n && !n.callFrame.url && parent.get(n.id)) n = parent.get(n.id);
  const u = n?.callFrame.url ?? "";
  if (/three/.test(u)) return n === node ? "three" : "gl";
  if (/react-dom|scheduler/.test(u)) return "react";
  if (/\/src\/(castle|world)\//.test(u)) return "world";
  if (/\/src\/|\/ui-kit\//.test(u)) return "app";
  return u ? "other" : "native";
}

async function measure(tab, act, settled, ready = settled) {
  await tab.send("Profiler.enable");
  await tab.send("Profiler.setSamplingInterval", { interval: 250 });
  let scripts = 0;
  tab.hook.onEvent = (m) => {
    if (m.method === "Network.responseReceived" && m.params.type === "Script") scripts++;
  };
  await tab.send("Network.enable");
  // the profile is begun before the clock of the move: its beginning alone holds the page for 130 to 350 ms, which was told as a halt of every move
  const begun = await tab.evaluate("performance.now()");
  await tab.send("Profiler.start");
  await pause(800);
  const t0 = await tab.evaluate(`(window.__hitch.long.length = 0, window.__q1.mark = performance.now(), performance.now())`);
  // the time of the move: from the press to the first frame at which the place is there (the loading screen gone), looked at every frame by the page itself
  await tab.evaluate(`(() => { const h = window.__hitch; h.readyAt = null; const t0 = performance.now(); const look = () => { let there = false; try { there = !!(${ready}); } catch {} if (there) h.readyAt = performance.now() - t0; else requestAnimationFrame(look); }; requestAnimationFrame(look); return "ok"; })()`);
  await act();
  const ok = await until(tab, settled, 60000);
  await pause(SETTLE);
  const { result } = await tab.send("Profiler.stop");
  tab.hook.onEvent = null;
  const r = JSON.parse(await tab.evaluate(`(() => {
    const t0 = ${t0};
    const tasks = (window.__hitch?.long ?? []).filter((x) => x[0] + x[1] >= t0);
    const long = tasks.map((x) => Math.round(x[1]));
    const spans = tasks.map((x) => [x[0], x[1]]);
    const f = window.__q1.frames.filter((x) => x[0] >= t0);
    const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
    // the frames that stood: when (ms from the press), how long, and the calls to draw and the triangles of the frames before, at and after the halt
    const halts = f.slice(1).map((x, i) => ({ at: Math.round(f[i][0] - t0), ms: Math.round(x[0] - f[i][0]), draws: [f[i - 1], f[i], x, f[i + 2]].map((y) => (y ? y[1] + "/" + Math.round(y[2] / 1000) + "k" : "-")).join(" ") })).filter((h) => h.ms > ${LONG});
    return JSON.stringify({ long, spans, halts, slow: gaps.filter((g) => g > ${LONG}).length, worstFrame: Math.round(Math.max(0, ...gaps)), ready: Math.round(window.__hitch.readyAt ?? -1) });
  })()`));
  const p = result.profile;
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n);
  const kinds = new Map();
  const fns = new Map();
  // the time of a sample on the clock of the page: the profile was begun just after `begun` was read, and what it holds from before the move is left out
  let at = p.startTime / 1000;
  const shift = at - begun;
  const inTask = r.spans.map(() => ({ kinds: new Map(), fns: new Map() }));
  const add = (map, k, ms) => map.set(k, (map.get(k) ?? 0) + ms);
  const PROJECT = /\/src\/|\/ui-kit\//;
  p.samples.forEach((id, i) => {
    const ms = (p.timeDeltas[i] ?? 0) / 1000;
    at += ms;
    if (at - shift < t0) return;
    const n = byId.get(id);
    const k = kindOf(n, parent);
    if (!k) return;
    add(kinds, k, ms);
    // the project's own functions above the sample (the nearest and the one under it), for TOP and for the long tasks
    const own = [];
    for (let m = n; m && own.length < 2; m = parent.get(m.id)) {
      const u = m.callFrame.url;
      if (PROJECT.test(u)) own.push(`${m.callFrame.functionName || "(anon)"} ${u.split("/src/").pop().split("?")[0]}:${m.callFrame.lineNumber + 1}`);
    }
    // a call of the screen is named by itself too (which call of the shaders waited)
    // DEEP=1: a sample in the code of a library (three) is named by its own function too
    const lib = process.env.DEEP && n.callFrame.url && !PROJECT.test(n.callFrame.url) ? ` {${n.callFrame.functionName || "(anon)"}}` : "";
    const name = (own.join(" < ") || k) + (n.callFrame.url ? lib : ` [${n.callFrame.functionName}]`);
    add(fns, name, ms);
    const pageAt = at - shift;
    r.spans.forEach(([s, d], j) => {
      if (pageAt >= s && pageAt <= s + d) {
        add(inTask[j].kinds, k, ms);
        add(inTask[j].fns, name, ms);
      }
    });
  });
  const list = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${Math.round(v)} ${k}`);
  const tasks = r.spans.map(([, d], j) => ({ d: Math.round(d), kinds: list(inTask[j].kinds, 4).join(", "), fns: list(inTask[j].fns, Number(process.env.TASK_FNS) || 4) })).filter((t) => t.d >= (Number(process.env.TASK_MS) || 80));
  return { ok, ...r, scripts, tasks, kinds: list(kinds, 9).join(", "), top: list(fns, 8) };
}

/** the main menu, seeded with a castle that is built (every door opens), the language Russian */
// NIGHT=1: the game at night (the address of development `?night=1`)
const HOME = process.env.NIGHT ? "/?night=1" : "/";
async function toMenu(tab) {
  await tab.goto(HOME, 2500);
  await tab.evaluate(SEED);
  await tab.goto(HOME, 1000);
  const ok = await until(tab, `document.querySelector('[data-slot="game-menu"][data-part="item"]') && ${STATE} === "start"`);
  if (!ok) throw new Error(`no menu: state ${await tab.evaluate(STATE)}, ${await tab.evaluate(`location.href + " " + [...document.querySelectorAll("[data-game]")].map((e) => e.dataset.game).slice(0, 12).join(",")`)}`);
  // the picture behind the menu and the code of the walk brought behind it settle
  await pause(6000);
}
const pressPlay = (tab) => tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]')).click(), "ok"`);
const inPlace = (place) => `(() => { const w = window.__walk?.where(); return w && w.place === ${JSON.stringify(place)} && w.phase === "walk" && ${STATE}.startsWith("walk"); })()`;
const doorTo = (tab, to) => tab.evaluate(`(window.__walk.doors().find((d) => d.to === ${JSON.stringify(to)}) ?? {}).id ?? null`);
const go = (tab, door) => tab.evaluate(`(window.__walk.go(${JSON.stringify(door)}), "ok")`);
/** the hero is put by a sign of the world, looking at it */
async function bySign(tab, id) {
  const s = JSON.parse(await tab.evaluate(`JSON.stringify(window.__signs().find((x) => x.id === ${JSON.stringify(id)}))`));
  if (!s) throw new Error(`no sign ${id}`);
  // the hero is put on a ring round the sign, at the first point it can stand at and the sign is read from
  for (const [dx, dz] of [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0], [0.9, 0.9], [-0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) {
    // the floor of the ground there is not known: the floors are tried from the lowest
    const put = await tab.evaluate(`[0, 1, 2, 3, 4, 5, 6].some((f) => window.__walk.put(${s.x + dx}, ${s.z + dz}, Math.atan2(${-dx}, ${-dz}), 0, f))`);
    if (!put) continue;
    if (await until(tab, `document.querySelector('[data-game="sign.prompt"][data-sign="${id}"]')`, 1500)) break;
  }
  if (!(await until(tab, `document.querySelector('[data-game="sign.prompt"][data-sign="${id}"]')`, 1000))) throw new Error(`the sign ${id} is not read: hero ${await tab.evaluate(WHERE)}, sign ${JSON.stringify(s)}`);
  await pause(1500);
}

// SHOTS=folder: a picture after the move, shots/<folder>/<move>-<width>[-night]-<n>.png
const shotCount = { n: 0 };
async function shot(tab, move) {
  if (!process.env.SHOTS) return;
  const dir = new URL(`../../shots/${process.env.SHOTS}/`, import.meta.url).pathname;
  mkdirSync(dir, { recursive: true });
  const w = await tab.evaluate("innerWidth");
  await tab.shoot(`${dir}${move}-${w}${process.env.NIGHT ? "-night" : ""}-${++shotCount.n}.png`);
}

const MOVES = {
  async start(tab) {
    await toMenu(tab);
    const r = await measure(tab, () => pressPlay(tab), `${inPlace("world")} && document.querySelector('[data-slot="mini-map"][data-part="lens"]:not([data-empty])')`, inPlace("world"));
    await shot(tab, "start");
    return r;
  },
  async castle(tab) {
    const door = await doorTo(tab, "vestibule");
    const r = await measure(tab, () => go(tab, door), inPlace("vestibule"));
    await shot(tab, "castle");
    return r;
  },
  async room(tab) {
    const to = await tab.evaluate(`(window.__walk.doors().find((d) => d.to !== "world" && d.state !== "locked") ?? {}).to ?? null`);
    tab.roomFrom = "vestibule";
    tab.roomTo = to;
    return { to, ...(await measure(tab, () => doorTo(tab, to).then((d) => go(tab, d)), inPlace(to))) };
  },
  async back(tab) {
    const door = await doorTo(tab, tab.roomFrom);
    return measure(tab, () => go(tab, door), inPlace(tab.roomFrom));
  },
  async out(tab) {
    if (!(await tab.evaluate(inPlace("vestibule")).catch(() => false))) {
      await toWorld(tab);
      await go(tab, await doorTo(tab, "vestibule"));
      await until(tab, inPlace("vestibule"));
      await pause(3000);
    }
    const door = await doorTo(tab, "world");
    return measure(tab, () => go(tab, door), inPlace("world"));
  },
  async sandbox(tab) {
    await toWorld(tab);
    await bySign(tab, "sandbox");
    return measure(tab, () => key(tab, "KeyF", "f", 70), `location.pathname === "/sandbox" && document.querySelector("canvas")`);
  },
  async camp(tab) {
    await toWorld(tab);
    await bySign(tab, "camp.build");
    await key(tab, "KeyF", "f", 70);
    await until(tab, `document.querySelector('[data-game="camp.build"] [data-example="addition"]')`, 5000);
    await pause(1500);
    return measure(tab, () => tab.evaluate(`(document.querySelector('[data-game="camp.build"] [data-example="addition"]').click(), "ok")`), `document.querySelector('[data-game="camp.scene"] canvas')`);
  },
  async atlas(tab) {
    await toWorld(tab);
    await key(tab, "KeyM", "m", 77);
    const ROOM = `document.querySelector('[data-slot="castle-atlas"] [data-room="bedroom"][data-state="open"]')`;
    // on a phone the atlas shows one page: its places that turn the pages are pressed until the page of the castle is there
    if (!(await until(tab, ROOM, 5000))) {
      const hots = await tab.evaluate(`[...document.querySelectorAll('[data-slot="castle-atlas"] [data-part="hot"] [data-hot]')].map((e) => e.dataset.hot)`);
      for (const hot of hots ?? []) {
        await tab.evaluate(`(document.querySelector('[data-slot="castle-atlas"] [data-part="hot"] [data-hot="${hot}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })), "ok")`);
        if (await until(tab, ROOM, 2000)) break;
      }
    }
    if (!(await until(tab, ROOM, 3000))) throw new Error("no room on the atlas");
    await pause(1500);
    return measure(tab, () => tab.evaluate(`(document.querySelector('[data-slot="castle-atlas"] [data-room="bedroom"]').dispatchEvent(new MouseEvent("click", { bubbles: true })), "ok")`), inPlace("bedroom"));
  },
};

/** the walk in the world again (after a page of its own or a room): a fresh page, played */
async function toWorld(tab) {
  const w = JSON.parse(await tab.evaluate(WHERE).catch(() => "null"));
  if (w && w.place === "world" && String(await tab.evaluate(STATE)).startsWith("walk")) return;
  await toMenu(tab);
  for (let n = 0; n < 4 && !(await tab.evaluate(inPlace("world")).catch(() => false)); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(), "ok"`);
    await until(tab, inPlace("world"), 20000);
  }
  if (!(await until(tab, `window.__walk && window.__signs`, 10000))) throw new Error(`no walk: state ${await tab.evaluate(STATE)}`);
  await pause(4000);
}

const asked = process.argv.slice(2).filter((a) => a in MOVES);
const order = asked.length ? asked : Object.keys(MOVES);
const sizes = [
  [1280, 800, false],
  [844, 390, true],
].filter(([w]) => !process.env.SIZE || String(w) === process.env.SIZE);
try {
  for (const [w, h, mobile] of sizes) {
    const tab = await openTab(w, h, { mobile });
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
    // a first visit warms the server of development (it changes the modules on their first asking) and is not counted
    await toMenu(tab);
    await pressPlay(tab);
    await until(tab, inPlace("world"));
    await pause(2000);
    // REPEAT=n: the moves n times over (the hitches differ from run to run)
    for (const name of Array.from({ length: Number(process.env.REPEAT) || 1 }, () => order).flat()) {
      // each move begins where it begins in the game: the room from the vestibule, the others from the village
      if (name === "room" && !(await tab.evaluate(inPlace("vestibule")).catch(() => false))) {
        await toWorld(tab);
        await go(tab, await doorTo(tab, "vestibule"));
        await until(tab, inPlace("vestibule"));
        await pause(3000);
      }
      if (name === "castle" && !(await tab.evaluate(inPlace("world")).catch(() => false))) await toWorld(tab);
      let r;
      try {
        r = await MOVES[name](tab);
      } catch (err) {
        const said = String(err?.message ?? err);
        console.log(`RED ${w}x${h} ${name}: ${(said.match(/"description":"([^"]*)/)?.[1] ?? said).slice(0, 300)}`);
        continue;
      }
      const longest = Math.max(0, ...r.long);
      console.log(`${r.ok && longest <= 100 ? "ok " : "RED"} ${w}x${h} ${name.padEnd(8)}${r.to ? ` (${r.to})` : ""}: ready ${r.ready} ms, longest ${longest} ms, long [${r.long.join(", ")}], frames>50 ${r.slow} (worst ${r.worstFrame}), scripts ${r.scripts} | ${r.kinds}`);
      for (const h of r.halts ?? []) console.log(`      stood ${h.ms} ms at ${h.at} ms; calls/triangles of the frames round it: ${h.draws}`);
      if (process.env.TOP) for (const l of r.top) console.log(`      ${l}`);
      // each task of 80 ms and more: what took its time
      for (const t of r.tasks) console.log(`    task ${t.d} ms: ${t.kinds}\n        ${t.fns.join("\n        ")}`);
      await pause(1000);
    }
    for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`    console: ${l}`);
    await tab.close();
  }
} finally {
  await own?.stop();
}
process.exit(0);
