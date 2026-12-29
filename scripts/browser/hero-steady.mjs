// the editor of the hero stands still: node scripts/browser/hero-steady.mjs        (SIZE=1280x800, LANGS=ru,en,fr,ko, SHOOT=1)
// every choice there is is made, one after another, and after each the places and sizes of the window of the hero, its canvas and every button and card are compared with those before it:
// nothing may move by more than half a pixel. the hero itself is looked at too: its picture may not be empty at any frame after a choice.
// starts its own headless shell by the common rules (browser.mjs), needs the dev server on :1273. frames: shots/hero/steady-*.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(170000, "hero-steady");
const OUT = new URL("../../shots/hero/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const [W, H] = (process.env.SIZE ?? "1280x800").split("x").map(Number);
const browser = await launchBrowser({ port: PORT });
let red = 0;
try {
  const tab = await openTab(W, H, { mobile: W < 1000 });
  // the picture of the hero is kept after it is drawn, so it can be read at any moment
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `{ const made = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, more) { return made.call(this, kind, String(kind).startsWith("webgl") ? { ...more, preserveDrawingBuffer: true } : more); }; }` });
  const langs = (process.env.LANGS ?? "ru").split(",");
  // (the dev server loads the page anew when any file of the project is saved, by another window too: the language is then gone through again, three times at most)
  let again = 3;
  for (let at = 0; at < langs.length; at++) {
    const lang = langs[at];
    await tab.goto("/castle", 1000);
    await tab.evaluate(`localStorage.clear(); localStorage.setItem("kids_state", JSON.stringify({ version: 1, settings: { lang: "${lang}" }, progress: {} })); "ok"`);
    await tab.goto("/castle", 1500);
    const until = async (what) => {
      for (let t = 0; t < 30000; t += 200) {
        if (await tab.evaluate(`!!(${what})`).catch(() => false)) return;
        await pause(200);
      }
    };
    await until(`document.querySelector('[data-game="start.hero"]')`);
    for (let n = 0; n < 8 && !(await tab.evaluate(`!!document.querySelector('[data-page="hero"] canvas')`)); n++) {
      await tab.evaluate(`document.querySelector('[data-game="start.hero"]')?.click(); "ok"`);
      await pause(800);
    }
    await pause(1500);
    const told = await tab
      .evaluate(`(async () => {
        const page = document.querySelector('[data-page="hero"]');
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        const places = () => Object.fromEntries([...page.querySelectorAll('[data-part="look-preview"], canvas, [data-part="drop-button"], [data-part="card"], [data-part="option"], [data-game="look.done"]')].map((el, n) => {
          const r = el.getBoundingClientRect();
          return [(el.dataset.look ?? el.dataset.game ?? el.dataset.part ?? el.tagName) + (el.dataset.look ? "" : "#" + n), [r.left, r.top + page.scrollTop * (el.closest('[data-part="look-preview"], [data-game="look.done"]') && page.clientWidth > 560 ? 0 : 1), r.width, r.height]];
        }));
        const canvas = page.querySelector("canvas");
        const small = Object.assign(document.createElement("canvas"), { width: 40, height: 80 });
        const pen = small.getContext("2d", { willReadFrequently: true });
        const full = () => { pen.clearRect(0, 0, 40, 80); pen.drawImage(canvas, 0, 0, 40, 80); const d = pen.getImageData(0, 0, 40, 80).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 60) n++; return n; };
        const moved = [];
        let made = 0, least = Infinity, most = 0;
        let before = places();
        const compare = (what) => {
          const now = places();
          for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
            const [a, b] = [before[key], now[key]];
            if (!a || !b) moved.push(what + ": " + key + (a ? " is gone" : " has come"));
            else if (a.some((v, k) => Math.abs(v - b[k]) > 0.5)) moved.push(what + ": " + key + " " + a.map((v) => Math.round(v)) + " > " + b.map((v) => Math.round(v)));
          }
          before = now;
        };
        const choose = async (el, what) => {
          el.click();
          made++;
          for (let n = 0; n < 4; n++) {
            await frame();
            const n1 = full();
            least = Math.min(least, n1);
            most = Math.max(most, n1);
          }
          compare(what);
        };
        // with a picture and a beard first, so every list can be opened; then all of it, the empty choices too
        const lists = ["beard", "moustache", "beardLength", "hair", "skin", "top", "trousers", "ink", "beardColour", "beard"];
        for (const print of [...page.querySelectorAll('[data-look^="print."]')]) await choose(print, print.dataset.look);
        for (const style of [...page.querySelectorAll('[data-look^="style."], [data-look^="sex."]')]) await choose(style, style.dataset.look);
        page.querySelector('[data-look="print.star"]').click();
        await frame();
        for (const part of lists) {
          const button = page.querySelector('[data-look="' + part + '"]');
          button.click(); await frame();
          const ids = [...page.querySelectorAll('[data-part="drop-option"]')].map((o) => o.dataset.look);
          button.click(); await frame();
          for (const id of [...ids.slice(1), ids[0], ids[1]]) {
            page.querySelector('[data-look="' + part + '"]').click(); await frame();
            const option = page.querySelector('[data-look="' + id + '"]');
            if (option) await choose(option, id); else moved.push("no option " + id);
          }
        }
        // the choices scrolled to their end and back: beside them the window of the hero and "done" stand still (over them, on a phone held upright, the title scrolls away)
        if (page.clientWidth > 560) {
          const still = () => ["look-preview"].map((p) => page.querySelector('[data-part="' + p + '"]')).concat(page.querySelector('[data-game="look.done"]')).map((el) => Math.round(el.getBoundingClientRect().top));
          const told = [];
          for (const top of [0, 40, page.scrollHeight, 0]) { page.scrollTop = top; await frame(); told.push(still().join("/")); }
          if (new Set(told).size > 1) moved.push("scrolled: " + told.join(" > "));
        }
        const tall = [...page.querySelectorAll('[data-part="drop-button"]')].map((b) => Math.round(b.getBoundingClientRect().height));
        const p = page.querySelector('[data-part="look-preview"]').getBoundingClientRect();
        return JSON.stringify({ made, moved, tall, least, most, preview: [p.width, p.height].map(Math.round), room: [page.clientHeight, page.scrollHeight] });
      })()`)
      .catch(() => undefined);
    if (!told) {
      if (again-- <= 0) throw new Error("the page is loaded anew again and again");
      console.log(`... ${lang}: the page was loaded anew in the middle, once more`);
      at--;
      continue;
    }
    const found = JSON.parse(told);
    if (!(found.least > 100)) found.moved.push(`the picture of the hero was empty: ${found.least}`);
    if (found.moved.length) red++;
    console.log(`${found.moved.length ? "RED" : "ok "} ${lang} ${W}x${H}: ${found.made} choices, moved ${found.moved.length}; the window ${found.preview.join("x")}, the sheet ${found.room.join(" of ")}, buttons ${found.tall.join(",")}, the hero ${found.least} to ${found.most}`);
    for (const line of found.moved.slice(0, 14)) console.log(`    ${line}`);
    await tab.shoot(`${OUT}steady-${lang}-w${W}x${H}.png`);
  }
  await tab.close();
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
