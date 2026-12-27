// the settings of the game on a phone: are they changed by a finger? a phone's screen (touch, a coarse pointer), the main menu, the page of the settings and of the hero; each
// control is pressed by a touch at its middle, and what stands under the finger, what changed and what the page threw are printed.
//   CDP_PORT=9395 node scripts/browser/phone-settings.mjs [site]        out: shots/phone-settings/        (site: default the dev server; a built page may be given)
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9395;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(400000, "phone-settings");
const OUT = new URL("../../shots/phone-settings/", import.meta.url).pathname + (process.env.PREFIX ?? "");
mkdirSync(OUT, { recursive: true });
const SITE = process.argv[2] ?? "/";
const SCREENS = (process.env.SCREENS ?? "844x390,780x360,667x375,740x320").split(",").map((s) => s.split("x").map(Number));

const at = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return JSON.stringify({ none: true });
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  const name = (n) => n ? (n.tagName + (n.dataset?.slot ? "." + n.dataset.slot : "") + (n.dataset?.part ? "/" + n.dataset.part : "") + (n.dataset?.game ? "#" + n.dataset.game : "") + (n.dataset?.setting ? "#" + n.dataset.setting : "")) : "none";
  return JSON.stringify({ x: Math.round(x), y: Math.round(y), w: Math.round(r.width), h: Math.round(r.height), hit: !!top && (el === top || el.contains(top)), over: name(top), pressed: el.getAttribute("aria-pressed") ?? el.getAttribute("aria-checked") ?? el.dataset.chosen ?? null, inView: y > 0 && y < innerHeight });
})()`;

const browser = await launchBrowser({ port: PORT });
let red = 0;
try {
  for (const [width, height] of SCREENS) {
    const tab = await openTab(width, height, { mobile: true });
    await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await tab.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" }).catch(() => {});
    await tab.goto(SITE, 4000);
    // each screen begins with nothing kept, so a press is always a change; SLOW=6 slows the processor as a phone's is slower
    await tab.evaluate(`localStorage.clear(); "cleared"`);
    await tab.goto(SITE, 7000);
    if (process.env.SLOW) await tab.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SLOW) });
    const tag = `${width}x${height}`;
    /** how long a press takes: from the finger down to the first frame after the page has answered it, in milliseconds (the page's own measure of the event) */
    await tab.evaluate(`(() => { window.__inp = []; new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__inp.push([e.name, Math.round(e.duration), Math.round(e.processingStart - e.startTime), Math.round(e.processingEnd - e.processingStart)]); }).observe({ type: "event", durationThreshold: 16, buffered: true }); return "watching"; })()`);
    const tap = async (selector, what) => {
      const before = JSON.parse(await tab.evaluate(at(selector)));
      if (before.none) {
        console.log(`RED ${tag} ${what}: no ${selector}`);
        red++;
        return null;
      }
      await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: before.x, y: before.y }] });
      await pause(70);
      await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await pause(900);
      const after = JSON.parse(await tab.evaluate(at(selector)));
      return { before, after };
    };
    const facts = await tab.evaluate(`JSON.stringify({ coarse: matchMedia("(pointer: coarse)").matches, hover: matchMedia("(hover: hover)").matches, screen: [screen.width, screen.height], inner: [innerWidth, innerHeight], state: document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? null, items: [...document.querySelectorAll("[data-game]")].map((e) => e.dataset.game).slice(0, 30) })`);
    console.log(`${tag}: ${facts}`);
    await tab.shoot(`${OUT}${tag}-menu.png`);
    const open = await tap('[data-game="start.settings"]', "open the settings");
    console.log(`${tag} settings item: ${JSON.stringify(open)}`);
    await tab.shoot(`${OUT}${tag}-settings.png`);
    const list = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll("[data-setting]")].map((e) => e.dataset.setting))`));
    console.log(`${tag} controls: ${list.join(" ")}`);
    for (const id of ["icons.pixel", "buttons.frame", "time.night", "camera.third", "travel.portal", "cycle"]) {
      if (!list.includes(id)) continue;
      const r = await tap(`[data-setting="${id}"]`, id);
      if (!r) continue;
      const ok = r.before.hit && r.before.pressed !== r.after.pressed;
      if (!ok) red++;
      const took = await tab.evaluate(`(() => { const all = window.__inp.splice(0); const worst = all.sort((a, b) => b[1] - a[1])[0]; return worst ? worst[0] + " " + worst[1] + " ms (waited " + worst[2] + ", handlers " + worst[3] + ")" : "no event over 16 ms"; })()`);
      console.log(`    ${tag} ${id}: the press took ${took}`);
      console.log(`${ok ? "ok " : "RED"} ${tag} ${id}: under the finger ${r.before.over}, hit ${r.before.hit}, in view ${r.before.inView}, ${r.before.w}x${r.before.h}, pressed ${r.before.pressed} -> ${r.after.pressed}`);
    }
    await tab.shoot(`${OUT}${tag}-changed.png`);
    console.log(`${tag} look of the page: ${await tab.evaluate(`JSON.stringify({ icons: document.querySelector('[data-slot="game-menu"][data-icons]')?.dataset.icons ?? null, buttons: document.querySelector('[data-slot="game-menu"][data-buttons]')?.dataset.buttons ?? null, stored: Object.keys(localStorage) })`)}`);
    // the hero: back, then the page of the hero and its first controls
    await tap('[data-game="menu.back"]', "back");
    const hero = await tap('[data-game="start.hero"]', "open the hero");
    console.log(`${tag} hero item: ${JSON.stringify(hero?.before)}`);
    await pause(2500);
    await tab.shoot(`${OUT}${tag}-hero.png`);
    const controls = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-game="hero"] button, [data-page="hero"] button')].slice(0, 40).map((b, i) => { b.dataset.probe = String(i); return (b.dataset.part ?? "") + ":" + (b.getAttribute("aria-label") ?? b.innerText.trim().slice(0, 14)) + ":" + (b.getAttribute("aria-pressed") ?? b.getAttribute("aria-expanded") ?? ""); }))`));
    console.log(`${tag} hero controls (${controls.length}): ${controls.join(" | ")}`);
    for (const i of [0, 1, 2, 5, 8]) {
      if (i >= controls.length) continue;
      const r = await tap(`[data-probe="${i}"]`, `hero control ${i}`);
      if (!r) continue;
      const now = await tab.evaluate(`(() => { const b = document.querySelector('[data-probe="${i}"]'); return b ? (b.getAttribute("aria-pressed") ?? b.getAttribute("aria-expanded") ?? "") : "gone"; })()`);
      const took = await tab.evaluate(`(() => { const all = window.__inp.splice(0); const worst = all.sort((a, b) => b[1] - a[1])[0]; return worst ? worst[0] + " " + worst[1] + " ms (waited " + worst[2] + ", handlers " + worst[3] + ")" : "no event over 16 ms"; })()`);
      console.log(`    ${tag} hero control ${i}: the press took ${took}`);
      console.log(`    ${tag} hero control ${i} (${controls[i].replace(/\s+/g, " ")}): under the finger ${r.before.over}, hit ${r.before.hit}, in view ${r.before.inView}, now ${now}`);
    }
    await tab.shoot(`${OUT}${tag}-hero-pressed.png`);
    if (tab.lines.length) console.log(`${tag} the page said:\n  ${[...new Set(tab.lines)].slice(0, 12).join("\n  ")}`);
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `${red} red` : "all ok");
