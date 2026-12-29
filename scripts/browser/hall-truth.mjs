// the hall of the burrow, its bodies and its faces (.local/tasks/hall-truth.md, step 1), seen in the game itself at 844x390 by day:
//   CDP_PORT=9399 node scripts/browser/hall-truth.mjs      (ONLY=walk,flicker,look)
// walk: the sheet shots/hall-truth/walk1.png, 12 frames 100 ms apart: onto the west pole from the bank at three places, along it to the far bank, off it between two ties into the
//   water, a jump out of the water under it; where the hero is, is printed for each.
// flicker: flicker1.png, 6 frames 33 ms apart while the camera turns slowly, at the lowest step out of the water and at the poles (a shell with no card proves no flicker: the test does).
// look: look1.png, the places whose drawing was made anew (the ground, the stair, the steps out of the water, the arch, the chest, the boards).
// frames: shots/hall-truth/frames/. starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9399;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "hall-truth";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
const OUT = `${DIR}frames/`;
mkdirSync(OUT, { recursive: true });
limit(600000, "hall-truth");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = (id) => !wanted || wanted.includes(id);

const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("en");
  return "seeded";
})()`;
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
/**
 * (put, a short step forward, and put again: `put` turns the look and not the body, and the camera of the third person comes round behind the body as the hero goes, so a hero put with
 * its body turned another way walks a curve. after the short step the body faces the way of the look, and the second put is exact)
 */
const put = async (tab, x, z, yaw, pitch = 0, floor = 0) => {
  const call = `window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, ${floor})`;
  await tab.evaluate(call);
  for (const type of ["keyDown", "keyUp"]) {
    await tab.send("Input.dispatchKeyEvent", { type, code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
    await pause(type === "keyDown" ? 120 : 400);
  }
  return tab.evaluate(call);
};
const GO = `document.querySelector('[data-walk="go"]')`;
/**
 * the riddle of the bridge as the game itself holds it: after a file was changed under a running server the address of a module has a mark of time, and the bare address would be
 * another copy of it. the address is read out of the module that draws the things, as the server gives it now
 */
const STAGE = `fetch("/src/castle/burrow/hall/thingsLife.ts").then((r) => r.text()).then((t) => import(/["']([^"']*bridgeStage\\.ts[^"']*)["']/.exec(t)[1]))`;
/** a tab with the hero down in the hall (as hall-shots.mjs goes down) */
async function hallTab() {
  const tab = await openTab(844, 390, { mobile: true });
  await tab.goto("/castle", 3000);
  await tab.evaluate(SEED);
  await down(tab);
  return tab;
}
/** the page is loaded anew (nothing is seeded: what the browser keeps is what there is), the walk is begun and the hero goes down into the hall by the slit of the stump */
async function down(tab) {
  await tab.goto("/castle", 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  say(await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000), "the walk began");
  await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
  const began = await tab.evaluate(`window.__walk.where().place`);
  console.log(`the walk began in: ${began}`);
  // (LIGHT=form: the world before the way down, to see that it is as light as it was)
  if (process.env.LIGHT === "form" && began !== "hall") await tab.shoot(`${OUT}form-world.png`);
  // (a walk that is continued may begin in the hall itself: then there is no way down to go)
  if (began !== "hall") {
    await put(tab, -14.2, -18.5, WEST);
    await pause(2000);
    await put(tab, -15.7, -18.5, WEST);
    await until(tab, `${GO} !== null`, 6000);
    // (the way down is timed, for ONLY=soft: from the press of the key to the first frame with the hero in the hall, and the longest gap between two frames on the way)
    await tab.evaluate(`(() => {
      const g = (window.__descent = { t0: performance.now(), last: performance.now(), worst: 0, hall: null, on: true });
      const tick = (now) => {
        if (!g.on) return;
        g.worst = Math.max(g.worst, now - g.last);
        g.last = now;
        if (g.hall === null && window.__walk.where().place === "hall") g.hall = now - g.t0;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      return "ok";
    })()`);
    await tab.evaluate(`${GO}?.click(); "ok"`);
  }
  say(await until(tab, `window.__walk.where().place === "hall" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling`, 20000), "down in the hall");
  await pause(1800);
  descent = JSON.parse((await tab.evaluate(`(() => { const g = window.__descent; if (g) g.on = false; return JSON.stringify(g ?? null); })()`)) ?? "null");
}
let descent = null;
const notes = (tab, tag) => {
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools")).slice(0, 10)) console.log(`console ${tag}: ${l}`);
};

const groups = { walk: [], flicker: [], look: [] };
try {
  const tab = await hallTab();
  const key = (type, code, name) => tab.send("Input.dispatchKeyEvent", { type, code, key: name, windowsVirtualKeyCode: name === " " ? 32 : name.toUpperCase().charCodeAt(0) });
  const where = async () => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
  const brief = (w) => `x ${Number(w.x ?? w.at?.[0]).toFixed(2)}, z ${Number(w.z ?? w.at?.[2]).toFixed(2)}, пол ${Number(w.floor ?? w.at?.[1]).toFixed(2)}${w.lift ? `, над полом ${Number(w.lift).toFixed(2)}` : ""}${w.water ? ", в воде" : ""}`;
  /** frames 100 ms apart while a key is held; each with where the hero is */
  const held = async (id, title, count, keys, every = 100) => {
    const list = [];
    for (const [code, name] of keys) await key("keyDown", code, name);
    const began = Date.now();
    for (let n = 0; n < count; n++) {
      const left = (n + 1) * every - (Date.now() - began);
      if (left > 0) await pause(left);
      const file = `${OUT}${id}-${n}.png`;
      await tab.shoot(file);
      const w = await where();
      list.push({ file, words: `${n + 1}. ${((Date.now() - began) / 1000).toFixed(2)} с: ${brief(w)}` });
    }
    for (const [code, name] of keys) await key("keyUp", code, name);
    await pause(700);
    const end = await where();
    console.log(`${id}: ${title}: в конце ${brief(end)}; ${JSON.stringify(end)}`);
    groups.walk.push({ title: `${title}. В конце: ${brief(end)}`, list });
    return end;
  };
  const W = [["KeyW", "w"]];

  if (want("walk")) {
    // onto the west pole (x -2) from the bank at three places: by the post, at the middle of the pole, and from the board that lies nearest (the 1), walking west along the bank and north
    await put(tab, -2.2, 9.6, NORTH, -0.45, 1);
    await pause(1500);
    let end = await held("on-post", "С берега у столбика на западную жердь (вперёд, на север)", 2, W);
    say(Math.abs(end.floor - 0.02) < 0.05 || end.z < 9, `by the post: went off the bank (floor ${end.floor}, z ${end.z})`);
    await put(tab, -2, 9.6, NORTH, -0.45, 1);
    await pause(1500);
    end = await held("on-middle", "С берега по оси жерди", 2, W);
    say(end.z < 9, `on the axis: went off the bank (floor ${end.floor}, z ${end.z})`);
    await put(tab, 4.6, 9.6, Math.atan2(-2 - 4.6, 8 - 9.6) + Math.PI * 2, -0.35, 1.3);
    await pause(1500);
    end = await held("on-board", "С доски «1» наискось к жерди", 2, W, 700);
    // along the pole to the far bank
    await put(tab, -2, 8.4, NORTH, -0.45, 0.02);
    await pause(1500);
    end = await held("along", "По западной жерди до того берега", 2, W, 1400);
    say(end.z < -5 && Math.abs(end.floor) < 0.05, `along the pole: on the far bank (floor ${end.floor}, z ${end.z})`);
    // off the pole between two ties, into the water
    await put(tab, -2, 6, EAST, -0.5, 0.02);
    await pause(1500);
    end = await held("fall", "С жерди на восток, между перемычками: в воду", 2, W, 200);
    say(end.floor < -2, `between the ties: in the water (floor ${end.floor}, x ${end.x})`);
    // a jump out of the water under the pole
    await put(tab, -2, 6, NORTH, -0.3, -3);
    await pause(1500);
    end = await held("jump", "Прыжок из воды под жердью (жердь — потолок)", 2, [["Space", " "]], 150);
    say(end.floor < -2, `under the pole: still in the water after the jump (floor ${end.floor})`);
  }

  // (ONLY=probe: where the hero is every 100 ms of the walk along the west pole, for the one who looks into a fall off it)
  if (wanted?.includes("probe")) {
    await put(tab, -2, 8.4, NORTH, -0.45, 0.02);
    await pause(1500);
    await key("keyDown", "KeyW", "w");
    for (let n = 0; n < 28; n++) {
      await pause(100);
      const w = await where();
      console.log(`probe ${n}: x ${w.x.toFixed(3)} z ${w.z.toFixed(3)} floor ${w.floor.toFixed(2)} lift ${w.lift.toFixed(2)} yaw ${w.yaw.toFixed(4)} ${w.gait}`);
    }
    await key("keyUp", "KeyW", "w");
  }

  if (want("flicker")) {
    const turn = async (id, title, at) => {
      const list = [];
      await put(tab, ...at);
      await pause(2200);
      const began = Date.now();
      for (let n = 0; n < 6; n++) {
        await tab.evaluate(`window.__walk.put(${at[0]}, ${at[1]}, ${at[2] + n * 0.012}, ${at[3]}, ${at[4]})`);
        const left = (n + 1) * 33 - (Date.now() - began);
        if (left > 0) await pause(left);
        const file = `${OUT}${id}-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${((Date.now() - began) / 1000).toFixed(2)} с` });
      }
      groups.flicker.push({ title, list });
    };
    await turn("f-step", "Нижняя ступень выхода из воды (с отмели, взгляд на юго-восток), камера поворачивается", [10.6, 6.6, EAST - 0.5, -0.25, -2.44]);
    await turn("f-poles", "Жерди и перемычки с берега, камера поворачивается", [1.3, 9.5, NORTH + 0.22, -0.5, 1]);
  }

  if (want("look")) {
    const POINTS = [
      { id: "first", at: null, words: "с площадки входа" },
      { id: "stair", at: [13, 10.2, 4.4, 0.16, 1], words: "лестница, площадка: кора на боках — грани самой лестницы" },
      { id: "cushion", at: [-6.5, 9.5, SOUTH, -0.2, 1], words: "мох под лестницей, бок лестницы и площадки" },
      { id: "out", at: [10.2, 6.2, EAST - 0.3, -0.2, -2.44], words: "ступени из воды с отмели" },
      { id: "bank-side", at: [-1, 3, SOUTH, -0.1, -3], words: "бок своего берега из воды" },
      { id: "poles", at: [1.3, 9.5, NORTH + 0.22, -0.5, 1], words: "жерди, пазы, перемычки" },
      { id: "boards", at: [3.2, 9.9, EAST, -0.42, 1], words: "доски" },
      { id: "arch", at: [5.2, -7.6, NORTH - 0.12, 0.1, 0], words: "арка — один корень, гриб-фонарь" },
      { id: "ledge", at: [-3, -7, NORTH - 0.1, 0.3, 0], words: "уступ с сундуком, корни под ним" },
    ];
    // (PLACES=first,arch: these places only)
    const places = process.env.PLACES?.split(",");
    for (const p of POINTS.filter((q) => !places || places.includes(q.id))) {
      if (p.at) {
        say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
        await pause(1200);
      } else {
        await put(tab, -10, 9, NORTH - 0.9, -0.3, 9);
        await pause(1200);
      }
      const file = `${OUT}look-${p.id}.png`;
      await tab.shoot(file);
      groups.look.push({ file, words: p.words });
    }
  }
  // (ONLY=roots: step 2, the roots of the walls: the sheet roots-look.png, and the cost of a frame from the platform with the processor slowed 4 times)
  if (wanted?.includes("roots")) {
    const POINTS = [
      { id: "north", at: [0, 10.5, NORTH, 0.16, 1], words: "северная стена целиком, со своего берега" },
      { id: "west", at: [-1, -6.5, WEST, 0.2, 0], words: "западная стена целиком, с того берега" },
      { id: "east", at: [1, -6.5, EAST, 0.2, 0], words: "восточная стена целиком, с того берега" },
      { id: "bend", at: [13.6, 10.4, 5.3, 0.75, 1], words: "стык свода со стеной вблизи (южная стена, x 9): ребро сгибается на стену" },
      { id: "foot", at: [-11, -10.6, EAST, 0.1, 0], words: "вдоль северной стены: корни у пола, пятки, тонкие корни веером" },
      { id: "platform", at: [-10, 9, NORTH - 0.9, -0.3, 9], words: "с площадки входа" },
    ];
    groups.roots = [];
    // (through the hero's eyes, so nothing stands before the wall; the last, from the platform, with the hero in the frame)
    await tab.evaluate(`window.__game?.set("camera", "first"); "ok"`);
    for (const p of POINTS) {
      if (p.id === "platform") await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
      say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
      await pause(2200);
      const file = `${OUT}roots-${p.id}.png`;
      await tab.shoot(file);
      groups.roots.push({ file, words: p.words });
    }
    await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await pause(1500);
    const drawn = await tab.measure(5000);
    await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    console.log(`cost platform x4: calls ${drawn.draws} (most ${drawn.maxDraws}), triangles ${drawn.tris} (most ${drawn.maxTris}); gap mean ${drawn.mean} ms, worst ${drawn.worst}, over 50 ms: ${drawn.slow}; ${drawn.frames} frames`);
  }
  // (ONLY=planks: step 5a, the riddle of the boards by hand: the 1, the 2 and the 4 are taken and laid, the bridge is walked over and back. the sheets planks-motion.png (a board on
  // the shoulder, 12 frames 100 ms apart) and planks-walk.png; the hero is put near each place, and walks and presses the line of the key itself)
  if (wanted?.includes("planks")) {
    groups.motion = [];
    groups.planks = [];
    const riddle = async () => JSON.parse(await tab.evaluate(`${STAGE}.then((m) => JSON.stringify({ held: m.stage.bridge.held, laid: m.stage.bridge.laid, lying: Object.keys(m.stage.bridge.lying) }))`));
    const line = () => tab.evaluate(`${GO}?.getAttribute("data-go") ?? null`);
    const shot = async (id, words) => {
      const file = `${OUT}planks-${id}.png`;
      await tab.shoot(file);
      const [w, r] = [await where(), await riddle()];
      groups.planks.push({ file, words: `${words}: ${brief(w)}; на плече ${r.held ?? "нет"}, в мосту [${r.laid}]` });
    };
    /** the line of the key is the one wanted; it is pressed; the riddle after */
    const press = async (wantLine, id, words) => {
      await pause(500);
      const got = await line();
      say(got === wantLine, `the key says ${got} (wanted ${wantLine})`);
      await shot(`${id}-a`, `${words}: подпись «${got}»`);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      await pause(700);
      await shot(`${id}-b`, `${words}: после нажатия`);
      return riddle();
    };
    const strip = async (id, title, count, every, keys, into) => {
      const list = [];
      for (const [code, name] of keys) await key("keyDown", code, name);
      const began = Date.now();
      for (let n = 0; n < count; n++) {
        const left = (n + 1) * every - (Date.now() - began);
        if (left > 0) await pause(left);
        const file = `${OUT}planks-${id}-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${((Date.now() - began) / 1000).toFixed(2)} с: ${brief(await where())}` });
      }
      for (const [code, name] of keys) await key("keyUp", code, name);
      strip.seconds = (Date.now() - began) / 1000;
      await pause(600);
      into.push({ title, list });
      return where();
    };
    // the 1: taken by the stair, carried west along the bank (the sheet of motion), laid from the bank
    await put(tab, 3.6, 10, EAST, -0.3, 1);
    await pause(1200);
    let r = await press("walk.burrow.take1", "take1", "У доски 1");
    say(r.held === 0, `the 1 is on the shoulder (${JSON.stringify(r)})`);
    await put(tab, 3.6, 10, WEST, -0.2, 1);
    await pause(1200);
    let end = await strip("motion", "Доска 1 на плече, герой идёт на запад вдоль берега (скорость 4), 12 кадров через 100 мс", 12, 100, W, groups.motion);
    // (the keys of a shell come late by a fifth of a second: the speed itself, 4, is held by the test of the walk; here only that it is slower than the 5 of free hands)
    say((3.6 - end.x) / strip.seconds > 3.2 && (3.6 - end.x) / strip.seconds < 4.2, `with the 1 the hero went ${(3.6 - end.x).toFixed(2)} blocks in ${strip.seconds.toFixed(2)} s`);
    await put(tab, -1, 9.7, NORTH, -0.45, 1);
    await pause(1200);
    r = await press("walk.burrow.lay", "lay1", "У жердей с доской 1");
    say(r.laid.join() === "0" && r.held === null, `the 1 is laid (${JSON.stringify(r)})`);
    say((await line()) === "walk.burrow.takeoff", "with a free shoulder there the key takes the board off");
    // the first 2 (it lies on top of the heap): taken, put down on the bank, taken again, laid from the end of the 1
    await put(tab, 14.6, 10, WEST, -0.3, 1);
    await pause(1200);
    r = await press("walk.burrow.take2", "take2", "У верхней доски 2");
    say(r.held === 4, `the first 2 is on the shoulder (${JSON.stringify(r)})`);
    await put(tab, 2.5, 10, WEST, -0.3, 1);
    await pause(1200);
    r = await press("walk.burrow.put", "put2", "На берегу с доской 2");
    say(r.held === null && r.lying.includes("4"), `the 2 is put down (${JSON.stringify(r)})`);
    r = await press("walk.burrow.take2", "retake2", "У положенной доски 2");
    await put(tab, -1, 8.2, NORTH, -0.45, 0.02);
    await pause(1200);
    r = await press("walk.burrow.lay", "lay2", "На конце доски 1 с доской 2");
    say(r.laid.join() === "0,4", `the 2 is laid (${JSON.stringify(r)})`);
    // the 4 by the south wall, laid from the end of the 2: the bridge is built
    await put(tab, 13.5, 10.7, SOUTH, -0.3, 1);
    await pause(1200);
    r = await press("walk.burrow.take4", "take4", "У доски 4");
    say(r.held === 2, `the 4 is on the shoulder (${JSON.stringify(r)})`);
    await put(tab, -1, 4.2, NORTH, -0.45, 0.02);
    await pause(1200);
    r = await press("walk.burrow.lay", "lay4", "На конце доски 2 с доской 4");
    say(r.laid.join() === "0,4,2", `the bridge is built (${JSON.stringify(r)})`);
    say((await line()) === null, "on the built bridge the key does nothing");
    // over the bridge between the poles to the far bank, and back (the near bank is a block over the bridge: a jump)
    await put(tab, -1, 9.7, NORTH, -0.45, 1);
    await pause(1200);
    end = await strip("over", "По мосту между жердями на тот берег (вперёд)", 6, 600, W, groups.planks);
    say(end.z < -5 && Math.abs(end.floor) < 0.05, `over the bridge: on the far bank (floor ${end.floor}, z ${end.z})`);
    // (the body is turned round first: put twice, so the hero does not walk a curve off the bridge)
    await put(tab, -1, -6.6, SOUTH, -0.45, 0);
    await pause(1500);
    await put(tab, -1, -5.6, SOUTH, -0.45, 0);
    await pause(1500);
    end = await strip("back", "Обратно по мосту (вперёд)", 4, 600, W, groups.planks);
    end = await strip("back-jump", "У своего берега: вперёд и прыжок", 3, 400, [...W, ["Space", " "]], groups.planks);
    say(end.z > 9 && Math.abs(end.floor - 1) < 0.05, `back: on the near bank (floor ${end.floor}, z ${end.z})`);
  }
  // (ONLY=ramp: the ramp to the ledge with the chest (.local/tasks/hall-chest.md). the bridge is built of the 1, the 2 and the 4 by the key of action; the two boards it left over,
  // the 2 and the 3, are taken where they lie and laid into the ramp, from before its foot and from the end of the first; the whole ramp is walked up and the ledge is stepped onto.
  // the frames ramp-*.png)
  if (wanted?.includes("ramp")) {
    const riddle = async () => JSON.parse(await tab.evaluate(`${STAGE}.then((m) => JSON.stringify({ held: m.stage.bridge.held, laid: m.stage.bridge.laid, ramp: m.stage.bridge.ramp ?? [] }))`));
    const line = () => tab.evaluate(`${GO}?.getAttribute("data-go") ?? null`);
    /** the hero is put, the line of the key is the one wanted, and it is pressed; a frame after when it is named */
    const act = async (at, wantLine, id) => {
      await put(tab, ...at);
      await pause(1200);
      const got = await line();
      say(got === wantLine, `the key says ${got} (wanted ${wantLine})`);
      if (id) await tab.shoot(`${OUT}ramp-${id}-a.png`);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      await pause(900);
      if (id) await tab.shoot(`${OUT}ramp-${id}-b.png`);
      return riddle();
    };
    // the bridge, by the places of ONLY=planks
    await act([3.6, 10, EAST, -0.3, 1], "walk.burrow.take1");
    await act([-1, 9.7, NORTH, -0.45, 1], "walk.burrow.lay");
    await act([14.6, 10, WEST, -0.3, 1], "walk.burrow.take2");
    await act([-1, 8.2, NORTH, -0.45, 0.02], "walk.burrow.lay");
    await act([13.5, 10.7, SOUTH, -0.3, 1], "walk.burrow.take4");
    let r = await act([-1, 4.2, NORTH, -0.45, 0.02], "walk.burrow.lay");
    say(r.laid.join() === "0,4,2", `the bridge is built (${JSON.stringify(r)})`);
    // the bare poles of the ramp, from the far bank by the end of the bridge and from before their foot
    await put(tab, 2.5, -6.2, WEST, -0.05, 0);
    await pause(1200);
    await tab.shoot(`${OUT}ramp-bare.png`);
    await put(tab, -12.6, -8.45, EAST, 0, 0);
    await pause(1200);
    await tab.shoot(`${OUT}ramp-bare-foot.png`);
    // the second 2 (it lay on the 3), taken on the near bank and laid from before the foot of the ramp
    r = await act([13.3, 10, WEST, -0.3, 1], "walk.burrow.take2");
    say(r.held === 3, `the second 2 is on the shoulder (${JSON.stringify(r)})`);
    r = await act([-10.4, -8.45, EAST, -0.1, 0], "walk.burrow.lay", "lay2");
    say(r.ramp.join() === "3" && r.held === null, `the 2 is laid into the ramp (${JSON.stringify(r)})`);
    say((await line()) === "walk.burrow.takeoff", "with a free shoulder there the key takes the board off the ramp");
    // the 3, laid from the end of the 2: the ramp is whole
    r = await act([5.6, 10, EAST, -0.3, 1], "walk.burrow.take3");
    say(r.held === 1, `the 3 is on the shoulder (${JSON.stringify(r)})`);
    r = await act([-6.3, -8.45, EAST, -0.1, 1.6], "walk.burrow.lay", "lay3");
    say(r.ramp.join() === "3,1", `the ramp is whole (${JSON.stringify(r)})`);
    say((await line()) === null, "on the whole ramp the key does nothing");
    await put(tab, 2.5, -6.2, WEST, -0.05, 0);
    await pause(1200);
    await tab.shoot(`${OUT}ramp-whole.png`);
    // up the ramp from before its foot, and from its top north onto the ledge
    await put(tab, -11, -8.45, EAST, -0.1, 0);
    await pause(1200);
    await key("keyDown", "KeyW", "w");
    await pause(1000);
    await tab.shoot(`${OUT}ramp-up.png`);
    await pause(600);
    await key("keyUp", "KeyW", "w");
    await pause(500);
    let end = await where();
    say(end.floor > 1.5 && Math.abs(end.z + 8.45) < 1, `up the ramp: on its boards (floor ${end.floor}, x ${end.x})`);
    await put(tab, -0.3, -8.45, NORTH, -0.3, 3.95);
    await pause(1200);
    await key("keyDown", "KeyW", "w");
    await pause(450);
    await key("keyUp", "KeyW", "w");
    await pause(700);
    end = await where();
    say(Math.abs(end.floor - 4) < 0.07 && end.z < -9.9, `on the ledge (floor ${end.floor}, z ${end.z})`);
    await tab.evaluate(`window.__walk.turn(${WEST}, -0.35)`);
    await pause(900);
    await tab.shoot(`${OUT}ramp-ledge.png`);
    // the chest from the eyes of the hero, who stands on the ledge where the ramp let them: shut, at two moments of the lid's turn, and open
    const eyes = await where();
    await tab.evaluate(`window.__game?.set("camera", "first"); import("/src/castle/burrow/hall/things.ts").then(({ CHEST }) => window.__walk.turn(Math.atan2(CHEST.x - ${eyes.x}, CHEST.z - ${eyes.z}), -0.75))`);
    await pause(1200);
    await tab.shoot(`${OUT}chest-shut.png`);
    say((await line()) === "walk.burrow.chest", `by the chest the key says ${await line()}`);
    await tab.evaluate(`${GO}?.click(); "ok"`);
    for (const n of [1, 2]) {
      await pause(350);
      await tab.shoot(`${OUT}chest-turn-${n}.png`);
    }
    await pause(1800);
    await tab.shoot(`${OUT}chest-open.png`);
    say((await line()) !== "walk.burrow.chest", "the open chest is not opened again");
    say(await tab.evaluate(`${STAGE}.then((m) => m.stage.chest === true)`), "the riddle of the hall has the chest open");
  }
  // (ONLY=saved: the bridge is kept between visits. the 1, the 2 and the 4 are laid by the key of action, the browser's own record is read (kids_state, the castle's field `burrow`), the
  // page is loaded anew with nothing seeded, the hero goes down again: the riddle of the game is the built bridge, the hall has its light, the key does nothing on the bridge. one frame,
  // shots/hall-truth/saved.png, from the eyes of the hero on the near bank)
  if (wanted?.includes("saved")) {
    const riddle = async () => JSON.parse(await tab.evaluate(`${STAGE}.then((m) => JSON.stringify({ held: m.stage.bridge.held, laid: m.stage.bridge.laid, bright: m.stage.bright }))`));
    const stored = async () => JSON.parse(await tab.evaluate(`JSON.stringify(JSON.parse(localStorage.getItem("kids_state") ?? "{}")?.progress?.castle?.burrow ?? null)`));
    const line = () => tab.evaluate(`${GO}?.getAttribute("data-go") ?? null`);
    const press = async (wantLine) => {
      await pause(500);
      const got = await line();
      say(got === wantLine, `the key says ${got} (wanted ${wantLine})`);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      await pause(700);
    };
    say((await stored()) === null, "before a board is moved the browser keeps no riddle");
    // (the places of ONLY=planks: each board is taken where it lies and laid from where the boards end)
    for (const [takeAt, takeLine, layAt] of [
      [[3.6, 10, EAST, -0.3, 1], "walk.burrow.take1", [-1, 9.7, NORTH, -0.45, 1]],
      [[14.6, 10, WEST, -0.3, 1], "walk.burrow.take2", [-1, 8.2, NORTH, -0.45, 0.02]],
      [[13.5, 10.7, SOUTH, -0.3, 1], "walk.burrow.take4", [-1, 4.2, NORTH, -0.45, 0.02]],
    ]) {
      await put(tab, ...takeAt);
      await pause(1200);
      await press(takeLine);
      await put(tab, ...layAt);
      await pause(1200);
      await press("walk.burrow.lay");
    }
    let r = await riddle();
    say(r.laid.join() === "0,4,2", `the bridge is built (${JSON.stringify(r)})`);
    await pause(1000);
    const before = await stored();
    say(before?.version === 1 && JSON.parse(before.bridge).laid.join() === "0,4,2", `the browser keeps the built bridge (${JSON.stringify(before)})`);
    // the game is shut and opened: the page anew, the walk, down by the stump
    await down(tab);
    const after = await stored();
    say(JSON.stringify(after) === JSON.stringify(before), "after the page was loaded anew the browser keeps the same");
    r = await riddle();
    say(r.laid.join() === "0,4,2" && r.held === null, `down in the hall again the riddle is the built bridge (${JSON.stringify(r)})`);
    say(r.bright === 1, `the hall has the light of the built bridge at once (${r.bright})`);
    await put(tab, -1, 4.2, NORTH, -0.45, 0.02);
    await pause(1200);
    const w = await where();
    say(Math.abs(w.floor - 0.02) < 0.05 && w.z < 9, `the hero stands on the bridge over the water (${brief(w)})`);
    say((await line()) === null, "on the kept bridge the key does nothing");
    await tab.evaluate(`window.__game?.set("camera", "first"); "ok"`);
    await put(tab, 0.6, 10.4, Math.atan2(-3 - 0.6, 6 - 10.4) + Math.PI * 2, -0.3, 1);
    await pause(1500);
    await tab.shoot(`${DIR}saved.png`);
    console.log(`frame ${DIR}saved.png`);
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  }
  // (ONLY=rails: the bridge is not lost and its railing is set, the way a child plays. two boards are laid; with a board on the shoulder the hero walks at the edge of the bank and
  // stands (carry-edge.png); up by the root and down again, then the page anew and down: the two boards lie. the third is carried to the end of the laid boards (the hero stands there),
  // laid; by the atlas to the square and back down: the bridge stands. then the key sets the railing pair by pair (rails.png), and the page anew keeps it)
  if (wanted?.includes("rails")) {
    const riddle = async () => JSON.parse(await tab.evaluate(`${STAGE}.then((m) => JSON.stringify({ held: m.stage.bridge.held, laid: m.stage.bridge.laid, rails: m.stage.bridge.rails ?? 0, bright: m.stage.bright }))`));
    const stored = async () => JSON.parse(await tab.evaluate(`JSON.stringify(JSON.parse(localStorage.getItem("kids_state") ?? "{}")?.progress?.castle?.burrow ?? null)`));
    const line = () => tab.evaluate(`${GO}?.getAttribute("data-go") ?? null`);
    const press = async (wantLine, after = 700) => {
      await pause(500);
      const got = await line();
      say(got === wantLine, `the key says ${got} (wanted ${wantLine})`);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      await pause(after);
    };
    const takeLay = async (takeAt, takeLine, layAt, between) => {
      await put(tab, ...takeAt);
      await pause(1200);
      await press(takeLine);
      if (between) await between();
      await put(tab, ...layAt);
      await pause(1200);
      await press("walk.burrow.lay");
    };
    /** down by the stump with no page loaded anew (the way of `down`) */
    const descend = async () => {
      await put(tab, -14.2, -18.5, WEST);
      await pause(2000);
      await put(tab, -15.7, -18.5, WEST);
      await until(tab, `${GO} !== null`, 6000);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      say(await until(tab, `window.__walk.where().place === "hall" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling`, 20000), "down in the hall again");
      await pause(1800);
    };
    const edge = [];
    const walkOn = async (file, words, at) => {
      await put(tab, ...at);
      await pause(800);
      await key("keyDown", "KeyW", "w");
      await pause(1500);
      await key("keyUp", "KeyW", "w");
      await pause(500);
      const w = await where();
      await tab.shoot(`${OUT}${file}.png`);
      edge.push({ file: `${OUT}${file}.png`, words: `${words}: ${brief(w)}` });
      return w;
    };
    await takeLay([3.6, 10, EAST, -0.3, 1], "walk.burrow.take1", [-1, 9.7, NORTH, -0.45, 1]);
    // the 2 on the shoulder: toward the water from the bank east of the bridge, a second and a half of walking
    await takeLay([14.6, 10, WEST, -0.3, 1], "walk.burrow.take2", [-1, 8.2, NORTH, -0.45, 0.02], async () => {
      const w = await walkOn("carry-bank", "С доской 2 на плече шёл к воде 1,5 с с берега (x 2)", [2, 9.9, NORTH, -0.35, 1]);
      say(w.z >= 9 && Math.abs(w.floor - 1) < 0.05 && !w.water, `with a board the hero stands on the bank (${brief(w)})`);
    });
    let r = await riddle();
    say(r.laid.join() === "0,4", `two boards are laid (${JSON.stringify(r)})`);
    // 1. up by the root and down again
    await put(tab, -13.6, 12.2, WEST, 0, 9);
    await pause(1200);
    await press("walk.burrow.up", 300);
    say(await until(tab, `window.__walk.where().place === "world" && window.__walk.where().phase === "walk"`, 20000), "up in the world");
    await pause(2500);
    await descend();
    r = await riddle();
    say(r.laid.join() === "0,4" && r.held === null, `case 1, up and down: the two boards lie (${JSON.stringify(r)})`);
    // 2. the page anew
    await down(tab);
    r = await riddle();
    say(r.laid.join() === "0,4" && r.held === null, `case 2, the page anew: the two boards lie (${JSON.stringify(r)})`);
    // the 4 on the shoulder to the end of the laid boards (3 cells: z 3): it stands there; then it is laid
    await takeLay([13.5, 10.7, SOUTH, -0.3, 1], "walk.burrow.take4", [-1, 4.2, NORTH, -0.45, 0.02], async () => {
      const w = await walkOn("carry-deck", "С доской 4 на плече шёл 1,5 с по уложенным доскам к их концу (z 3)", [-1, 5.5, NORTH, -0.35, 0.02]);
      say(w.z >= 3 && Math.abs(w.floor - 0.02) < 0.05 && !w.water, `with a board the hero stands on the end of the laid boards (${brief(w)})`);
    });
    r = await riddle();
    say(r.laid.join() === "0,4,2", `the bridge is built (${JSON.stringify(r)})`);
    await pause(2500);
    // 3. by the atlas from the hall to the square of the village, back to the stump on foot, down
    await key("keyDown", "KeyM", "m");
    await key("keyUp", "KeyM", "m");
    const atlas = await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-beacon]')`, 15000);
    console.log(`the atlas opens in the hall: ${atlas}`);
    if (atlas) {
      await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-part="layer"]')?.getAttribute("data-phase") === "open"`, 10000);
      await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="village"]')?.click(); "ok"`);
      await until(tab, `!document.querySelector('[data-slot="castle-atlas"] [data-part="pages"][data-turning]') && document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="to-square"]')`, 10000);
      await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="to-square"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })); "ok"`);
      await pause(6000);
    } else {
      await put(tab, -13.6, 12.2, WEST, 0, 9);
      await pause(1200);
      await press("walk.burrow.up", 300);
      await pause(4000);
    }
    const away = await where();
    say(away.place === "world", `case 3: away in the world (${away.place}, ${brief(away)})`);
    await descend();
    r = await riddle();
    say(r.laid.join() === "0,4,2" && r.bright === 1, `case 3, away and back: the bridge stands (${JSON.stringify(r)})`);
    // the railing: from the head of the bridge the key sets a pair at a time; seen by the eyes of the hero from the bank
    await tab.evaluate(`window.__game?.set("camera", "first"); "ok"`);
    const HEAD = [0.4, 10.3];
    const along = Math.atan2(-2.6 - HEAD[0], 2 - HEAD[1]) + Math.PI * 2;
    await put(tab, HEAD[0], HEAD[1], along, -0.22, 1);
    await pause(1200);
    const rails = [];
    for (let n = 1; n <= 8; n++) {
      // (the light that runs along the whole railing is slowed for the frame)
      if (n === 8) await tab.evaluate(`${STAGE}.then((m) => { m.stage.pace = 0.3; return "ok"; })`);
      await press("walk.burrow.rail", n === 8 ? 2200 : 500);
      if (n % 2 === 0) {
        await tab.shoot(`${OUT}rails-${n}.png`);
        rails.push({ file: `${OUT}rails-${n}.png`, words: n === 8 ? "После 8-го нажатия: перила целые, огонёк бежит по поручням (замедлено)" : `После ${n}-го нажатия: ${n} пар стоек` });
      }
    }
    await tab.evaluate(`${STAGE}.then((m) => { m.stage.pace = 1; return "ok"; })`);
    await pause(2500);
    r = await riddle();
    say(r.rails === 8, `eight pairs stand (${JSON.stringify(r)})`);
    say((await line()) === null, "with the railing whole the key does nothing at the head of the bridge");
    const kept = await stored();
    say(JSON.parse(kept?.bridge ?? "{}").rails === 8, `the browser keeps the railing (${JSON.stringify(kept)})`);
    for (const [id, words, at] of [
      ["rails-bank", "Готовые перила с берега, восточнее моста", [3.2, 9.7, Math.atan2(-2 - 3.2, 4 - 9.7) + Math.PI * 2, -0.2, 1]],
      ["rails-on", "С моста, между перилами", [-1, 7.5, NORTH, -0.15, 0.02]],
      ["rails-far", "С того берега, на свой берег", [2.5, -6.5, Math.atan2(-1.5 - 2.5, 2 + 6.5), -0.1, 0]],
      ["rails-near", "Стойка с набалдашником и стойка с фонариком вблизи", [0.45, 9.6, Math.atan2(0.2 - 0.45, 7.6 - 9.6) + Math.PI * 2, -0.25, 1]],
    ]) {
      await put(tab, ...at);
      await pause(1200);
      await tab.shoot(`${OUT}${id}.png`);
      rails.push({ file: `${OUT}${id}.png`, words });
    }
    // on the railed bridge the hero walks to the west side and to the east one and stays on the boards
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    for (const [yaw, name] of [[WEST, "west"], [EAST, "east"]]) {
      await put(tab, -1, 2, yaw, -0.2, 0.02);
      await key("keyDown", "KeyW", "w");
      await pause(1500);
      await key("keyUp", "KeyW", "w");
      await pause(500);
      const w = await where();
      say(Math.abs(w.floor - 0.02) < 0.05 && !w.water && w.x > -2 && w.x < 0, `to the ${name} the railing holds the hero (${brief(w)})`);
    }
    // the page anew: the bridge and its railing stand
    await down(tab);
    r = await riddle();
    say(r.laid.join() === "0,4,2" && r.rails === 8, `after the page was loaded anew the bridge has its railing (${JSON.stringify(r)})`);
    groups.rails = rails;
    groups.edge = edge;
  }
  // (ONLY=built: step 5b. the thin poles with no board and with the bridge (thin.png), the moves of a board (planks-moves.png), a board too long (over.png), the built bridge
  // (built.png). the moves are slowed for the sheets by `stage.pace` (a shell takes a frame in a tenth of a second and more); each sheet says by how much)
  if (wanted?.includes("built")) {
    const riddle = async () => JSON.parse(await tab.evaluate(`${STAGE}.then((m) => JSON.stringify({ held: m.stage.bridge.held, laid: m.stage.bridge.laid, bright: m.stage.bright }))`));
    const pace = (v) => tab.evaluate(`${STAGE}.then((m) => { m.stage.pace = ${v}; return "ok"; })`);
    const line = () => tab.evaluate(`${GO}?.getAttribute("data-go") ?? null`);
    const click = () => tab.evaluate(`${GO}?.click(); "ok"`);
    const one = async (into, id, words) => {
      const file = `${OUT}b-${id}.png`;
      await tab.shoot(file);
      into.push({ file, words: `${words}: ${brief(await where())}` });
    };
    /** the hero is put, the line of the key is the one wanted, and it is pressed */
    const act = async (wantLine, x, z, yaw, floor, pitch = -0.4) => {
      await put(tab, x, z, yaw, pitch, floor);
      await pause(900);
      const got = await line();
      say(got === wantLine, `the key says ${got} (wanted ${wantLine}) at ${x}; ${z}`);
      await click();
      await pause(700);
      return riddle();
    };
    /** the same, looked at from another side (`look`), the move slowed `slow` times: `count` frames, `every` ms of the game apart */
    const moved = async (into, id, title, wantLine, x, z, yaw, floor, look, count, every, slow, after = null) => {
      await put(tab, x, z, yaw, -0.4, floor);
      await pause(700);
      if (look) await tab.evaluate(`window.__walk.turn(${look[0]}, ${look[1]})`);
      await pause(1200);
      const got = await line();
      say(got === wantLine, `the key says ${got} (wanted ${wantLine}) at ${x}; ${z}`);
      await pace(1 / slow);
      const list = [];
      await click();
      if (after) await tab.evaluate(after);
      const began = Date.now();
      for (let n = 0; n < count; n++) {
        const left = (n + 1) * every * slow - (Date.now() - began);
        if (left > 0) await pause(left);
        const file = `${OUT}b-${id}-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${((Date.now() - began) / slow / 1000).toFixed(2)} с игры` });
      }
      await pause(count * every * slow * 0.3 + 600);
      await pace(1);
      into.push({ title: `${title} (замедлено в ${slow} раз для съёмки; подпись кадра — время игры)`, list });
      return riddle();
    };
    groups.thin = [];
    groups.moves = [];
    groups.over = [];
    groups.built = [];
    // the thin poles with no board: from the bank, from the east along the bank, and one who walks off the bank along the west pole
    await put(tab, -1, 10.7, NORTH, -0.35, 1);
    await pause(1500);
    await one(groups.thin, "thin-bank", "Без досок, с берега за началом моста");
    await put(tab, 4.4, 10.2, Math.atan2(-1 - 4.4, 2 - 10.2) + Math.PI * 2, -0.3, 1);
    await pause(1500);
    await one(groups.thin, "thin-side", "Без досок, с берега сбоку");
    await put(tab, -2, 9.6, NORTH, -0.45, 1);
    await pause(800);
    await key("keyDown", "KeyW", "w");
    await pause(1800);
    await key("keyUp", "KeyW", "w");
    await pause(600);
    let w = await where();
    say(w.floor < -2 && w.z > -5, `along the west pole with no board: in the water (floor ${w.floor}, z ${w.z})`);
    await one(groups.thin, "thin-fall", "С берега по западной жерди вперёд 1,8 с: в воде");
    // the moves, with the upper 2: taken, put down, taken again, laid from the bank, taken off
    let r = await moved(groups.moves, "take", "Взять доску 2 (0,3 с), вид сбоку", "walk.burrow.take2", 14.6, 10, WEST, 1, [NORTH, -0.3], 6, 50, 5);
    say(r.held === 4, `the upper 2 is on the shoulder (${JSON.stringify(r)})`);
    r = await moved(groups.moves, "put", "Положить на землю (0,25 с) и пыль, вид сбоку", "walk.burrow.put", 2.5, 10, WEST, 1, [NORTH, -0.3], 6, 50, 5);
    say(r.held === null, `the 2 is put down (${JSON.stringify(r)})`);
    r = await act("walk.burrow.take2", 2.5, 10, WEST, 1);
    r = await moved(groups.moves, "lay", "В пазы с берега (0,4 с): ближний торец, потом дальний; вид сбоку", "walk.burrow.lay", -1, 9.7, NORTH, 1, [EAST, -0.35], 6, 80, 5);
    say(r.laid.join() === "4", `the 2 is laid (${JSON.stringify(r)})`);
    r = await moved(groups.moves, "off", "Снять последнюю (0,3 с), вид сбоку", "walk.burrow.takeoff", -1, 9.7, NORTH, 1, [EAST, -0.35], 6, 50, 5);
    say(r.held === 4 && r.laid.length === 0, `the 2 is taken off (${JSON.stringify(r)})`);
    r = await act("walk.burrow.put", 2.5, 10, WEST, 1);
    // the 4 from the bank, the 2 from its end: six cells; the other 2 is then one cell too long
    r = await act("walk.burrow.take4", 13.5, 10.7, SOUTH, 1);
    r = await act("walk.burrow.lay", -1, 9.7, NORTH, 1);
    r = await act("walk.burrow.take2", 2.5, 10, WEST, 1);
    r = await act("walk.burrow.lay", -1, 2.2, NORTH, 0.02);
    say(r.laid.join() === "2,4", `the 4 and the 2 are laid (${JSON.stringify(r)})`);
    await put(tab, 1.8, -6.8, Math.atan2(-1 - 1.8, -3.5 + 6.8) + Math.PI * 2, -0.55, 0);
    await pause(1200);
    await one(groups.thin, "thin-lights", "С того берега: шесть клеток под досками погасли, свободная седьмая светится");
    r = await act("walk.burrow.take2", 10.5, 11.6, NORTH, 1);
    say(r.held === 3, `the other 2 is on the shoulder (${JSON.stringify(r)})`);
    r = await moved(groups.over, "over", "Перебор: доска 2 при одной свободной клетке ложится горкой, клетка за концом моста мигает рыжим, доска съезжает на плечо (0,4 + 0,3 с)", "walk.burrow.lay", -1, -1.8, NORTH, 0.02, null, 8, 100, 4);
    say(r.held === 3 && r.laid.join() === "2,4", `too long: the riddle is as it was (${JSON.stringify(r)})`);
    r = await act("walk.burrow.put", 2.5, 10, WEST, 1);
    // the 1 shuts the seventh cell: looked at from the bank, with the rail, the river and the lantern in the picture
    r = await act("walk.burrow.take1", 3.6, 10, EAST, 1);
    // (from the eyes of the hero, put on the bank the moment the board is laid: behind it there the stair is, and the eye of the third person has no room)
    const from = [-3, 10.8, Math.PI + 0.1];
    r = await moved(groups.built, "built", "Седьмая клетка закрыта: волна по речке, гриб, запись на перилах; вид с берега глазами героя", "walk.burrow.lay", -1, -1.8, NORTH, 0.02, null, 12, 150, 4, `window.__game?.set("camera", "first"); window.__walk.put(${from[0]}, ${from[1]}, ${from[2]}, -0.25, 1)`);
    say(r.laid.join() === "2,4,0" && r.bright > 0.9, `the bridge is built and the hall is lighter (${JSON.stringify(r)})`);
    // (a board left on the bank may still be taken: only the boards of the built bridge are not)
    const after = await line();
    say(after !== "walk.burrow.takeoff" && after !== "walk.burrow.lay", `by the built bridge the key takes no board off it (${after})`);
    await pause(4000);
    await one(groups.built, "built-after", "Через 4 с после: зал светлее, запись тлеет");
    await tab.evaluate(`window.__walk.put(-4.2, 10.7, ${NORTH}, -0.6, 1)`);
    await pause(1500);
    await one(groups.built, "built-rail", "Запись на перилах вблизи, с берега, глазами героя");
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    await put(tab, -1, 10.7, NORTH, -0.35, 1);
    await pause(1500);
    await one(groups.thin, "thin-bridge", "С мостом 4 + 2 + 1, с берега за началом моста");
    await put(tab, -1, 9.7, NORTH, -0.45, 1);
    await pause(800);
    await key("keyDown", "KeyW", "w");
    await pause(3600);
    await key("keyUp", "KeyW", "w");
    await pause(600);
    w = await where();
    say(w.z < -5 && Math.abs(w.floor) < 0.05, `over the built bridge: on the far bank (floor ${w.floor}, z ${w.z})`);
    await one(groups.thin, "thin-over", "По мосту вперёд 3,6 с: на том берегу");
  }
  // (ONLY=relief: step 3, the relief of the sheets and the feet of the roots. RELIEF=before takes only the frames of «before» (frames/relief-before-*.png) and the cost; with no
  // RELIEF the frames of «after», and the sheets relief-compare.png (before and after side by side), relief-motion.png (the hero walks along the north wall) and relief-look.png)
  if (wanted?.includes("relief")) {
    const tag = process.env.RELIEF === "before" ? "before" : "after";
    const COMPARE = [
      { id: "north", at: [0, 10.5, NORTH, 0.16, 1], words: "северная стена со своего берега" },
      { id: "north6", at: [11, -7, NORTH, 0.1, 0], words: "северная стена с 6 блоков" },
      { id: "bank", at: [1.5, 10, WEST, -0.55, 1], words: "свой берег вблизи" },
      { id: "bark", at: [13, 10.2, 4.4, 0.16, 1], words: "кора лестницы" },
    ];
    groups.compare = [];
    await tab.evaluate(`window.__game?.set("camera", "first"); "ok"`);
    for (const p of COMPARE) {
      say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
      await pause(2200);
      await tab.shoot(`${OUT}relief-${tag}-${p.id}.png`);
      groups.compare.push({ file: `${OUT}relief-before-${p.id}.png`, words: `ДО: ${p.words}` }, { file: `${OUT}relief-after-${p.id}.png`, words: `ПОСЛЕ: ${p.words}` });
    }
    if (tag === "before") groups.compare = [];
    else {
      const LOOK = [
        { id: "platform", at: [-10, 9, NORTH - 0.9, -0.3, 9], third: true, words: "с площадки входа" },
        { id: "vault", at: [0, -7, SOUTH, 1, 0], words: "свод и верх южной стены, с того берега" },
        { id: "west", at: [-1, -6.5, WEST, 0.2, 0], words: "западная стена" },
        { id: "east", at: [1, -6.5, EAST, 0.2, 0], words: "восточная стена" },
        { id: "feet-nw", at: [-9, -6.5, NORTH + 0.6, -0.05, 0], words: "северная стена, корни у пола (к западному углу)" },
        { id: "feet-ne", at: [13, -6.5, NORTH + 0.5, -0.05, 0], words: "северная стена, корни у пола (восточная часть)" },
        { id: "feet-near", at: [-11.5, -10.3, NORTH, -0.3, 0], words: "пятки корня вблизи" },
        { id: "south-w", at: [3, 10, 0.82, 0.15, 1], words: "южная стена: корень у подножия лестницы" },
        { id: "south-e", at: [14.7, 9.8, SOUTH, 0, 1], words: "южная стена: корень в углу за досками" },
        { id: "wall-close", at: [11, -10, NORTH, 0.15, 0], words: "северная стена с 3 блоков" },
        { id: "bank-close", at: [1.5, 10.2, WEST - 0.9, -0.7, 1], words: "свой берег вблизи: мокрая кромка, камешки" },
        { id: "bark-close", at: [2, 9.8, SOUTH, 0.2, 1], words: "кора лестницы вблизи" },
      ];
      groups.reliefLook = [];
      for (const p of LOOK) {
        await tab.evaluate(`window.__game?.set("camera", "${p.third ? "third" : "first"}"); "ok"`);
        say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
        await pause(2200);
        const file = `${OUT}relief-look-${p.id}.png`;
        await tab.shoot(file);
        groups.reliefLook.push({ file, words: p.words });
      }
      // the hero walks east along the north wall, a little toward it: six frames
      await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
      await put(tab, -13, -9, EAST + 0.3, 0.08, 0);
      await pause(1500);
      const list = [];
      await key("keyDown", "KeyW", "w");
      const began = Date.now();
      for (let n = 0; n < 6; n++) {
        const left = (n + 1) * 170 - (Date.now() - began);
        if (left > 0) await pause(left);
        const file = `${OUT}relief-motion-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${((Date.now() - began) / 1000).toFixed(2)} с: ${brief(await where())}` });
      }
      await key("keyUp", "KeyW", "w");
      groups.reliefMotion = [{ title: "Герой идёт на восток вдоль северной стены", list }];
    }
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    await put(tab, -10, 9, NORTH - 0.9, -0.3, 9);
    await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await pause(1500);
    const drawn = await tab.measure(5000);
    await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    console.log(`cost ${tag} platform x4: calls ${drawn.draws} (most ${drawn.maxDraws}), triangles ${drawn.tris} (most ${drawn.maxTris}); gap mean ${drawn.mean} ms, worst ${drawn.worst}, over 50 ms: ${drawn.slow}; ${drawn.frames} frames`);
  }
  // (ONLY=water: step 4, the water of the little river. WATER=before takes only the frames of «before» (frames/water-before-*.png) and the cost; with no WATER the frames of «after»
  // and the sheets water-compare.png, water-motion.png (12 frames 100 ms of the game apart, the clock of the hall slowed by `stage.pace`), water-hero.png (the hero wades: rings and
  // a wake) and water-still.png (less motion: two frames 1.5 s apart are one picture))
  if (wanted?.includes("water")) {
    const tag = process.env.WATER === "before" ? "before" : "after";
    const pace = (v) => tab.evaluate(`${STAGE}.then((m) => { m.stage.pace = ${v}; return "ok"; })`);
    const first = (on) => tab.evaluate(`window.__game?.set("camera", "${on ? "first" : "third"}"); "ok"`);
    const BANK_VIEW = [3.2, 9.4, NORTH - 0.45, -0.42, 1];
    const COMPARE = [
      { id: "bank", at: BANK_VIEW, words: "речка с берега (взгляд на северо-восток, к отмели)" },
      { id: "shoal", at: [10.6, 6.6, WEST - 0.35, -0.28, -2.44], words: "речка с отмели (взгляд на запад, вдоль своего берега)" },
    ];
    groups.waterCompare = [];
    await first(true);
    for (const p of COMPARE) {
      say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
      await pause(2200);
      await tab.shoot(`${OUT}water-${tag}-${p.id}.png`);
      groups.waterCompare.push({ file: `${OUT}water-before-${p.id}.png`, words: `ДО: ${p.words}` }, { file: `${OUT}water-after-${p.id}.png`, words: `ПОСЛЕ: ${p.words}` });
    }
    if (tag === "before") groups.waterCompare = [];
    else {
      // the water itself moves: the clock of the hall goes 4 times slower, a frame each 100 ms of the game
      const SLOW = 4;
      await put(tab, ...BANK_VIEW);
      await pause(1500);
      await pace(1 / SLOW);
      let list = [];
      let began = Date.now();
      for (let n = 0; n < 12; n++) {
        const left = (n + 1) * 100 * SLOW - (Date.now() - began);
        if (left > 0) await pause(left);
        const file = `${OUT}water-motion-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${((Date.now() - began) / SLOW / 1000).toFixed(2)} с игры` });
      }
      await pace(1);
      groups.waterMotion = [{ title: `С берега, герой стоит; часы зала замедлены в ${SLOW} раза для съёмки, подпись кадра — время игры`, list }];
      // what stands in the water, near: the roots of the west wall from the water, the edge of the shoal and the steps out of it, the bank's foam
      groups.waterNear = [];
      const NEAR = [
        { id: "west", at: [-11.5, 2, WEST, -0.25, -3], words: "корни западной стены в воде: дуги перед опорой и след за ней" },
        { id: "east", at: [6.5, 2.5, EAST + 0.25, -0.3, -3], words: "отмель и ступени из воды, из речки: вода прозрачнее, видно дно" },
        { id: "foam", at: [3, 5.5, SOUTH, -0.3, -3], words: "свой берег из воды: кайма пены, тёмная кромка, у берега дно сквозь воду" },
        { id: "down", at: [10.6, 6.6, WEST, -0.9, -2.44], words: "под ногами на отмели: дно с камешками сквозь воду, кайма у ног героя" },
      ];
      for (const p of NEAR) {
        say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
        await pause(2200);
        const file = `${OUT}water-near-${p.id}.png`;
        await tab.shoot(file);
        groups.waterNear.push({ file, words: p.words });
      }
      // the hero wades east along the river: rings from it and a wake behind it
      await first(false);
      await put(tab, -6, 2, EAST, -0.55, -3);
      await pause(1500);
      list = [];
      await key("keyDown", "KeyW", "w");
      began = Date.now();
      for (let n = 0; n < 6; n++) {
        const left = (n + 1) * 300 - (Date.now() - began);
        if (left > 0) await pause(left);
        const file = `${OUT}water-hero-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${((Date.now() - began) / 1000).toFixed(2)} с: ${brief(await where())}` });
      }
      await key("keyUp", "KeyW", "w");
      await pause(1500);
      const stood = `${OUT}water-hero-stood.png`;
      await tab.shoot(stood);
      list.push({ file: stood, words: `Встал, через 1,5 с: кругов и следа больше нет. ${brief(await where())}` });
      groups.waterHero = [{ title: "Герой идёт по воде на восток (вперёд), вид от третьего лица", list }];
      // less motion: the water stands, two frames 1.5 s apart are one picture; and the hero wading gives no rings
      await first(true);
      await put(tab, ...BANK_VIEW);
      await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
      await pause(2500);
      const less = await tab.evaluate(`matchMedia("(prefers-reduced-motion: reduce)").matches`);
      say(less === true, `less motion is on (${less})`);
      const [a, b] = [`${OUT}water-still-0.png`, `${OUT}water-still-1.png`];
      const one = await tab.shoot(a);
      await pause(1500);
      const two = await tab.shoot(b);
      let differ = 0;
      for (let k = 0; k < Math.min(one.length, two.length); k++) if (one[k] !== two[k]) differ++;
      say(one.length === two.length && differ === 0, `less motion: two frames 1.5 s apart are the same file (${one.length} and ${two.length} bytes, ${differ} differ)`);
      groups.waterStill = [{ title: `«Меньше движения»: вода стоит. Байты двух кадров ${differ === 0 && one.length === two.length ? "совпали" : `разные (${differ})`}`, list: [{ file: a, words: "1. сразу" }, { file: b, words: "2. через 1,5 с" }] }];
      await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
      await pause(800);
    }
    // the cost: the river fills the picture (the worst for the water's own stuff), the processor slowed 4 times; then from the platform, as the steps before measured
    for (const [name, at, eyes] of [["river", BANK_VIEW, true], ["platform", [-10, 9, NORTH - 0.9, -0.3, 9], false]]) {
      await first(eyes);
      await put(tab, ...at);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await pause(1500);
      const drawn = await tab.measure(5000);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      console.log(`cost ${tag} ${name} x4: calls ${drawn.draws} (most ${drawn.maxDraws}), triangles ${drawn.tris} (most ${drawn.maxTris}); gap mean ${drawn.mean} ms, worst ${drawn.worst}, over 50 ms: ${drawn.slow}; ${drawn.frames} frames`);
    }
    await first(false);
  }
  // (ONLY=soft: the soft sheets of the hall (kit/soft.ts) in place of the painted pixel ones. SOFT=before takes only the two frames of «before» (frames/soft-before-*.png) and the
  // cost; with no SOFT the frames of «after» and the sheets soft-compare.png and soft-look.png. the cost: the way down (from the key to the first frame in the hall, the longest gap
  // between two frames on the way) and the worst frame from the platform with the processor slowed 4 times)
  if (wanted?.includes("soft")) {
    const tag = process.env.SOFT === "before" ? "before" : "after";
    console.log(`descent ${tag}: to the first frame in the hall ${descent?.hall === null || !descent ? "?" : Math.round(descent.hall)} ms, the longest gap on the way ${descent ? Math.round(descent.worst) : "?"} ms`);
    const view = async (p, file) => {
      await tab.evaluate(`window.__game?.set("camera", "${p.third ? "third" : "first"}"); "ok"`);
      say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
      await pause(2200);
      await tab.shoot(file);
    };
    const PLATFORM = [-10, 9, NORTH - 0.9, -0.3, 9];
    const COMPARE = [
      { id: "platform", at: PLATFORM, third: true, words: "с площадки входа" },
      { id: "north6", at: [11, -7, NORTH, 0.1, 0], words: "северная стена с 6 блоков" },
    ];
    groups.softCompare = [];
    groups.softLook = [];
    for (const p of COMPARE) {
      await view(p, `${OUT}soft-${tag}-${p.id}.png`);
      groups.softCompare.push({ file: `${OUT}soft-before-${p.id}.png`, words: `ДО: ${p.words}` }, { file: `${OUT}soft-after-${p.id}.png`, words: `ПОСЛЕ: ${p.words}` });
      groups.softLook.push({ file: `${OUT}soft-after-${p.id}.png`, words: p.words });
    }
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    await put(tab, ...PLATFORM);
    await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await pause(1500);
    const drawn = await tab.measure(5000);
    await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    console.log(`cost ${tag} platform x4: calls ${drawn.draws} (most ${drawn.maxDraws}), triangles ${drawn.tris} (most ${drawn.maxTris}); gap mean ${drawn.mean} ms, worst ${drawn.worst}, over 50 ms: ${drawn.slow}; ${drawn.frames} frames`);
    if (tag === "before") groups.softCompare = groups.softLook = [];
    else {
      const LOOK = [
        { id: "bank", at: [1.5, 10.2, WEST - 0.9, -0.7, 1], words: "свой берег вблизи: мокрая кромка у воды" },
        { id: "root", at: [-11.5, -10.3, NORTH, -0.3, 0], words: "корень у пола вблизи" },
        { id: "boards", at: [3.4, 10.6, EAST, -0.4, 1], words: "доски в луче" },
        { id: "vault", at: [0, -7, SOUTH, 1, 0], words: "свод и верх южной стены, с того берега" },
        { id: "corner", at: [-10.5, -8.5, NORTH + 0.8, 0, 0], words: "северо-западный угол: стык двух стен и стены с полом" },
        { id: "west", at: [-1, -6.5, WEST, 0.1, 0], words: "западная стена над водой: мох по низу, жила кристалла" },
        { id: "stair", at: [2, 9.8, SOUTH, 0.2, 1], words: "кора лестницы вблизи, мох под лестницей справа" },
        { id: "root-up", at: [-11, 9.5, Math.atan2(-3.5, 3) + Math.PI * 2, 0.1, 9], words: "корень-выход на площадке (янтарная кора)" },
        { id: "north3", at: [11, -9.5, NORTH, 0.05, 0], words: "северная стена с 3,5 блока" },
        { id: "moss", at: [11.5, -10.8, NORTH + 0.5, -0.4, 0], words: "мох у подножия северной стены, с 2 блоков" },
        { id: "far-bank", at: [9, -8, EAST, -0.45, 0], words: "тот берег под ногами" },
      ];
      // the sheet match.png: the sample page the owner said yes to (shots/textures, «пещера», relief 2.4) beside the same stuff in the hall
      const SAMPLE = `${process.cwd()}/shots/textures/`;
      const pair = (kind, id, words) => [{ file: `${SAMPLE}${kind}-cave.png`, words: `ОБРАЗЕЦ: ${kind}` }, { file: `${OUT}soft-look-${id}.png`, words: `ЗАЛ: ${words}` }];
      groups.match = [...pair("earth-wall", "north3", "северная стена с 3,5 блока"), ...pair("bank", "far-bank", "тот берег под ногами"), ...pair("moss", "moss", "мох у стены"), ...pair("bark", "stair", "кора лестницы")];
      for (const p of LOOK) {
        const file = `${OUT}soft-look-${p.id}.png`;
        await view(p, file);
        groups.softLook.push({ file, words: p.words });
      }
      // the 1 is taken where it lies and laid into the bridge by the key of action (the places of ONLY=planks), and looked at from the bank
      await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
      for (const at of [[3.6, 10, EAST, -0.3, 1], [-1, 9.7, NORTH, -0.45, 1]]) {
        await put(tab, ...at);
        await pause(1200);
        await tab.evaluate(`${GO}?.click(); "ok"`);
        await pause(1500);
      }
      const laid = `${OUT}soft-look-laid.png`;
      await view({ id: "laid", at: [0.6, 10.2, NORTH + 0.55, -0.55, 1] }, laid);
      groups.softLook.push({ file: laid, words: "уложенная в мост доска, с берега" });
    }
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  }
  // (ONLY=light: the light of the hall (.local/tasks/hall-light.md): shadows, the dark of the joints, the light of the things that glow. LIGHT=before takes only the frames of
  // «before» (frames/light-before-*.png) and the cost; with no LIGHT the frames of «after», the sheets light-compare.png and light-motion.png, and the cost of "full" and of "lite"
  // (the level is given as the game gives a weak device: world/quality.ts). the cost: standing on the platform, and walking through the beam, the processor slowed 4 times)
  if (wanted?.includes("light")) {
    // (LIGHT=form: step 2 of the light, the dark hall and the stones as shapes. the frames of «after» of step 1 are «was» and are not taken anew; the new ones are
    // frames/form-after-*.png, the sheet form-compare.png)
    // (LIGHT=relief2: the walls and the vault as a relief with stones thick in it. the frames form-after-* are «was» and are not taken anew; the new ones are
    // frames/relief2-after-*.png, the sheet relief2-compare.png)
    // (LIGHT=edges: the sharp edges of the beds and the light along the walls. the frames relief2-after-* are «was» and are not taken anew; the new ones are
    // frames/edges-after-*.png, the sheet edges-compare.png: every place beside what it was)
    // (LIGHT=wood: the wood as shapes (round roots, swelling sides of the great roots, decks of boards), the clean floor with pebbles, the cut crystals. the frames
    // edges-after-* are «was» and are not taken anew; the new ones are frames/wood-after-*.png, the sheet wood-compare.png, with two frames from near: a root and a deck)
    const tag = ["before", "form", "relief2", "edges", "wood"].includes(process.env.LIGHT) ? process.env.LIGHT : "after";
    // (STEM=roots2 with LIGHT=wood: the same places once more under another name, beside the frames wood-after-*, which are then «was» and are not written over)
    const again = tag === "wood" && process.env.STEM ? process.env.STEM : null;
    const stem = again ?? (tag === "form" ? "form-after" : tag === "relief2" ? "relief2-after" : tag === "edges" ? "edges-after" : tag === "wood" ? "wood-after" : `light-${tag}`);
    const was = again ? "wood-after" : { form: "light-after", relief2: "form-after", edges: "relief2-after", wood: "edges-after" }[tag];
    const view = async (p, file) => {
      await tab.evaluate(`window.__game?.set("camera", "${p.third ? "third" : "first"}"); "ok"`);
      say((await put(tab, ...p.at)) === true, `put for ${p.id}`);
      await pause(2200);
      await tab.shoot(file);
    };
    const PLATFORM = [-10, 9, NORTH - 0.9, -0.3, 9];
    const BEAM = [3.2, 10.4, EAST, -0.45, 1];
    const COMPARE = [
      { id: "platform", at: PLATFORM, third: true, words: "с площадки входа" },
      { id: "beam", at: BEAM, third: true, words: "свой берег, доски в луче" },
      { id: "root", at: [-11.5, -9.6, NORTH, -0.3, 0], words: "корень у стены и его пятки" },
      { id: "lantern", at: [6.6, -7.6, NORTH, -0.2, 0], third: true, words: "гриб и арка" },
    ];
    const WATER = { id: "water", at: [3.5, 6.5, WEST + 0.35, 0.15, -3], words: "у воды под мостом (доска «1» уложена)" };
    groups.lightCompare = [];
    const pair = (p) =>
      was
        ? groups.lightCompare.push({ file: `${OUT}${was}-${p.id}.png`, words: `БЫЛО: ${p.words}` }, { file: `${OUT}${stem}-${p.id}.png`, words: `СТАЛО: ${p.words}` })
        : groups.lightCompare.push({ file: `${OUT}light-before-${p.id}.png`, words: `ДО: ${p.words}` }, { file: `${OUT}light-after-${p.id}.png`, words: `ПОСЛЕ: ${p.words}` });
    for (const p of COMPARE) {
      await view(p, `${OUT}${stem}-${p.id}.png`);
      pair(p);
    }
    const singles = [];
    if (tag === "relief2" || tag === "edges" || tag === "wood") {
      // the three places of the step before, each beside what it was; then a wall from near, the light going along it
      for (const p of [
        { id: "stones", at: [-11.5, -9.6, NORTH, 0.35, 0], words: "камни северной стены вблизи, глазами героя" },
        { id: "far", at: [-4, -6.5, EAST + 0.5, 0.2, 0], third: true, words: "с того берега на восток: дальняя стена" },
        { id: "vault", at: [2, -8, SOUTH, 0.75, 0], words: "свод и южная стена с того берега" },
      ]) {
        await view(p, `${OUT}${stem}-${p.id}.png`);
        pair(p);
      }
      for (const p of [
        { id: "wall-north", at: [11, -10.4, WEST - 0.4, 0.2, 0], words: "северная стена вблизи, вдоль неё: свет гриба идёт по рельефу" },
        { id: "wall-west", at: [-12.2, -6.4, WEST + 0.75, 0.22, 0], words: "западная стена вблизи, вдоль неё к речке" },
        { id: "foot", at: [1.6, -9.6, NORTH - 0.35, -0.3, 0], words: "подножие северной стены: осыпь на полу" },
      ]) {
        await view(p, `${OUT}${stem}-${p.id}.png`);
        if (tag === "edges" || tag === "wood") pair(p);
        else singles.push({ file: `${OUT}${stem}-${p.id}.png`, words: p.words });
      }
    }
    if (tag === "wood") {
      // a great root of a far corner from near, and the deck of the platform under the feet
      for (const p of [
        { id: "near-root", at: [-11.2, -10.6, WEST + 0.5, 0.1, 0], words: "корень-столб северо-западного угла вблизи" },
        { id: "near-deck", at: [-11.5, 10, EAST - 0.6, -0.75, 9], words: "настил площадки входа под ногами, край и лестница" },
      ]) {
        await view(p, `${OUT}${stem}-${p.id}.png`);
        singles.push({ file: `${OUT}${stem}-${p.id}.png`, words: p.words });
      }
    }
    if (tag === "form") {
      // the stones from near, the far wall and the vault from the far bank, and the hero in the beam with its shadow on the boards
      for (const p of [
        { id: "stones", at: [-11.5, -9.6, NORTH, 0.35, 0], words: "камни северной стены вблизи, глазами героя" },
        { id: "far", at: [-4, -6.5, EAST + 0.5, 0.2, 0], third: true, words: "с того берега на восток: дальняя стена в дымке" },
        { id: "vault", at: [2, -8, SOUTH, 0.75, 0], words: "свод и южная стена с того берега" },
      ]) {
        await view(p, `${OUT}form-after-${p.id}.png`);
        singles.push({ file: `${OUT}form-after-${p.id}.png`, words: p.words });
      }
      await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
      await put(tab, 2.2, 10.4, EAST, -0.5, 1);
      await pause(1500);
      await key("keyDown", "KeyW", "w");
      await pause(750);
      await tab.shoot(`${OUT}form-after-shadow.png`);
      await key("keyUp", "KeyW", "w");
      singles.push({ file: `${OUT}form-after-shadow.png`, words: "герой идёт через луч: тень на досках" });
    }
    const cost = async (name) => {
      await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
      await put(tab, ...PLATFORM);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await pause(1500);
      const stood = await tab.measure(5000);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      console.log(`cost ${name} platform x4: calls ${stood.draws} (most ${stood.maxDraws}), triangles ${stood.tris} (most ${stood.maxTris}); gap mean ${stood.mean} ms, worst ${stood.worst}, over 50 ms: ${stood.slow}; ${stood.frames} frames`);
      await put(tab, -2, 10.4, EAST, -0.45, 1);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await pause(1500);
      await key("keyDown", "KeyW", "w");
      const walked = await tab.measure(2500);
      await key("keyUp", "KeyW", "w");
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      console.log(`cost ${name} walking in the beam x4: calls ${walked.draws} (most ${walked.maxDraws}), triangles ${walked.tris} (most ${walked.maxTris}); gap mean ${walked.mean} ms, worst ${walked.worst}, over 50 ms: ${walked.slow}; ${walked.frames} frames`);
    };
    await cost(tag === "before" ? "before" : "full");
    if (tag === "after") {
      // the hero walks through the beam along the boards: 6 frames
      await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
      await put(tab, 2.2, 10.4, EAST, -0.5, 1);
      await pause(1500);
      const list = [];
      await key("keyDown", "KeyW", "w");
      for (let n = 0; n < 6; n++) {
        await pause(160);
        const file = `${OUT}light-motion-${n}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${brief(await where())}` });
      }
      await key("keyUp", "KeyW", "w");
      groups.lightMotion = [{ title: "", list }];
    }
    // the 1 is taken where it lies and laid into the bridge by the key of action (the places of ONLY=planks), and looked at from the water
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    for (const at of [[3.6, 10, EAST, -0.3, 1], [-1, 9.7, NORTH, -0.45, 1]]) {
      await put(tab, ...at);
      await pause(1200);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      await pause(1500);
    }
    await view(WATER, `${OUT}${stem}-${WATER.id}.png`);
    pair(WATER);
    if (tag === "before") groups.lightCompare = [];
    else {
      // the level of a weak device, as the game gives it (world/quality.ts): the hall reads it each frame
      await tab.evaluate(`import("/src/world/quality.ts").then((q) => { q.setQualitySource(() => ({ pixelRatio: window.devicePixelRatio, clouds: 1, wildflowers: 1, blades: 0 })); return "lite"; })`);
      await pause(1500);
      await view({ id: "lite", at: BEAM, third: true }, `${OUT}${stem}-lite.png`);
      groups.lightCompare.push({ file: `${OUT}${stem}-beam.png`, words: `"full": доски в луче` }, { file: `${OUT}${stem}-lite.png`, words: `"lite": то же место, без карты теней, пятно под героем${tag === "form" ? ", камней вдвое меньше" : ""}` });
      await cost("lite");
    }
    await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    if (tag === "relief2") {
      groups.relief2 = [{ title: "", list: groups.lightCompare }, { title: "Стена вблизи под косым светом, подножие", list: singles }];
      groups.lightCompare = [];
    }
    if (tag === "edges") {
      groups.edges = [{ title: "", list: groups.lightCompare }];
      groups.lightCompare = [];
    }
    if (tag === "wood") {
      groups.wood = [{ title: "", list: groups.lightCompare }, { title: "Вблизи", list: singles }];
      groups.lightCompare = [];
    }
    if (tag === "form") {
      // a room of the castle, by its own page of the walk: the lamps of the stage of a room burn there as they did
      const room = await openTab(844, 390, { mobile: true });
      await room.goto("/castle-walk?place=bedroom", 3000);
      await pause(7000);
      await room.shoot(`${OUT}form-room.png`);
      await room.close();
      singles.push({ file: `${OUT}form-world.png`, words: "деревня до спуска: не потемнела" }, { file: `${OUT}form-room.png`, words: "комната замка: лампы сцены горят, как были" });
      groups.formCompare = [{ title: "", list: groups.lightCompare }, { title: "Новые точки и проверка соседей", list: singles }];
      groups.lightCompare = [];
    }
  }
  notes(tab, "hall-truth");
  await tab.close();

  /* the sheets */
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  // (OWN=1: the orchestrator's own run; its sheets are named own-<name>, and the executor's sheets stay as they are)
  const sheet = async (given, heading, list, fw, fh, across) => {
    const name = process.env.OWN ? `own-${given}` : given;
    const body = list.map((g) => `${g.title ? `<h2>${esc(g.title)}</h2>` : ""}<section>${g.list.map((f) => `<figure><img src="file://${f.file}" width="${fw}" height="${fh}"><figcaption>${esc(f.words)}</figcaption></figure>`).join("")}</section>`).join("\n");
    const width = across * (fw + 10) + 32;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 12px/1.25 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 22px; margin: 0 0 10px; } h2 { font-size: 15px; margin: 14px 0 6px; color: #ffe2a8; }
section { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; } figure { margin: 0; width: ${fw}px; } img { display: block; border: 1px solid #3b3760; object-fit: contain; background: #000; } figcaption { margin-top: 3px; color: #d8d3f5; }
</style></head><body><h1>${esc(heading)}</h1>${body}</body></html>`;
    const page = `${DIR}${name}.html`;
    writeFileSync(page, html);
    const tab2 = await openTab(width, 800);
    await tab2.goto(`file://${page}`, 3000);
    const high = (await tab2.evaluate("document.documentElement.scrollHeight")) ?? 800;
    await tab2.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(800);
    const s = await tab2.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(`${DIR}${name}.png`, Buffer.from(s.result.data, "base64"));
    console.log(`sheet ${DIR}${name}.png ${width}x${high}`);
    await tab2.close();
  };
  if (groups.walk.length) await sheet("walk1", "Зал: тела равны картинке — мост (844×390, кадры из игры)", groups.walk, 422, 195, 4);
  if (groups.flicker.length) await sheet("flicker1", "Зал: нижняя ступень и жерди при повороте камеры, 6 кадров через 33 мс (844×390)", groups.flicker, 422, 195, 3);
  if (groups.roots?.length) await sheet("roots-look", "Зал, шаг 2: объёмные корни стен и свода (844×390, день)", [{ title: "", list: groups.roots }], 560, 259, 3);
  if (groups.compare?.length) await sheet("relief-compare", "Зал, шаг 3: рельеф и свет, до и после (844×390, день, глазами героя)", [{ title: "", list: groups.compare }], 640, 296, 2);
  if (groups.reliefMotion?.length) await sheet("relief-motion", "Зал, шаг 3: блики по рельефу на ходу, 6 кадров (844×390, день)", groups.reliefMotion, 560, 259, 3);
  if (groups.reliefLook?.length) await sheet("relief-look", "Зал, шаг 3: стены, свод, корни у пола (844×390, день)", [{ title: "", list: groups.reliefLook }], 560, 259, 3);
  if (groups.waterCompare?.length) await sheet("water-compare", "Зал, шаг 4: вода, до и после (844×390, день, глазами героя)", [{ title: "", list: groups.waterCompare }], 640, 296, 2);
  if (groups.waterMotion?.length) await sheet("water-motion", "Зал, шаг 4: вода движется, 12 кадров через 100 мс игры (844×390, день)", groups.waterMotion, 422, 195, 4);
  if (groups.waterNear?.length) await sheet("water-near", "Зал, шаг 4: обтекание, пена, глубина вблизи (844×390, день, глазами героя)", [{ title: "", list: groups.waterNear }], 640, 296, 2);
  if (groups.waterHero?.length) await sheet("water-hero", "Зал, шаг 4: герой в воде, круги и след (844×390, день)", groups.waterHero, 422, 195, 4);
  if (groups.waterStill?.length) await sheet("water-still", "Зал, шаг 4: «меньше движения» (844×390, день)", groups.waterStill, 640, 296, 2);
  if (groups.softCompare?.length) await sheet("soft-compare", "Зал: мягкие листы вместо пиксельных, до и после (844×390, день)", [{ title: "", list: groups.softCompare }], 640, 296, 2);
  if (groups.lightCompare?.length) await sheet("light-compare", "Зал: тени, затенение стыков, свет от светящихся вещей — до и после (844×390, день)", [{ title: "", list: groups.lightCompare }], 640, 296, 2);
  if (groups.formCompare?.length) await sheet("form-compare", "Зал, свет шаг 2: тёмный зал, кривая, дымка, камни формой — было и стало (844×390, день)", groups.formCompare, 640, 296, 2);
  if (groups.relief2?.length) await sheet("relief2-compare", "Зал: стены и свод рельефом, камни гнёздами и полосами, осыпь у подножия: было и стало (844×390, день)", groups.relief2, 640, 296, 2);
  if (groups.wood?.length && process.env.STEM) await sheet(`${process.env.STEM}-compare`, "Зал: корни с пиксельной корой, корни-столбы круглые с пятками: было и стало (844×390, день)", groups.wood, 640, 296, 2);
  else if (groups.wood?.length) await sheet("wood-compare", "Зал: дерево формой (круглые корни, настилы из досок), чистый пол с голышами, гранёные кристаллы: было и стало (844×390, день)", groups.wood, 640, 296, 2);
  if (groups.edges?.length) await sheet("edges-compare", "Зал: резкая кромка пластов, свет вдоль стен, камни светлее земли: было и стало (844×390, день)", groups.edges, 640, 296, 2);
  if (groups.lightMotion?.length) await sheet("light-motion", "Зал: герой идёт через луч вдоль досок, 6 кадров (844×390, день)", groups.lightMotion, 560, 259, 3);
  if (groups.softLook?.length) await sheet("soft-look", "Зал: мягкие листы с рельефом (844×390, день)", [{ title: "", list: groups.softLook }], 560, 259, 3);
  if (groups.match?.length) await sheet("match", "Образец (страница, «пещера», рельеф 2,4) слева, зал справа (844×390, день)", [{ title: "", list: groups.match }], 720, 450, 2);
  if (groups.motion?.length) await sheet("planks-motion", "Зал, шаг 5а: доска на плече (844×390, день), 12 кадров через 100 мс", groups.motion, 422, 195, 4);
  if (groups.planks?.length) {
    const [singles, strips] = [groups.planks.filter((g) => g.file), groups.planks.filter((g) => g.list)];
    await sheet("planks-walk", "Зал, шаг 5а: загадка досок руками: взять, положить, уложить 1 + 2 + 4, перейти и вернуться (844×390, день)", [{ title: "Клавиша действия", list: singles }, ...strips], 422, 195, 4);
  }
  if (groups.moves?.length) await sheet("planks-moves", "Зал, шаг 5б: движения доски (844×390, день)", groups.moves, 422, 195, 6);
  if (groups.over?.length) await sheet("over", "Зал, шаг 5б: перебор (844×390, день)", groups.over, 422, 195, 4);
  if (groups.built?.length) {
    const [singles, strips] = [groups.built.filter((g) => g.file), groups.built.filter((g) => g.list)];
    await sheet("built", "Зал, шаг 5б: мост построен (844×390, день)", [...strips, { title: "После", list: singles }], 422, 195, 4);
  }
  if (groups.rails?.length) await sheet("rails", "Зал: перила моста, пара стоек за нажатие (844×390, день, глазами героя)", [{ title: "", list: groups.rails }], 422, 195, 4);
  if (groups.edge?.length) await sheet("carry-edge", "Зал: с доской на плече край держит (844×390, день)", [{ title: "", list: groups.edge }], 640, 296, 2);
  if (groups.thin?.length) await sheet("thin", "Зал, шаг 5б: тонкие жерди без досок и с мостом (844×390, день)", [{ title: "", list: groups.thin }], 422, 195, 3);
  if (groups.look.length) await sheet("look1", "Зал после правила «вещь не входит в вещь»: что перерисовано (844×390, день)", [{ title: "", list: groups.look }], 560, 259, 3);
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
