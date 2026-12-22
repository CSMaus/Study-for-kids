// a page of the castle that stops answering: the pages named are opened one after another, each for a while (the hero turned round after 4 s), and when the page does not answer for 8 s
// the debugger stops it and the place in the code where it hangs is told (the frames of its stack). the browser is one of its own with no window (browser.mjs) on CDP_PORT, stopped at the end.
//   CDP_PORT=9394 node scripts/browser/hang-probe.mjs "/castle-walk?place=throne&stages=20&annexes=all&done=1" ...
import { launchBrowser, browserOnPort } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9394;
const SITE = "http://localhost:1273";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const stop = setTimeout(() => { console.error("RED hang-probe gave up after 300 s"); process.exit(1); }, 300000);
stop.unref?.();
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const base = `http://127.0.0.1:${PORT}`;
const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const waiting = new Map();
let stack = null;
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
  if (m.method === "Debugger.paused") stack = m.params.callFrames.slice(0, 14).map((f) => `${f.functionName || "(anonymous)"} ${f.url.replace(/^.*\/src\//, "src/").replace(/\?.*$/, "")}:${f.location.lineNumber + 1}`);
  if (m.method === "Runtime.exceptionThrown") console.log(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300)}`);
});
const send = (method, params = {}) => new Promise((res) => {
  const n = ++id;
  waiting.set(n, res);
  ws.send(JSON.stringify({ id: n, method, params }));
});
const ask = (expression, ms) => Promise.race([send("Runtime.evaluate", { expression, returnByValue: true }).then((r) => r.result?.result?.value), pause(ms).then(() => "NO ANSWER")]);
await send("Runtime.enable");
await send("Debugger.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
for (const path of process.argv.slice(2)) {
  await send("Page.navigate", { url: `${SITE}${path}` });
  await pause(500);
  let hung = false;
  for (let t = 0; t < 20000 && !hung; t += 1000) {
    const got = await ask(`window.__walk ? window.__walk.where().phase : "none"`, 8000);
    if (got === "NO ANSWER") {
      hung = true;
      void send("Debugger.pause");
      for (let w = 0; w < 50 && !stack; w++) await pause(100);
      console.log(`${path}: no answer at ${t} ms; the stack:\n  ${(stack ?? ["(not paused)"]).join("\n  ")}`);
    } else if (t === 4000) await ask(`window.__walk && window.__walk.turn(Math.PI, 0.05); "ok"`, 8000);
    await pause(1000);
  }
  if (!hung) console.log(`${path}: answered for 20 s`);
}
ws.close();
await fetch(`${base}/json/close/${page.id}`).catch(() => {});
await own?.stop();
process.exit(0);
