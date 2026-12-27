// three checks of the game on a phone (27.12.2026), each a part:
//   debug   the plate of diagnostics (?debug=1): a few settings and a part of the hero are pressed by a finger with the plate shut, then the plate is opened; its text is printed
//   notch   a screen with cut-outs (the safe area is set as an iPhone held across has it): the main menu, a sheet, the walk; where the buttons of the corners stand is printed
//   home    a browser with no full screen (Safari on the iPhone): the settings in four languages; the setting of the full screen is not there and the line about the home screen is
//   CDP_PORT=9395 PARTS=debug,notch,home node scripts/browser/phone-debug.mjs [site]        out: shots/phone-fixes/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9395;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(540000, "phone-debug");
const OUT = new URL("../../shots/phone-fixes/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SITE = process.argv[2] ?? "/";
const PARTS = (process.env.PARTS ?? "debug,notch,home").split(",");
const withDebug = SITE.includes("?") ? `${SITE}&debug=1` : `${SITE}?debug=1`;
/** the cut-outs of an iPhone held across: the notch at the left, the same room at the right, the bar of the system at the foot */
const INSETS = { top: 0, left: 47, right: 47, bottom: 21 };

const browser = await launchBrowser({ port: PORT });
let red = 0;
const bad = (line) => {
  red++;
  console.log(`RED ${line}`);
};
try {
  const phone = async (width, height, { lang = "en", before = null, site = SITE } = {}) => {
    const tab = await openTab(width, height, { mobile: true });
    await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await tab.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" }).catch(() => {});
    if (before) await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: before });
    await tab.goto(site, 4000);
    await tab.evaluate(`localStorage.clear(); localStorage.setItem("kids_state", JSON.stringify({ version: 1, settings: { lang: ${JSON.stringify(lang)}, reducedMotion: null }, progress: {} })); "set"`);
    await tab.goto(site, 7000);
    const tap = async (selector, wait = 600) => {
      const p = JSON.parse(await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "null"; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); return JSON.stringify({ x, y, hit: !!top && (el === top || el.contains(top)) }); })()`));
      if (!p) return bad(`no ${selector}`), null;
      await pause(120);
      await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
      await pause(70);
      await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await pause(wait);
      return p;
    };
    return { tab, tap };
  };

  if (PARTS.includes("debug")) {
    const { tab, tap } = await phone(844, 390, { site: withDebug });
    const shut = JSON.parse(await tab.evaluate(`(() => { const p = document.querySelector('[data-slot="debug-plate"]'); const b = p?.querySelector('[data-part="toggle"]')?.getBoundingClientRect(); return JSON.stringify({ plate: !!p, open: p?.hasAttribute("data-open") ?? null, button: b ? [b.left, b.top, b.width, b.height].map(Math.round) : null }); })()`));
    console.log(`debug: the plate is ${shut.plate ? "there" : "NOT THERE"}, open ${shut.open}, its button at ${shut.button}`);
    if (!shut.plate) bad("debug: no plate");
    await tab.shoot(`${OUT}debug-844x390-shut.png`);
    await tap('[data-game="start.settings"]');
    for (const id of ["icons.pixel", "buttons.frame", "time.night", "cycle"]) {
      const p = await tap(`[data-setting="${id}"]`);
      if (!p?.hit) bad(`debug: ${id} is not under the finger with the plate shut`);
    }
    await tab.shoot(`${OUT}debug-844x390-settings.png`);
    await tap('[data-game="menu.back"]');
    await tap('[data-game="start.hero"]', 3000);
    await tap('[data-look="sex.girl"]');
    await tap('[data-look="style.long"]');
    // a press that changes nothing: the title of the sheet
    await tap('[data-page="hero"] > [data-part="title"]');
    await tap('[data-slot="debug-plate"] [data-part="toggle"]', 1500);
    await tab.shoot(`${OUT}debug-844x390.png`);
    const text = await tab.evaluate(`document.querySelector('[data-slot="debug-plate"] [data-part="text"]')?.textContent ?? "NO TEXT"`);
    console.log(`debug: the text of the plate:\n${text}`);
    const style = JSON.parse(await tab.evaluate(`(() => { const t = document.querySelector('[data-slot="debug-plate"] [data-part="text"]'); const s = t ? getComputedStyle(t) : null; return JSON.stringify({ select: s?.userSelect ?? s?.webkitUserSelect ?? null, scrolls: t ? t.scrollHeight > t.clientHeight : null }); })()`));
    console.log(`debug: the text can be selected: ${style.select}; it scrolls inside the plate: ${style.scrolls}`);
    for (const need of ["browser:", "screen:", "pointer:", "full screen:", "graphics:", "sound:", "storage:", "bus failures", "window errors", "last presses", "safe area", "setting=buttons.frame", "look=sex.girl"]) if (!text.includes(need)) bad(`debug: the text has no "${need}"`);
    // the plate is scrolled to its end, where the presses are
    await tab.evaluate(`(() => { const t = document.querySelector('[data-slot="debug-plate"] [data-part="text"]'); t.scrollTop = t.scrollHeight; return "scrolled"; })()`);
    await pause(300);
    await tab.shoot(`${OUT}debug-844x390-presses.png`);
    // shut again: the game under it is pressed as before
    await tap('[data-slot="debug-plate"] [data-part="toggle"]');
    const again = await tap('[data-look="sex.boy"]');
    const pressed = await tab.evaluate(`document.querySelector('[data-look="sex.boy"]')?.getAttribute("aria-pressed")`);
    console.log(`${again?.hit && pressed === "true" ? "ok " : "RED"} debug: with the plate shut again the hero's "boy" is under the finger and pressed (${pressed})`);
    if (!again?.hit || pressed !== "true") bad("debug: the game under the shut plate");
    if (tab.lines.length) console.log(`debug: the page said:\n  ${[...new Set(tab.lines)].slice(0, 8).join("\n  ")}`);
    await tab.close();
    // a page that did not ask has no plate
    const plain = await phone(844, 390);
    const none = await plain.tab.evaluate(`sessionStorage.removeItem("kids_debug"); !document.querySelector('[data-slot="debug-plate"]')`);
    console.log(`${none ? "ok " : "RED"} debug: a page opened without ?debug=1 has ${none ? "no plate" : "A PLATE"}`);
    if (!none) bad("debug: a plate on a page that did not ask");
    await plain.tab.close();
  }

  if (PARTS.includes("notch")) {
    const { tab, tap } = await phone(844, 390);
    const set = await tab.send("Emulation.setSafeAreaInsetsOverride", { insets: INSETS });
    const applied = !set.error;
    await pause(600);
    const env = await tab.evaluate(`(() => { const s = document.createElement("span"); s.setAttribute("style", "position:fixed;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"); document.body.append(s); const c = getComputedStyle(s); const out = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].join(" "); s.remove(); return out; })()`);
    console.log(`notch: the browser took the cut-outs: ${applied ? "yes" : `NO (${JSON.stringify(set.error)})`}; the page reads env(safe-area-inset-*) as ${env} (top right bottom left)`);
    if (!applied) bad("notch: the cut-outs could not be set in this browser");
    // the cut-outs drawn over the picture, for the eye: the notch at the left, the bar at the foot
    const draw = `(() => { document.querySelectorAll("[data-notch]").forEach((n) => n.remove()); const mk = (css) => { const d = document.createElement("div"); d.setAttribute("data-notch", ""); d.setAttribute("style", "position:fixed;z-index:999;pointer-events:none;background:rgba(255,40,40,0.35);" + css); document.body.append(d); }; mk("left:0;top:0;bottom:0;width:${INSETS.left}px"); mk("right:0;top:0;bottom:0;width:${INSETS.right}px"); mk("left:0;right:0;bottom:0;height:${INSETS.bottom}px"); return "drawn"; })()`;
    const boxes = (selectors) => tab.evaluate(`JSON.stringify(Object.fromEntries(${JSON.stringify(selectors)}.map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return [s, r ? { left: Math.round(r.left), right: Math.round(innerWidth - r.right), top: Math.round(r.top), bottom: Math.round(innerHeight - r.bottom) } : null]; })))`);
    const judge = (where, text) => {
      for (const [sel, b] of Object.entries(JSON.parse(text))) {
        if (!b) {
          console.log(`    notch ${where}: ${sel} is not on the screen`);
          continue;
        }
        const clear = b.left >= INSETS.left && b.right >= INSETS.right && b.bottom >= INSETS.bottom && b.top >= INSETS.top;
        console.log(`${clear ? "ok " : "RED"} notch ${where}: ${sel} is ${b.left} from the left, ${b.right} from the right, ${b.top} from the top, ${b.bottom} from the foot (the cut-outs: ${INSETS.left}, ${INSETS.right}, ${INSETS.top}, ${INSETS.bottom})`);
        if (!clear && applied) bad(`notch ${where}: ${sel}`);
      }
    };
    judge("menu", await boxes(['[data-game="start"] > [data-part="title"]', '[data-game="start.play"], [data-game="start.continue"]', '[data-game="start.settings"]', '[data-game="start.saves"]']));
    await tab.evaluate(draw);
    await tab.shoot(`${OUT}notch-844x390-menu.png`);
    await tap('[data-game="start.settings"]');
    judge("settings", await boxes(['[data-part="book"][data-kind="sheet"]', '[data-game="menu.back"]', '[data-setting="camera.third"]']));
    await tab.shoot(`${OUT}notch-844x390-settings.png`);
    await tap('[data-game="menu.back"]');
    await tap('[data-game="start.hero"]', 3000);
    judge("hero", await boxes(['[data-part="book"][data-kind="sheet"]', '[data-game="menu.back"]', '[data-look="sex.girl"]']));
    await tab.shoot(`${OUT}notch-844x390-hero.png`);
    await tap('[data-game="menu.back"]');
    await tap('[data-game="start.play"], [data-game="start.continue"]', 12000);
    // a new game opens the editor of the hero first: "done" goes into the walk
    if (await tab.evaluate(`!!document.querySelector('[data-game="look.done"]')`)) await tap('[data-game="look.done"]', 6000);
    console.log(`notch walk: state ${await tab.evaluate(`document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`)}`);
    judge("walk", await boxes(['[data-game="pause.button"]', '[data-game="hud.map"]', '[data-game="hud.wheel"]', '[data-slot="mini-map"][data-part="root"]', '[data-slot="walk-pad"][data-part="stick"]', '[data-slot="walk-pad"][data-part="jump"]']));
    await tab.evaluate(draw);
    await tab.shoot(`${OUT}notch-844x390-walk.png`);
    if (tab.lines.length) console.log(`notch: the page said:\n  ${[...new Set(tab.lines)].slice(0, 8).join("\n  ")}`);
    await tab.close();
  }

  if (PARTS.includes("home")) {
    // Safari on the iPhone: no way for a page to fill the screen
    const NO_FULL = `Object.defineProperty(Document.prototype, "fullscreenEnabled", { configurable: true, get: () => false });`;
    for (const lang of ["en", "ru", "fr", "ko"]) {
      const { tab, tap } = await phone(844, 390, { lang, before: NO_FULL });
      await tap('[data-game="start.settings"]');
      const got = JSON.parse(await tab.evaluate(`(() => { const note = document.querySelector('[data-setting-note="fullscreen"]'); note?.scrollIntoView({ block: "center" }); const r = note?.getBoundingClientRect(); const page = document.querySelector('[data-page="settings"]')?.getBoundingClientRect(); return JSON.stringify({ api: document.fullscreenEnabled, toggle: !!document.querySelector('[data-setting="fullscreen"]'), note: note?.textContent ?? null, lines: note ? Math.round(r.height / parseFloat(getComputedStyle(note).lineHeight || "22")) : 0, inside: note && page ? r.left >= page.left && r.right <= page.right : false, dash: /[\\u2013\\u2014]/.test(note?.textContent ?? "") }); })()`));
      await pause(300);
      await tab.shoot(`${OUT}home-844x390-${lang}.png`);
      const ok = got.api === false && !got.toggle && !!got.note && got.inside && !got.dash;
      console.log(`${ok ? "ok " : "RED"} home ${lang}: the browser fills the screen: ${got.api}; the setting of the full screen is ${got.toggle ? "SHOWN" : "not shown"}; the line: "${got.note}" (${got.lines} line(s), inside the sheet ${got.inside})`);
      if (!ok) bad(`home ${lang}`);
      await tab.close();
    }
    // a browser that can fill the screen keeps its setting and has no such line
    const { tab, tap } = await phone(844, 390);
    await tap('[data-game="start.settings"]');
    const got = JSON.parse(await tab.evaluate(`JSON.stringify({ api: document.fullscreenEnabled, toggle: !!document.querySelector('[data-setting="fullscreen"]'), note: !!document.querySelector('[data-setting-note="fullscreen"]') })`));
    const ok = got.api ? got.toggle && !got.note : true;
    console.log(`${ok ? "ok " : "RED"} home: a browser that fills the screen (${got.api}): the setting is ${got.toggle ? "shown" : "not shown"}, the line is ${got.note ? "SHOWN" : "not shown"}`);
    if (!ok) bad("home: a browser with the full screen");
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `${red} red` : "all ok");
