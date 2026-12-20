// whether the mouse is taken on the very first "play": node scripts/browser/lock-check.mjs
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. a fresh game is opened, "play" is pressed once, and the script says whether the mouse is taken
// when the walk has come, what the browser answered to the asking, and whether it is taken after the menu was opened and left
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(200000, "lock-check");
const browser = await launchBrowser();
const tab = await openTab(1280, 800);
const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
const locked = () => tab.evaluate(`!!document.pointerLockElement`);
const click = async (sel) => {
  const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (!at) return console.log(`нет ${sel}`);
  await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0], y: at[1] });
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
};
await tab.goto("/", 1500);
await tab.evaluate(`localStorage.clear(); "ok"`);
await tab.goto("/", 7000);
// what the browser answers to each asking, and each change of the lock, with the state of the game at that moment
await tab.evaluate(`(() => {
  window.__lockLog = [];
  const was = Element.prototype.requestPointerLock;
  Element.prototype.requestPointerLock = function (...a) {
    const at = window.__game?.state();
    let r;
    try { r = was.apply(this, a); } catch (e) { window.__lockLog.push("throw " + e.name + " @" + at); throw e; }
    window.__lockLog.push("asked @" + at + " active=" + navigator.userActivation?.isActive + " focus=" + document.hasFocus());
    if (r && r.then) r.then(() => window.__lockLog.push("granted"), (e) => window.__lockLog.push("refused " + e.name + ": " + e.message));
    return r;
  };
  document.addEventListener("pointerlockchange", () => window.__lockLog.push("change locked=" + !!document.pointerLockElement + " @" + window.__game?.state()));
  document.addEventListener("pointerlockerror", () => window.__lockLog.push("error @" + window.__game?.state()));
  return "ok";
})()`);
await click('[data-game="start.play"], [data-game="start.continue"]');
for (let i = 0; i < 60 && (await state()) !== "walk"; i++) await pause(500);
await pause(1500);
console.log(`первый запуск: состояние ${await state()}, мышь захвачена: ${await locked()}`);
console.log(`  журнал: ${(await tab.evaluate(`JSON.stringify(window.__lockLog)`))}`);
await tab.close();
await browser.stop();
