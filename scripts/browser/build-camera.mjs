// the camera while something is built: node scripts/browser/build-camera.mjs [width x height[m]...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. three ways of building are gone through: the tasks of a house at a sign of the village, the
// training of building at the camp, and the castle's dialogue of building from above. after each step (the answer, "next") the camera is read a few times while it settles: where it
// stands, what it looks at, how far it is from what it looks at and from the middle of what stands (the world's canvas has a hook of development, __camera; the castle's view __castle),
// and a shot is taken. a turn of the camera by the mouse is made at the second step, to see whether the next step keeps the player's side. out: shots/build-camera/<name>-w<w>x<h>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(600000, "build-camera");
const OUT = new URL("../../shots/build-camera/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sizes = process.argv.slice(2).filter((s) => /^\d/.test(s));
const only = process.argv.slice(2).filter((s) => /^[a-z]/.test(s));
const run = (name) => only.length === 0 || only.includes(name);
const SIZES = (sizes.length ? sizes : ["1280x800", "390x844m"]).map((s) => {
  const [w, h] = s.replace(/m$/, "").split("x").map(Number);
  return [w, h || 800, s.endsWith("m")];
});
const STEPS = Number(process.env.STEPS ?? 6);
const browser = await launchBrowser();

const r1 = (n) => Math.round(n * 10) / 10;
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** a line of the camera: distance to its target, to the middle of what stands, the size of what stands, and the side it looks from (degrees round the vertical) */
const line = (c) => {
  if (!c) return "камеры нет";
  const d = len(c.position, c.target);
  const yaw = Math.round((Math.atan2(c.position[0] - c.target[0], c.position[2] - c.target[2]) * 180) / Math.PI);
  if (!c.named) return `dist ${r1(d)} yaw ${yaw}°`;
  const mid = [0, 1, 2].map((k) => (c.named[["x", "y", "z"][k]][0] + c.named[["x", "y", "z"][k]][1]) / 2);
  const size = Math.hypot(c.named.x[1] - c.named.x[0], c.named.y[1] - c.named.y[0], c.named.z[1] - c.named.z[0]);
  return `dist ${r1(d)} doCentre ${r1(len(c.position, mid))} размер ${r1(size)} (x ${c.named.x.map(r1)} z ${c.named.z.map(r1)}) yaw ${yaw}°${c.flying ? " летит" : ""}${c.goal ? " едет" : ""}`;
};

for (const [w, h, mobile] of SIZES) {
  const tab = await openTab(w, h, { mobile });
  const tag = `w${w}x${h}`;
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(300);
    return true;
  };
  const key = async (code, keyName, vk) => {
    for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code, key: keyName, windowsVirtualKeyCode: vk });
    await pause(300);
  };
  const type = async (text) => {
    await tab.evaluate(`(() => { const el = document.querySelector('[data-part="dialog"] input'); if (!el) return false; el.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, ${JSON.stringify(String(text))}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await pause(100);
  };
  const walking = async () => {
    for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
    await pause(1200);
  };
  const cam = (sel) => tab.evaluate(`(() => { const c = document.querySelector(${JSON.stringify(sel)}); return c && c.__camera ? JSON.stringify(c.__camera()) : null; })()`).then((s) => (s ? JSON.parse(s) : null));
  /** the camera read while it settles after something was pressed */
  const watch = async (sel, name) => {
    let was = 0;
    for (const at of [120, 500, 900, 1300, 1800, 2500, 3500, 5000]) {
      await pause(at - was);
      was = at;
      console.log(`    ${name} +${at}ms: ${line(await cam(sel))}`);
    }
  };
  /** the player turns the camera: a drag across the middle of the canvas */
  const drag = async (sel) => {
    const r = await tab.evaluate(`(() => { const c = document.querySelector(${JSON.stringify(sel)}); if (!c) return null; const b = c.getBoundingClientRect(); return [b.left + b.width * 0.3, b.top + b.height * 0.4]; })()`);
    if (!r) return;
    await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: r[0], y: r[1], button: "left", buttons: 1, clickCount: 1 });
    for (let k = 1; k <= 8; k++) await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r[0] + k * 20, y: r[1], button: "left", buttons: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r[0] + 160, y: r[1], button: "left", buttons: 0, clickCount: 1 });
    await pause(300);
  };
  /** the steps of a lesson in the dialogue: each is answered by trying numbers, and "next" is pressed; the camera is read after each */
  const lesson = async (sel, name) => {
    const examples = await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.examples ?? ""`);
    const values = examples.split("|").filter(Boolean).map((e) => { const m = /^(\d+)\s*([+\-x×*:/])\s*(\d+)$/.exec(e); if (!m) return null; const a = Number(m[1]), b = Number(m[3]); return m[2] === "+" ? a + b : m[2] === "-" ? a - b : /[:/]/.test(m[2]) ? a / b : a * b; });
    const tries = [...new Set([...values.filter((v) => v !== null), ...examples.split(/[|+\-x×*:/]/).map(Number).filter((n) => !Number.isNaN(n)), ...Array.from({ length: 41 }, (_, n) => n)])];
    console.log(`  ${name} начало: ${line(await cam(sel))}`);
    await tab.shoot(`${OUT}${name}-0-${tag}.png`);
    for (let step = 1; step <= STEPS; step++) {
      const phase = await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.phase ?? "none"`);
      if (phase === "finished" || phase === "none") break;
      if (step === 2) {
        await drag(sel);
        console.log(`  ${name} игрок повернул камеру: ${line(await cam(sel))}`);
      }
      if (phase === "asking") {
        for (const value of tries) {
          await type(value);
          await key("Enter", "Enter", 13);
          if ((await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.phase`)) !== "asking") break;
        }
        await watch(sel, `${name} шаг ${step} ответ`);
      }
      await click('[data-task="next"]');
      await watch(sel, `${name} шаг ${step} дальше`);
      await tab.shoot(`${OUT}${name}-${step}-${tag}.png`);
    }
  };

  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  await tab.goto("/castle", 6000);
  await click('[data-game="start.play"]');
  await walking();
  const signs = await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`).then(JSON.parse);
  console.log(`${tag}: табличек ${signs.length}`);

  // ------------------------------------------------------------------ a house of the village
  if (run("house")) {
    const house = signs.find((s) => s.kind === "house");
    await tab.evaluate(`window.__walkTo(${house.x}, ${house.z + 1.6}, Math.PI); "ok"`);
    await walking();
    await click('[data-game="sign.prompt"]');
    await pause(2500);
    await lesson('[data-game="sign.scene"] canvas', "house");
    await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
    await walking();
  }

  // ------------------------------------------------------------------ the training of building at the camp
  if (run("camp")) {
    await tab.evaluate(`window.__walkTo(19.5, -33.7, Math.PI); "ok"`);
    await walking();
    await click('[data-game="sign.prompt"][data-sign="camp.board"]');
    await click('[data-training="build"]');
    await click('[data-example="addition"]');
    await pause(3000);
    await lesson('[data-game="camp.scene"] canvas', "camp");
    await click('[data-game="camp.dialog"] [data-part="dialog-close"]');
    await walking();
  }

  // ------------------------------------------------------------------ the castle from above
  if (run("castle")) {
    const castle = signs.find((s) => s.id === "castle.sign");
    await tab.evaluate(`window.__walkTo(${castle.x}, ${castle.z + 3}, Math.PI); "ok"`);
    await walking();
    await key("KeyF", "f", 70);
    for (let n = 0; n < 30 && !(await has('[data-game="sign.dialog"] [data-castle="aim"]')); n++) await pause(500);
    const view = async () => {
      const v = await tab.evaluate(`JSON.stringify(window.__castle?.view() ?? null)`).then(JSON.parse);
      const p = v?.camera?.pose;
      // the aim the fly-round is turned to: its radius, the distance the radius asks for on this shape of the picture, and the distance of the place frame.ts chose
      const aim = await tab.evaluate(`(async () => { const a = window.__castle?.aim?.(); if (!a) return null; const f = await import("/src/castle/plan/frame.ts"); const aspect = window.__castle.view().camera.aspect; const placed = f.placeOf(a, aspect); const base = f.distanceOf(a.radius, aspect); const shown = a.keep ? a.keep.show.map((b) => b.high.map((h, k) => Math.round(h - b.low[k]))) : null; return JSON.stringify({ radius: a.radius, aspect, base, placed: placed ? Math.hypot(...placed.position.map((x, k) => x - placed.target[k])) : null, shown }); })()`).then((s) => (s ? JSON.parse(s) : null));
      const told = aim ? ` | aim r ${r1(aim.radius)} aspect ${r1(aim.aspect)} base ${r1(aim.base)} placed ${aim.placed === null ? "-" : r1(aim.placed)} boxes ${JSON.stringify(aim.shown)}` : "";
      // how many parts of the castle stand, and how many of its blocks are shown: a castle that is built again from nothing after an answer shows here as a count that falls
      const stand = await tab.evaluate(`JSON.stringify({ built: window.__castle?.built()?.length ?? null, stats: window.__castle?.stats?.() ?? null })`);
      return p ? `stand ${stand} | dist ${r1(len(p.position, p.target))} pos ${p.position.map(r1)} target ${p.target.map(r1)} mode ${v.camera.mode} framed ${r1(v.framed)}${told}` : "нет";
    };
    console.log(`  castle окно: ${await view()}`);
    await click('[data-castle="aim"]');
    for (let step = 1; step <= Math.min(STEPS, 3); step++) {
      for (const at of [300, 1500]) {
        await pause(at === 300 ? 300 : 1200);
        console.log(`  castle шаг ${step} вопрос +${at}: ${await view()}`);
      }
      await tab.shoot(`${OUT}castle-${step}-task-${tag}.png`);
      const answer = await tab.evaluate(`document.querySelector('[data-slot="castle-task"]')?.dataset.answer ?? null`);
      // the answer of a story of the castle is chosen from its buttons (23.12.2026), never typed
      if (answer !== null) await click(`[data-slot="castle-task"] [data-choice="${answer}"]`);
      if (!(await click('[data-castle="next"]'))) break;
      for (const at of [500, 1500, 3000, 5000]) {
        await pause(at === 500 ? 500 : at === 1500 ? 1000 : at === 3000 ? 1500 : 2000);
        console.log(`  castle шаг ${step} стройка +${at}: ${await view()}`);
      }
      await tab.shoot(`${OUT}castle-${step}-built-${tag}.png`);
    }
  }
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
}
await browser.stop();
process.exit(0);
