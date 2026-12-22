// the taps of the world's picture, on the sandbox: node scripts/browser/sandbox-taps.mjs [out-name]
// starts the headless shell by the common rules (browser.mjs) on TAPS_PORT (9396), needs the dev server on :1273. a short touch on the ground puts a block, a touch on the top of that
// block puts one on it, and so on: three touches at one point make a tower of three, which says the touch finds the block it hits and the face of it (world/view.ts, `tapOf`), whether
// the block is a batch that grows or is laid with the others that stand. then a touch on the side of the tower puts a block beside it. the blocks are counted on the page's line of the sandbox.
// out: shots/outside-probe/<out-name>.png
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.TAPS_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(180000, "sandbox-taps");
const name = process.argv[2] ?? "sandbox-taps";
const OUT = new URL(`../../shots/outside-probe/${name}.png`, import.meta.url).pathname;
const browser = await launchBrowser({ port: PORT });
let red = 0;
try {
  const tab = await openTab(1280, 800);
  await tab.goto("/sandbox", 6000);
  const box = await tab.evaluate(`(() => { const c = document.querySelector("canvas"); if (!c) return null; const r = c.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
  if (!box) throw new Error("no canvas");
  await tab.evaluate(`(() => { window.__taps = []; for (const t of ["pointerdown", "pointerup"]) document.addEventListener(t, (e) => window.__taps.push(t + ":" + e.target.tagName + ":" + e.clientX + "," + e.clientY + ":" + e.button), true); return "ok"; })()`);
  const tap = async (x, y) => {
    await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    await pause(900);
  };
  const said = () => tab.evaluate(`document.querySelector('[data-slot="stage"]')?.innerText ?? document.body.innerText`);
  // a point of the ground above the panel of tools: the first touch puts a block there, and every touch after it at the same point hits the block that stands nearest the eye there, and
  // puts the next one on the face it hit
  const x = box[0] + box[2] * 0.5;
  const y = box[1] + box[3] * Number(process.env.TAP_Y ?? 0.5);
  console.log(`холст ${box.map(Math.round).join(" ")}, касание в ${Math.round(x)}, ${Math.round(y)}`);
  const counts = [];
  const blocks =() => tab.evaluate(`(document.querySelector("body").innerText.match(/Left: (\\d+)|Осталось: (\\d+)/) ?? []).slice(1).find(Boolean) ?? null`);
  for (let n = 0; n < 4; n++) {
    await tap(x, y);
    counts.push(await blocks());
  }
  await pause(1500);
  await tab.shoot(OUT);
  const text = (await said()).replace(/\s+/g, " ").slice(0, 400);
  console.log(`текст песочницы: ${text}`);
  console.log(`блоков осталось после каждого касания: ${counts.join(", ")}`);
  if (process.env.DEBUG) console.log(await tab.evaluate(`window.__taps.join(" | ")`));
  if (new Set(counts).size !== counts.length) {
    red++;
    console.log("RED касание не поставило блок: касание не нашло блок, в который попало");
  }
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router"))) console.log(`console ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(String(err?.message ?? err));
} finally {
  await browser.stop();
}
console.log(`shot ${OUT}`);
process.exit(red ? 1 : 0);
