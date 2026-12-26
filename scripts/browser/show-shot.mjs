// снимок всей страницы показа набросков (или любой локальной страницы) в заданной ширине; ещё проверяет картинки и ссылки
//   CDP_PORT=9450 node scripts/browser/show-shot.mjs <page.html | url> <out.png> <width> [height]
// печатает: размер снимка, сколько картинок не загрузилось, ссылки страницы и ответ сервера по каждой
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9392);
const [pageArg, out, wArg, hArg] = process.argv.slice(2);
if (!pageArg || !out) { console.error("usage: show-shot.mjs <page.html|url> <out.png> <width> [height]"); process.exit(2); }
const W = Number(wArg) || 1280, H = Number(hArg) || 800;
const url = /^https?:|^file:/.test(pageArg) ? pageArg : `file://${resolve(pageArg)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launchBrowser({ port: PORT });
try {
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 900 });
  await send("Page.navigate", { url });
  await sleep(3000);
  const broken = await ev(`[...document.images].filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.getAttribute("src"))`);
  const total = await ev(`document.images.length`);
  const overflow = await ev(`document.documentElement.scrollWidth > window.innerWidth`);
  const links = await ev(`[...document.links].map((a) => a.href)`);
  const h = await ev(`document.documentElement.scrollHeight`);
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: h, deviceScaleFactor: 1, mobile: W < 900 });
  await sleep(600);
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log(`shot ${out} ${W}x${h}; images ${total}, broken ${broken.length}${broken.length ? ": " + broken.join(", ") : ""}; horizontal overflow ${overflow}`);
  for (const l of links) {
    let status = "?";
    try { status = (await fetch(l)).status; } catch (e) { status = "error " + e.message; }
    console.log(`link ${status} ${l}`);
  }
} finally {
  await b.stop();
}
