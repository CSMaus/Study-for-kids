// the things of the new look as ready models: the page .local/look/export.html bakes every thing into a .glb,
// this script writes them into src/assets/look/ with a summary models.json.
//   CDP_PORT=9443 node scripts/browser/look-export.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9443);
const URL_OF = "http://localhost:1273/@fs/Users/kseni/Documents/GitHub/Study-for-kids/.local/look/export.html";
const OUT = "src/assets/look";
/** a model is read from the page in pieces of this many characters of base64 (a multiple of 4) */
const PIECE = 4 * 1024 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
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
  await send("Page.enable");
  await send("Runtime.enable");
  // SHOTS=1: after the export, pictures of five light models; SHOTS=only: the pictures without the export; NAMES=a,b: other models
  const shots = async () => {
    mkdirSync("shots/look/models", { recursive: true });
    await send("Emulation.setDeviceMetricsOverride", { width: 900, height: 700, deviceScaleFactor: 1, mobile: false });
    for (const name of (process.env.NAMES || "flower-0-far,bush-far,house-game-pink,hero-0-far,cat-ginger-far").split(",")) {
      await send("Page.navigate", { url: `${URL_OF}?show=${name}` });
      let shown = false;
      for (let k = 0; k < 120 && !shown; k++) { await sleep(500); shown = (await js("window.__shown === true")) === true; }
      if (!shown) { console.log("not shown:", name, errors.join(" | ")); continue; }
      const shot = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(`shots/look/models/${name}.png`, Buffer.from(shot.result.data, "base64"));
      console.log("shot:", `shots/look/models/${name}.png`);
    }
  };
  if (process.env.SHOTS === "only") { await shots(); await b.stop(); process.exit(0); }
  // ONLY=a,b: these models are made anew, the others and their lines in the summary stay
  await send("Page.navigate", { url: process.env.ONLY ? `${URL_OF}?only=${process.env.ONLY}` : URL_OF });
  let ready = false;
  for (let k = 0; k < 600 && !ready; k++) { await sleep(500); ready = (await js("window.__modelsReady === true")) === true; }
  if (!ready) throw new Error(`the page did not finish: ${await js("document.body.textContent")} | ${errors.join(" | ")}`);
  const list = JSON.parse(await js("JSON.stringify(Object.fromEntries(Object.entries(window.__models).map(([k, v]) => [k, { tris: v.tris, meshes: v.meshes, names: v.names, min: v.min, max: v.max, dropped: v.dropped, long: v.glb.length }])))"));
  const summary = process.env.ONLY ? JSON.parse(readFileSync(`${OUT}/models.json`, "utf8")) : {};
  const rows = [];
  for (const [name, m] of Object.entries(list)) {
    const parts = [];
    for (let at = 0; at < m.long; at += PIECE) parts.push(Buffer.from(await js(`window.__models[${JSON.stringify(name)}].glb.slice(${at}, ${at + PIECE})`), "base64"));
    const file = Buffer.concat(parts);
    writeFileSync(`${OUT}/${name}.glb`, file);
    summary[name] = { tris: m.tris, meshes: m.meshes, names: m.names, min: m.min, max: m.max, bytes: file.length };
    rows.push({ name, tris: m.tris, meshes: m.meshes, bytes: file.length, size: m.max.map((v, i) => Math.round((v - m.min[i]) * 100) / 100).join(" × "), dropped: m.dropped.join(",") });
  }
  writeFileSync(`${OUT}/models.json`, `${JSON.stringify(summary, null, 2)}\n`);
  console.table(rows);
  for (const row of rows) console.log(row.name, summary[row.name].names.join(" "));
  const failed = JSON.parse(await js("JSON.stringify(window.__modelsFailed)"));
  console.log("failed:", Object.keys(failed).length ? JSON.stringify(failed) : "none");
  console.log("errors:", errors.length ? errors.join(" | ") : "none");
  if (process.env.SHOTS) await shots();
} finally {
  await b.stop();
}
