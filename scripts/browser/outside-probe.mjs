// the cost of the scenes outside the castle's rooms: node scripts/browser/outside-probe.mjs [tag] [only...]
// starts the headless shell by the common rules (browser.mjs) on a port of its own (OUTSIDE_PORT, 9396), needs the dev server on :1273. for each scene, at 1280x800:
//   - the calls to draw and the triangles of a frame (the wrap of the WebGL2 context in castle-cdp.mjs: the median and the most over the frames that drew);
//   - what the world's renderer holds (geometries, textures, programs: the canvas's hook of development `__info`);
//   - the JS heap (Performance.getMetrics);
//   - the frames of the first seconds: the mean interval, the worst, and how many were longer than 40 ms.
// the scenes: the start screen, the village's square, by the castle, the camp, inside a villager's house, the view from above, the castle's dialogue of building, a house's lesson page,
// and the square and the castle again at night; then the memory after start -> walk -> above -> walk -> camp, twice.
// out: shots/outside-probe/<tag>/<scene>.png and <tag>.json (the numbers)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.OUTSIDE_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(1200000, "outside-probe");
const args = process.argv.slice(2);
const TAG = args[0] ?? "now";
const only = args.slice(1);
const run = (name) => only.length === 0 || only.includes(name);
const ROOT = new URL("../../shots/outside-probe/", import.meta.url).pathname;
const OUT = `${ROOT}${TAG}/`;
mkdirSync(OUT, { recursive: true });
const W = 1280;
const H = 800;
const WATCH = Number(process.env.WATCH ?? 10000);
const LONG = 40;
const HOUSE_PAGE = process.env.HOUSE_PAGE ?? "/topics/multiplication/house/a";

const browser = await launchBrowser({ port: PORT });
const rows = {};
try {
  const tab = await openTab(W, H);
  await tab.send("Performance.enable");
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(400);
    return true;
  };
  const key = async (code, name, vk) => {
    for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code, key: name, windowsVirtualKeyCode: vk });
    await pause(300);
  };
  const waitState = async (want, tries = 60) => {
    for (let n = 0; n < tries && (await state()) !== want; n++) await pause(500);
  };
  const heap = async () => {
    const m = await tab.send("Performance.getMetrics");
    const v = Object.fromEntries((m.result?.metrics ?? []).map((x) => [x.name, x.value]));
    return Math.round((v.JSHeapUsedSize ?? 0) / 1e5) / 10;
  };
  const info = () => tab.evaluate(`JSON.stringify([...document.querySelectorAll("canvas")].filter((c) => c.__info).map((c) => c.__info()))`).then(JSON.parse);
  const castleStats = () => tab.evaluate(`JSON.stringify(window.__castle?.stats?.() ?? null)`).then(JSON.parse);
  /** the frames from now for `ms`: interval mean and worst, the long ones, and the calls and triangles the frames drew */
  const frames = async (ms) => {
    await tab.evaluate(`window.__q1.mark = performance.now(); "ok"`);
    await pause(ms);
    return JSON.parse(await tab.evaluate(`(() => {
      const p = window.__q1, f = p.frames.filter((x) => x[0] >= p.mark);
      const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
      const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
      const drew = f.filter((x) => x[1] > 0), med = (k) => { const v = drew.map((x) => x[k]).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
      return JSON.stringify({ frames: f.length, mean: Math.round(mean * 10) / 10, worst: Math.round(Math.max(0, ...gaps)), long: gaps.filter((g) => g > ${LONG}).length, draws: med(1), tris: med(2), maxDraws: Math.max(0, ...drew.map((x) => x[1])), maxTris: Math.max(0, ...drew.map((x) => x[2])) });
    })()`));
  };
  /** with BREAKDOWN=1: the triangles of the scene by its top groups, and the largest meshes (what they are, how many instances) */
  const breakdown = () => tab.evaluate(`(() => {
    const c = [...document.querySelectorAll("canvas")].find((c) => c.__scene);
    if (!c) return "[]";
    const scene = c.__scene();
    const trisOf = (o) => { const g = o.geometry; if (!g) return 0; const n = g.index ? g.index.count : g.attributes.position?.count ?? 0; const k = o.isInstancedMesh ? o.count : 1; return o.isPoints ? 0 : (n / 3) * k; };
    const tops = [];
    const meshes = [];
    scene.children.forEach((top, i) => {
      let tris = 0, draws = 0;
      top.traverseVisible((o) => {
        if (!o.isMesh) return;
        const t = trisOf(o);
        tris += t;
        const groups = Array.isArray(o.material) ? Math.max(1, o.geometry.groups.length) : 1;
        draws += groups;
        const chain = []; for (let p = o; p && p !== scene; p = p.parent) chain.push(p.name || p.type);
        meshes.push({ top: i, tris: Math.round(t), groups, inst: o.isInstancedMesh ? o.count : 0, verts: o.geometry.attributes.position.count, geo: o.geometry.type, mat: (Array.isArray(o.material) ? o.material[0] : o.material).type + (Array.isArray(o.material) ? "[" + o.material.length + "]" : ""), chain: chain.reverse().join("/").slice(0, 90), cull: o.frustumCulled });
      });
      tops.push({ i, type: top.type, name: top.name, kids: top.children.length, tris: Math.round(tris), draws });
    });
    meshes.sort((a, b) => b.tris - a.tris);
    return JSON.stringify({ tops: tops.filter((t) => t.tris > 0), meshes: meshes.slice(0, 25), all: meshes.length });
  })()`).then(JSON.parse);
  const scene = async (name, ms = WATCH) => {
    if (process.env.BREAKDOWN) {
      const b = await breakdown();
      console.log(`--- ${name}: meshes ${b.all}`);
      for (const t of b.tops ?? []) console.log(`  top ${t.i} ${t.type} ${t.name} kids ${t.kids} tris ${t.tris} draws ${t.draws}`);
      for (const m of b.meshes ?? []) console.log(`    ${String(m.tris).padStart(7)} g${m.groups} inst ${m.inst} v ${m.verts} ${m.geo} ${m.mat} cull ${m.cull} top ${m.top} ${m.chain}`);
    }
    const f = await frames(ms);
    const row = { ...f, heapMB: await heap(), renderers: await info(), castle: await castleStats() };
    rows[name] = row;
    await tab.shoot(`${OUT}${name}.png`);
    const r = row.renderers[0];
    console.log(`${name.padEnd(14)} draws ${String(f.draws).padStart(4)} (max ${String(f.maxDraws).padStart(4)}) tris ${String(f.tris).padStart(7)} (max ${String(f.maxTris).padStart(7)}) geo ${r?.geometries ?? "-"} tex ${r?.textures ?? "-"} prog ${r?.programs ?? "-"} heap ${row.heapMB} MB | frames ${f.frames} mean ${f.mean} worst ${f.worst} >${LONG}ms ${f.long}`);
    return row;
  };
  const walking = async () => {
    await waitState("walk");
    await pause(1500);
  };
  const walkTo = async (x, z, yaw, pitch = -0.2) => {
    await tab.evaluate(`window.__walkTo(${x}, ${z}, ${yaw}); "ok"`);
    await walking();
    await tab.evaluate(`window.__walk?.turn?.(${yaw}, ${pitch}); "ok"`);
  };

  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  await tab.goto("/castle", 1000);
  await scene("start");
  const v = await tab.evaluate(`(async () => { const v = await import("/src/lib/villageMap.ts"); const p = await import("/src/lessons/topics/plots.ts"); return JSON.stringify({ square: p.VILLAGE_SQUARE, homes: v.VILLAGER_HOMES.map((h) => ({ id: h.id, door: v.doorOf(h), inside: v.insideOf(h) })) }); })()`).then(JSON.parse);

  if (run("above")) {
    await click('[data-game="start.overview"]');
    await waitState("overview", 30);
    await scene("above");
    await key("Escape", "Escape", 27);
    await pause(800);
  }

  await click('[data-game="start.play"], [data-game="start.continue"]');
  for (let n = 0; n < 10 && !(await has('[data-game="look.done"]')) && (await state()) !== "walk"; n++) await pause(500);
  if (await has('[data-game="look.done"]')) await click('[data-game="look.done"]');
  await walking();

  await walkTo(v.square.x, v.square.z + 9, Math.PI, -0.25);
  await scene("square");
  await walkTo(-14, -26, 0, -0.1);
  await scene("castle");
  await walkTo(22, -31, 0);
  await scene("camp");
  if (run("inside")) {
    const home = v.homes[0];
    const [dx, dz] = home.door.out;
    await walkTo(home.door.x + dx * 3, home.door.z + dz * 3, Math.atan2(-dx, -dz), -0.1);
    for (const type of ["keyDown"]) await tab.send("Input.dispatchKeyEvent", { type, code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
    await pause(2600);
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
    await pause(800);
    await scene("inside");
  }

  // night: the setting as the menu sets it, and the light is given in a few seconds
  await tab.evaluate(`window.__game.set("time", "night"); "ok"`);
  await pause(3000);
  await walkTo(v.square.x, v.square.z + 9, Math.PI, -0.25);
  await scene("square-night");
  await walkTo(-14, -26, 0, -0.1);
  await scene("castle-night");
  await tab.evaluate(`window.__game.set("time", "day"); "ok"`);
  await pause(3000);

  if (run("build")) {
    const signs = await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`).then(JSON.parse);
    const castle = signs.find((s) => s.id === "castle.sign");
    if (castle) {
      await walkTo(castle.x, castle.z + 3, Math.PI);
      await key("KeyF", "f", 70);
      for (let n = 0; n < 30 && !(await has('[data-game="sign.dialog"] [data-castle="aim"]')); n++) await pause(500);
      await scene("build-castle");
      await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
      await walking();
    }
    const house = signs.find((s) => s.kind === "house");
    if (house) {
      await walkTo(house.x, house.z + 1.6, Math.PI);
      await click('[data-game="sign.prompt"]');
      await pause(2500);
      await scene("build-house");
      await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
      await walking();
    }
  }

  if (run("memory")) {
    // start -> walk -> above -> walk -> camp, twice: what the renderer holds after each
    const memory = [];
    const note = async (label) => {
      await pause(1500);
      const r = (await info())[0];
      memory.push({ label, heapMB: await heap(), geometries: r?.geometries, textures: r?.textures, programs: r?.programs });
      console.log(`memory ${label.padEnd(10)} geo ${r?.geometries} tex ${r?.textures} prog ${r?.programs} heap ${memory.at(-1).heapMB} MB`);
    };
    for (let round = 1; round <= 2; round++) {
      await key("Escape", "Escape", 27);
      await pause(800);
      if (await has('[data-game="pause.quit"], [data-game="pause.menu"]')) await click('[data-game="pause.quit"], [data-game="pause.menu"]');
      await pause(1500);
      await note(`start${round}`);
      await click('[data-game="start.continue"], [data-game="start.play"]');
      await walking();
      await note(`walk${round}`);
      await key("Escape", "Escape", 27);
      await pause(800);
      if (await has('[data-game="pause.quit"], [data-game="pause.menu"]')) await click('[data-game="pause.quit"], [data-game="pause.menu"]');
      await pause(1500);
      await click('[data-game="start.overview"]');
      await waitState("overview", 30);
      await note(`above${round}`);
      await key("Escape", "Escape", 27);
      await pause(1000);
      await click('[data-game="start.continue"], [data-game="start.play"]');
      await walking();
      await note(`walk${round}b`);
      await walkTo(22, -31, 0);
      await note(`camp${round}`);
    }
    rows.memory = memory;
  }

  if (run("lesson")) {
    await tab.goto(HOUSE_PAGE, 1000);
    // the red dragon comes by the field after the page (src/components/HouseWorld.tsx): the scene is measured with it lying there (its hook of development, window.__dragonHouse)
    let lying = false;
    for (let n = 0; n < 80 && !lying; n++) {
      lying = (await tab.evaluate(`window.__dragonHouse?.state?.() ?? "none"`)) === "lie";
      if (!lying) await pause(250);
    }
    console.log(`house-page: дракон ${lying ? "лежит" : "НЕ лёг"}`);
    await pause(1000);
    await scene("house-page");
    // the first task answered: the blocks of the step grow in one after another (a shot while they grow, and the frames of the growing)
    const { solve, READ_STEP } = await import("./walk.mjs");
    const solved = await solve({ evaluate: tab.evaluate, pause }, null, 1);
    console.log(`grow: первая задача ${solved ? "решена" : "НЕ решена"} ${await tab.evaluate(READ_STEP)}`);
    await pause(900);
    await tab.shoot(`${OUT}grow-mid.png`);
    await scene("grow", 5000);
  }
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("code-split"))) console.log(`console ${l.slice(0, 300)}`);
  await tab.close();
} finally {
  writeFileSync(`${ROOT}${TAG}.json`, JSON.stringify(rows, null, 1));
  await browser.stop();
}
// the live numbers against the budgets of the scenes (src/world/budgets.json)
const budgets = JSON.parse(readFileSync(new URL("../../src/world/budgets.json", import.meta.url), "utf8"));
let over = 0;
for (const [name, cap] of Object.entries(budgets.scenes)) {
  const row = rows[name];
  if (!row) continue;
  // the blades of grass are a line of their own (budgets.json, `grass`): the scene is held to its budget without them, and they to theirs
  const grass = row.renderers?.[0]?.grass ?? { draws: 0, triangles: 0 };
  const draws = row.draws - grass.draws;
  const tris = row.tris - grass.triangles;
  const ok = draws <= cap.draws && tris <= cap.triangles;
  const grassOk = !budgets.grass || (grass.draws <= budgets.grass.draws && grass.triangles <= budgets.grass.triangles);
  if (!ok) over++;
  if (!grassOk) over++;
  console.log(`${ok ? "ok " : "RED"} бюджет ${name}: вызовов ${draws} из ${cap.draws}, треугольников ${tris} из ${cap.triangles}`);
  console.log(`${grassOk ? "ok " : "RED"} бюджет травы в ${name}: вызовов ${grass.draws} из ${budgets.grass?.draws ?? "-"}, треугольников ${grass.triangles} из ${budgets.grass?.triangles ?? "-"}`);
}
process.exit(over ? 1 : 0);
