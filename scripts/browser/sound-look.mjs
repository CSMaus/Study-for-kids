// a check of the page of sound samples (.local/sound/samples.html, served by the dev server through /@fs/):
// unlocks the sound, presses every button, reads what the engine of the game played and silenced, measures every sound offline, shoots 1280x800 and 390x844
// node scripts/browser/sound-look.mjs <out dir>   (headless, browser.mjs, CDP_PORT, 9392 when not given)
import { writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9392);
const URL = `http://localhost:1273/@fs${process.cwd()}/.local/sound/samples.html`;
const [outDir = "shots"] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launchBrowser({ port: PORT });
try {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  const errors = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true })).result?.result?.value;
  await send("Page.enable");
  await send("Runtime.enable");
  const shoot = async (w, h, name) => {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await sleep(400);
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(`${outDir}/${name}`, Buffer.from(shot.result.data, "base64"));
  };
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL });
  await sleep(3000);
  await shoot(1280, 800, "sound-locked-1280.png");
  // a real press of the mouse on the cover's button, as a person does it
  const at = await run(`(() => { const r = document.getElementById("go").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
  await sleep(500);
  console.log("after a real press: cover gone", await run(`!document.getElementById("unlock")`), "engine", await run(`JSON.stringify(window.__counts()?.context)`));
  if (process.env.QUICK) { await shoot(1280, 800, "sound-1280.png"); console.log("errors:", errors.length ? errors.join(" | ") : "none"); }
  else {
  const buttons = await run(`document.querySelectorAll("main button").length`);
  // press every button but "measure", one at a time, waiting for long sequences
  const pressed = await run(`(async () => {
    const list = [...document.querySelectorAll("main button")].filter((b) => b.id !== "measure");
    for (const b of list) { b.click(); await new Promise((r) => setTimeout(r, b.classList.contains("big") ? 3200 : 260)); }
    return list.length;
  })()`);
  await sleep(1500);
  const counts = await run(`JSON.stringify(window.__counts())`);
  console.log("buttons:", buttons, "pressed:", pressed);
  console.log("counts:", counts);
  const rows = await run(`window.__measureAll().then((r) => JSON.stringify(r))`);
  const list = JSON.parse(rows || "[]");
  const bad = list.filter((r) => r.peakDb > -1 || Math.abs(r.diff) > 3);
  for (const r of list) console.log(`${r.k.padEnd(20)} peak ${r.peakDb.toFixed(1).padStart(6)}  rms ${r.rmsDb.toFixed(1).padStart(6)}  diff ${r.diff.toFixed(1).padStart(5)}`);
  console.log("out of bounds:", bad.length ? bad.map((r) => r.k).join(", ") : "none");
  // the smallest text and the smallest button
  console.log("small:", await run(`JSON.stringify((() => {
    let font = 99, btn = 99, over = 0;
    for (const el of document.querySelectorAll("main *")) { if (!el.childElementCount && el.textContent.trim() && el.getClientRects().length) font = Math.min(font, parseFloat(getComputedStyle(el).fontSize)); }
    for (const b of document.querySelectorAll("button")) { const r = b.getBoundingClientRect(); if (r.width) btn = Math.min(btn, r.height); if (r.right > innerWidth + 1) over++; }
    return { font, btn, over };
  })())`));
  await shoot(1280, 800, "sound-1280.png");
  await shoot(390, 844, "sound-390.png");
  console.log("small at 390:", await run(`JSON.stringify((() => { let over = 0; for (const b of document.querySelectorAll("button, .timeline div")) { const r = b.getBoundingClientRect(); if (r.right > innerWidth + 1) over++; } return { over, scroll: document.documentElement.scrollWidth > innerWidth }; })())`));
  console.log("errors:", errors.length ? errors.join(" | ") : "none");
  }
} finally {
  await b.stop();
}
