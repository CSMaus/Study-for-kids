// how long the game takes to answer a press (the browser's own measure of an event, as INP reads it): the menu, the settings, the editor of the hero, the buttons of the walk and a
// press on the picture of the world. two runs: a desk (1280x800, a mouse, the processor as it is) and a phone (844x390, a finger, the processor four times slower). for every press: the
// whole time from the finger to the next picture, and where it went: waiting for the page to be free, the handlers of the page, the drawing after them; and the longest piece of
// script of the frame that held it (a long animation frame), when the browser tells.
//   CDP_PORT=9395 node scripts/browser/phone-inp.mjs [site]        RUNS=desk,phone   SLOW=4   out: a table on the console
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9395;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(580000, "phone-inp");
const OUT = new URL("../../shots/phone-fixes/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SITE = process.argv[2] ?? "/";
const RUNS = (process.env.RUNS ?? "desk,phone").split(",");
const SLOW = Number(process.env.SLOW) || 4;

const WATCH = `(() => {
  window.__ev = []; window.__loaf = [];
  new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__ev.push({ name: e.name, start: e.startTime, dur: e.duration, wait: e.processingStart - e.startTime, run: e.processingEnd - e.processingStart, end: e.processingEnd, id: e.interactionId }); }).observe({ type: "event", durationThreshold: 16, buffered: false });
  try { new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__loaf.push({ start: e.startTime, dur: e.duration, render: e.renderStart ? e.startTime + e.duration - e.renderStart : 0, block: e.blockingDuration, scripts: (e.scripts || []).map((s) => ({ dur: Math.round(s.duration), who: (s.invoker || s.name || "") + " " + (s.sourceFunctionName || "") + " " + String(s.sourceURL || "").split("/").pop().split("?")[0] })) }); }).observe({ type: "long-animation-frame", buffered: false }); } catch {}
  return "watching";
})()`;
/** the worst event since the last asking, and the long frame it fell into */
const TAKE = `(() => {
  const ev = window.__ev.splice(0), loaf = window.__loaf.splice(0);
  const press = ev.filter((e) => /pointerdown|pointerup|click|keydown|keyup|touchstart|touchend|mousedown|mouseup/.test(e.name));
  const worst = press.sort((a, b) => b.dur - a.dur)[0];
  if (!worst) return JSON.stringify(null);
  const frame = loaf.filter((f) => f.start < worst.start + worst.dur && f.start + f.dur > worst.start).sort((a, b) => b.dur - a.dur)[0];
  const top = frame ? frame.scripts.sort((a, b) => b.dur - a.dur).slice(0, 2).map((s) => s.dur + " ms " + s.who.trim()).join("; ") : "";
  return JSON.stringify({ name: worst.name, dur: Math.round(worst.dur), wait: Math.round(worst.wait), run: Math.round(worst.run), paint: Math.round(worst.start + worst.dur - worst.end), frame: frame ? Math.round(frame.dur) : 0, render: frame ? Math.round(frame.render) : 0, top });
})()`;

const browser = await launchBrowser({ port: PORT });
const rows = [];
try {
  for (const run of RUNS) {
    const phone = run === "phone";
    const [width, height] = phone ? [844, 390] : [1280, 800];
    const tab = await openTab(width, height, { mobile: phone });
    if (phone) {
      await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" }).catch(() => {});
    }
    // how long the browser takes to make its sound (the first press of a page makes it): the making is timed, and printed at the end of the run
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const Real = window.AudioContext; if (!Real) return; window.__audio = []; window.AudioContext = function (...a) { const t = performance.now(); const made = new Real(...a); window.__audio.push(Math.round(performance.now() - t)); return made; }; window.AudioContext.prototype = Real.prototype; })()` });
    await tab.goto(SITE, 4000);
    await tab.evaluate(`localStorage.clear(); localStorage.setItem("kids_state", JSON.stringify({ version: 1, settings: { lang: "en", reducedMotion: null }, progress: {} })); "set"`);
    await tab.goto(SITE, 8000);
    if (phone) await tab.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
    await tab.evaluate(WATCH);
    const tag = phone ? `phone 844x390 x${SLOW}` : "desk 1280x800";
    const limitMs = phone ? 200 : 100;
    const place = (selector) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "null"; el.scrollIntoView?.({ block: "nearest" }); const r = el.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`);
    const pressAt = async (x, y) => {
      if (phone) {
        await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await pause(60);
        await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
        await pause(60);
        await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
      }
    };
    /** one press: what, where (a selector, a point, or a key), how long to wait after it */
    const step = async (what, target, wait = 1300) => {
      await tab.evaluate(`window.__ev.length = 0; window.__loaf.length = 0; "cleared"`);
      if (target.key) {
        await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: target.key, code: target.code, windowsVirtualKeyCode: target.vk });
        await pause(60);
        await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: target.key, code: target.code, windowsVirtualKeyCode: target.vk });
      } else {
        const p = target.at ?? JSON.parse(await place(target.selector));
        if (!p) {
          console.log(`    ${tag} | ${what} | not on the screen (${target.selector})`);
          rows.push({ tag, what, none: true });
          return false;
        }
        await pause(100);
        await tab.evaluate(`window.__ev.length = 0; window.__loaf.length = 0; "cleared"`);
        await pressAt(p[0], p[1]);
      }
      await pause(wait);
      const got = JSON.parse(await tab.evaluate(TAKE));
      const row = got ? { tag, what, ...got, slow: got.dur > limitMs } : { tag, what, dur: 0, quick: true };
      rows.push(row);
      console.log(got ? `${row.slow ? "SLOW" : "ok  "} ${tag} | ${what} | ${got.name} ${got.dur} ms | waited ${got.wait} | handlers ${got.run} | drawing ${got.paint} | frame ${got.frame} (render ${got.render}) | ${got.top}` : `ok   ${tag} | ${what} | under 16 ms`);
      return true;
    };
    const state = () => tab.evaluate(`document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`);

    // ---- the menu ----
    // FIRST=<selector>: another thing is pressed first (to tell the cost of the first press of a page from the cost of the first sheet); ONLY=menu ends before the walk
    if (process.env.FIRST) {
      await step(`first: ${process.env.FIRST}`, { selector: process.env.FIRST }, 2500);
      await step("first: the cross of the sheet", { selector: '[data-game="menu.back"]' });
    }
    await step("menu: open the settings", { selector: '[data-game="start.settings"]' });
    for (const id of ["icons.pixel", "buttons.frame", "time.night", "camera.third", "travel.portal", "cycle", "language.fr", "language.en"]) await step(`settings: ${id}`, { selector: `[data-setting="${id}"]` });
    await step("menu: the cross of the sheet", { selector: '[data-game="menu.back"]' });
    await step("menu: open the controls", { selector: '[data-game="pause.controls"]' });
    await step("menu: the cross of the sheet", { selector: '[data-game="menu.back"]' });
    await step("menu: open the hero (first time)", { selector: '[data-game="start.hero"]' }, 3500);
    await step("hero: girl", { selector: '[data-look="sex.girl"]' });
    await step("hero: open the list of the hair", { selector: '[data-part="drop-button"][data-look="hair"]' });
    await step("hero: a colour of the hair", { selector: '[data-part="drop-option"][aria-pressed="false"]' });
    await step("hero: a hairstyle", { selector: '[data-look="style.long"]' });
    await step("hero: a picture of the top", { selector: '[data-look="print.star"]' });
    await step("hero: done", { selector: '[data-game="look.done"]' });
    await step("menu: open the hero (again)", { selector: '[data-game="start.hero"]' }, 2500);
    await step("menu: the cross of the sheet", { selector: '[data-game="menu.back"]' });
    console.log(`    ${tag}: the browser's sound was made ${await tab.evaluate(`JSON.stringify(window.__audio ?? null)`)} (ms each time)`);
    if (process.env.ONLY === "menu") {
      await tab.close();
      continue;
    }
    // ---- into the walk ----
    await step("menu: play", { selector: '[data-game="start.play"], [data-game="start.continue"]' }, 14000);
    if (await tab.evaluate(`!!document.querySelector('[data-game="look.done"]')`)) await step("hero: done (a new game)", { selector: '[data-game="look.done"]' }, 8000);
    console.log(`    ${tag}: state ${await state()}`);
    await tab.shoot(`${OUT}inp-${run}-walk.png`);
    // ---- the walk ----
    await step("walk: a press on the picture of the world", { at: [Math.round(width * 0.62), Math.round(height * 0.5)] });
    if (phone) await step("walk: jump", { selector: '[data-slot="walk-pad"][data-part="jump"]' });
    else await step("walk: jump (the key)", { key: " ", code: "Space", vk: 32 });
    if (!(await step("walk: the button of action", { selector: '[data-walk="go"], [data-walk="sit"], [data-walk="open"]' })) && !phone) await step("walk: the key of action", { key: "e", code: "KeyE", vk: 69 });
    await step("walk: the circle (the quick menu)", { selector: '[data-game="hud.wheel"]' });
    console.log(`    ${tag}: state ${await state()}`);
    await step("wheel: the camera", { selector: '[data-wheel="action.view"]' });
    await step("walk: the circle again", { selector: '[data-game="hud.wheel"]' });
    await step("wheel: day and night", { selector: '[data-wheel="wheel.time"]' });
    console.log(`    ${tag}: state ${await state()}`);
    if ((await state()) !== "walk") await step("back to the walk (Escape)", { key: "Escape", code: "Escape", vk: 27 });
    await step("walk: pause", { selector: '[data-game="pause.button"]' });
    console.log(`    ${tag}: state ${await state()}; items ${await tab.evaluate(`[...document.querySelectorAll("[data-game]")].map((e) => e.dataset.game).join(" ")`)}`);
    await step("pause: open the settings", { selector: '[data-game="start.settings"], [data-game="pause.settings"]' });
    await step("pause: settings: time.day", { selector: '[data-setting="time.day"]' });
    await step("pause: settings: camera.first", { selector: '[data-setting="camera.first"]' });
    await step("pause: the cross of the sheet", { selector: '[data-game="menu.back"]' });
    await step("pause: continue", { selector: '[data-game="start.continue"], [data-game="pause.resume"]' });
    console.log(`    ${tag}: state ${await state()}`);
    await step("walk: the map", { selector: '[data-game="hud.map"]' }, 3500);
    console.log(`    ${tag}: state ${await state()}; items ${await tab.evaluate(`[...document.querySelectorAll("[data-game], [data-atlas]")].map((e) => e.dataset.game ?? e.dataset.atlas).slice(0, 30).join(" ")`)}`);
    await tab.shoot(`${OUT}inp-${run}-map.png`);
    await step("map: shut (Escape)", { key: "Escape", code: "Escape", vk: 27 }, 2500);
    console.log(`    ${tag}: state ${await state()}`);
    if (tab.lines.length) console.log(`${tag} the page said:\n  ${[...new Set(tab.lines)].slice(0, 8).join("\n  ")}`);
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log("\n| run | press | event | ms | waited | handlers | drawing |");
console.log("|---|---|---|---|---|---|---|");
for (const r of rows) console.log(r.none ? `| ${r.tag} | ${r.what} | not on the screen | | | | |` : r.quick ? `| ${r.tag} | ${r.what} | | under 16 | | | |` : `| ${r.tag} | ${r.what} | ${r.name} | ${r.slow ? `**${r.dur}**` : r.dur} | ${r.wait} | ${r.run} | ${r.paint} |`);
const slow = rows.filter((r) => r.slow);
console.log(`\n${slow.length} press(es) over the limit (100 ms on the desk, 200 ms on the phone)`);
