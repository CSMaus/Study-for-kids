// a quick look at the atlas book in the walk: opens it and runs an expression given in PROBE (after "open"), printing what it gives
//   CDP_PORT=9400 PROBE='...' node scripts/browser/atlas-probe.mjs
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "atlas-book";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const [w, h] = (process.env.SIZE || "1280x800").split("x").map(Number);
const night = !!process.env.NIGHT;
const tab = await openTab(w, h, { mobile: h < 500 });
const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const until = async (expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
  }
  return false;
};
await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("ru"); return "ok"; })()`);
await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
await until(`document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
  await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
  await until(`(${STATE}).startsWith("walk")`, 30000);
}
await until(`window.__walk`, 30000);
await pause(2000);
await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
await pause(2500);
if (process.env.PRE) {
  console.log("pre", await tab.evaluate(process.env.PRE));
  await pause(1500);
}
const keys = (process.env.KEYS || "").split(",").filter(Boolean);
for (const k of keys) {
  const [key, code, vk] = { right: ["ArrowRight", "ArrowRight", 39], left: ["ArrowLeft", "ArrowLeft", 37], home: ["Home", "Home", 36] }[k];
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
  if (process.env.MIDSHOT) {
    await pause(320);
    await tab.shoot(`${DIR}probe-mid.png`);
  }
  await pause(Number(process.env.GAP) || 1400);
  console.log(k, await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="pages"] > [data-part="spread"]:not([data-asleep])')?.getAttribute("data-spread") + " focus " + document.activeElement?.outerHTML.slice(0, 80)`));
}
if (process.env.PROBE) console.log(await tab.evaluate(process.env.PROBE));
if (process.env.SHOT) await tab.shoot(`${DIR}${process.env.SHOT}.png`);
console.log(tab.lines.filter((l) => !/tanstack|React DevTools/.test(l)).join("\n"));
await tab.close();
await own?.stop();
process.exit(0);
