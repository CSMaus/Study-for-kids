// the way to the dragon's nest, walked in the browser on the page of development /castle-walk: the hero comes into the vestibule by the entrance, is walked by the key "forward" (turned to the next
// point of the way the hook tells) up the stair to the gallery, through the doorway of the nest, round the nest, and back to the vestibule. pictures are kept in shots/nest/.
//   node scripts/browser/nest-walk.mjs          both widths (480 and 1280), with the pictures
//   node scripts/browser/nest-walk.mjs before   the vestibule's gallery before the nest is built (15 stages): a wall where the doorway will be
// it starts its own browser with no window by the common rules (browser.mjs), on a port of its own, and stops it at the end. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9394;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/nest/", import.meta.url).pathname;
const ANSWER = 30000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED nest-walk gave up after 540 s"); process.exit(1); }, 540000);
limit.unref?.();

async function openTab(width, height, mobile = false) {
  const base = `http://127.0.0.1:${PORT}`;
  const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const lines = [];
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    const timer = setTimeout(() => rej(new Error(`${method} did not answer in ${ANSWER} ms`)), ANSWER);
    waiting.set(n, (m) => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
    if (m.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(m.params.type)) lines.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 240)}`);
    if (m.method === "Runtime.exceptionThrown") lines.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 240)}`);
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  return {
    send, evaluate, lines,
    async goto(path) { await send("Page.navigate", { url: `${SITE}${path}` }); },
    async until(expression, most = 40000) {
      for (let waited = 0; waited < most; waited += 250) {
        if (await evaluate(`!!(${expression})`).catch(() => false)) return true;
        await pause(250);
      }
      return false;
    },
    async shoot(file) {
      const s = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(file, Buffer.from(s.result.data, "base64"));
    },
    async close() { try { ws.close(); } catch { /* the tab is closed below */ } await fetch(`${base}/json/close/${page.id}`).catch(() => {}); },
  };
}

const WALKING = `window.__walk && window.__walk.where().phase === "walk"`;
const where = async (tab) => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
const doors = async (tab) => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors())`));
const key = (tab, type) => tab.send("Input.dispatchKeyEvent", { type, code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });

/**
 * the hero is walked to a point by the key "forward": each tenth of a second it is turned to the next point of the way the hook tells from where it stands. it stops when it is within `near` of
 * the point, when the place changes (a door took it), or after `most` ms. the answer says which
 */
async function walkTo(tab, x, z, floor, { near = 0.45, most = 60000 } = {}) {
  const from = await where(tab);
  await key(tab, "keyDown");
  let out = "late";
  let last = from;
  try {
    for (let t = 0; t < most; t += 100) {
      const w = await where(tab);
      last = w;
      if (w.place !== from.place || w.phase !== "walk") { out = "door"; break; }
      if (Math.hypot(w.x - x, w.z - z) <= near && Math.abs(w.floor - floor) <= 1) { out = "there"; break; }
      const way = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.route(${x}, ${z}, ${floor}, 2))`));
      if (!way) { out = "no way"; break; }
      const next = way.length > 1 ? way[1] : way[0];
      await tab.evaluate(`window.__walk.turn(${Math.atan2(next[0] - w.x, next[1] - w.z)}, 0); "ok"`);
      await pause(100);
    }
  } finally {
    await key(tab, "keyUp");
  }
  return { out, at: last };
}

const fmt = (w) => `${w.place} (${w.x.toFixed(2)}, ${w.z.toFixed(2)}) floor ${w.floor.toFixed(2)} ${w.phase}`;

async function walk(width, height) {
  const tab = await openTab(width, height, width <= 600);
  const tag = `w${width}`;
  let red = 0;
  const say = (ok, text) => { if (!ok) red++; console.log(`${ok ? "ok " : "RED"} ${tag}: ${text}`); };
  await tab.goto(`/castle-walk?place=vestibule&by=entry&stages=20&annexes=all&done=1`);
  say(await tab.until(WALKING), "the walk began in the vestibule");
  await pause(3000);
  const nest = (await doors(tab)).find((d) => d.id === "gallery-nest");
  say(!!nest && nest.state === "open", `the door of the nest in the vestibule: ${JSON.stringify(nest)}`);
  // to the gallery, in front of the emblem of the dragon (west of the big picture, as far as the door is east of it)
  const emblem = [-nest.at[0], nest.at[2] + 2.3, nest.floor];
  let r = await walkTo(tab, ...emblem);
  say(r.out === "there", `walked by the key up to the gallery, in front of the emblem: ${r.out}, ${fmt(r.at)}`);
  await tab.evaluate(`window.__walk.turn(${Math.PI}, 0.05); "ok"`);
  await pause(2500);
  const line = await tab.evaluate(`document.querySelector('[data-slot="walk-pad"][data-part="say"]')?.innerText ?? ""`);
  say(/dragon|дракон/i.test(line), `the line over the picture by the emblem: "${line}"`);
  await tab.shoot(`${OUT}emblem-${tag}.png`);
  // and from a step to the side, so the hero does not stand before the emblem in the picture; then back in front of it
  await tab.evaluate(`window.__walk.put(${-nest.at[0] + 1.5}, ${nest.at[2] + 2.6}, ${Math.atan2(-1.2, -2.1)}, 0.05, ${nest.floor}); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}emblem-side-${tag}.png`);
  await tab.evaluate(`window.__walk.put(${-nest.at[0]}, ${nest.at[2] + 2.3}, ${Math.PI}, 0.05, ${nest.floor}); "ok"`);
  await pause(600);
  // the key of action takes the hero to the nest
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  say(await tab.until(`${WALKING} && window.__walk.where().place === "nest"`, 30000), `the key of action at the emblem brought the hero into the nest: ${fmt(await where(tab))}`);
  await pause(3000);
  const dragon = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.dragon().length)`));
  say(dragon > 0, `the dragon is in the nest of the walk: ${dragon} bodies`);
  await tab.shoot(`${OUT}nest-arrive-${tag}.png`);
  // round the floor: east, south, west, and back to the tower
  const start = await where(tab);
  // the way the hook tells is a way over the floor and knows nothing of the dragon that lies in the middle: the points are near enough to one another for it to keep outside the rim of logs
  const ring = (name, degrees) => [name, Math.round(23 * Math.cos((degrees * Math.PI) / 180) * 10) / 10, Math.round(23 * Math.sin((degrees * Math.PI) / 180) * 10) / 10];
  const round = [["north", 6, -21], ring("north-east", -40), ["east", 21, 9], ring("south-east", 55), ring("south", 90), ring("south-west", 125), ring("west", 160), ring("north-west", 195)];
  for (const [name, x, z] of round) {
    r = await walkTo(tab, x, z, 0, { near: 1.2 });
    say(r.out === "there" && r.at.place === "nest", `round the nest, ${name}: ${r.out}, ${fmt(r.at)}, put back ${r.at.rescued} times`);
    if (name === "east") {
      // the dragon in view: the hero looks at the middle of the nest
      await tab.evaluate(`(() => { const w = window.__walk.where(); window.__walk.turn(Math.atan2(-2 - w.x, 0 - w.z), 0.12); return "ok"; })()`);
      await pause(2500);
      await tab.shoot(`${OUT}nest-dragon-${tag}.png`);
    }
  }
  // the gap of the parapet in the east: the hero is walked at it and must stay on the floor
  r = await walkTo(tab, 24.5, 0, 0, { near: 0.6, most: 40000 });
  await tab.evaluate(`window.__walk.turn(${Math.PI / 2}, 0); "ok"`);
  await key(tab, "keyDown");
  await pause(3000);
  await key(tab, "keyUp");
  const edge = await where(tab);
  say(r.out === "there" && edge.place === "nest" && edge.x > 25 && edge.x <= 25.75, `walked at the gap of the parapet for three seconds, the hero is stopped at its line: ${fmt(edge)}`);
  await tab.evaluate(`(() => { const w = window.__walk.where(); window.__walk.turn(Math.atan2(-2 - w.x, 0 - w.z), 0.1); return "ok"; })()`);
  await pause(2000);
  await tab.shoot(`${OUT}nest-gap-${tag}.png`);
  // back: to the door of the little tower
  const back = (await doors(tab)).find((d) => d.id === "gallery-nest");
  say(!!back && back.state === "open", `the door back in the nest: ${JSON.stringify(back)}`);
  r = await walkTo(tab, start.x, start.z, 0, { near: 0.8 });
  say(r.out === "there", `walked back to the little tower: ${r.out}, ${fmt(r.at)}`);
  await tab.evaluate(`window.__walk.turn(${Math.atan2(back.at[0] - start.x, back.at[2] - start.z)}, 0); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}nest-door-back-${tag}.png`);
  r = await walkTo(tab, back.at[0], back.zone.z1 - 0.3, 0, { near: 0.1 });
  say(r.out === "door", `walked into the door of the little tower: ${r.out}, ${fmt(r.at)}`);
  say(await tab.until(`${WALKING} && window.__walk.where().place === "vestibule"`, 30000), `came back into the vestibule: ${fmt(await where(tab))}`);
  await pause(3000);
  const home = await where(tab);
  say(Math.abs(home.floor - nest.floor) < 0.1, `stands on the gallery, clear of the doorway: ${fmt(home)}`);
  await tab.shoot(`${OUT}vestibule-back-${tag}.png`);
  // the doorway of the nest seen from the gallery, and the second way: on foot through it
  say(await tab.evaluate(`window.__walk.put(${nest.at[0] - 1.6}, ${nest.at[2] + 2.6}, ${Math.atan2(1.6, -2.6)}, 0, ${nest.floor})`), "the hero is put before the doorway for the picture");
  await pause(2500);
  await tab.shoot(`${OUT}doorway-${tag}.png`);
  r = await walkTo(tab, nest.at[0], nest.zone.z1 - 0.3, nest.floor, { near: 0.1 });
  say(r.out === "door", `walked into the doorway of the nest: ${r.out}, ${fmt(r.at)}`);
  say(await tab.until(`${WALKING} && window.__walk.where().place === "nest"`, 30000), `came into the nest on foot: ${fmt(await where(tab))}`);
  r = await walkTo(tab, back.at[0], back.zone.z1 - 0.3, 0, { near: 0.1 });
  say(r.out === "door" && (await tab.until(`${WALKING} && window.__walk.where().place === "vestibule"`, 30000)), `and back to the vestibule: ${fmt(await where(tab))}`);
  // and down the stair again to the entrance
  r = await walkTo(tab, 0, 8, 0, { near: 0.8 });
  say(r.out === "there", `walked down from the gallery to the entrance: ${r.out}, ${fmt(r.at)}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${tag}: ${l}`);
  await tab.close();
  return red;
}

async function before(width, height) {
  const tab = await openTab(width, height, width <= 600);
  const tag = `w${width}`;
  await tab.goto(`/castle-walk?place=vestibule&by=gallery-east&stages=15&annexes=all&done=1`);
  const ok = await tab.until(WALKING);
  await pause(3000);
  const nest = (await doors(tab)).find((d) => d.id === "gallery-nest");
  const put = await tab.evaluate(`window.__walk.put(${nest.at[0] - 1.6}, ${nest.at[2] + 2.6}, ${Math.atan2(1.6, -2.6)}, 0, ${nest.floor})`);
  if (!put) console.log(`RED ${tag}: the hero could not be put before the wall for the picture`);
  await pause(2500);
  await tab.shoot(`${OUT}before-wall-${tag}.png`);
  // and where the emblem will hang: the wall is bare, and the key of action does nothing
  await tab.evaluate(`window.__walk.put(${-nest.at[0]}, ${nest.at[2] + 2.3}, ${Math.PI}, 0.05, ${nest.floor}); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}before-emblem-${tag}.png`);
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
  await pause(1500);
  const stayed = await where(tab);
  console.log(`${stayed.place === "vestibule" && stayed.phase === "walk" ? "ok " : "RED"} ${tag}: the key of action at the bare wall does nothing: ${fmt(stayed)}`);
  // the hero is walked at the wall where the doorway will be: it stays in the vestibule
  const r = await walkTo(tab, nest.at[0], nest.zone.z1 - 0.3, nest.floor, { near: 0.1, most: 8000 });
  const good = ok && nest.state === "absent" && r.at.place === "vestibule" && r.out !== "door";
  console.log(`${good ? "ok " : "RED"} ${tag}: before the nest is built the door is ${nest.state}; walked at the wall: ${r.out}, ${fmt(r.at)}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${tag}: ${l}`);
  await tab.close();
  return good ? 0 : 1;
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
let code = 0;
try {
  const sizes = [[1280, 800], [480, 844]];
  for (const [w, h] of sizes) code += process.argv[2] === "before" ? await before(w, h) : await walk(w, h);
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
  code = 1;
}
await browser.stop();
process.exit(code ? 1 : 0);
