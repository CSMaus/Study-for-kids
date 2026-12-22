// a phone turned while the game is open: node scripts/browser/rotate-camera.mjs [overview walk house castle camp]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. the screen is set as the emulator of Chrome sets a phone (Emulation.setDeviceMetricsOverride
// with mobile and screenOrientation, the density of a phone). each place is opened upright (390x844), the screen is turned (844x390) with no reload and turned back; the canvas, its
// drawing buffer, the camera's aspect, its view offset, the part a dialogue covers and the camera's place are compared with the same place opened afresh at the same size.
// the places: the view from above, the walk, the tasks of a house (a dialogue beside its world), the castle's dialogue of building from above, a training at the camp.
// out: shots/rotate/<where>-<step>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(900000, "rotate-camera");
const OUT = new URL("../../shots/rotate/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
const PLACES = ["overview", "walk", "house", "castle", "camp"].filter((p) => only.length === 0 || only.includes(p));
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const UP = [390, 844];
const SIDE = [844, 390];
const DENSITY = 3;
const r1 = (n) => Math.round(n * 100) / 100;
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** the canvas of the place: the world beside a dialogue, else the biggest world on the page */
const CANVAS = { house: '[data-game="sign.scene"] canvas', camp: '[data-game="camp.scene"] canvas' };
/** the canvas as the page has it and the camera of its world (the hook of development __camera, src/world/view.ts) */
const CAMERA = (where) => `(() => { const own = ${JSON.stringify(CANVAS[where] ?? null)}; const c = own ? document.querySelector(own) : [...document.querySelectorAll('[data-slot="stage-world"] > canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; const r = c?.getBoundingClientRect(); const cam = c?.__camera?.(); const castle = window.__castle?.view?.()?.camera; const d = document.documentElement; const v = window.visualViewport; const wide = [...document.querySelectorAll("body *")].map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => b.right > window.innerWidth + 1 || b.bottom > window.innerHeight + 1).slice(0, 4).map(([e, b]) => (e.dataset.slot ?? e.tagName.toLowerCase()) + ":" + Math.round(b.width) + "x" + Math.round(b.height)); return JSON.stringify({ canvas: r ? [Math.round(r.width), Math.round(r.height)] : null, buffer: c ? [c.width, c.height] : null, cam, castle: castle ? { aspect: castle.aspect, mode: castle.mode } : null, page: { inner: [innerWidth, innerHeight], client: [d.clientWidth, d.clientHeight], scroll: [d.scrollWidth, d.scrollHeight], visual: v ? [Math.round(v.width), Math.round(v.height), Math.round(v.scale * 1000) / 1000] : null, over: wide } }); })()`;

const metrics = (tab, [w, h]) => tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: DENSITY, mobile: true, screenOrientation: w > h ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });

const open = async (size, where) => {
  const tab = await openTab(size[0], size[1], { mobile: true });
  await metrics(tab, size);
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(300);
    return true;
  };
  const walking = async () => {
    for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
    await pause(1200);
  };
  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  await tab.goto("/castle", 6000);
  if (where === "overview") {
    await click('[data-game="start.overview"]');
    await pause(6000);
    return tab;
  }
  await click('[data-game="start.play"]');
  await walking();
  const signs = await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`).then(JSON.parse);
  if (where === "house") {
    const house = signs.find((s) => s.kind === "house");
    await tab.evaluate(`window.__walkTo(${house.x}, ${house.z + 1.6}, Math.PI); "ok"`);
    await walking();
    await click('[data-game="sign.prompt"]');
    await pause(4000);
  } else if (where === "camp") {
    await tab.evaluate(`window.__walkTo(19.5, -33.7, Math.PI); "ok"`);
    await walking();
    await click('[data-game="sign.prompt"][data-sign="camp.board"]');
    await click('[data-training="build"]');
    await click('[data-example="addition"]');
    await pause(5000);
  } else if (where === "castle") {
    const castle = signs.find((s) => s.id === "castle.sign");
    await tab.evaluate(`window.__walkTo(${castle.x}, ${castle.z + 3}, Math.PI); "ok"`);
    await walking();
    for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
    for (let n = 0; n < 30 && !(await tab.evaluate(`!!document.querySelector('[data-game="sign.dialog"] [data-castle="aim"]')`)); n++) await pause(500);
    await click('[data-castle="aim"]');
    await pause(4000);
  } else await pause(3000);
  return tab;
};

/** one reading as a line: the canvas, the buffer, the aspect, the offset of the view, the covered part, the distance of the camera from what it looks at */
const line = (s) => `${camLine(s)}\n              page ${JSON.stringify(s.page)}`;
const camLine = (s) => {
  const c = s.cam;
  if (!c) return `canvas ${JSON.stringify(s.canvas)} buffer ${JSON.stringify(s.buffer)} камеры нет`;
  return `canvas ${JSON.stringify(s.canvas)} buffer ${JSON.stringify(s.buffer)} size ${JSON.stringify(c.size)} ratio ${c.ratio} aspect ${r1(c.aspect)} fov ${r1(c.fov)} view ${JSON.stringify(c.view)} free ${JSON.stringify(c.free)} dist ${r1(len(c.position, c.target))} pos ${c.position.map(r1)} target ${c.target.map(r1)} home ${c.home}${s.castle ? ` castle aspect ${r1(s.castle.aspect)} ${s.castle.mode}` : ""}`;
};
const read = async (tab, where) => JSON.parse(await tab.evaluate(CAMERA(where)));
/** the turned page against the fresh one: the same canvas, buffer, aspect, view offset, covered part; the camera as far from what it looks at (within a tenth) */
const same = (where, step, got, fresh) => {
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  say(eq(got.canvas, fresh.canvas) && eq(got.buffer, fresh.buffer), `${where} ${step}: холст ${JSON.stringify(got.canvas)} буфер ${JSON.stringify(got.buffer)} (заново: ${JSON.stringify(fresh.canvas)} ${JSON.stringify(fresh.buffer)})`);
  if (!got.cam || !fresh.cam) return say(false, `${where} ${step}: нет камеры`);
  say(Math.abs(got.cam.aspect - fresh.cam.aspect) < 0.01 && eq(got.cam.view, fresh.cam.view) && eq(got.cam.free, fresh.cam.free) && eq(got.cam.size, fresh.cam.size), `${where} ${step}: aspect ${r1(got.cam.aspect)} view ${JSON.stringify(got.cam.view)} free ${JSON.stringify(got.cam.free)} (заново: ${r1(fresh.cam.aspect)} ${JSON.stringify(fresh.cam.view)} ${JSON.stringify(fresh.cam.free)})`);
  const d = len(got.cam.position, got.cam.target);
  const f = len(fresh.cam.position, fresh.cam.target);
  say(Number.isFinite(d) && Math.abs(d - f) <= Math.max(1, f * 0.1), `${where} ${step}: камера от цели ${r1(d)} (заново ${r1(f)})`);
};

for (const where of PLACES) {
  const tab = await open(UP, where);
  await tab.shoot(`${OUT}${where}-1-upright.png`);
  const before = await read(tab, where);
  await metrics(tab, SIDE);
  await pause(3000);
  await tab.shoot(`${OUT}${where}-2-turned.png`);
  const turned = await read(tab, where);
  await metrics(tab, UP);
  await pause(3000);
  await tab.shoot(`${OUT}${where}-3-back.png`);
  const back = await read(tab, where);
  for (const l of [...new Set(tab.lines)]) console.log(`   console ${l}`);
  await tab.close();
  const fresh = await open(SIDE, where);
  await fresh.shoot(`${OUT}${where}-4-fresh-side.png`);
  const freshSide = await read(fresh, where);
  await fresh.close();
  console.log(`   ${where}\n     upright ${line(before)}\n     turned  ${line(turned)}\n     back    ${line(back)}\n     fresh   ${line(freshSide)}`);
  same(where, "повернули", turned, freshSide);
  same(where, "вернули", back, before);
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
