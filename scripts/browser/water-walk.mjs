// the hero goes into the water and out of it, in the browser: node scripts/browser/water-walk.mjs
// starts its own headless shell (browser.mjs) on CDP_PORT (9394 by default), needs the dev server on :1273. on /castle-walk, at 1280x800, behind the hero:
//   the river: it jumps off the north bank into the water, wades along it, and jumps out onto the bank; the moat: it walks in from the outer bank, wades, and jumps out.
// it says where the hero was (the lowest floor, whether it was ever put back, where it ended), the worst frame and the frames over 50 ms, and the errors of the page.
// out: shots/water/1-river-jump-in.png, 2-river-in-water.png, 3-river-jump-out.png, 4-moat-in-water.png, 5-moat-out.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(300000, "water-walk");
const OUT = new URL("../../shots/water/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const NORTH = Math.PI;
const EAST = Math.PI / 2;
const SOUTH = 0;
const WEST = -Math.PI / 2;
/** the look a little down, so the camera behind stands a little over the hero (over the trunks of the bank's trees) */
const PITCH = -0.3;

const browser = await launchBrowser({ port: PORT });
const report = {};
try {
  const tab = await openTab(1280, 800);
  await tab.goto("/castle-walk?place=world&by=village&done=0", 6000);
  for (let n = 0; n < 80 && !(await tab.evaluate(`!!(window.__walk && window.__walk.where().phase === "walk")`)); n++) await pause(250);
  const key = (type, code, name) => tab.send("Input.dispatchKeyEvent", { type, code, key: name, windowsVirtualKeyCode: name === " " ? 32 : name.toUpperCase().charCodeAt(0) });
  const hold = (code, name) => key("keyDown", code, name);
  const free = (code, name) => key("keyUp", code, name);
  const where = () => tab.evaluate(`window.__walk.where()`);
  await key("keyDown", "KeyV", "v");
  await key("keyUp", "KeyV", "v");
  // the camera a little nearer than it is at first
  for (let n = 0; n < 2; n++) await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 400, deltaX: 0, deltaY: -100 });
  await pause(600);
  // the poses and the frames from here
  await tab.evaluate(`(() => { window.__wp = []; window.__wpT = setInterval(() => window.__wp.push(window.__walk.where()), 40); window.__q1.mark = performance.now(); return 1; })()`);

  /** the hero put on the bank, the first of the points it can stand on */
  const putOn = async (points, yaw) => {
    for (const [x, z] of points) if (await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${PITCH}, 0)`)) return [x, z];
    throw new Error(`no bank among ${JSON.stringify(points)}`);
  };

  // the river: off the north bank (the open lawn of the site) by a jump
  report.riverBank = await putOn([[-30, -24.8], [-32, -24.8], [-28, -24.8], [-34, -24.8]], SOUTH);
  await pause(900);
  await hold("KeyW", "w");
  await hold("Space", " ");
  await pause(Number(process.env.IN_MS ?? 230));
  await tab.shoot(`${OUT}1-river-jump-in.png`);
  await free("Space", " ");
  await pause(Number(process.env.FLY_MS ?? 250));
  await free("KeyW", "w");
  await pause(500);
  report.riverIn = await where();
  await tab.evaluate(`window.__walk.turn(${WEST}, ${PITCH})`);
  await hold("KeyW", "w");
  await pause(1600);
  await free("KeyW", "w");
  await pause(500);
  report.riverAlong = await where();
  await tab.shoot(`${OUT}2-river-in-water.png`);
  // out onto the bank it came from
  await tab.evaluate(`window.__walk.turn(${NORTH}, ${PITCH})`);
  await pause(700);
  await hold("KeyW", "w");
  await hold("Space", " ");
  await pause(Number(process.env.OUT_MS ?? 140));
  await tab.shoot(`${OUT}3-river-jump-out.png`);
  await free("Space", " ");
  await pause(700);
  await free("KeyW", "w");
  await pause(400);
  report.riverOut = await where();

  // the moat: walked into from the outer bank
  report.moatBank = await putOn([[-32, -31.2], [-34, -31.2], [-30, -31.2], [2, -31.2]], NORTH);
  await pause(900);
  await hold("KeyW", "w");
  await pause(900);
  await free("KeyW", "w");
  report.moatIn = await where();
  await tab.evaluate(`window.__walk.turn(${EAST}, ${PITCH})`);
  await hold("KeyW", "w");
  await pause(1200);
  await free("KeyW", "w");
  await pause(400);
  await tab.shoot(`${OUT}4-moat-in-water.png`);
  report.moatAlong = await where();
  await tab.evaluate(`window.__walk.turn(${SOUTH}, ${PITCH})`);
  await pause(600);
  await hold("KeyW", "w");
  await hold("Space", " ");
  await pause(900);
  await free("Space", " ");
  await free("KeyW", "w");
  await pause(500);
  await tab.shoot(`${OUT}5-moat-out.png`);
  report.moatOut = await where();

  const poses = await tab.evaluate(`(() => { clearInterval(window.__wpT); return window.__wp; })()`);
  report.lowest = Math.min(...poses.map((p) => p.floor));
  report.rescued = Math.max(...poses.map((p) => p.rescued));
  report.frames = await tab.evaluate(`(() => {
    const p = window.__q1, f = p.frames.filter((x) => x[0] >= p.mark);
    const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
    return { frames: f.length, mean: Math.round(gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length) * 10) / 10, worst: Math.round(Math.max(0, ...gaps)), over50: gaps.filter((g) => g > 50).length };
  })()`);
  report.errors = tab.lines;
  await tab.close();
} finally {
  await browser.stop();
}
const brief = (p) => (p && p.floor !== undefined ? `${p.x.toFixed(2)} ${p.z.toFixed(2)} floor ${p.floor} lift ${p.lift.toFixed(2)} rescued ${p.rescued}` : p);
console.log(JSON.stringify(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, brief(v)])), null, 1));
