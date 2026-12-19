// two pictures of a room from two points (the camera is turned by a drag of the mouse), to see whether what stands behind the glass is volume (it moves against the frame) or a picture (it moves with the frame).
// usage: node castle-parallax.mjs <room> [view] [dragPx]     out: shots/$CASTLE_OUT/parallax-<room>-<view>-{a,b}.png
import { writeFileSync } from "node:fs";
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

const [room, view = "main", drag = "70"] = process.argv.slice(2);
limit(120000, "castle-parallax");
const tab = await openTab(1200, 800);
await tab.goto(`/castle-gallery?room=${room}&view=${view}&still=1`, 7000);
await tab.shoot(`${DIR}parallax-${room}-${view}-a.png`);
const mouse = (type, x, y) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
await mouse("mousePressed", 300, 400);
for (let i = 1; i <= 10; i++) { await mouse("mouseMoved", 300 + (Number(drag) * i) / 10, 400); await pause(30); }
await mouse("mouseReleased", 300 + Number(drag), 400);
await pause(1500);
await tab.shoot(`${DIR}parallax-${room}-${view}-b.png`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
