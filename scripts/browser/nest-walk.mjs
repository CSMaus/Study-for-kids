// the ways the key of action takes the hero, walked in the browser on the page of development /castle-walk (the owner's word of 22.12.2026): the castle's entrance in the court lets no one in by
// itself, the line "F Enter the castle" stands in its doorway, and F takes the hero in under the cover of a long passage; in the vestibule the statuette of the dragon on its pedestal in the middle
// of the star takes it to the nest with F, and the door of the little tower brings it back beside the pedestal. the gallery has no emblem and no doorway of the nest. pictures in shots/nest/.
//   node scripts/browser/nest-walk.mjs          both widths (1280 and 480), with the pictures
//   node scripts/browser/nest-walk.mjs before   the vestibule before the nest is built (15 stages): no pedestal, and F in the middle of the star does nothing
// it starts its own browser with no window by the common rules (browser.mjs), on a port of its own (CDP_PORT, default 9394), and stops it at the end. the server of development must answer on
// localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9394;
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
      for (let waited = 0; waited < most; waited += 100) {
        if (await evaluate(`!!(${expression})`).catch(() => false)) return true;
        await pause(100);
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
const json = async (tab, expression) => JSON.parse(await tab.evaluate(`JSON.stringify(${expression})`));
const where = (tab) => json(tab, "window.__walk.where()");
const doors = (tab) => json(tab, "window.__walk.doors()");
const signs = (tab) => json(tab, "window.__walk.signs()");
const spawns = (tab) => json(tab, "window.__walk.spawns()");
const passage = (tab) => json(tab, "window.__walk.passage()");
const key = (tab, type, code = "KeyW", k = "w", vk = 87) => tab.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
const pressF = async (tab) => { await key(tab, "keyDown", "KeyF", "f", 70); await key(tab, "keyUp", "KeyF", "f", 70); };
const goLine = (tab) => tab.evaluate(`(() => { const g = document.querySelector('[data-walk="go"]'); return g ? g.innerText.replace(/\\s+/g, " ").trim() : ""; })()`);
const coverState = (tab) => tab.evaluate(`document.querySelector('[data-walk="cover"]')?.getAttribute("data-state") ?? "none"`);
const fmt = (w) => `${w.place} (${w.x.toFixed(2)}, ${w.z.toFixed(2)}) floor ${w.floor.toFixed(2)} ${w.phase}`;

/** the hero is walked to a point by the key "forward", turned each tenth of a second to the next point of the way the hook tells; it stops near the point, when the place changes, or late */
async function walkTo(tab, x, z, floor, { near = 0.45, most = 60000 } = {}) {
  const from = await where(tab);
  await key(tab, "keyDown");
  let out = "late";
  let at = from;
  try {
    for (let t = 0; t < most; t += 100) {
      const w = await where(tab);
      at = w;
      if (w.place !== from.place || w.phase !== "walk") { out = "door"; break; }
      if (Math.hypot(w.x - x, w.z - z) <= near && Math.abs(w.floor - floor) <= 1) { out = "there"; break; }
      const way = await json(tab, `window.__walk.route(${x}, ${z}, ${floor}, 2)`);
      if (!way) { out = "no way"; break; }
      const next = way.length > 1 ? way[1] : way[0];
      await tab.evaluate(`window.__walk.turn(${Math.atan2(next[0] - w.x, next[1] - w.z)}, 0); "ok"`);
      await pause(100);
    }
  } finally {
    await key(tab, "keyUp");
  }
  return { out, at };
}

/** F, and the passage watched: the cover half come, then whole, then the next place */
async function passWithF(tab, tag, name, to) {
  await pressF(tab);
  await pause(250);
  const half = await passage(tab);
  await tab.shoot(`${OUT}${name}-cover-half-${tag}.png`);
  const whole = (await tab.until(`document.querySelector('[data-walk="cover"]')?.getAttribute("data-state") === "shown"`, 15000)) ? "shown" : await coverState(tab);
  await tab.shoot(`${OUT}${name}-cover-${tag}.png`);
  const came = await tab.until(`${WALKING} && window.__walk.where().place === "${to}"`, 30000);
  return { half, whole, came };
}

async function walk(width, height) {
  const tab = await openTab(width, height, width <= 600);
  const tag = `w${width}`;
  let red = 0;
  const say = (ok, text) => { if (!ok) red++; console.log(`${ok ? "ok " : "RED"} ${tag}: ${text}`); };

  /* 1. the castle's entrance in the court */
  await tab.goto(`/castle-walk?place=world&by=village&stages=20&annexes=all&done=1`);
  say(await tab.until(WALKING), "the walk began in the world");
  await pause(3000);
  const entry = (await doors(tab)).find((d) => d.id === "entry");
  say(!!entry && entry.state === "open" && entry.key === true, `the castle's door is open and goes by the key: ${JSON.stringify(entry)}`);
  const mid = [(entry.zone.x0 + entry.zone.x1) / 2, (entry.zone.z0 + entry.zone.z1) / 2];
  const before = await tab.evaluate(`window.__walk.put(${mid[0]}, ${entry.zone.z1 + 3}, ${Math.PI}, 0.05, ${entry.floor})`);
  say(before, "the hero is put on the bridge before the door");
  await pause(1500);
  say((await goLine(tab)) === "", `no line before the doorway: "${await goLine(tab)}"`);
  let r = await walkTo(tab, mid[0], mid[1], entry.floor, { near: 0.3, most: 15000 });
  await pause(1500);
  const stays = await where(tab);
  say(r.out === "there" && stays.place === "world" && stays.phase === "walk", `walked into the doorway, the door did not take the hero: ${r.out}, ${fmt(stays)}`);
  const line = await goLine(tab);
  say(/F/.test(line) && /castle|замок/i.test(line), `the line in the doorway: "${line}"`);
  await tab.shoot(`${OUT}entrance-f-${tag}.png`);
  let p = await passWithF(tab, tag, "entrance", "vestibule");
  say(p.half.cover && p.half.fog > 0 && p.half.fog < 1, `a quarter of a second after F the cover is coming: ${JSON.stringify(p.half)}`);
  say(p.whole === "shown", `the cover is whole between the places: ${p.whole}`);
  say(p.came, `F brought the hero into the vestibule: ${fmt(await where(tab))}`);
  await pause(250);
  await tab.shoot(`${OUT}entrance-arrive-${tag}.png`);
  await pause(1200);
  say((await coverState(tab)) === "hidden", `the cover is gone in the vestibule: ${await coverState(tab)}`);

  /* 2. the statuette in the middle of the star */
  const sign = (await signs(tab)).find((x) => x.door === "gallery-nest");
  say(!!sign && sign.to === "nest", `the statuette is a way to the nest: ${JSON.stringify(sign)}`);
  say(!(await doors(tab)).some((d) => d.id === "gallery-nest"), "there is no door of the nest in the vestibule");
  const beside = (await spawns(tab))["gallery-nest"];
  // a picture from the entrance: the pedestal in the middle of the star, the hall behind it
  await tab.evaluate(`window.__walk.put(${sign.at[0] + 0.6}, ${sign.at[2] + 6}, ${Math.atan2(-0.6, -6)}, -0.12, 0); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}pedestal-hall-${tag}.png`);
  // close: the statuette at the height of the eye, from the side and from the front
  await tab.evaluate(`window.__walk.put(${sign.at[0] - 1.6}, ${sign.at[2] + 1.2}, ${Math.atan2(1.6, -1.2)}, -0.28, 0); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}statuette-close-${tag}.png`);
  r = await walkTo(tab, beside[0], beside[1], 0, { near: 0.3, most: 20000 });
  await tab.evaluate(`window.__walk.turn(${Math.atan2(sign.at[0] - beside[0], sign.at[2] - beside[1])}, -0.2); "ok"`);
  await pause(2000);
  const at = await goLine(tab);
  say(r.out === "there" && /F/.test(at) && /dragon|дракон/i.test(at), `walked up to the pedestal, the line: "${at}" (${r.out})`);
  await tab.shoot(`${OUT}statuette-f-${tag}.png`);
  p = await passWithF(tab, tag, "statuette", "nest");
  say(p.half.cover && p.whole === "shown", `the cover of the passage to the nest: ${JSON.stringify(p.half)}, ${p.whole}`);
  say(p.came, `F at the statuette brought the hero into the nest: ${fmt(await where(tab))}`);
  await pause(2500);
  await tab.shoot(`${OUT}nest-arrive-${tag}.png`);

  /* 3. back by the door of the little tower */
  const back = (await doors(tab)).find((d) => d.id === "gallery-nest");
  say(!!back && back.state === "open" && !back.key, `the door of the little tower goes by itself: ${JSON.stringify(back)}`);
  r = await walkTo(tab, back.at[0], back.zone.z1 - 0.3, 0, { near: 0.1, most: 30000 });
  say(r.out === "door", `walked into the door of the little tower: ${r.out}, ${fmt(r.at)}`);
  await pause(250);
  const out = await passage(tab);
  say(out.cover, `the way back goes under the cover too: ${JSON.stringify(out)}`);
  say(await tab.until(`${WALKING} && window.__walk.where().place === "vestibule"`, 30000), `came back into the vestibule: ${fmt(await where(tab))}`);
  await pause(2500);
  const home = await where(tab);
  say(Math.abs(home.x - beside[0]) < 0.05 && Math.abs(home.z - beside[1]) < 0.05 && Math.abs(home.floor) < 0.05, `stands beside the pedestal: ${fmt(home)}`);
  await tab.shoot(`${OUT}vestibule-back-${tag}.png`);

  /* 4. the gallery: the north wall with the big picture only */
  // on the gallery's walk, a step from its rail (the gallery is a strip along the north wall), looking along the wall: east of the big picture, where the doorway of the nest was, and west of it,
  // where the emblem hung
  const gallery = (await spawns(tab))["gallery-east"];
  const onGallery = gallery[1] - 0.2;
  say(await tab.evaluate(`window.__walk.put(-3, ${onGallery}, ${Math.atan2(4, -2.2)}, 0.05, ${gallery[2]})`), `the hero is put on the gallery (-3, ${onGallery.toFixed(2)})`);
  await pause(2500);
  await tab.shoot(`${OUT}gallery-north-east-${tag}.png`);
  say(await tab.evaluate(`window.__walk.put(3, ${onGallery}, ${Math.atan2(-4, -2.2)}, 0.05, ${gallery[2]})`), `the hero is put on the gallery (3, ${onGallery.toFixed(2)})`);
  await pause(2500);
  await tab.shoot(`${OUT}gallery-north-west-${tag}.png`);
  await pressF(tab);
  await pause(1500);
  const stayed = await where(tab);
  say(stayed.place === "vestibule" && stayed.phase === "walk", `F on the gallery does nothing: ${fmt(stayed)}`);

  /* 5. out to the court: by walking, under the cover */
  r = await walkTo(tab, 0, 8, 0, { near: 0.8, most: 40000 });
  say(r.out === "there", `walked down from the gallery to the entrance: ${r.out}, ${fmt(r.at)}`);
  const exit = (await doors(tab)).find((d) => d.id === "entry");
  // the edge of the doorway on the side of the hall, as the way back from the nest walks into the door of the little tower
  r = await walkTo(tab, exit.at[0], exit.zone.z0 + 0.3, 0, { near: 0.1, most: 20000 });
  say(r.out === "door", `walked out by the entrance: ${r.out}, ${fmt(r.at)}`);
  say((await passage(tab)).cover, "the way out goes under the cover too");
  say(await tab.until(`${WALKING} && window.__walk.where().place === "world"`, 30000), `came out into the court: ${fmt(await where(tab))}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${tag}: ${l}`);
  await tab.close();
  return red;
}

async function bare(width, height) {
  const tab = await openTab(width, height, width <= 600);
  const tag = `w${width}`;
  await tab.goto(`/castle-walk?place=vestibule&by=entry&stages=15&annexes=all&done=1`);
  const ok = await tab.until(WALKING);
  await pause(3000);
  const none = (await signs(tab)).length === 0;
  await tab.evaluate(`window.__walk.put(0, 5.5, ${Math.PI}, -0.15, 0); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}before-star-${tag}.png`);
  await walkTo(tab, 0, 3.5, 0, { near: 0.3, most: 15000 });
  await pressF(tab);
  await pause(1500);
  const stayed = await where(tab);
  const good = ok && none && stayed.place === "vestibule" && stayed.phase === "walk" && (await goLine(tab)) === "";
  console.log(`${good ? "ok " : "RED"} ${tag}: before the nest is built there is no statuette and F in the star does nothing: ${fmt(stayed)}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${tag}: ${l}`);
  await tab.close();
  return good ? 0 : 1;
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
let code = 0;
try {
  const sizes = [[1280, 800], [480, 844]];
  for (const [w, h] of sizes) code += process.argv[2] === "before" ? await bare(w, h) : await walk(w, h);
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
  code = 1;
}
await browser.stop();
process.exit(code ? 1 : 0);
