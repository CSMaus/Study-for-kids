// the reference page of the crumble transition (.local/transition/reference.html), checked headless at 1280x800 and 844x390:
// film strips of every mode, frame times while it plays, and every text inside its button. out: shots/reference/
// node scripts/browser/reference-look.mjs     (CDP_PORT, 9386 when not given)
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9386);
const FILE = resolve(".local/transition/reference.html");
const OUT = resolve("shots/reference");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launchBrowser({ port: PORT });
let red = 0;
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
  const ev = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, "base64")); };
  await send("Page.enable");
  await send("Runtime.enable");
  for (const [w, h] of [[1280, 800], [844, 390]]) {
    const size = `${w}`;
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 900 });
    await send("Page.navigate", { url: `file://${FILE}` });
    await sleep(1500);
    // every text inside its button
    const over = await ev(`[...document.querySelectorAll("button, .sl, h3, #hud")].filter((e) => e.offsetParent !== null && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.textContent.trim().slice(0, 30))`);
    console.log(over?.length ? "RED" : "ok ", size, "texts inside their buttons", JSON.stringify(over));
    if (over?.length) red++;
    await shot(`panel-${size}`);
    for (const [mode, night, label] of [["transfer", false, "day"], ["transfer", true, "night"], ["back", false, "back"], ["compare", false, "compare"]]) {
      await ev(`(() => { document.querySelector('[data-group="mode"] [data-v="${mode}"]').click(); if (${night} !== __ref.S.night) document.getElementById("night").click(); })()`);
      await sleep(200);
      const end = await ev(`__ref.plan().end`);
      const times = Array.from({ length: 16 }, (_, i) => +(end * i / 15).toFixed(3));
      await ev(`__ref.strip(${JSON.stringify(times)})`);
      await sleep(300);
      await shot(`strip-${label}-${size}`);
      await ev(`document.querySelector("body > canvas:last-of-type")?.remove()`);
      await ev(`[...document.querySelectorAll("body > canvas")].forEach((c) => c.remove())`);
    }
    if (await ev(`__ref.S.night`)) await ev(`document.getElementById("night").click()`);
    // frame times while it plays, loading 2 s, so the whirl is held
    await ev(`(() => { document.querySelector('[data-group="mode"] [data-v="transfer"]').click(); document.querySelector('[data-group="load"] [data-v="2"]').click(); document.getElementById("sound").click(); __ref.frames.length = 0; __ref.allFrames.length = 0; document.getElementById("play").click(); })()`);
    const samples = [];
    for (let i = 0; i < 8; i++) { await sleep(450); samples.push(await ev(`[__ref.g, Math.max(...__ref.frames), __ref.frames.reduce((a, b) => a + b, 0) / __ref.frames.length]`)); }
    console.log("    long frames [time of the transition, ms]:", await ev(`JSON.stringify(__ref.allFrames.slice(-${8 * 30}).filter((x) => x[1] > 20))`));
    const worst = Math.max(...samples.map((s) => s[1]));
    console.log(worst > 20 ? "RED" : "ok ", size, "frames while playing: worst", worst.toFixed(1), "ms, average", samples.at(-1)[2].toFixed(1), "ms; time reached", samples.at(-1)[0].toFixed(2));
    if (worst > 20) red++;
    await shot(`playing-${size}`);
  }
  console.log(errors.length ? "RED errors: " + errors.join(" | ") : "ok  no errors");
  if (errors.length) red++;
} finally {
  await b.stop();
}
process.exit(red ? 1 : 0);
