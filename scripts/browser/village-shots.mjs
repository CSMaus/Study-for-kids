// the village of the rabbits (docs/KIDS-TRAINING.md, 2.1): node scripts/browser/village-shots.mjs [width x height...] [only...]
// starts the headless shell by the common rules (browser.mjs) on a port of its own (VILLAGE_PORT, 9399), needs the dev server on :1273. it takes:
//   - "above": the village from above in the view from above (the camera is taken back by the wheel, WHEEL times, and carried by a drag of PAN pixels, as the player would);
//   - "walk": the hero on the square, looking along a path;
//   - "inside": the hero walks into the house of a villager by its door, and is shot inside;
//   - "build": the tasks of a lesson house at the sign of its site, and the camera of the building (the world's canvas has the hook `__camera`).
// out: shots/village/<name>-w<w>x<h>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.VILLAGE_PORT) || 9399;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(900000, "village-shots");
const OUT = new URL("../../shots/village/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const sizes = args.filter((s) => /^\d/.test(s));
const only = args.filter((s) => /^[a-z]/.test(s));
const run = (name) => only.length === 0 || only.includes(name);
const SIZES = (sizes.length ? sizes : ["1280x800", "844x390"]).map((s) => {
  const [w, h] = s.split("x").map(Number);
  return [w, h || 800];
});
const browser = await launchBrowser({ port: PORT });
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

try {
  for (const [w, h] of SIZES) {
    const tab = await openTab(w, h);
    const tag = `w${w}x${h}`;
    const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
    const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
    const click = async (sel) => {
      const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      await pause(500);
      return true;
    };
    const key = async (code, name, vk, type) => tab.send("Input.dispatchKeyEvent", { type, code, key: name, windowsVirtualKeyCode: vk });
    const walking = async () => {
      for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
      await pause(2500);
    };
    const shoot = async (name) => {
      await pause(600);
      await tab.shoot(`${OUT}${name}-${tag}.png`);
      console.log(`ok  ${name}-${tag}`);
    };
    const where = () => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then((s) => JSON.parse(s));
    const village = () => tab.evaluate(`(async () => { const v = await import("/src/lib/villageMap.ts"); const p = await import("/src/lessons/topics/plots.ts"); return JSON.stringify({ square: p.VILLAGE_SQUARE, homes: v.VILLAGER_HOMES.map((h) => ({ id: h.id, door: v.doorOf(h), inside: v.insideOf(h) })) }); })()`).then(JSON.parse);

    await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
    await tab.goto("/castle", 1500);
    await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
    await tab.goto("/castle", 6000);
    const v = await village();

    if (run("above")) {
      await click('[data-game="start.overview"]');
      for (let n = 0; n < 30 && (await state()) !== "overview"; n++) await pause(500);
      await pause(4000);
      await shoot("above-start");
      // the camera is moved as the player moves it: the wheel takes it back, and a drag with the right button carries it south over the village
      for (let n = 0; n < Number(process.env.WHEEL ?? 6); n++) {
        await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: 240 });
        await pause(120);
      }
      const pan = Number(process.env.PAN ?? 0);
      if (pan) {
        await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: w / 2, y: h / 2 + pan, button: "none" });
        await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: w / 2, y: h / 2 + pan, button: "right", buttons: 2, clickCount: 1 });
        for (let s = 1; s <= 10; s++) await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: w / 2, y: h / 2 + pan - (2 * pan * s) / 10, button: "right", buttons: 2 });
        await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: w / 2, y: h / 2 - pan, button: "right", buttons: 0, clickCount: 1 });
      }
      await pause(2500);
      await shoot("above");
      await key("Escape", "Escape", 27, "keyDown");
      await key("Escape", "Escape", 27, "keyUp");
      await pause(800);
    }

    await click('[data-game="start.play"], [data-game="start.continue"]');
    // a new game opens the editor of the heroine first
    for (let n = 0; n < 10 && !(await has('[data-game="look.done"]')) && (await state()) !== "walk"; n++) await pause(500);
    if (await has('[data-game="look.done"]')) await click('[data-game="look.done"]');
    await walking();
    say((await state()) === "walk", `прогулка [${await state()}]`);

    if (run("walk")) {
      await tab.evaluate(`window.__walkTo(${v.square.x}, ${v.square.z + 9}, Math.PI); "ok"`);
      await walking();
      await tab.evaluate(`window.__walk.turn(Math.PI, -0.25); "ok"`);
      await shoot("walk-square");
    }

    if (run("inside")) {
      const home = v.homes[0];
      const [dx, dz] = home.door.out;
      // the hero stands on the path in front of the door, looking in, and walks in by the key "forward"
      await tab.evaluate(`window.__walkTo(${home.door.x + dx * 3}, ${home.door.z + dz * 3}, ${Math.atan2(-dx, -dz)}); "ok"`);
      await walking();
      await tab.evaluate(`window.__walk.turn(${Math.atan2(-dx, -dz)}, -0.1); "ok"`);
      await shoot("door");
      await key("KeyW", "w", 87, "keyDown");
      await pause(2600);
      await key("KeyW", "w", 87, "keyUp");
      await pause(800);
      const at = await where();
      const inside = home.inside;
      const isIn = at && at.x > inside.x0 && at.x < inside.x1 && at.z > inside.z0 && at.z < inside.z1;
      say(!!isIn, `героиня вошла в дом ${home.id} пешком [${at ? `${at.x.toFixed(1)}, ${at.z.toFixed(1)}` : "нет"}]`);
      await shoot("inside");
      await tab.evaluate(`window.__walk.turn(${Math.atan2(dx, dz)}, -0.15); "ok"`);
      await shoot("inside-back");
    }

    if (run("build")) {
      const signs = await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`).then(JSON.parse);
      const houses = signs.filter((s) => s.kind === "house");
      console.log(`    табличек домиков: ${houses.length} ${houses.map((s) => `${s.id}@${s.x.toFixed(1)},${s.z.toFixed(1)}`).join(" ")}`);
      const sign = houses.find((s) => s.id === (process.env.HOUSE ?? "house.multiplication.b")) ?? houses[0];
      await tab.evaluate(`window.__walkTo(${sign.x}, ${sign.z + 1.6}, Math.PI); "ok"`);
      await walking();
      await shoot("sign");
      say(await click('[data-game="sign.prompt"]'), `у таблички ${sign.id} есть кнопка`);
      await pause(3000);
      await shoot("build-0");
      const cam = () => tab.evaluate(`(() => { const c = document.querySelector('[data-game="sign.scene"] canvas'); return c && c.__camera ? JSON.stringify(c.__camera()) : null; })()`).then((s) => (s ? JSON.parse(s) : null));
      const c = await cam();
      console.log(`    камера стройки: ${c ? JSON.stringify({ position: c.position?.map((n) => Math.round(n * 10) / 10), target: c.target?.map((n) => Math.round(n * 10) / 10), named: c.named }) : "нет"}`);
      say(await has('[data-game="sign.scene"] canvas'), "картинка стройки открыта");
    }

    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("code-split"))) console.log(`console ${l.slice(0, 300)}`);
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
