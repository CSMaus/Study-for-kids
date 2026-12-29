// the view from above as it opens, with nothing pressed: node scripts/browser/above-probe.mjs [name]
// starts the headless shell by the common rules (browser.mjs) on ABOVE_PORT (9394), needs the dev server on :1273. it opens the view from above from the start screen, shoots it as it is
// and after each of six turns of the wheel, and prints what the castle's hook says of the camera, and what the page wrote to the console.
// out: shots/village-square/<name>-<n>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.ABOVE_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(240000, "above-probe");
const OUT = new URL("../../shots/village-square/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const name = process.argv[2] ?? "probe-above";
const browser = await launchBrowser({ port: PORT });
const [W, H] = (process.env.SIZE ?? "1280x800").split("x").map(Number);
try {
  const tab = await openTab(W, H);
  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  // (NIGHT=1: the page of the castle by night, whose menu has the same item)
  await tab.goto(process.env.NIGHT ? "/castle?night=1" : "/", 1500);
  const until = async (expression, most) => {
    for (let t = 0; t < most; t += 250) {
      if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
      await pause(250);
    }
    return false;
  };
  const ITEM = `document.querySelector('[data-game="start.overview"], [data-game="pause.overview"]')`;
  await until(ITEM, 30000);
  // pressed until the game took it: a menu that is only just drawn may not hear the first press
  for (let n = 0; n < 8 && (await tab.evaluate(`window.__game?.state?.() ?? ""`)) !== "overview"; n++) {
    await tab.evaluate(`${ITEM}?.click(); "ok"`);
    await pause(1500);
  }
  await until(`window.__castle?.view?.()?.camera?.pose`, 40000);
  await pause(4000);
  const view =() => tab.evaluate(`JSON.stringify((() => { const v = window.__castle?.view?.(); return v ? { pose: v.camera.pose, mode: v.camera.mode } : null; })())`);
  console.log(`state ${await tab.evaluate(`window.__game?.state()`)} view ${await view()}`);
  await tab.shoot(`${OUT}${name}-0-w${W}x${H}.png`);
  // KEY=1: the key of the clean picture, H, is pressed as a child presses it, and the picture shot; then it is pressed again and the buttons are counted
  if (process.env.KEY) {
    const over = () => tab.evaluate(`document.querySelectorAll('[data-castle], [data-game="overview.hint"]').length`);
    const press = async () => {
      for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code: "KeyH", key: "h", windowsVirtualKeyCode: 72 });
      await pause(700);
    };
    const before = await over();
    await press();
    await tab.shoot(`${OUT}${name}-bare-w${W}x${H}.png`);
    const without = await over();
    await press();
    console.log(`key H: over the picture ${before}, hidden ${without}, back ${await over()}`);
  }
  // INTO="x,y;x,y": from the whole world the wheel is turned nearer with the pointer at that share of the picture, seven notches, and the picture shot; then the view is brought back
  for (const [k, spot] of (process.env.INTO?.split(";") ?? []).entries()) {
    // ("x,y,notches,dx,dy": so many notches, and then the picture is turned by a drag of so many pixels)
    const [x, y, notches = 7, dx = 0, dy = 0] = spot.split(",").map(Number);
    for (let n = 0; n < notches; n++) {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: W * x, y: H * y, deltaX: 0, deltaY: -200 });
      await pause(120);
    }
    if (dx || dy) {
      const mouse = (type, t) => tab.send("Input.dispatchMouseEvent", { type, x: W / 2 + dx * t, y: H / 2 + dy * t, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
      await mouse("mousePressed", 0);
      for (let t = 1; t <= 10; t++) await mouse("mouseMoved", t / 10);
      await mouse("mouseReleased", 1);
    }
    // (BARE=1: the picture alone, with no buttons over it)
    if (process.env.BARE) await tab.evaluate(`(() => { for (const c of document.querySelectorAll("canvas")) for (let p = c; p && p !== document.body; p = p.parentElement) for (const s of p.parentElement?.children ?? []) if (s !== p && !s.contains(c)) s.style.visibility = "hidden"; return "ok"; })()`);
    await pause(1500);
    console.log(`into ${spot} view ${await view()}`);
    // (TO=readme-dragon-home.png: the picture of the readme itself, docs/. it is shot with BARE=1 WHEEL=0 INTO="0.175,0.54,4,-243,-28")
    await tab.shoot(process.env.TO ? new URL(`../../docs/${process.env.TO}`, import.meta.url).pathname : `${OUT}${name}-into${k}-w${W}x${H}.png`);
    for (let n = 0; n < 9; n++) {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: W / 2, y: H / 2, deltaX: 0, deltaY: 240 });
      await pause(120);
    }
    await pause(800);
  }
  for (let n = 1; n <= Number(process.env.WHEEL ?? 6); n++) {
    await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: W / 2, y: H / 2, deltaX: 0, deltaY: 240 });
    await pause(1500);
    if (n % 3 === 0) {
      console.log(`wheel ${n} view ${await view()}`);
      await tab.shoot(`${OUT}${name}-${n}-w${W}x${H}.png`);
    }
  }
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router"))) console.log(`console ${l.slice(0, 400)}`);
  await tab.close();
} finally {
  await browser.stop();
}
