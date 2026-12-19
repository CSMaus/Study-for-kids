// the keyboard in the walk (acceptance, section 2, point 2): sit down and stand up (the buttons data-walk="sit" and "stand" with the focus and Enter), open a chest (data-walk="open", Enter), by the page's `window.__walk`.
// the child is put near the seat or the chest with `put`. one line a check. usage: node castle-keys.mjs
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(200000, "castle-keys");
const tab = await openTab(1200, 800);
const enter = async (sel) => {
  const found = await tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.focus(); return !b.disabled; })()`);
  if (!found) return false;
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  return true;
};
const near = (what) => tab.evaluate(`(() => { const w = window.__walk, c = w.${what}()[0]; if (!c) return "none"; for (const r of [1, 1.5, 2, 2.5]) for (let a = 0; a < 16; a++) { const x = c.at[0] + Math.cos(a * Math.PI / 8) * r, z = c.at[2] + Math.sin(a * Math.PI / 8) * r; if (w.put(x, z, Math.atan2(c.at[0] - x, c.at[2] - z), -0.3)) return "put"; } return "no place"; })()`);
const sit = () => tab.evaluate(`JSON.stringify(window.__walk.where().sitting)`);
for (const room of ["throne", "bedroom"]) {
  await tab.goto(`/castle-walk?place=${room}&by=${room === "bedroom" ? "gallery-west" : "portal"}&stages=20&annexes=all&done=0`, 9000);
  console.log(`${room}: put near a seat: ${await near("seats")}`);
  await pause(1200);
  const pressed = await enter('[data-walk="sit"]');
  await pause(2500);
  const s1 = await sit();
  const stood = await enter('[data-walk="stand"]');
  await pause(2500);
  const s2 = await sit();
  console.log(`${room}: sit button reached ${pressed}, sitting after Enter ${s1}; stand button reached ${stood}, sitting after Enter ${s2}`);
  console.log(`${room}: put near a chest: ${await near("chests")}`);
  await pause(1200);
  const before = await tab.evaluate(`window.__walk.draws()`);
  const opened = await enter('[data-walk="open"]');
  await pause(2500);
  const after = await tab.evaluate(`window.__walk.draws()`);
  console.log(`${room}: open button reached ${opened}, draws before ${before}, after ${after}${after > before ? " (the set came)" : " (nothing changed)"}`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
