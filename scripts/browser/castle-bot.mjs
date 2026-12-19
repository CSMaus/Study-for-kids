// the walk in the browser (docs/story-pack-k2-cas/40-WALK.md, section 3, "the check in the browser"): the bot goes by the way village, court, vestibule, gallery, bedroom. the walk page tells the
// scripts nothing of where the child is, so the bot cannot steer by the keys alone: it comes in at the place of each link (the page's `place` and `by`), holds forward for 2 s and then turns by
// 180 degrees and holds forward again, and at each of the three moments takes a picture. a picture that is nearly one colour (its jpeg is under 6 kB) is "inside a wall"; the two that are equal
// say the child did not move. the connections between the places (every open room from the village, and back) are those of route.test.ts and walk.test.ts, without the browser.
// usage: node castle-bot.mjs [width]     out: shots/castle-q1/raw/bot-<leg>-<n>.jpg, one line a leg
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

const width = Number(process.argv[2]) || 1200;
limit(240000, "castle-bot");
const LEGS = [
  ["village", "world", "village"],
  ["court", "world", "entry"],
  ["vestibule-entry", "vestibule", "entry"],
  ["gallery", "vestibule", "gallery-west"],
  ["bedroom", "bedroom", "gallery-west"],
  ["bedroom-back-to-gallery", "vestibule", "gallery-west"],
];
const tab = await openTab(width, width <= 600 ? 844 : 800, { mobile: width <= 600 });
const key = (type, code, vk) => tab.send("Input.dispatchKeyEvent", { type, code, key: code === "KeyW" ? "w" : "e", windowsVirtualKeyCode: vk });
const jpeg = async (file) => {
  const s = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 70 });
  const data = Buffer.from(s.result.data, "base64");
  writeFileSync(file, data);
  return { size: data.length, hash: createHash("sha1").update(data).digest("hex").slice(0, 10) };
};
for (const [name, place, by] of LEGS) {
  await tab.goto(`/castle-walk?place=${place}&by=${by}&stages=20&annexes=all&done=1`, 6000);
  const shots = [await jpeg(`${DIR}raw/bot-${name}-0.jpg`)];
  await key("keyDown", "KeyW", 87); await pause(2000); await key("keyUp", "KeyW", 87);
  await pause(400);
  shots.push(await jpeg(`${DIR}raw/bot-${name}-1.jpg`));
  for (let i = 0; i < 9; i++) { await key("keyDown", "KeyE", 69); await pause(200); await key("keyUp", "KeyE", 69); }
  await key("keyDown", "KeyW", 87); await pause(2000); await key("keyUp", "KeyW", 87);
  await pause(400);
  shots.push(await jpeg(`${DIR}raw/bot-${name}-2.jpg`));
  const flat = shots.filter((s) => s.size < 6000).length;
  const moved = new Set(shots.map((s) => s.hash)).size;
  console.log(`${name} (${place}/${by}) sizes ${shots.map((s) => s.size).join("/")} flat ${flat} different pictures ${moved} of 3 ${flat || moved < 2 ? "RED" : "ok"}`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
