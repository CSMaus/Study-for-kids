// a quick look at the atlas book in the walk: opens it and runs an expression given in PROBE (after "open"), printing what it gives
//   CDP_PORT=9400 PROBE='...' node scripts/browser/atlas-probe.mjs      SIZE=844x390, NIGHT=1, LANG_ID=en|ru|fr|ko, KEYS=right,left, SHOT=name, WALKPROF=1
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
await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("${process.env.LANG_ID || "ru"}"); return "ok"; })()`);
await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
await until(`document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
  await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
  await until(`(${STATE}).startsWith("walk")`, 30000);
}
await until(`window.__walk`, 30000);
// WALKPROF=1: where the time of the page goes from the walk's start to a moment after the book is opened (self time by function, ms)
if (process.env.WALKPROF) {
  await tab.send("Profiler.enable");
  await tab.send("Profiler.setSamplingInterval", { interval: 200 });
  await tab.send("Profiler.start");
}
await pause(2000);
await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
await pause(2500);
if (process.env.WALKPROF) {
  const { result } = await tab.send("Profiler.stop");
  const p = result.profile;
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const self = new Map();
  p.samples.forEach((id, i) => {
    const n = byId.get(id);
    const k = `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").slice(-2).join("/").split("?")[0]}:${n.callFrame.lineNumber + 1}`;
    self.set(k, (self.get(k) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000);
  });
  for (const [k, ms] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) if (!k.startsWith("(idle)")) console.log(`${ms.toFixed(1).padStart(8)}  ${k}`);
}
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
// PROBE_FILE: the expression read from a file of the repository (a long one)
if (process.env.PROBE_FILE) console.log(await tab.evaluate((await import("node:fs")).readFileSync(process.env.PROBE_FILE, "utf8")));
if (process.env.SHOT) await tab.shoot(`${DIR}${process.env.SHOT}.png`);
console.log(tab.lines.filter((l) => !/tanstack|React DevTools/.test(l)).join("\n"));
await tab.close();
await own?.stop();
process.exit(0);
