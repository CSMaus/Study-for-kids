// кадры и замер набросков середины перехода (.local/transition/sketches/*.html, страницы через сервер :1273):
//   CDP_PORT=9450 node scripts/browser/travel-sketch-shots.mjs <sketch> <out dir> <list>
// list: через запятую «t@WxH@day|night[@dpr]», например 1.5@1280x800@day,1.5@844x390@night@2 — кадр в момент t (страница ставит время сама, кадр детерминирован)
// MEASURE=1: страница играет круг сама; THROTTLE=4 замедляет процессор; печатает среднее и худшее мс кадра, JS и GPU (если есть таймер)
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9450);
const [sketch, outDir, listArg] = process.argv.slice(2);
const SITE = `http://localhost:1273/@fs${new URL("../../", import.meta.url).pathname}.local/transition/sketches/${sketch}.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const limit = setTimeout(() => { console.error("RED gave up"); process.exit(1); }, (Number(process.env.LIMIT_S) || 600) * 1000);
limit.unref();
if (outDir) mkdirSync(outDir, { recursive: true });
const b = await launchBrowser({ port: PORT });
try {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  const lines = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) lines.push(m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 1500));
    if (m.method === "Runtime.exceptionThrown") lines.push("exception: " + (m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text));
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await send("Page.enable");
  await send("Runtime.enable");
  const open = async (w, h, night, dpr, shot = true) => {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `${SITE}?${shot ? "shot&" : ""}w=${w}&h=${h}&dpr=${dpr}${night ? "&night=1" : ""}${process.env.Q ? `&${process.env.Q}` : ""}` });
    for (let i = 0; i < 120 && !(await ev("!!window.__sketch")); i++) await sleep(250);
    await sleep(400);
  };
  if (process.env.MEASURE) {
    const [w, h] = (process.env.SIZE || "844x390").split("x").map(Number);
    const dpr = Number(process.env.DPR || 2);
    await open(w, h, process.env.NIGHT === "1", dpr, false);
    if (process.env.THROTTLE) await send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
    await sleep(1500);
    const samples = [];
    for (let i = 0; i < 8; i++) { await sleep(1000); samples.push(await ev("JSON.stringify(window.__stats)")); }
    const all = samples.map((s) => JSON.parse(s));
    // все кадры круга: среднее и худшее по окнам в 60 кадров
    console.log(JSON.stringify({ sketch, size: `${w}x${h}@${dpr}`, throttle: process.env.THROTTLE || 1, mean: Math.max(...all.map((s) => s.mean)).toFixed(1), worst: Math.max(...all.map((s) => s.worst)).toFixed(0), js: Math.max(...all.map((s) => s.cpu)).toFixed(1), gpu: all.at(-1).gpu == null ? "нет таймера" : Math.max(...all.map((s) => s.gpu ?? 0)).toFixed(1) }));
  } else {
    let cur = "";
    for (const item of listArg.split(",")) {
      const [t, size, time, dprS] = item.split("@");
      const [w, h] = size.split("x").map(Number);
      const night = time === "night";
      const dpr = Number(dprS || 1);
      const key = `${size}${time}${dpr}`;
      if (key !== cur) { await open(w, h, night, dpr); cur = key; }
      await ev(`window.__sketch.set({ t: ${Number(t)} })`);
      await ev(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
      await ev(`window.__sketch.set({ t: ${Number(t)} })`);
      const s = await send("Page.captureScreenshot", { format: "png" });
      const file = `${outDir}/${sketch}-${String(t).replace(".", "_")}-${w}-${time}.png`;
      writeFileSync(file, Buffer.from(s.result.data, "base64"));
      console.log("shot", file);
    }
  }
  const errs = [...new Set(lines)];
  console.log("console:", errs.length ? errs.join("\n") : "clean", "| page errors:", JSON.stringify(await ev("window.__errors")));
} finally {
  await b.stop();
}
process.exit(0);
