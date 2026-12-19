// the mini map from the keyboard (acceptance, section 2, point 2): in the walk, the toggle of the map by Enter, then Enter on the button of a room (data-room), and the place the child stands in (`window.__walk.where()`).
// usage: node castle-mapkeys.mjs
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(120000, "castle-mapkeys");
const tab = await openTab(1200, 800);
const enter = async (sel) => {
  const ok = await tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.focus(); return document.activeElement === b; })()`);
  if (!ok) return false;
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  return true;
};
await tab.goto("/castle?view=1&steps=10", 7000);
for (let i = 0; i < 14; i++) { await tab.evaluate(`document.querySelector('[data-castle="next"]')?.click()`); await pause(200); }
await pause(2500);
const place = () => tab.evaluate(`location.pathname + location.search + " | " + (document.querySelector('[data-part="counter"]')?.textContent ?? "") + " | picture: " + (document.querySelector('canvas')?.getAttribute("aria-label") ?? "") + " | notice: " + (document.querySelector('[data-part="notice"]')?.textContent ?? "")`);
console.log(`start in ${await place()}; map toggle by Enter: ${await enter('[data-slot="castle-map"] [data-part="toggle"]')}`);
await pause(800);
const rooms = await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-slot="castle-map"] li[data-room]')].map((l) => l.dataset.room + ":" + l.dataset.state + ":" + !!l.querySelector("button")))`);
console.log(`rooms on the map: ${rooms}`);
console.log(`Enter on the bedroom: ${await enter('[data-slot="castle-map"] li[data-room="bedroom"] button')}`);
await pause(4000);
console.log(`now in ${await place()}`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
