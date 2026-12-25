// a live check of the engine of sound files (.local/sound/brief-engine.md): every folder of the pack is given short sounds made in code (window.__ambience.probe, development only), then
// the menu, the village by day, toward the fountain and away, the night, a room of the castle, the pause, the sandbox; at each the counters of the engine and of the sound picture are read.
// also: the settings menu with the slider of the music in en, ru, fr, ko at 1280x800 and 844x390, the errors of the page and the long tasks.
// node scripts/browser/sound-engine.mjs   (its own headless shell on CDP_PORT, 9460 when not given; the dev server on :1273). out: shots/sound-engine/*.png
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9460;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(420000, "sound-engine");
const OUT = new URL("../../shots/sound-engine/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// the long tasks with the step of the check they fell in (a step is marked by window.__step)
const LONG = `(() => { window.__long = []; window.__stepNow = "load"; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([window.__stepNow, Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); } catch {} })()`;
const step = (tab, name) => tab.evaluate(`window.__stepNow = ${JSON.stringify(name)}; "ok"`);
const until = async (tab, expr, ms = 20000) => {
  for (let t = 0; t < ms; t += 250) {
    if (await tab.evaluate(expr).catch(() => false)) return true;
    await pause(250);
  }
  return false;
};
const STATE = `(window.__game?.state?.() ?? "")`;
const scape = (tab) => tab.evaluate(`JSON.stringify(window.__ambience?.scape?.() ?? null)`).then(JSON.parse);
const counts = (tab) => tab.evaluate(`JSON.stringify(window.__ambience?.soundCounts?.() ?? null)`).then(JSON.parse);
const round = (v) => Math.round(v * 1000) / 1000;
const brief = (s, c) => ({
  scene: s?.scene,
  beds: Object.fromEntries(Object.entries(s?.beds ?? {}).map(([k, v]) => [k, round(v)])),
  points: Object.fromEntries(Object.entries(s?.points ?? {}).map(([k, v]) => [k, { level: round(v.level), pan: round(v.pan), distance: round(v.distance) }])),
  accents: s?.accents,
  creatures: s?.creatures,
  music: c?.music,
  loops: Object.keys(c?.loops ?? {}),
  loaded: c?.loaded,
  context: c?.context,
  listener: s?.listener ? { x: round(s.listener.x), z: round(s.listener.z), yaw: round(s.listener.yaw) } : null,
  work: c?.work,
  scapeMost: s?.most,
});
const press = async (tab) => {
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
};
const key = async (tab, name, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk });
};

const browser = await launchBrowser({ port: PORT });
const report = {};
try {
  const tab = await openTab(1280, 800);
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: LONG });
  await tab.goto("/castle", 4000);
  await until(tab, `${STATE}.startsWith("start") && !!window.__ambience`, 30000);
  // the first press in the main menu (its settings) lets the sound in; back to the main page of the menu after
  await press(tab);
  await tab.evaluate(`document.querySelector('[data-game="start.settings"]')?.click(); "ok"`);
  await pause(800);
  const folders = await tab.evaluate(`import("/src/game/soundscape.ts").then((m) => m.SOUND_FOLDERS.map((f) => f.id))`);
  report.folders = folders.length;
  await step(tab, "probe (made in code, development only)");
  await tab.evaluate(`window.__ambience.probe(${JSON.stringify(folders)}).then(() => "ok")`);
  await step(tab, "menu, files loading");
  await pause(5000);
  report.menu = brief(await scape(tab), await counts(tab));
  await key(tab, "Escape", "Escape", 27);
  await until(tab, `!!(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-game="start.play"]'))`, 5000);

  // into the walk: a new game or the one kept
  await step(tab, "start of the walk");
  await tab.evaluate(`(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-game="start.play"]'))?.click(); "ok"`);
  await until(tab, `${STATE} === "walk" && window.__walk?.where?.()?.phase === "walk"`, 40000);
  await pause(3000);
  await step(tab, "village");
  // the village square, by day
  await tab.evaluate(`window.__game.set("cycle", false); window.__game.set("time", "day"); "ok"`);
  await tab.evaluate(`window.__walkTo(-6, 16, 0, true); "ok"`);
  await pause(5000);
  report.villageDay = brief(await scape(tab), await counts(tab));
  // toward the fountain and away from it: the hero is put by the walk itself (__walk.put), facing north (yaw pi), so the fountain is ahead
  report.fountain = [];
  for (const z of [33, 27, 22, 17, 13, 17, 22, 27, 33]) {
    await tab.evaluate(`window.__walk.put(0, ${z}, Math.PI); "ok"`);
    await pause(900);
    const s = await scape(tab);
    report.fountain.push({ z, listener: s.listener ? [round(s.listener.x), round(s.listener.z)] : null, fountain: s.points.fountain ? { level: round(s.points.fountain.level), pan: round(s.points.fountain.pan), distance: round(s.points.fountain.distance) } : null });
  }
  // the fountain to the east of a hero facing south (yaw 0): on its left; facing north: on its right
  report.fountainSide = [];
  for (const yaw of [0, Math.PI]) {
    await tab.evaluate(`window.__walk.put(-6, 11, ${yaw}); "ok"`);
    await pause(900);
    const f = (await scape(tab)).points.fountain;
    report.fountainSide.push({ yaw: round(yaw), pan: f ? round(f.pan) : null, level: f ? round(f.level) : null });
  }
  await tab.shoot(`${OUT}village-day-1280.png`);
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await pause(1500);
  await tab.shoot(`${OUT}village-day-844.png`);
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  // the accents of a minute by day
  const before = (await scape(tab)).accents;
  await step(tab, "village by day, 30 s standing (beds, accents, sources only)");
  await pause(30000);
  await step(tab, "night");
  report.accentsDay30s = { before, after: (await scape(tab)).accents };
  // the night
  await tab.evaluate(`window.__game.set("time", "night"); "ok"`);
  await pause(6000);
  report.villageNight = brief(await scape(tab), await counts(tab));
  const nightBefore = (await scape(tab)).accents;
  await step(tab, "village by night, 30 s standing");
  await pause(30000);
  report.accentsNight30s = { before: nightBefore, after: (await scape(tab)).accents };
  await tab.shoot(`${OUT}village-night-1280.png`);
  // a room of the castle
  await step(tab, "passage to the library");
  await tab.evaluate(`window.__goRoom("library"); "ok"`);
  await until(tab, `window.__walk?.where?.()?.place === "library" && window.__walk.where().phase === "walk"`, 40000);
  await pause(2000);
  await step(tab, "library");
  await pause(3000);
  report.library = brief(await scape(tab), await counts(tab));
  await step(tab, "passage to the kitchen");
  await tab.evaluate(`window.__goRoom("kitchen"); "ok"`);
  await until(tab, `window.__walk?.where?.()?.place === "kitchen" && window.__walk.where().phase === "walk"`, 40000);
  await pause(2000);
  await step(tab, "kitchen");
  await pause(3000);
  report.kitchenDoor = brief(await scape(tab), await counts(tab));
  // beside the stove (its fire at x -6, z -6.6 of the room)
  await tab.evaluate(`window.__walk.put(-4, -4.5, Math.PI); "ok"`);
  await pause(1500);
  report.kitchen = brief(await scape(tab), await counts(tab));
  await tab.shoot(`${OUT}kitchen-night-1280.png`);
  // the pause
  await step(tab, "pause");
  await key(tab, "c", "KeyC", 67);
  await until(tab, `${STATE}.startsWith("pause")`, 6000);
  await pause(4000);
  report.pause = { state: await tab.evaluate(STATE), ...brief(await scape(tab), await counts(tab)), world: (await counts(tab)).world };
  await key(tab, "Escape", "Escape", 27);
  await pause(2000);
  report.calls = { called: (await counts(tab)).called, silent: (await counts(tab)).silent, files: (await counts(tab)).files };
  report.long = await tab.evaluate(`JSON.stringify(window.__long)`).then(JSON.parse);

  // the settings: the slider of the music in four languages, both sizes
  report.settings = [];
  await step(tab, "settings pages");
  for (const lang of ["en", "ru", "fr", "ko"]) {
    await tab.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("kids_state") || '{"version":1,"settings":{},"progress":{}}'); s.settings.lang = ${JSON.stringify(lang)}; localStorage.setItem("kids_state", JSON.stringify(s)); return 1; })()`);
    for (const [w, h] of [[1280, 800], [844, 390]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 900 });
      await tab.goto("/castle", 3000);
      await until(tab, `${STATE}.startsWith("start")`, 30000);
      await tab.evaluate(`document.querySelector('[data-game="start.settings"]')?.click(); "ok"`);
      await pause(1200);
      const r = await tab.evaluate(`JSON.stringify((() => {
        const m = document.querySelector('[data-setting="music"]');
        const row = m?.closest("label") ?? m?.parentElement;
        const rect = m?.getBoundingClientRect();
        return { lang: document.documentElement.lang, music: !!m, label: (row?.textContent ?? "").trim().slice(0, 40), inside: rect ? rect.right <= innerWidth + 1 && rect.left >= -1 : null, overX: document.documentElement.scrollWidth > innerWidth };
      })())`).then(JSON.parse);
      report.settings.push({ w, h, ...r });
      await tab.shoot(`${OUT}settings-${lang}-${w}.png`);
    }
  }
  await tab.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("kids_state")); s.settings.lang = "en"; localStorage.setItem("kids_state", JSON.stringify(s)); return 1; })()`);
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  // the sandbox: a page of its own, its own engine
  await tab.goto("/sandbox", 5000);
  await press(tab);
  await until(tab, `!!window.__pageSound`, 10000);
  await tab.evaluate(`import("/src/game/soundscape.ts").then((m) => window.__pageSound.probe(m.SOUND_FOLDERS.map((f) => f.id))).then(() => "ok")`);
  await pause(6000);
  report.sandboxLong = await tab.evaluate(`JSON.stringify(window.__long)`).then(JSON.parse);
  report.sandbox =await tab.evaluate(`JSON.stringify({ scape: window.__pageSound.scape(), music: window.__pageSound.soundCounts().music, loops: Object.keys(window.__pageSound.soundCounts().loops), context: window.__pageSound.soundCounts().context })`).then(JSON.parse);
  await tab.shoot(`${OUT}sandbox-1280.png`);
  report.errors = tab.lines.filter((l) => !l.startsWith("warning"));
  report.warnings = tab.lines.filter((l) => l.startsWith("warning"));
} finally {
  writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));
  console.log("report:", `${OUT}report.json`);
  await browser.stop();
}
