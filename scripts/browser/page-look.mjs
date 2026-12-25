// a quick look at one page at the two sizes the game is held at: node scripts/browser/page-look.mjs <path> <out-folder> [press-text...]
// opens http://localhost:1273<path> headless (browser.mjs, CDP_PORT, 9400 when not given), presses the buttons whose text is given, in turn, and shoots shots/<out-folder>/<size>.png
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9400);
const [path = "/", out = "page-look", ...presses] = process.argv.slice(2);
const OUT = new URL(`../../shots/${out}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZES = [
  { tag: "1280x800", width: 1280, height: 800, scale: 1, mobile: false },
  { tag: "844x390", width: 844, height: 390, scale: 2, mobile: true },
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await launchBrowser({ port: PORT });
try {
  for (const size of SIZES) {
    const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let n = 0;
    const wait = new Map();
    ws.addEventListener("message", (e) => {
      const m = JSON.parse(e.data);
      if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    });
    const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: size.mobile });
    if (size.mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await send("Page.navigate", { url: `http://localhost:1273${path}` });
    await sleep(6000);
    // a press: "text" clicks the button with that text; "@text" taps, as a finger does, the middle of the smallest thing showing that text (so what lies over it is pressed, as on
    // a screen); "aria:words" taps the middle of the thing whose aria-label holds those words; "shot:name" shoots the screen then, into <name>-<size>.png
    const tap = async (find) => {
      const r = await send("Runtime.evaluate", { expression: `(() => { const el = (${find})(); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`, returnByValue: true });
      const at = r.result?.result?.value;
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: "left", clickCount: 1 });
      return true;
    };
    for (const text of presses) {
      let done;
      if (text.startsWith("keys:")) {
        // keys of a computer keyboard, typed one by one into whatever has the focus
        for (const k of text.slice(5)) {
          await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, text: k });
          await send("Input.dispatchKeyEvent", { type: "keyUp", key: k });
        }
        done = "typed";
      } else if (text.startsWith("eval:")) {
        const r = await send("Runtime.evaluate", { expression: text.slice(5), returnByValue: true });
        done = JSON.stringify(r.result?.result?.value ?? r.result?.exceptionDetails?.text);
      } else if (text.startsWith("shot:")) {
        const shot = await send("Page.captureScreenshot", { format: "png" });
        writeFileSync(`${OUT}${text.slice(5)}-${size.tag}.png`, Buffer.from(shot.result.data, "base64"));
        done = "shot";
      } else if (text.startsWith("@")) {
        done = await tap(`() => [...document.querySelectorAll("body *")].filter((e) => e.textContent.trim().includes(${JSON.stringify(text.slice(1))}) && e.getBoundingClientRect().width > 0).sort((a, b) => a.textContent.length - b.textContent.length)[0]`);
      } else if (text.startsWith("aria:")) {
        done = await tap(`() => [...document.querySelectorAll("[aria-label]")].find((e) => e.getAttribute("aria-label").includes(${JSON.stringify(text.slice(5))}))`);
      } else {
        const r = await send("Runtime.evaluate", { expression: `(() => { const el = [...document.querySelectorAll("button,[role=button],[role=tab]")].find((e) => e.textContent.trim().includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`, returnByValue: true });
        done = r.result?.result?.value;
      }
      console.log(size.tag, "press", text, done);
      await sleep(text.startsWith("shot:") ? 200 : 1500);
    }
    const shot = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${OUT}${size.tag}.png`, Buffer.from(shot.result.data, "base64"));
    console.log("shot", `${OUT}${size.tag}.png`);
    ws.close();
  }
} finally {
  await b.stop();
}
