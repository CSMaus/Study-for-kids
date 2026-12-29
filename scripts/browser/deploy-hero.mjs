// the editor of the hero on a site that is given (the published one, or a preview of a build): is every choice of the hero taken, seen in the picture, kept in the browser's record, there
// after the page is brought again, and seen in the walk? three screens: a desk by the mouse, a phone held across and a phone held upright by a finger. the console and the network are read.
//   CDP_PORT=9396 node scripts/browser/deploy-hero.mjs <site> [tag]        out: shots/deploy-hero/<tag>-*.png
//   SCREENS=1280x800:mouse,844x390:touch,390x844:touch
//   MODE=plain | quota (setItem throws QuotaExceededError) | security (localStorage itself throws SecurityError)
//   SEED=none | old | new | broken   (a record put into the browser before the page is brought)   WALK=0 leaves the walk out
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(560000, "deploy-hero");
const OUT = new URL("../../shots/deploy-hero/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SITE = process.argv[2];
if (!SITE?.startsWith("http")) throw new Error("the address of the site is the first argument");
const TAG = process.argv[3] ?? "site";
const SCREENS = (process.env.SCREENS ?? "1280x800:mouse,844x390:touch,390x844:touch").split(",").map((s) => { const [size, by] = s.split(":"); const [w, h] = size.split("x").map(Number); return { w, h, touch: by !== "mouse" }; });
const MODE = process.env.MODE ?? "plain";
const SEED = process.env.SEED ?? "none";
const WALK = process.env.WALK !== "0";
const FRESH = process.env.FLOW === "fresh";

const MODES = {
  plain: "",
  quota: `Storage.prototype.setItem = function () { throw new DOMException("The quota has been exceeded.", "QuotaExceededError"); };`,
  security: `Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("The operation is insecure.", "SecurityError"); } }); Object.defineProperty(window, "sessionStorage", { configurable: true, get() { throw new DOMException("The operation is insecure.", "SecurityError"); } });`,
};
const SEEDS = {
  // a record of the time before the editor of the hero: no look, the tool of the camera, a body and a beard of one choice
  old: JSON.stringify({ version: 1, settings: { lang: "ru", reducedMotion: null, cameraTool: { build: "orbit" } }, progress: { game: { version: 1, hero: { place: "world", by: "", x: 0, z: 0, floor: 0, yaw: 0, pitch: 0 }, settings: { camera: "third", sound: true }, look: { hair: "brown", body: "girl", beard: "full" } }, castle: { built: [], opened: [] } } }),
  // a record of a later version of the app: names and parts the published version does not know
  new: JSON.stringify({ version: 1, settings: { lang: "ru", reducedMotion: null, later: true }, progress: { game: { version: 1, hero: { place: "burrow.hall", by: "door", x: 1, z: 2, floor: 0, yaw: 0, pitch: 0 }, settings: { musicVolume: 0.4, later: "x" }, look: { hair: "later-colour", style: "later-style", wings: "yes", name: "Zz" }, burrow: { taken: ["take1"] } }, burrow: { take1: true }, later: [1, 2, 3] } }),
  broken: `{"version":1,"settings":`,
  // a new game with the camera behind the hero, so the walk shows the hero
  third: JSON.stringify({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { game: { version: 1, hero: null, settings: { camera: "third" } } } }),
};

const look = `(() => { try { return JSON.stringify(JSON.parse(localStorage.getItem("kids_state") ?? "{}")?.progress?.game?.look ?? null); } catch (e) { return JSON.stringify("THROWS " + e.name); } })()`;
const browser = await launchBrowser({ port: PORT });
let red = 0;
const bad = (line) => { red++; console.log(`RED ${line}`); };
try {
  for (const { w, h, touch } of SCREENS) {
    const tag = `${TAG}-${MODE}-${SEED}-${w}x${h}`;
    const tab = await openTab(w, h, { mobile: touch });
    const net = [];
    const urls = new Map();
    tab.hook.onEvent = (m) => {
      if (m.method === "Network.requestWillBeSent") urls.set(m.params.requestId, m.params.request.url);
      if (m.method === "Network.responseReceived" && m.params.response.status >= 400) net.push(`${m.params.response.status} ${m.params.response.url}`);
      if (m.method === "Network.loadingFailed" && !m.params.canceled) net.push(`FAILED ${m.params.errorText} ${urls.get(m.params.requestId) ?? ""}`);
    };
    await tab.send("Network.enable");
    // BLOCK=HeroEditor: the piece of the editor is not given, as when the site was published again under a page that is still open (the old page asks for a piece that is no longer there)
    if (process.env.BLOCK) await tab.send("Network.setBlockedURLs", { urls: [`*${process.env.BLOCK}*`] });
    if (touch) {
      await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Emulation.setEmitTouchEventsForMouse", { enabled: true, configuration: "mobile" }).catch(() => {});
    }
    await tab.goto(SITE, 5000);
    await tab.evaluate(`localStorage.clear(); sessionStorage.clear(); ${SEED === "none" ? "" : `localStorage.setItem("kids_state", ${JSON.stringify(SEEDS[SEED])});`} "set"`);
    if (MODES[MODE]) await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: MODES[MODE] });
    await tab.goto(SITE, 8000);

    const spot = (selector) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y); return JSON.stringify({ x, y, hit: !!top && (el === top || el.contains(top)), over: top ? top.tagName + "." + (top.dataset.part ?? "") + "#" + (top.dataset.look ?? top.dataset.game ?? "") : "none" }); })()`).then((s) => (s ? JSON.parse(s) : null));
    const press = async (selector, wait = 600) => {
      const p = await spot(selector);
      if (!p) return null;
      await pause(150);
      if (touch) {
        await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] });
        await pause(70);
        await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y });
        await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", clickCount: 1 });
        await pause(60);
        await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", clickCount: 1 });
      }
      await pause(wait);
      return p;
    };
    const picture = async () => {
      const r = JSON.parse(await tab.evaluate(`(() => { const page = document.querySelector('[data-page="hero"]'); page.scrollTop = 0; const r = document.querySelector('[data-part="look-preview"]').getBoundingClientRect(); const s = page.getBoundingClientRect(); const top = Math.max(r.top, s.top, 0), bottom = Math.min(r.bottom, s.bottom, innerHeight); return JSON.stringify({ x: Math.round(r.left), y: Math.round(top), width: Math.round(r.width), height: Math.round(bottom - top) }); })()`));
      await pause(400);
      if (r.width < 4 || r.height < 4) return null;
      return (await tab.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } })).result.data;
    };
    const differ = (a, b) => (!a || !b ? Promise.resolve(-2) : tab.evaluate(`(async () => {
      const read = async (data) => { const bitmap = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob()); const c = new OffscreenCanvas(bitmap.width, bitmap.height); const g = c.getContext("2d"); g.drawImage(bitmap, 0, 0); return g.getImageData(0, 0, bitmap.width, bitmap.height); };
      const [p, q] = [await read(${JSON.stringify(a)}), await read(${JSON.stringify(b)})];
      if (p.width !== q.width || p.height !== q.height) return -1;
      let n = 0;
      for (let i = 0; i < p.data.length; i += 4) if (Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]) > 36) n++;
      return n;
    })()`));

    const items = await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-game^="start"]')].map((b) => b.dataset.game))`);
    console.log(`${tag}: the start screen has ${items}; the record's look at first ${await tab.evaluate(look)}`);
    await tab.shoot(`${OUT}${tag}-1-start.png`);
    // FLOW=fresh: the editor is the one that opens by itself over the walk when a new game begins ("play")
    const opened = FRESH ? await press('[data-game="start.play"]', 18000) : await press('[data-game="start.hero"]', 3500);
    const there = await tab.evaluate(`!!document.querySelector('[data-page="hero"] [data-look="name"]')`);
    if (!opened?.hit || !there) {
      bad(`${tag}: the editor did not open (the item ${opened ? `under ${opened.over}` : "is not on the page"}, the sheet ${there ? "is there" : "is not there"})`);
      await tab.shoot(`${OUT}${tag}-2-no-editor.png`);
      const shows = `(() => { try { return "[brought again at " + sessionStorage.getItem("kids_piece_reload") + "] "; } catch { return "[no storage] "; } })() + document.body.innerText.replace(/\\s+/g, " ").slice(0, 300)`;
      console.log(`${tag}: the page shows: ${await tab.evaluate(shows)}`);
      if (process.env.BLOCK) {
        // the piece fails a second time just after the page was brought again for it: the notice stays, the page is not brought again without end
        await press('[data-game="start.hero"]', 5000);
        console.log(`${tag}: after a second press the page shows: ${await tab.evaluate(shows)}`);
        await tab.shoot(`${OUT}${tag}-2-no-editor-second.png`);
      }
    } else {
      await tab.shoot(`${OUT}${tag}-2-editor.png`);
      const first = await picture();
      const still = await differ(first, await picture());
      /** one change: `act` presses, then what the record keeps and what the picture shows are compared with before */
      const change = async (name, act, seenInPicture = true) => {
        const was = await picture();
        const kept = await tab.evaluate(look);
        const said = await act();
        const now = await picture();
        const keptNow = await tab.evaluate(look);
        const points = await differ(was, now);
        const seen = points > Math.max(20, still * 3);
        const written = keptNow !== kept;
        const ok = said.ok && (seen || !seenInPicture) && (written || MODE !== "plain");
        if (!ok) bad(`${tag} ${name}`);
        console.log(`${ok ? "ok " : "RED"} ${tag} ${name}: ${said.text}; picture ${points} points${seen ? "" : " (NOT seen)"}; record ${written ? "changed" : "NOT changed"}`);
      };
      const one = (prefix) => async () => {
        const id = await tab.evaluate(`[...document.querySelectorAll('[data-page="hero"] [data-look^="${prefix}."]')].find((b) => b.getAttribute("aria-pressed") !== "true")?.dataset.look ?? null`);
        const p = await press(`[data-page="hero"] [data-look="${id}"]`);
        const pressed = await tab.evaluate(`document.querySelector('[data-page="hero"] [data-look="${id}"]')?.getAttribute("aria-pressed") ?? "gone"`);
        return { ok: !!p?.hit && pressed === "true", text: `${id} under ${p?.over}, pressed ${pressed}` };
      };
      const drop = (part, want) => async () => {
        const button = `[data-part="drop-button"][data-look="${part}"]`;
        const nameWas = await tab.evaluate(`document.querySelector('${button} [data-part="drop-name"]')?.textContent ?? null`);
        const b = await press(button);
        const options = JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-part="drop-option"]')].filter((o) => o.getAttribute("aria-pressed") !== "true").map((o) => o.dataset.look))`));
        const pick = options.find((o) => o === want) ?? options[Math.min(2, options.length - 1)];
        const o = pick ? await press(`[data-part="drop-option"][data-look="${pick}"]`, 800) : null;
        const nameNow = await tab.evaluate(`document.querySelector('${button} [data-part="drop-name"]')?.textContent ?? null`);
        const open = await tab.evaluate(`document.querySelectorAll('[data-part="drop-list"]').length`);
        return { ok: !!b?.hit && !!o?.hit && nameNow !== nameWas && open === 0, text: `${pick} of ${options.length} (button under ${b?.over}, option under ${o?.over}), name "${nameWas}" -> "${nameNow}", lists open ${open}` };
      };
      await change("sex", one("sex"), false);
      await change("hair colour", drop("hair"));
      await change("hairstyle", one("style"));
      await change("top colour", drop("top"));
      await change("picture on the top", one("print"));
      await change("beard", drop("beard", "beard.full"));
      await change("name", async () => {
        const p = await press('[data-page="hero"] [data-look="name"]');
        await tab.send("Input.insertText", { text: "Mila" });
        await pause(500);
        const value = await tab.evaluate(`document.querySelector('[data-page="hero"] [data-look="name"]')?.value ?? null`);
        await tab.evaluate(`document.activeElement?.blur(); "blurred"`);
        return { ok: !!p?.hit && value === "Mila", text: `the field under ${p?.over}, value "${value}"` };
      }, false);
      await tab.shoot(`${OUT}${tag}-3-changed.png`);
      let keptBefore = await tab.evaluate(look);
      console.log(`${tag}: the record's look after the changes ${keptBefore}`);
      const done = await press('[data-game="look.done"]', FRESH ? 6000 : 1200);
      if (!done?.hit || (await tab.evaluate(`!!document.querySelector('[data-page="hero"]')`))) bad(`${tag}: "done" (under ${done?.over})`);
      if (FRESH) {
        // the walk under the editor: the hero as it was made, then the menu of the pause and its editor
        await tab.shoot(`${OUT}${tag}-3b-walk-after-done.png`);
        const menu = await press('[data-game="pause.button"]', 1500);
        const inPause = await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-game="pause"] button')].map((b) => b.dataset.game))`);
        const hero = await press('[data-game="pause"] [data-game$=".hero"]', 3000);
        const shown = await tab.evaluate(`document.querySelector('[data-page="hero"] [data-look="name"]')?.value ?? null`);
        await change("hair colour from the pause", drop("hair", "hair.green"));
        await tab.shoot(`${OUT}${tag}-3c-pause-editor.png`);
        keptBefore = await tab.evaluate(look);
        await press('[data-game="look.done"]', 5000);
        await tab.shoot(`${OUT}${tag}-3d-walk-after-pause.png`);
        console.log(`${tag}: the pause button under ${menu?.over}, the pause has ${inPause}, its hero item under ${hero?.over}, the editor shows the name "${shown}"`);
      }

      // the page is brought again: what is kept, the greeting, and the editor as it opens
      await tab.goto(SITE, 8000);
      const keptAfter = await tab.evaluate(look);
      const hello = await tab.evaluate(`document.querySelector('[data-game="hello"]')?.textContent ?? null`);
      await press('[data-game="start.hero"]', 3500);
      const again = await tab.evaluate(`JSON.stringify({ name: document.querySelector('[data-page="hero"] [data-look="name"]')?.value ?? null, pressed: [...document.querySelectorAll('[data-page="hero"] [aria-pressed="true"]')].map((b) => b.dataset.look), drops: [...document.querySelectorAll('[data-page="hero"] [data-part="drop-name"]')].map((b) => b.textContent) })`);
      const same = MODE === "plain" ? keptAfter === keptBefore && JSON.parse(again).name === "Mila" : true;
      if (!same) bad(`${tag}: after the page was brought again`);
      console.log(`${same ? "ok " : "RED"} ${tag} after the page was brought again: the record ${keptAfter === keptBefore ? "is the same" : `is ${keptAfter}`}; greeting "${hello}"; the editor shows ${again}`);
      await tab.shoot(`${OUT}${tag}-4-again.png`);
      await press('[data-game="look.done"]', 1200);
    }

    if (WALK) {
      // into the walk, as the player goes: the first item of the menu; the editor that opens by itself on a new game is shut by "done"
      const play = await tab.evaluate(`document.querySelector('[data-game="start"] button')?.dataset.game ?? null`);
      await press(`[data-game="${play}"]`, 16000);
      const state = await tab.evaluate(`JSON.stringify({ editor: !!document.querySelector('[data-page="hero"]'), loading: !!document.querySelector('[data-game="loading"]'), start: !!document.querySelector('[data-game="start"]'), pause: !!document.querySelector('[data-game="pause.button"]') })`);
      await tab.shoot(`${OUT}${tag}-5-walk-first.png`);
      if (JSON.parse(state).editor) await press('[data-game="look.done"]', 5000);
      await pause(4000);
      await tab.shoot(`${OUT}${tag}-6-walk.png`);
      console.log(`${tag}: pressed ${play}; then ${state}; the record's look in the walk ${await tab.evaluate(look)}`);
    }
    const said = [...new Set(tab.lines)];
    console.log(`${tag}: the page said ${said.length} lines${said.length ? `:\n  ${said.slice(0, 10).join("\n  ")}` : ""}`);
    console.log(`${tag}: the network failed ${net.length} times${net.length ? `:\n  ${[...new Set(net)].slice(0, 10).join("\n  ")}` : ""}`);
    console.log(`${tag}: early errors ${await tab.evaluate(`JSON.stringify(window.__kidsErrors ?? "none kept")`)}`);
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `${red} red` : "all ok");
