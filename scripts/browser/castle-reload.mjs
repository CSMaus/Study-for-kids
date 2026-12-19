// class 1 of the acceptance, section 8: a reload on a step of the row, a reload in a room of the walk, the back button of the browser out of the walk and a direct address of a room not built.
// usage: node castle-reload.mjs     one line a check, the console at the end
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(240000, "castle-reload");
const tab = await openTab(1200, 800);
const panel = () => tab.evaluate(`(() => { const p = document.querySelector('[data-slot="castle"]'); return p ? p.dataset.step + "/" + p.dataset.count + " " + document.querySelector('[data-part="counter"]')?.textContent : "no castle panel"; })()`);
const where = () => tab.evaluate(`window.__walk ? JSON.stringify(window.__walk.where()) : "no walk hook"`);
await tab.goto("/castle?view=1&steps=14", 6000);
for (let i = 0; i < 5; i++) { await tab.evaluate(`document.querySelector('[data-castle="next"]')?.click()`); await pause(400); }
console.log(`before the reload on item 5: ${await panel()}, url ${await tab.evaluate("location.href")}`);
await tab.send("Page.reload");
await pause(6000);
console.log(`after the reload: ${await panel()}, url ${await tab.evaluate("location.href")}`);
await tab.goto("/castle-walk?place=vestibule&by=gate&stages=20&annexes=all&done=1", 8000);
console.log(`walk before the reload: ${await where()}`);
await tab.send("Page.reload");
await pause(8000);
console.log(`walk after the reload: ${await where()}`);
await tab.goto("/castle?view=1&steps=14", 5000);
await tab.evaluate(`document.querySelector('[data-castle="walk"]')?.click()`);
await pause(5000);
console.log(`after the walk switch: ${await tab.evaluate("location.pathname + location.search")}`);
await tab.evaluate("history.back()");
await pause(4000);
console.log(`after the back button: ${await tab.evaluate("location.pathname + location.search")}, ${await panel()}`);
await tab.goto("/castle-gallery?room=library&view=main", 7000);
console.log(`direct address of the library: canvas ${await tab.evaluate(`!!document.querySelector("canvas")`)}`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
