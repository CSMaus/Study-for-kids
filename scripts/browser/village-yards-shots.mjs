// the village laid out anew (the owner's word of 22.12.2026): the square with its fountain, benches and bushes, each house with its yard, the pictures on the walls, a jump over a fence,
// a walk through an animal, the night:
//   node scripts/browser/village-yards-shots.mjs [width x height...] [--no-art]
// starts the headless shell by the common rules (browser.mjs) on YARDS_PORT (9394), needs the dev server on :1273. puts the hero by the walk's own hook (window.__walk.put), so the
// doors stay as they are; looks with window.__walk.turn. says in lines what it measured (where the hero stood after a jump, after walking through an animal).
// out: shots/village-yards/<name>-w<w>x<h>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.YARDS_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(1500000, "village-yards-shots");
// SHOTS_OUT (a folder under shots/) may name another folder, so two runs can be compared with shot-diff.mjs
const OUT = new URL(`../../shots/${process.env.SHOTS_OUT ?? "village-yards"}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sizes = process.argv.slice(2).filter((s) => /^\d/.test(s));
const SIZES = (sizes.length ? sizes : ["1280x800", "844x390"]).map((s) => s.split("x").map(Number));
const ART = !process.argv.includes("--no-art");
const browser = await launchBrowser({ port: PORT });
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
/** a point of a house in its own cells (door toward +z), turned and put where the house stands, as src/lib/villageHouse.ts does */
const turned = (door, [i, k]) => [[i, k], [k, -i], [-i, -k], [-k, i]][door];
const placeOf = (house, local) => {
  const [dx, dz] = turned(house.door, local);
  return [house.at[0] + dx, house.at[1] + dz];
};
/** the yaw that looks along a direction of a house's own cells (the walk looks along (sin, cos) of the yaw) */
const yawOf = (house, dir) => {
  const [dx, dz] = turned(house.door, dir);
  return Math.atan2(dx, dz);
};

try {
  for (const [w, h] of SIZES) {
    const tab = await openTab(w, h);
    const tag = `w${w}x${h}`;
    const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
    const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
    const press = async (x, y) => {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    };
    const click = async (sel) => {
      const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!at) return false;
      await press(at[0], at[1]);
      await pause(500);
      return true;
    };
    const down = (code, key, vk) => tab.send("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: vk });
    const up = (code, key, vk) => tab.send("Input.dispatchKeyEvent", { type: "keyUp", code, key, windowsVirtualKeyCode: vk });
    const until = async (test, tries = 40) => {
      for (let n = 0; n < tries; n++) {
        if (await test()) return true;
        await pause(500);
      }
      return false;
    };
    const shoot = async (name, wait = 700) => {
      await pause(wait);
      await tab.shoot(`${OUT}${name}-${tag}.png`);
      console.log(`    кадр ${name}-${tag}`);
    };
    const where = () => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then((s) => JSON.parse(s));
    const put = (x, z, yaw, pitch = 0) => tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, 0)`);
    const look = (yaw, pitch) => tab.evaluate(`window.__walk.turn(${yaw}, ${pitch}); "ok"`);

    await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
    await tab.goto("/", 1500);
    await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
    await tab.goto("/", 6000);
    const village = await tab
      .evaluate(
        `(async () => { const v = await import("/src/lib/villageMap.ts"); const p = await import("/src/lessons/topics/plots.ts"); return JSON.stringify({ square: p.VILLAGE_SQUARE, seats: v.VILLAGE_SEATS, houses: v.VILLAGE_HOUSES.map((h) => ({ id: h.id, kind: h.kind, at: h.at, door: h.door, gate: v.gateOutside(h), pet: h.kind === "home" ? v.petOf(h) : null })) }); })()`,
      )
      .then(JSON.parse);

    /* ---------- the view from above ---------- */
    await click('[data-game="start.overview"]');
    await until(async () => (await state()) === "overview");
    await pause(3500);
    await shoot("above-near");
    // a little farther back, so the whole village is in the picture
    for (let n = 0; n < 2; n++) {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: 120 });
      await pause(120);
    }
    await pause(4000);
    await shoot("above");
    if (process.argv.includes("--above-only")) {
      await tab.close();
      continue;
    }
    await down("Escape", "Escape", 27);
    await up("Escape", "Escape", 27);
    await pause(1000);

    /* ---------- the walk ---------- */
    await click('[data-game="start.play"], [data-game="start.continue"]');
    for (let n = 0; n < 30 && !(await has('[data-game="look.done"]')) && (await state()) !== "walk"; n++) await pause(500);
    // the editor of the hero a new game opens: its button may be below the fold of its dialog, so it is pressed by the page itself
    for (let n = 0; n < 20; n++) {
      if (await has('[data-game="look.done"]')) await tab.evaluate(`document.querySelector('[data-game="look.done"]').click(); "ok"`);
      await pause(500);
      if (!(await has('[data-game="look.done"]')) && (await state()) === "walk") break;
    }
    await until(async () => (await state()) === "walk", 60);
    await pause(3000);
    say(!(await has('[data-game="look.done"]')), "редактор героя закрыт");
    say((await state()) === "walk", `прогулка [${await state()}]`);

    const { x: sx, z: sz, half } = village.square;
    // the square: from its south edge looking north over the fountain, from its north-east corner, and the fountain near
    say(await put(sx + 2, sz + half[1] - 0.5, Math.PI, 0.05), "встали у южного края площади");
    await shoot("square", 2500);
    say(await put(sx + half[0] - 1, sz - half[1] + 1, Math.atan2(-1, 1), 0.1), "встали в северо-восточном углу площади");
    await shoot("square-corner", 1500);
    say(await put(sx + 0.5, sz + 5, Math.PI, 0.2), "встали у фонтана");
    await shoot("fountain", 1500);
    // a bench of the square: standing in front of it, then sitting on it
    const seat = village.seats[0];
    const toLook = [seat.look[0] - seat.at[0], seat.look[2] - seat.at[2]];
    const far = Math.hypot(...toLook);
    say(await put(seat.at[0] + (toLook[0] / far) * 0.9, seat.at[2] + (toLook[1] / far) * 0.9, Math.atan2(-toLook[0], -toLook[1]), 0.05), "встали перед лавочкой");
    await pause(500);
    const sat = await tab.evaluate(`window.__walk.sit(${JSON.stringify(village.seats[0].id)})`);
    say(sat, `села на лавочку ${village.seats[0].id}`);
    await shoot("bench-sit", 1500);
    await tab.evaluate(`window.__walk.stand(); "ok"`);

    /* ---------- each house: its yard from the square or the road ---------- */
    for (const house of village.houses) {
      const [gx, gz] = house.gate;
      const out = turned(house.door, [0, 1]);
      const yaw = yawOf(house, [0, -1]);
      say(await put(gx + out[0] * 3, gz + out[1] * 3, yaw, 0.02), `${house.id}: встали перед двориком`);
      await shoot(`yard-${house.id}`, 1500);
    }

    /* ---------- the pictures, near ---------- */
    if (ART) {
      for (const house of village.houses) {
        const spots =
          house.kind === "training"
            ? [
                { name: "board", stand: [0, -0.6], dir: [0, -1], pitch: 0.12 },
                { name: "left", stand: [-1.4, -1.5], dir: [-1, 0], pitch: 0.12 },
                { name: "right", stand: [1.4, -1.5], dir: [1, 0], pitch: 0.12 },
                { name: "sign", stand: [0, 5.8], dir: [0, -1], pitch: 0.32 },
              ]
            : [
                { name: "back", stand: [0.2, 0.6], dir: [0, -1], pitch: 0.12 },
                { name: "left", stand: [-0.3, 0.9], dir: [-1, -0.75], pitch: 0.12 },
                { name: "right", stand: [1.4, 1.6], dir: [1, 0], pitch: 0.14 },
              ];
        for (const spot of spots) {
          const [x, z] = placeOf(house, spot.stand);
          const ok = await put(x, z, yawOf(house, spot.dir), spot.pitch);
          say(ok, `${house.id}: встали смотреть на картину ${spot.name}`);
          await shoot(`art-${house.id}-${spot.name}`, 1300);
        }
      }
    }

    /* ---------- a jump over a fence: from the square into the yard of the house of addition, over the fence beside the gate ---------- */
    const add = village.houses.find((x) => x.id === "training-addition");
    {
      const [x, z] = placeOf(add, [2, 8.6]);
      const yaw = yawOf(add, [0, -1]);
      say(await put(x, z, yaw, 0.05), "встали перед заборчиком двора сложения");
      await shoot("fence-before", 1200);
      await down("KeyW", "w", 87);
      await pause(260);
      await down("Space", " ", 32);
      await pause(120);
      await up("Space", " ", 32);
      await pause(80);
      await tab.shoot(`${OUT}fence-jump-${tag}.png`);
      console.log(`    кадр fence-jump-${tag}`);
      await pause(500);
      await up("KeyW", "w", 87);
      await pause(800);
      const after = await where();
      // inside the yard: nearer the house than the fence (the fence is 7 cells out of the middle of the house)
      const [fx, fz] = placeOf(add, [2, 7]);
      const [hx, hz] = add.at;
      const inYard = after && Math.hypot(after.x - hx, after.z - hz) < Math.hypot(fx - hx, fz - hz);
      say(!!inYard, `прыжок через заборчик: героиня во дворе [${after ? `${after.x.toFixed(2)}, ${after.z.toFixed(2)}` : "нет"}]`);
      // turned round, to see the fence that was jumped over
      await look(yaw + Math.PI, -0.2);
      await shoot("fence-landed", 600);
      // and without a jump the fence stops the walker
      say(await put(x, z, yaw, 0.05), "снова перед заборчиком");
      await down("KeyW", "w", 87);
      await pause(1400);
      await up("KeyW", "w", 87);
      await pause(600);
      const stopped = await where();
      const outside = stopped && Math.hypot(stopped.x - hx, stopped.z - hz) > Math.hypot(fx - hx, fz - hz);
      say(!!outside, `без прыжка заборчик держит [${stopped ? `${stopped.x.toFixed(2)}, ${stopped.z.toFixed(2)}` : "нет"}]`);
    }

    /* ---------- a walk through an animal: the ginger cat on the rug of the first villager's house ---------- */
    {
      const home = village.houses.find((x) => x.id === "home-1");
      const [px, pz] = [home.pet.at[0], home.pet.at[1]];
      // from the front wall inside, straight over the cat toward the back wall
      const [x, z] = placeOf(home, [0.8, 2.1]);
      const yaw = yawOf(home, [0, -1]);
      say(await put(x, z, yaw, 0.1), "встали в комнате перед котом");
      await shoot("animal-before", 1200);
      await down("KeyW", "w", 87);
      await pause(420);
      await tab.shoot(`${OUT}animal-through-${tag}.png`);
      console.log(`    кадр animal-through-${tag}`);
      await pause(380);
      await up("KeyW", "w", 87);
      await pause(600);
      const after = await where();
      // past the cat: the cat lies between where the walk began and where it ended
      const along = (p) => (p[0] - x) * Math.sin(yaw) + (p[1] - z) * Math.cos(yaw);
      const passed = after && along([after.x, after.z]) > along([px, pz]) + 0.3;
      say(!!passed, `прошли сквозь кота: кот на ${along([px, pz]).toFixed(2)} от начала, героиня на ${after ? along([after.x, after.z]).toFixed(2) : "нет"}`);
    }

    /* ---------- the night ---------- */
    await tab.evaluate(`window.__game.set("time", "night"); "ok"`);
    await pause(5000);
    say(await put(sx + 2, sz + half[1] - 0.5, Math.PI, 0.05), "ночью у южного края площади");
    await shoot("square-night", 2500);
    {
      const house = village.houses.find((x) => x.id === "training-multiplication");
      const [gx, gz] = house.gate;
      const out = turned(house.door, [0, 1]);
      say(await put(gx + out[0] * 3, gz + out[1] * 3, yawOf(house, [0, -1]), 0.02), "ночью перед двориком умножения");
      await shoot("yard-night", 1500);
    }
    await tab.evaluate(`window.__game.set("time", "day"); "ok"`);

    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("code-split"))) console.log(`console ${l.slice(0, 300)}`);
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
