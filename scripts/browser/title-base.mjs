// bakes the pictures built into the game for the start screen (src/assets/title/new-<day|night>-<width>x<height>.webp: the new look, which a new player has; the files with no "new-" are the old look's, baked before it; shown by CastleBackdrop.tsx on a first visit, when nothing is kept):
// for 1280x800 and 844x390, by day and by night, a new player's start page is opened in Chrome with no window, the live picture is drawn and kept by the page itself (its first moment,
// the canvas alone, without the menu and the dusk over it), and that kept picture is written as WebP of at most ~100 KB (the quality, then the scale, lowered until it fits).
//   node scripts/browser/title-base.mjs        (the server of development must answer on localhost:1273, SITE= another)
// it starts its own browser by the common rules (browser.mjs) on port 9396 and stops it at the end.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9396;
const SITE = process.env.SITE ?? "http://localhost:1273";
const OUT = new URL("../../src/assets/title/", import.meta.url).pathname;
const MOST = 100 * 1024;
const SIZES = [
  { name: "1280x800", width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  { name: "844x390", width: 844, height: 390, deviceScaleFactor: 2, mobile: true },
];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function openTab(size) {
  const base = `http://127.0.0.1:${PORT}`;
  const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    const timer = setTimeout(() => rej(new Error(`${method} did not answer`)), 60000);
    waiting.set(n, (m) => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.deviceScaleFactor, mobile: size.mobile });
  return {
    send, evaluate,
    async goto(path) { await send("Page.navigate", { url: path.startsWith("about:") ? path : `${SITE}${path}` }); await pause(300); },
    async until(expression, most = 60000) {
      for (let waited = 0; waited < most; waited += 100) {
        if (await evaluate(`!!(${expression})`).catch(() => false)) return true;
        await pause(100);
      }
      return false;
    },
    async click(sel) {
      const at = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      await pause(500);
      return true;
    },
    async close() { try { ws.close(); } catch { /* closed below */ } await fetch(`${base}/json/close/${page.id}`).catch(() => {}); },
  };
}

/** the kept picture of this night, written again as WebP of at most MOST bytes; gives [base64, width, height, quality, bytes] */
const BAKE = (night, most) => `(async () => {
  const all = await new Promise((r) => { const o = indexedDB.open("title-picture"); o.onsuccess = () => { const g = o.result.transaction("pictures").objectStore("pictures").getAll(); g.onsuccess = () => r(g.result); }; o.onerror = () => r([]); });
  const kept = all.filter((k) => k.look && k.look.night === ${night} && k.data).sort((a, b) => b.at - a.at)[0];
  if (!kept) return null;
  const bitmap = await createImageBitmap(new Blob([kept.data], { type: kept.type }));
  for (const scale of [1, 0.85, 0.75, 0.66]) {
    const c = document.createElement("canvas");
    c.width = Math.round(bitmap.width * scale);
    c.height = Math.round(bitmap.height * scale);
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    for (const q of [0.86, 0.8, 0.74, 0.68, 0.62]) {
      const b = await new Promise((r) => c.toBlob(r, "image/webp", q));
      if (b && b.size <= ${most}) {
        const text = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(",")[1]); f.readAsDataURL(b); });
        return [text, c.width, c.height, q, b.size];
      }
    }
  }
  return null;
})()`;

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
try {
  for (const size of SIZES) {
    const tab = await openTab(size);
    for (const night of [false, true]) {
      const time = night ? "night" : "day";
      // a new player: nothing kept, the settings too; the night is set in the menu as a player sets it, and the picture kept on that visit is thrown away
      await tab.goto("about:blank");
      await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "all" });
      if (night) {
        await tab.goto("/");
        await tab.until(`document.querySelector('[data-game="start.play"]')`);
        await tab.click('[data-game="start.settings"]');
        await tab.click('[data-setting="time.night"]');
        await tab.goto("about:blank");
        await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "indexeddb" });
      }
      await tab.goto("/");
      const drawn = await tab.until(`document.querySelector('[data-slot="game-backdrop"][data-ready] canvas') && !document.querySelector('[data-slot="game-backdrop"] img')`, 60000);
      await pause(2500);
      const baked = drawn ? await tab.evaluate(BAKE(night, MOST)) : null;
      if (!baked) {
        console.log(`RED ${size.name} ${time}: no kept picture to bake`);
        continue;
      }
      const [text, w, h, q, bytes] = baked;
      const file = `${OUT}new-${time}-${size.name}.webp`;
      writeFileSync(file, Buffer.from(text, "base64"));
      console.log(`ok ${file}: ${w}x${h}, quality ${q}, ${Math.round(bytes / 1024)} KB`);
    }
    await tab.close();
  }
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
}
await browser.stop();
process.exit(0);
