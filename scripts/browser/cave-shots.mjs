// the cave behind the mine of the dragons, gone into in the game itself: the teleport of the atlas to the mine, F in the mouth, the tunnel walked to its end, F at the way out
//   CDP_PORT=9398 node scripts/browser/cave-shots.mjs        (SIZE=1280x800, NIGHT=1, LANG_IS=ru)
// frames: shots/lava-cave/<night|day>-<width>-<step>.png. starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "lava-cave";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(180000, "cave-shots");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const [W, H] = (process.env.SIZE ?? "1280x800").split("x").map(Number);
const night = process.env.NIGHT === "1";
const LANG = process.env.LANG_IS ?? "ru";
const url = `/castle${night ? "?night=1" : ""}`;
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
try {
  const tab = await openTab(W, H, { mobile: W < 1000 });
  const until = async (expression, most = 30000) => {
    for (let t = 0; t < most; t += 200) {
      if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
      await pause(200);
    }
    return false;
  };
  const shoot = (id) => tab.shoot(`${DIR}${night ? "night" : "day"}-${W}-${id}.png`);
  const where = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
  const GO = `document.querySelector('[data-walk="go"]')`;
  const settled = (place) => until(`window.__walk?.where().place === "${place}" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling && !window.__walk.busy()?.loading`);
  const key = async (code, name, vk, ms) => {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk });
    await pause(ms);
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk });
  };
  const told = (p) => `${p.place} (${p.x.toFixed(1)}; ${p.z.toFixed(1)}) floor ${p.floor.toFixed(2)}`;

  await tab.goto(url, 1500);
  await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("${LANG}"); return "ok"; })()`);
  await tab.goto(url, 1500);
  const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
  await until(`${STATE} !== "none" && ${STATE} !== "loading"`);
  for (let n = 0; n < 6 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(`${STATE}.startsWith("walk")`, 8000);
  }
  say(await settled("world"), "the walk began");
  await tab.evaluate(`window.__goPlace("mine"); "ok"`);
  await pause(1500);
  say(await settled("world"), "taken to the mine by the atlas");
  await pause(2500);
  const yard = await where();
  say(Math.abs(yard.floor - 7) < 0.6 && yard.x < -190, `the yard: ${told(yard)}`);
  await shoot("1-yard");
  // to the mouth with the key held, looking at it
  for (let n = 0; n < 14 && !(await tab.evaluate(`${GO} !== null`)); n++) {
    await tab.evaluate(`window.__walk.turn(Math.atan2(-197 - window.__walk.where().x, -34.5 - window.__walk.where().z), -0.05); "ok"`);
    await key("KeyW", "w", 87, 350);
  }
  await pause(700);
  say(await tab.evaluate(`${GO} !== null`), `the mouth: ${told(await where())}, the key says "${await tab.evaluate(`${GO}?.textContent ?? ""`)}"`);
  await shoot("2-mouth");
  await key("KeyF", "f", 70, 60);
  say(await settled("cave"), `in the cave: ${told(await where())}`);
  await pause(1500);
  await shoot("3-in");
  // along the middle of the way to its end, shot three times
  const path = JSON.parse(await tab.evaluate(`(async () => { const { middleAt } = await import("/src/castle/burrow/cave/data.ts"); return JSON.stringify(Array.from({ length: 34 }, (_, k) => [middleAt(14 - k).x, 14 - k])); })()`));
  let shot = 0;
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
  for (let n = 0; n < 160; n++) {
    const p = await where();
    const next = path.find(([, z]) => z < p.z - 1.6);
    if (!next || p.z < -16.5) break;
    await tab.evaluate(`window.__walk.turn(${Math.atan2(next[0] - p.x, next[1] - p.z)}, -0.08); "ok"`);
    if (p.z < [6, -3, -11][shot]) await shoot(`4-way${shot++}`);
    await pause(70);
  }
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });
  await pause(1200);
  const end = await where();
  say(end.z < -14 && end.rescued === 0, `walked to the end: ${told(end)}`);
  await shoot("5-end");
  await tab.evaluate(`window.__walk.put(${path[0][0]}, 17, 0, -0.05, 0); "ok"`);
  await pause(300);
  await key("KeyW", "w", 87, 500);
  await pause(1500);
  say(await tab.evaluate(`${GO} !== null`), `the way out: ${told(await where())}, the key says "${await tab.evaluate(`${GO}?.textContent ?? ""`)}"`);
  await shoot("6-out");
  await key("KeyF", "f", 70, 60);
  say(await settled("world"), `out at the mine: ${told(await where())}`);
  await pause(2000);
  await shoot("7-back");
  for (const l of [...new Set(tab.lines)].slice(0, 6)) console.log(`console ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
