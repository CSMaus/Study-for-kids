// the door of a room with less motion (prefers-reduced-motion): in the vestibule the hero is walked with real keys, then goes by a door, and the script says whether the next room came.
//   CDP_PORT=9450 node scripts/browser/door-still.mjs            (WAY=hook: by window.__walk.go, as travel-look.mjs; WAY=keys: walked into the doorway with real keys; default both)
import { browserOnPort, launchBrowser } from "./browser.mjs";
import { openTab, pause, limit, PORT } from "./castle-cdp.mjs";

limit(240000, "door-still");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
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
  return "seeded";
})()`;
const where = (tab) => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then(JSON.parse);
const hold = async (tab, ms, k = "w", code = "KeyW", vk = 87) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k });
  await pause(ms);
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};
const brief = (w) => (w ? `${w.place} x ${w.x.toFixed(2)} z ${w.z.toFixed(2)} phase ${w.phase} fog ${w.fog}` : "none");

const ways = process.env.WAY ? [process.env.WAY] : ["hook", "keys"];
try {
  for (const way of ways) {
    // MOTION=1: the same with full motion, to compare
    // PHONE=1: 844×390
    const tab = process.env.PHONE ? await openTab(844, 390, { mobile: true, reduced: !process.env.MOTION }) : await openTab(1280, 800, { reduced: !process.env.MOTION });
    try {
      await tab.goto("/castle", 3000);
      await tab.evaluate(SEED);
      await tab.goto("/castle", 3000);
      await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
      for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
        await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
        await until(tab, `(${STATE}).startsWith("walk")`, 30000);
      }
      await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
      await pause(1500);
      // into the castle by its gate (in the world the walk is led every frame)
      const gate = await tab.evaluate(`(() => { const d = window.__walk.doors().find((x) => x.to === "vestibule"); const s = window.__walk.signs().find((x) => x.to === "vestibule"); const id = d?.id ?? s?.door; return id ? String(window.__walk.go(id)) : "no gate"; })()`);
      const inside = await until(tab, `window.__walk.where().place === "vestibule" && window.__walk.where().phase === "walk"`, 20000);
      console.log(`[${way}] gate ${gate}, in the vestibule: ${inside} (${brief(await where(tab))})`);
      if (!inside) continue;
      await pause(1500);
      // 1. does the hero walk with real keys in a room?
      const before = await where(tab);
      await hold(tab, 700);
      await pause(300);
      const after = await where(tab);
      console.log(`[${way}] keys in the vestibule: moved ${Math.hypot(after.x - before.x, after.z - before.z).toFixed(2)} blocks`);
      const door = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.doors().find((x) => x.to !== "world" && x.to !== "nest" && x.state === "open") ?? null)`));
      if (!door) {
        console.log(`[${way}] no open door`);
        continue;
      }
      if (way === "hook") {
        console.log(`[${way}] go ${door.id} → ${door.to}: ${await tab.evaluate(`String(window.__walk.go(${JSON.stringify(door.id)}))`)}`);
      } else {
        // put in front of the doorway, facing it, and walked in with the key held
        const route = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.route?.(${door.at[0]}, ${door.at[2] ?? door.at[1]}) ?? null)`).catch(() => "null"));
        console.log(`[${way}] door ${door.id} → ${door.to} at ${JSON.stringify(door.at)} zone ${JSON.stringify(door.zone)}, route ${route ? route.length : "none"}`);
        const z = door.zone;
        const cx = (z.x0 + z.x1) / 2;
        const cz = (z.z0 + z.z1) / 2;
        // stand two blocks off the zone on the side the vestibule is, facing the zone
        let put = false;
        for (const [dx, dz] of [[0, 2.5], [0, -2.5], [2.5, 0], [-2.5, 0]]) {
          const yaw = Math.atan2(-dx, -dz);
          if (await tab.evaluate(`window.__walk.put(${cx + dx}, ${cz + dz}, ${yaw}, 0, ${door.floor ?? 0})`)) {
            put = true;
            console.log(`[${way}] put at ${(cx + dx).toFixed(1)}, ${(cz + dz).toFixed(1)} yaw ${yaw.toFixed(2)}`);
            break;
          }
        }
        if (!put) console.log(`[${way}] could not stand in front of the door`);
        await hold(tab, 1500);
      }
      for (const t of [500, 1500, 3000, 6000]) {
        await pause(t === 500 ? 500 : t - [500, 1500, 3000, 6000][[500, 1500, 3000, 6000].indexOf(t) - 1]);
        console.log(`[${way}]   +${t} ms: ${brief(await where(tab))}`);
      }
      const w = await where(tab);
      if (w.place !== "vestibule" && w.phase === "walk") {
        // standing still in the room: frames that draw (none wanted with less motion), then back by the door to the vestibule
        const m = await tab.measure(2000);
        console.log(`[${way}]   standing in ${w.place}: ${m.frames} frames, ${m.drawn} drawn`);
        const back = await tab.evaluate(`(() => { const d = window.__walk.doors().find((x) => x.to === "vestibule"); return d ? String(window.__walk.go(d.id)) : "no door"; })()`);
        await until(tab, `window.__walk.where().place === "vestibule" && window.__walk.where().phase === "walk"`, 6000);
        console.log(`[${way}]   back ${back}: ${brief(await where(tab))}`);
        if (process.env.SHOT) await tab.shoot(process.env.SHOT);
      }
      if (w.place === "vestibule" && w.phase !== "walk") {
        // stuck: does a press of a key wake it?
        await hold(tab, 100, "a", "KeyA", 65);
        await pause(1500);
        console.log(`[${way}]   after a key press: ${brief(await where(tab))}`);
      }
      if (tab.lines.length) console.log(`[${way}] console: ${tab.lines.slice(0, 5).join(" | ")}`);
    } finally {
      await tab.close();
    }
  }
} finally {
  await own?.stop();
}
