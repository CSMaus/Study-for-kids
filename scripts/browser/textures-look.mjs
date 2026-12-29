// the sample page of the soft sheets (.local/textures/show.html through the dev server): the whole page once (in the cave), then four kinds large, in the cave and by day
//   CDP_PORT=9440 node scripts/browser/textures-look.mjs [url] [out dir]
// headless (browser.mjs), 1280x800; the buttons, the views and the slider are pressed with the real mouse
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9440);
const [url = "http://localhost:1273/@fs/Users/kseni/Documents/GitHub/Study-for-kids/.local/textures/show.html", outDir = "shots/textures"] = process.argv.slice(2);
const LARGE = ["earth-wall", "bank", "moss", "bark", "castle-stone"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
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
  const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  const size = (height) => send("Emulation.setDeviceMetricsOverride", { width: 1280, height, deviceScaleFactor: 1, mobile: false });
  const shot = async (name) => {
    const s = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${outDir}/${name}.png`, Buffer.from(s.result.data, "base64"));
    console.log("shot", `${outDir}/${name}.png`);
  };
  const click = async (x, y) => {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  };
  const rect = (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const clickOn = async (sel, fx = 0.5) => { const r = await rect(sel); await click(r.x + r.w * fx, r.y + r.h / 2); };

  await send("Page.enable");
  await send("Runtime.enable");
  await size(800);
  await send("Page.navigate", { url });
  let ready = false;
  for (let i = 0; i < 80 && !ready; i++) { await sleep(500); ready = (await js("Boolean(window.__soft && window.__soft.ready)")) === true; }
  console.log("ready:", ready, "times ms:", JSON.stringify(await js("window.__soft && window.__soft.times")));

  await clickOn("#cave");
  await sleep(300);
  const full = await js("document.documentElement.scrollHeight");
  await size(full);
  await sleep(1500);
  await shot("show");
  await size(800);
  await sleep(600);

  for (const mode of ["cave", "day"]) {
    await js("window.scrollTo(0, 0)");
    await sleep(200);
    await clickOn(`#${mode}`);
    console.log("pressed", mode, "->", await js(`document.getElementById(${JSON.stringify(mode)}).getAttribute("aria-pressed")`));
    for (const kind of LARGE) {
      await js(`document.getElementById("view-${kind}").scrollIntoView({ block: "center" })`);
      await sleep(300);
      await clickOn(`#view-${kind}`);
      await sleep(900);
      console.log("large", kind, await js(`document.getElementById("view-${kind}").classList.contains("big")`));
      await shot(`${kind}-${mode}`);
      await click(640, 400);
      await sleep(300);
    }
  }
  await js("window.scrollTo(0, 0)");
  await sleep(200);
  await clickOn("#relief", 0.8);
  console.log("slider pressed at 0.8 of its length ->", await js('document.getElementById("reliefOut").textContent'));
  console.log("errors:", errors.length ? errors.join(" | ") : "none");
} finally {
  await b.stop();
}
