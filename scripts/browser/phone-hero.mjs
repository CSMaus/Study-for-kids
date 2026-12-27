// the editor of the hero on a small phone held across: is every control under the finger, and does a colour chosen by a finger change the hero? a phone's screen (touch), the start
// screen, the sheet of the hero. part "press": every control of the editor (the name, girl / boy / another, the lists, the cards, "done") is scrolled to, the thing under the finger at
// its middle is named, and it is pressed by a touch. part "drop": each list is opened by a touch, a colour is chosen by a touch, and the picture of the hero is compared before and after.
//   CDP_PORT=9395 node scripts/browser/phone-hero.mjs [site]        out: shots/phone-fixes/hero-*.png
//   SCREENS=667x375,640x360,568x320,667x331 (part press)   DROPS=844x390,667x375 (part drop)   PARTS=press,drop
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9395;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(540000, "phone-hero");
const OUT = new URL("../../shots/phone-fixes/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SITE = process.argv[2] ?? "/";
const sizes = (text) => text.split(",").filter(Boolean).map((s) => s.split("x").map(Number));
const SCREENS = sizes(process.env.SCREENS ?? "667x375,640x360,568x320,667x331");
const DROPS = sizes(process.env.DROPS ?? "844x390,667x375");
const PARTS = (process.env.PARTS ?? "press,drop").split(",");

const NAME = `(n) => n ? (n.tagName + (n.dataset?.slot ? "." + n.dataset.slot : "") + (n.dataset?.part ? "/" + n.dataset.part : "") + (n.dataset?.look ? "#" + n.dataset.look : "") + (n.dataset?.game ? "#" + n.dataset.game : "")) : "none"`;
/** the control is scrolled to the middle of its sheet; where its middle is, and what the page has under that point */
const at = (selector) => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el) return JSON.stringify({ none: true });
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  const name = ${NAME};
  return JSON.stringify({ x: Math.round(x), y: Math.round(y), w: Math.round(r.width), h: Math.round(r.height), hit: !!top && (el === top || el.contains(top)), over: name(top), is: name(el),
    pressed: el.getAttribute("aria-pressed"), open: el.getAttribute("aria-expanded"), focused: document.activeElement === el, inView: y > 0 && y < innerHeight && x > 0 && x < innerWidth });
})()`;

const browser = await launchBrowser({ port: PORT });
let red = 0;
const bad = (line) => {
  red++;
  console.log(`RED ${line}`);
};
try {
  const open = async (width, height) => {
    const tab = await openTab(width, height, { mobile: true });
    await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await tab.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" }).catch(() => {});
    await tab.goto(SITE, 4000);
    await tab.evaluate(`localStorage.clear(); "cleared"`);
    await tab.goto(SITE, 7000);
    const touch = async (x, y, wait = 500) => {
      await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await pause(70);
      await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await pause(wait);
    };
    const tap = async (selector, wait = 500) => {
      const before = JSON.parse(await tab.evaluate(at(selector)));
      if (before.none) return null;
      await pause(120);
      await touch(before.x, before.y, wait);
      return before;
    };
    await tap('[data-game="start.hero"]', 3000);
    return { tab, tap, touch };
  };

  if (PARTS.includes("press")) {
    for (const [width, height] of SCREENS) {
      const tag = `${width}x${height}`;
      const { tab, tap } = await open(width, height);
      const lay = JSON.parse(await tab.evaluate(`(() => {
        const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].map(Math.round) : null; };
        return JSON.stringify({ sheet: box('[data-part="book"][data-kind="sheet"]'), preview: box('[data-part="look-preview"]'), choices: box('[data-part="look-choices"]'), page: box('[data-page="hero"]') });
      })()`));
      const share = lay.sheet && lay.preview ? lay.preview[2] / lay.sheet[2] : 1;
      const side = lay.preview && lay.choices && lay.preview[0] + lay.preview[2] <= lay.choices[0] + 1;
      console.log(`${tag}: sheet ${lay.sheet}, picture ${lay.preview} (${Math.round(share * 100)} % of the sheet, ${side ? "at the side of the choices" : "OVER the choices"})`);
      if (!side || share > 0.3) bad(`${tag}: the picture is not a narrow window at the side`);
      await tab.shoot(`${OUT}hero-${tag}.png`);
      // every control of the editor, numbered in its order; the lists are shut, so the buttons are those that are always there
      const controls = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-page="hero"] :is(button, input), [data-game="menu.back"]')].map((b, i) => { b.dataset.probe = String(i); return { kind: b.tagName === "INPUT" ? "field" : (b.dataset.part ?? b.dataset.game ?? ""), look: b.dataset.look ?? b.dataset.game ?? "" }; }))`));
      console.log(`${tag}: ${controls.length} controls`);
      const done = controls.findIndex((c) => c.look === "look.done");
      const back = controls.findIndex((c) => c.look === "menu.back");
      // "done" and the cross shut the sheet: the cross is only looked at, "done" is pressed last
      const order = controls.map((_, i) => i).filter((i) => i !== done && i !== back);
      let okCount = 0;
      for (const i of order) {
        const c = controls[i];
        const sel = `[data-probe="${i}"]`;
        const before = await tap(sel);
        if (!before) {
          // a control that went with a choice (the colour of the beard when the beard is taken off) is no failure
          console.log(`    ${tag} ${c.look}: gone from the sheet`);
          continue;
        }
        const after = JSON.parse(await tab.evaluate(at(sel)));
        let worked = false;
        if (after.none) worked = false;
        else if (c.kind === "field") worked = after.focused;
        else if (c.kind === "drop-button") worked = after.open === "true";
        else worked = after.pressed === "true";
        const ok = before.hit && before.inView && worked;
        if (ok) okCount++;
        else bad(`${tag} ${c.look}: under the finger ${before.over}, hit ${before.hit}, in view ${before.inView}, worked ${worked}`);
        console.log(`${ok ? "ok " : "RED"} ${tag} ${c.kind} ${c.look} at ${before.x},${before.y} ${before.w}x${before.h}: under the finger ${before.over}${before.hit ? " (the control itself)" : ""}; ${c.kind === "field" ? `focused ${after.focused}` : c.kind === "drop-button" ? `list open ${before.open} -> ${after.open}` : `pressed ${before.pressed} -> ${after.pressed}`}`);
        if (c.kind === "drop-button" && after.open === "true") {
          // the list is shut again by a second touch of its button
          const again = await tap(sel);
          const shut = JSON.parse(await tab.evaluate(at(sel)));
          if (!again?.hit || shut.open !== "false") bad(`${tag} ${c.look}: the second touch did not shut the list (${shut.open}), under the finger ${again?.over}`);
        }
        if (c.kind === "field") await tab.evaluate(`document.activeElement?.blur(); "blurred"`);
      }
      // the cross: under the finger at its middle?
      const cross = JSON.parse(await tab.evaluate(at(`[data-probe="${back}"]`)));
      console.log(`${cross.hit ? "ok " : "RED"} ${tag} the cross at ${cross.x},${cross.y}: under the finger ${cross.over}`);
      if (!cross.hit) bad(`${tag}: the cross is under ${cross.over}`);
      await tab.shoot(`${OUT}hero-${tag}-pressed.png`);
      // "done": the sheet goes
      const d = await tap(`[data-probe="${done}"]`, 900);
      await tab.shoot(`${OUT}hero-${tag}-done-pressed.png`);
      const gone = await tab.evaluate(`!document.querySelector('[data-page="hero"]')`);
      console.log(`${d?.hit && gone ? "ok " : "RED"} ${tag} done at ${d?.x},${d?.y} ${d?.w}x${d?.h}: under the finger ${d?.over}; the sheet is ${gone ? "gone" : "still there"}`);
      if (!d?.hit || !gone) bad(`${tag}: done`);
      else okCount++;
      console.log(`${tag}: ${okCount} of ${order.length + 1} controls pressed by a touch at their middle`);
      if (tab.lines.length) console.log(`${tag} the page said:\n  ${[...new Set(tab.lines)].slice(0, 8).join("\n  ")}`);
      await tab.close();
    }
  }

  if (PARTS.includes("drop")) {
    for (const [width, height] of DROPS) {
      const tag = `${width}x${height}`;
      const { tab, tap } = await open(width, height);
      // the order in which the page hears a touch: kept from the finger down to the click
      await tab.evaluate(`(() => {
        const name = ${NAME};
        window.__order = [];
        for (const type of ["pointerdown", "touchstart", "pointerup", "touchend", "pointercancel", "mousedown", "focusout", "focusin", "mouseup", "click"])
          document.addEventListener(type, (e) => window.__order.push(type + ":" + name(e.target).replace(/^[A-Z]+\\.game-menu\\//, "")), true);
        return "listening";
      })()`);
      /** the picture of the hero as the screen shows it; `differ` counts the points of two pictures that are not alike */
      const picture = async () => {
        // the sheet is scrolled back to its top, so the two pictures show the same part of the window of the hero: the part of it the sheet shows
        const r = JSON.parse(await tab.evaluate(`(() => { const page = document.querySelector('[data-page="hero"]'); page.scrollTop = 0; const r = document.querySelector('[data-part="look-preview"]').getBoundingClientRect(); const s = page.getBoundingClientRect(); const top = Math.max(r.top, s.top), bottom = Math.min(r.bottom, s.bottom); return JSON.stringify({ x: Math.round(r.left), y: Math.round(top), width: Math.round(r.width), height: Math.round(bottom - top) }); })()`));
        await pause(350);
        const s = await tab.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
        return s.result.data;
      };
      const differ = (a, b) => tab.evaluate(`(async () => {
        const read = async (data) => { const bitmap = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob()); const c = new OffscreenCanvas(bitmap.width, bitmap.height); const g = c.getContext("2d"); g.drawImage(bitmap, 0, 0); return g.getImageData(0, 0, bitmap.width, bitmap.height); };
        const [p, q] = [await read(${JSON.stringify(a)}), await read(${JSON.stringify(b)})];
        if (p.width !== q.width || p.height !== q.height) return -1;
        let n = 0;
        for (let i = 0; i < p.data.length; i += 4) if (Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]) > 36) n++;
        return n;
      })()`);
      const drops = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-page="hero"] [data-part="drop-button"]')].map((b) => b.dataset.look))`));
      console.log(`${tag}: the lists ${drops.join(" ")}`);
      // the same picture taken twice: how many points differ when nothing was changed
      const still = await differ(await picture(), await picture());
      console.log(`${tag}: nothing changed: ${still} points of the picture differ`);
      for (const part of drops) {
        const button = `[data-part="drop-button"][data-look="${part}"]`;
        const was = await picture();
        const nameWas = await tab.evaluate(`document.querySelector(${JSON.stringify(button)})?.querySelector('[data-part="drop-name"]')?.textContent ?? null`);
        const opened = await tap(button);
        const state = JSON.parse(await tab.evaluate(at(button)));
        if (!opened?.hit || state.open !== "true") {
          bad(`${tag} ${part}: the list did not open (under the finger ${opened?.over}, open ${state.open})`);
          continue;
        }
        if (part === drops[0]) await tab.shoot(`${OUT}drop-${tag}-open.png`);
        // a colour that is not the chosen one: the last of the list
        const options = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-part="drop-option"]')].filter((o) => o.getAttribute("aria-pressed") !== "true").map((o) => o.dataset.look))`));
        // the list has moved the sheet to show itself: the option pressed is the last one that is whole in the sheet where it stands, with no more scrolling. when the list is taller
        // than the sheet its last colours are scrolled to by a finger; here the sheet is scrolled for the option (SCROLLED) only when none but the chosen one is in sight
        const seenOptions = JSON.parse(await tab.evaluate(`(() => { const s = document.querySelector('[data-page="hero"]').getBoundingClientRect(); return JSON.stringify([...document.querySelectorAll('[data-part="drop-option"]')].filter((o) => { const r = o.getBoundingClientRect(); return o.getAttribute("aria-pressed") !== "true" && r.top >= s.top && r.bottom <= s.bottom && r.bottom <= innerHeight; }).map((o) => o.dataset.look)); })()`));
        const pick = seenOptions.length ? seenOptions[seenOptions.length - 1] : options[options.length - 1];
        console.log(`    ${tag} ${part}: ${options.length + 1} options, ${seenOptions.length} unchosen ones whole in the sheet${seenOptions.length ? "" : " (SCROLLED to one)"}`);
        const p = JSON.parse(await tab.evaluate(`(() => { const el = document.querySelector('[data-part="drop-option"][data-look="${pick}"]'); ${seenOptions.length ? "" : 'el.scrollIntoView({ block: "nearest" });'} const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); const name = ${NAME}; return JSON.stringify({ x, y, hit: !!top && (el === top || el.contains(top)), over: name(top), inView: y > 0 && y < innerHeight }); })()`));
        await tab.evaluate(`window.__order.length = 0; "cleared"`);
        await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
        await pause(70);
        await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await pause(700);
        const order = JSON.parse(await tab.evaluate(`JSON.stringify(window.__order)`));
        const after = JSON.parse(await tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(button)}); return JSON.stringify({ open: b?.getAttribute("aria-expanded") ?? "gone", name: b?.querySelector('[data-part="drop-name"]')?.textContent ?? null, list: document.querySelectorAll('[data-part="drop-list"]').length }); })()`));
        const now = await picture();
        const points = await differ(was, now);
        // "none" for the beard of a hero with no beard changes nothing in the picture: the beard, the moustache and their length are judged by the name on the button alone when the picture is the same
        const seen = points > Math.max(20, still * 3);
        const ok = p.hit && p.inView && after.open === "false" && after.list === 0 && after.name !== nameWas && (seen || /beard|moustache/.test(part));
        if (!ok) bad(`${tag} ${part} -> ${pick}`);
        console.log(`${ok ? "ok " : "RED"} ${tag} ${part} -> ${pick}: under the finger ${p.over}${p.hit ? " (the option itself)" : ""}; the name on the button "${nameWas}" -> "${after.name}"; the list is ${after.open === "false" && after.list === 0 ? "shut" : "OPEN"}; ${points} points of the picture changed${seen ? "" : " (not seen in the picture)"}`);
        console.log(`    the page heard: ${order.join("  ")}`);
      }
      await tab.shoot(`${OUT}drop-${tag}-chosen.png`);
      // a press outside an open list shuts it and chooses nothing
      const first = `[data-part="drop-button"][data-look="${drops[0]}"]`;
      await tap(first);
      const nameWas = await tab.evaluate(`document.querySelector(${JSON.stringify(first)})?.querySelector('[data-part="drop-name"]')?.textContent ?? null`);
      const title = await tap('[data-page="hero"] > [data-part="title"]');
      const shut = JSON.parse(await tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(first)}); return JSON.stringify({ open: b.getAttribute("aria-expanded"), name: b.querySelector('[data-part="drop-name"]')?.textContent }); })()`));
      const outside = shut.open === "false" && shut.name === nameWas;
      if (!outside) bad(`${tag}: a press outside the list`);
      console.log(`${outside ? "ok " : "RED"} ${tag} a press outside (${title?.over}): the list is ${shut.open === "false" ? "shut" : "OPEN"}, the name stays "${shut.name}"`);
      if (tab.lines.length) console.log(`${tag} the page said:\n  ${[...new Set(tab.lines)].slice(0, 8).join("\n  ")}`);
      await tab.close();
    }
  }
} finally {
  await browser.stop();
}
console.log(red ? `${red} red` : "all ok");
