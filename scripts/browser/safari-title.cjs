// the start screen in WebKit (Safari's engine), headless, with a temporary profile. needs the dev server on :1273 (SITE= another).
//   NODE_PATH=<npx cache>/node_modules node scripts/browser/safari-title.cjs           the console, the errors and a shot of the menu, twice (the second visit shows the kept picture)
//   NODE_PATH=<npx cache>/node_modules node scripts/browser/safari-title.cjs measure [label]
//       how soon the picture behind the menu is seen, as scripts/browser/title-instant.mjs measures it in Chrome: at 1280x800 and 844x390, by day and by night, the visits cold (a new
//       profile), again (the second visit) and stale (the second visit with every kept picture under another key, as after a change of the code or of the village); a shot 100 ms after
//       the menu of each in shots/title-instant/webkit-<label>-<case>-<size>-<time>.png and the numbers in shots/title-instant/webkit-<label>.json.
//       a night is set in the menu on a visit of its own, so the cold visit by night finds the files of the site in the cache of the browser.
const { webkit } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");

const SITE = process.env.SITE || "http://localhost:1273";
const SHOTS = path.join(__dirname, "../../shots/safari");
const OUT = path.join(__dirname, "../../shots/title-instant");
const SIZES = [
  { name: "1280x800", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  { name: "844x390", viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 },
];
const HOOK = `(() => {
  const p = (window.__title = { menu: null, ready: null, shown: null, live: null, what: null, layer: null, img: null, canvas: null });
  const look = () => {
    if (p.menu === null) {
      const b = document.querySelector('[data-game="start.play"]');
      if (b && b.getClientRects().length > 0) p.menu = Math.round(performance.now());
    }
    const layer = document.querySelector('[data-slot="game-backdrop"]');
    const img = layer && layer.querySelector("img");
    if (p.layer === null && layer) p.layer = Math.round(performance.now());
    if (p.img === null && img) p.img = Math.round(performance.now());
    if (p.canvas === null && layer && layer.querySelector("canvas")) p.canvas = Math.round(performance.now());
    if (p.ready === null && layer && layer.hasAttribute("data-ready")) {
      p.ready = Math.round(performance.now());
      p.what = img ? (img.getAttribute("data-kept") || (img.src.startsWith("blob:") ? "blob" : "base")) : "canvas";
      requestAnimationFrame(() => requestAnimationFrame(() => { p.shown = Math.round(performance.now()); }));
    }
    if (p.live === null && layer && layer.hasAttribute("data-ready") && layer.querySelector("canvas") && (!img || img.hasAttribute("data-leaving"))) p.live = Math.round(performance.now());
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-ready", "data-game", "data-leaving"] });
})()`;

async function looks() {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await webkit.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("console", (m) => console.log(`[${m.type()}] ${m.text().slice(0, 400)}`));
  page.on("pageerror", (e) => console.log(`[pageerror] ${String(e.stack || e).slice(0, 800)}`));
  try {
    for (const visit of [1, 2]) {
      await page.goto(`${SITE}/`, { waitUntil: "load" });
      await page.waitForTimeout(15000);
      const info = await page.evaluate(() => {
        const layer = document.querySelector('[data-slot="game-backdrop"]');
        const gl = document.createElement("canvas").getContext("webgl2");
        return {
          layer: layer ? { ready: layer.getAttribute("data-ready"), html: layer.innerHTML.slice(0, 300) } : null,
          canvases: document.querySelectorAll("canvas").length,
          webgl2: !!gl,
          idle: typeof window.requestIdleCallback,
        };
      });
      console.log(`visit ${visit}:`, JSON.stringify(info));
      await page.screenshot({ path: path.join(SHOTS, `title-${visit}.png`) });
    }
  } finally {
    await browser.close();
  }
}

/** a page of the site that does not start the game, where the kept pictures can be changed while no game holds their base open */
const QUIET = "/@vite/client";
const inQuiet = async (page, fn) => {
  await page.goto(`${SITE}${QUIET}`);
  const r = await page.evaluate(fn);
  return r;
};
const dropPictures = () => new Promise((r) => { const d = indexedDB.deleteDatabase("title-picture"); d.onsuccess = () => r(1); d.onerror = () => r(0); d.onblocked = () => r(-1); });
const staleKeys = () => new Promise((r) => { const o = indexedDB.open("title-picture"); o.onsuccess = () => { if (!o.result.objectStoreNames.contains("pictures")) return r(0); const s = o.result.transaction("pictures", "readwrite").objectStore("pictures"); const g = s.getAll(); g.onsuccess = () => { for (const k of g.result) { s.delete(k.key); s.put({ ...k, key: "stale-" + k.key }); } s.transaction.oncomplete = () => { o.result.close(); r(g.result.length); }; }; }; o.onerror = () => r(-1); });

async function visit(page, shot, most = 60000) {
  await page.goto(`${SITE}/`, { waitUntil: "commit" });
  await page.waitForFunction(() => window.__title && window.__title.menu !== null, null, { timeout: 60000, polling: 20 });
  if (shot) {
    await page.waitForFunction(() => performance.now() > window.__title.menu + 100, null, { timeout: 5000, polling: 10 });
    await page.screenshot({ path: shot });
  }
  await page.waitForFunction(() => window.__title.live !== null, null, { timeout: most, polling: 50 }).catch(() => {});
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => window.__title);
  return { menu: s.menu, ready: s.ready, shown: s.shown, gap: s.shown !== null && s.menu !== null ? s.shown - s.menu : null, live: s.live, what: s.what, layer: s.layer, img: s.img, canvas: s.canvas };
}

/** the state of the layer of the picture and of the base of kept pictures, asked when a visit showed no picture */
const layerState = () =>
  new Promise((done) => {
    const layer = document.querySelector('[data-slot="game-backdrop"]');
    const state = { layer: layer ? { ready: layer.hasAttribute("data-ready"), html: layer.outerHTML.slice(0, 400) } : null, base: "waiting", now: Math.round(performance.now()), visible: document.visibilityState };
    try {
      const o = indexedDB.open("title-picture");
      o.onsuccess = () => { state.base = "open"; o.result.close(); done(state); };
      o.onerror = () => { state.base = "error"; done(state); };
      o.onblocked = () => { state.base = "blocked"; };
    } catch (e) { state.base = "throw " + e; done(state); }
    setTimeout(() => done(state), 3000);
  });

async function measure() {
  const label = process.argv[3] || "run";
  // ONLY="844x390 night cold" REPEAT=30: that one case only, so many times (each in a context of its own); the visit then waits 20 s at most for the picture
  const only = process.env.ONLY || null;
  const repeat = Number(process.env.REPEAT) || 1;
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await webkit.launch({ headless: true });
  const all = {};
  let good = 0;
  let tried = 0;
  // the picture on the screen within 100 ms of the menu; the live picture took the place of the image within 3 s of the menu
  let quick = 0;
  let handed = 0;
  try {
    for (const size of SIZES) {
      for (const time of ["day", "night"]) {
        for (const kind of ["cold", "again", "stale"]) {
         if (only !== null && only !== `${size.name} ${time} ${kind}`) continue;
         for (let n = 0; n < repeat; n++) {
          const context = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor });
          await context.addInitScript(HOOK);
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (e) => errors.push(String(e.message || e).slice(0, 200)));
          page.on("console", (m) => { if ((m.type() === "error" && !m.text().includes("interactive-widget")) || m.text().startsWith("idle:")) errors.push(`console: ${m.text().slice(0, 200)}`); });
          let dropped = null;
          if (time === "night") {
            // a page that the server of development loads anew (a file changed) is set again, up to three times
            for (let attempt = 1; ; attempt++) {
              try {
                await page.goto(`${SITE}/`);
                await page.waitForSelector('[data-game="start.play"]', { timeout: 60000 });
                await page.click('[data-game="start.settings"]', { timeout: 10000 });
                await page.click('[data-setting="time.night"]', { timeout: 10000 });
                break;
              } catch (e) {
                if (attempt >= 3) throw e;
                console.log(`  (setting the night again: ${String(e.message || e).split("\n")[0]})`);
              }
            }
            await page.waitForTimeout(400);
            await page.goto("about:blank");
            dropped = await inQuiet(page, dropPictures);
          }
          if (kind !== "cold") {
            await visit(page, null);
            if (kind === "stale") {
              await page.goto("about:blank");
              const n = await inQuiet(page, staleKeys);
              if (n <= 0) console.log(`  (no kept picture to make stale: ${n})`);
            }
          }
          const shot = path.join(OUT, `webkit-${label}-${kind}-${size.name}-${time}${repeat > 1 ? `-${n + 1}` : ""}.png`);
          const r = await visit(page, shot, repeat > 1 ? 20000 : 60000);
          tried++;
          if (r.shown !== null) good++;
          if (r.gap !== null && r.gap <= 100) quick++;
          if (r.live !== null && r.live - r.menu <= 3000) handed++;
          all[`${size.name} ${time} ${kind}${repeat > 1 ? ` #${n + 1}` : ""}`] = r;
          console.log(`${repeat > 1 ? `#${String(n + 1).padStart(2)} ` : ""}${size.name} ${time.padEnd(5)} ${kind.padEnd(5)}: menu ${r.menu} | shown ${r.shown} | gap ${r.gap} | live ${r.live} | first ${r.what}${repeat > 1 ? ` | layer ${r.layer} img ${r.img} canvas ${r.canvas}` : ""}${dropped !== null ? ` | drop ${dropped}` : ""}${errors.length ? ` | errors ${errors.slice(0, 3).join("; ")}` : ""}`);
          if (r.shown === null || (repeat > 1 && r.live === null)) console.log(`   EMPTY: ${JSON.stringify(await page.evaluate(layerState).catch((e) => String(e)))}`);
          await context.close();
         }
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`shown ${good}/${tried} | gap <= 100 ms ${quick}/${tried} | live <= 3 s after the menu ${handed}/${tried}`);
  fs.writeFileSync(path.join(OUT, `webkit-${label}.json`), JSON.stringify(all, null, 1));
}

/** whether this WebKit keeps a Blob and an ArrayBuffer in IndexedDB, and what it gives for a WebP from a canvas (a page of its own on the site, a new profile) */
async function probe() {
  const browser = await webkit.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${SITE}${QUIET}`);
    const r = await page.evaluate(async () => {
      const put = (value) => new Promise((done) => { const o = indexedDB.open("probe-" + Math.random(), 1); o.onupgradeneeded = () => o.result.createObjectStore("s"); o.onerror = () => done("open error " + o.error); o.onsuccess = () => { try { const t = o.result.transaction("s", "readwrite"); t.objectStore("s").put(value, "k"); t.oncomplete = () => done("ok"); t.onerror = () => done("error " + t.error); t.onabort = () => done("abort " + t.error); } catch (e) { done("throw " + e); } }; });
      const c = document.createElement("canvas"); c.width = 8; c.height = 8; c.getContext("2d").fillRect(0, 0, 4, 4);
      const webp = await new Promise((done) => c.toBlob((b) => done(b ? b.type + " " + b.size : "null"), "image/webp", 0.9));
      return { blob: await put(new Blob(["x"], { type: "image/webp" })), buffer: await put(new Uint8Array([1, 2, 3]).buffer), webp };
    });
    console.log(JSON.stringify(r));
  } finally {
    await browser.close();
  }
}

(process.argv[2] === "measure" ? measure() : process.argv[2] === "probe" ? probe() : looks()).catch((e) => {
  console.error(`RED ${String(e && e.stack ? e.stack : e)}`);
  process.exit(1);
});
