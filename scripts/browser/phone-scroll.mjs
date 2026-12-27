// the sheets of the menu on a phone: does a finger drawn up over a sheet scroll it? the settings and the hero, on the start screen and over the walk (the pause).
//   CDP_PORT=9395 node scripts/browser/phone-scroll.mjs        out: shots/phone-settings/scroll-*.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9395;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(400000, "phone-scroll");
const OUT = new URL("../../shots/phone-settings/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const scrollers = `JSON.stringify([...document.querySelectorAll('[data-slot="game-menu"]')].filter((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => ({ part: e.dataset.part, game: e.dataset.game ?? e.dataset.page ?? "", top: Math.round(e.scrollTop), high: e.clientHeight, all: e.scrollHeight, box: (({ left, top, width, height }) => [left, top, width, height].map(Math.round))(e.getBoundingClientRect()) })))`;
const under = (x, y) => `(() => { const chain = []; let n = document.elementFromPoint(${x}, ${y}); while (n && chain.length < 7) { const s = getComputedStyle(n); chain.push(n.tagName + (n.dataset?.slot ? "." + n.dataset.slot : "") + (n.dataset?.part ? "/" + n.dataset.part : "") + " ta=" + s.touchAction + " oy=" + s.overflowY); n = n.parentElement; } return chain.join("  <  "); })()`;

const browser = await launchBrowser({ port: PORT });
try {
  for (const [width, height] of [[844, 390], [667, 331]]) {
    for (const where of ["start", "pause"]) {
      const tab = await openTab(width, height, { mobile: true });
      await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      // the site may be given (a built page): default the server of development
      await tab.goto(process.argv[2] ?? "/", 7000);
      const tag = `${width}x${height} ${where}`;
      const tap = async (selector) => {
        const p = JSON.parse(await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "null"; const r = el.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`));
        if (!p) return console.log(`RED ${tag}: no ${selector}`), false;
        await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p[0], y: p[1] }] });
        await pause(60);
        await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await pause(1200);
        return true;
      };
      const drag = async (x, y0, y1) => {
        await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
        for (let k = 1; k <= 10; k++) {
          await tab.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + ((y1 - y0) * k) / 10 }] });
          await pause(24);
        }
        await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await pause(900);
      };
      if (where === "pause") {
        await tap('[data-game="start.play"]');
        await pause(9000);
        await tap('[data-game="pause.button"]');
        console.log(`${tag}: state ${await tab.evaluate(`document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`)}, items ${await tab.evaluate(`[...document.querySelectorAll("[data-game]")].map((e) => e.dataset.game).join(" ")`)}`);
      }
      for (const page of ["settings", "hero"]) {
        if (!(await tap(`[data-game="start.${page}"]`))) continue;
        await pause(page === "hero" ? 2500 : 300);
        const before = await tab.evaluate(scrollers);
        const list = JSON.parse(before);
        const s = list[0];
        if (!s) {
          console.log(`RED ${tag} ${page}: nothing scrolls here ${before}`);
        } else {
          // a finger drawn up at three places across the sheet: left, middle, right
          for (const fx of [0.2, 0.5, 0.85]) {
            const x = Math.round(s.box[0] + s.box[2] * fx);
            const y0 = Math.round(s.box[1] + s.box[3] * 0.8);
            const y1 = Math.round(s.box[1] + s.box[3] * 0.25);
            const was = JSON.parse(await tab.evaluate(scrollers))[0]?.top ?? -1;
            const chain = await tab.evaluate(under(x, y0));
            await drag(x, y0, y1);
            const now = JSON.parse(await tab.evaluate(scrollers))[0]?.top ?? -1;
            console.log(`${now > was ? "ok " : "RED"} ${tag} ${page}: finger up at x ${x} (${y0} -> ${y1}): scroll ${was} -> ${now} of ${s.all - s.high}; under the finger: ${chain}`);
            await drag(x, y1, y0);
          }
        }
        await tab.shoot(`${OUT}scroll-${width}-${where}-${page}.png`);
        await tap('[data-game="menu.back"]');
      }
      if (tab.lines.length) console.log(`${tag} the page said: ${[...new Set(tab.lines)].slice(0, 6).join(" | ")}`);
      await tab.close();
    }
  }
} finally {
  await browser.stop();
}
