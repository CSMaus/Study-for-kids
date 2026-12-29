// the common part of the castle scripts (castle-*.mjs): one tab of its own in the chrome that listens on port 9391, a console that is read, and a counter of the calls to draw and of the
// triangles of every animation frame (the wrap of the draw methods of the WebGL2 context, the same measure that took the village's numbers in docs/KIDS-CASTLE-MAP.md, Z7).
// the site is localhost:1273, not 127.0.0.1 (the server of development does not listen there).
import { writeFileSync } from "node:fs";
import { refuseWindowed } from "./browser.mjs";

// CDP_PORT: another port, for a second run beside one that already holds 9391
export const PORT = Number(process.env.CDP_PORT) || 9391;
export const SITE = "http://localhost:1273";
// the folder of the output: shots/<CASTLE_OUT> (default castle-q1)
export const DIR = new URL(`../../shots/${process.env.CASTLE_OUT ?? "castle-q1"}/`, import.meta.url).pathname;
const BASE = `http://127.0.0.1:${PORT}`;
const ANSWER = 30000;

export const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// kept on the page: for each animation frame the time, the calls to draw and the triangles drawn since the frame before
const HOOK = `(() => {
  const c = { draws: 0, tris: 0, points: 0 };
  const p = (window.__q1 = { frames: [], last: null, mark: 0, drawn: 0 });
  const per = (mode, n) => (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);
  const wrap = (name, tris) => { const proto = WebGL2RenderingContext.prototype, f = proto[name]; proto[name] = function (...a) { c.draws++; c.tris += tris(a); return f.apply(this, a); }; };
  wrap("drawElements", (a) => per(a[0], a[1]));
  wrap("drawElementsInstanced", (a) => per(a[0], a[1]) * a[4]);
  wrap("drawArrays", (a) => per(a[0], a[2]));
  wrap("drawArraysInstanced", (a) => per(a[0], a[2]) * a[3]);
  const tick = (t) => { p.frames.push([t, c.draws, Math.round(c.tris)]); if (c.draws > 0) p.drawn++; c.draws = 0; c.tris = 0; if (p.frames.length > 4000) p.frames.splice(0, 1000); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`;

/** a tab of its own; `width` and `height` are the screen. close() takes the tab away */
export async function openTab(width = 1200, height = 800, { mobile = false, reduced = false } = {}) {
  // only a browser with no window is spoken to (scripts/browser/browser.mjs): every castle script opens its tab here
  await refuseWindowed(PORT);
  const page = await (await fetch(`${BASE}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const lines = [];
  const hook = {};
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
    // a script may listen to the events of the tab itself (a trace)
    if (m.method) hook.onEvent?.(m);
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) lines.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 240)}${m.params.type === "error" ? ` | from ${(m.params.stackTrace?.callFrames ?? []).slice(0, 14).map((f) => `${f.functionName}@${f.url.split("?")[0].split("/").pop()}:${f.lineNumber + 1}`).join(" < ")}` : ""}`);
    if (m.method === "Runtime.exceptionThrown") lines.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 240)}`);
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    const timer = setTimeout(() => rej(new Error(`${method} did not answer in ${ANSWER} ms`)), ANSWER);
    waiting.set(n, (m) => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  if (reduced) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
  const tab = {
    send, evaluate, lines, hook,
    /** goes to the address and waits `wait` ms */
    async goto(path, wait = 5000) { await send("Page.navigate", { url: path.startsWith("http") || path.startsWith("file") ? path : `${SITE}${path}` }); await pause(wait); },
    async shoot(file) {
      const s = await send("Page.captureScreenshot", { format: "png" });
      const data = Buffer.from(s.result.data, "base64");
      if (file) writeFileSync(file, data);
      return data;
    },
    /** the frames of the last `ms` milliseconds: how many, the mean and the worst interval, the intervals over 50 ms, calls to draw and triangles (the median over frames that drew) */
    async measure(ms = 4000) {
      await evaluate(`window.__q1.mark = performance.now(); window.__q1.drawn = 0; "ok"`);
      await pause(ms);
      return JSON.parse(await evaluate(`(() => {
        const p = window.__q1, f = p.frames.filter((x) => x[0] >= p.mark);
        const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
        const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
        const drew = f.filter((x) => x[1] > 0), med = (k) => { const v = drew.map((x) => x[k]).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
        return JSON.stringify({ frames: f.length, drawn: drew.length, mean: Math.round(mean * 10) / 10, worst: Math.round(Math.max(0, ...gaps)), slow: gaps.filter((g) => g > 50).length, draws: med(1), tris: med(2), maxDraws: Math.max(0, ...f.map((x) => x[1])), maxTris: Math.max(0, ...f.map((x) => x[2])) });
      })()`));
    },
    async close() { try { ws.close(); } catch { /* the tab is closed below */ } await fetch(`${BASE}/json/close/${page.id}`).catch(() => {}); },
  };
  return tab;
}

/** the script gives itself a limit, so that it cannot hang: the process ends with a line when the time is over */
export function limit(ms, name) {
  const t = setTimeout(() => { console.error(`RED ${name} gave up after ${ms / 1000} s`); process.exit(1); }, ms);
  t.unref?.();
  return t;
}
