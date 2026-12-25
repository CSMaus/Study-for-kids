// the square of the village with its houses, their doors and the ways into the trainings and the sandbox (docs/KIDS-TRAINING.md 2.1, 22.12.2026):
//   node scripts/browser/square-shots.mjs [width x height...]
// starts the headless shell by the common rules (browser.mjs) on SQUARE_PORT (9394), needs the dev server on :1273. for each size it:
//   - opens the view from above, takes the village from above, then taps on each house of a training and on a plot of sand as the player would (a short press of the mouse at the point of
//     the screen the ground of the house is seen at), says which page opened, presses the round button of that page and says whether the view from above came back;
//   - walks: the square; each house from the front with its door shut, then F, the door open; into a villager's house; to the board of each training (the line of F), F, the page, back into
//     the walk where the hero stood; the same at the sign of the sandbox.
// out: shots/village-square/<name>-w<w>x<h>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.SQUARE_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(1500000, "square-shots");
// SHOTS_OUT (a folder under shots/) may name another folder, so two runs can be compared with shot-diff.mjs
const OUT = new URL(`../../shots/${process.env.SHOTS_OUT ?? "village-square"}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sizes = process.argv.slice(2).filter((s) => /^\d/.test(s));
const SIZES = (sizes.length ? sizes : ["1280x800", "844x390"]).map((s) => s.split("x").map(Number));
const browser = await launchBrowser({ port: PORT });
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

try {
  for (const [w, h] of SIZES) {
    const tab = await openTab(w, h);
    const tag = `w${w}x${h}`;
    const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
    const path = () => tab.evaluate(`location.pathname + location.search`);
    const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
    const text = (sel) => tab.evaluate(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
    const press = async (x, y, button = "left") => {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
    };
    const click = async (sel) => {
      const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!at) return false;
      await press(at[0], at[1]);
      await pause(500);
      return true;
    };
    const key = async (code, name, vk) => {
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code, key: name, windowsVirtualKeyCode: vk });
      await pause(60);
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code, key: name, windowsVirtualKeyCode: vk });
    };
    const hold = async (code, name, vk, ms) => {
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code, key: name, windowsVirtualKeyCode: vk });
      await pause(ms);
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code, key: name, windowsVirtualKeyCode: vk });
      await pause(700);
    };
    const until = async (test, tries = 40) => {
      for (let n = 0; n < tries; n++) {
        if (await test()) return true;
        await pause(500);
      }
      return false;
    };
    const walking = async () => {
      await until(async () => (await state()) === "walk", 60);
      await pause(2500);
    };
    const shoot = async (name) => {
      await pause(600);
      await tab.shoot(`${OUT}${name}-${tag}.png`);
      console.log(`    кадр ${name}-${tag}`);
    };
    const where = () => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then((s) => JSON.parse(s));
    const village = await (async () => {
      await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
      await tab.goto("/", 1500);
      await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
      await tab.goto("/", 6000);
      return tab
        .evaluate(
          `(async () => { const v = await import("/src/lib/villageMap.ts"); const s = await import("/src/lib/sandboxYard.ts"); const p = await import("/src/lessons/topics/plots.ts"); return JSON.stringify({ square: p.VILLAGE_SQUARE, sign: s.SANDBOX_SIGN, plots: v.BUILD_PLOTS, houses: v.VILLAGE_HOUSES.map((h) => ({ id: h.id, kind: h.kind, topic: h.topic ?? null, at: h.at, door: v.doorOf(h), inside: v.insideOf(h), board: v.boardOf(h) })) }); })()`,
        )
        .then(JSON.parse);
    })();
    const trainings = village.houses.filter((x) => x.kind === "training");

    /* ---------- the view from above: the village, and a tap on each house of a training and on the sandbox ---------- */
    const overview = async () => {
      await click('[data-game="start.overview"]');
      await until(async () => (await state()) === "overview");
      await pause(3500);
    };
    // the point of the screen a point of the ground is seen at, by the camera of the view from above (the same sums as src/castle/plan/chosen.ts, `rayOf`, the other way)
    const screenOf = (x, z) =>
      tab
        .evaluate(
          `(async () => { const f = await import("/src/castle/plan/fly-view.ts"); const v = window.__castle?.view?.(); const pose = v?.camera?.pose; const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; if (!pose || !c) return null; const r = c.getBoundingClientRect(); const p = pose.position, t = pose.target; const fw = [t[0] - p[0], t[1] - p[1], t[2] - p[2]]; const l = Math.hypot(...fw); const F = fw.map((n) => n / l); const flat = Math.hypot(F[0], F[2]); const R = [-F[2] / flat, 0, F[0] / flat]; const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]; const d = [${x} - p[0], 0.5 - p[1], ${z} - p[2]]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; const depth = dot(d, F); const half = Math.tan((f.FIELD * Math.PI) / 180 / 2); const aspect = r.width / r.height; const sx = dot(d, R) / depth / (half * aspect); const sy = dot(d, U) / depth / half; return JSON.stringify([r.left + ((sx + 1) / 2) * r.width, r.top + ((1 - sy) / 2) * r.height, r.left, r.top, r.right, r.bottom]); })()`,
        )
        .then((s) => (s ? JSON.parse(s) : null));
    const backTo = async (want) => {
      say(await click('[data-game="home"]'), `круглая кнопка страницы нажата`);
      const ok = await until(async () => (await state()) === want, 30);
      await pause(2500);
      say(ok, `вернулись в ${want === "walk" ? "прогулку" : "вид сверху"} [${await state()}, ${await path()}]`);
    };

    await overview();
    // the camera is taken back by the wheel, as the player would, so the whole village is seen
    for (let n = 0; n < 6; n++) {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: 240 });
      await pause(120);
    }
    await pause(7000);
    await shoot("above");
    const taps = [...trainings.map((x) => ({ name: x.topic, at: x.at, want: `/topics/${x.topic}/lesson` })), { name: "sandbox", at: [(village.plots[0].x[0] + village.plots[0].x[1]) / 2, (village.plots[0].z[0] + village.plots[0].z[1]) / 2], want: "/sandbox" }];
    for (const t of taps) {
      if ((await state()) !== "overview") await overview();
      const onScreen = (s) => s && s[0] > s[2] + 4 && s[0] < s[4] - 4 && s[1] > s[3] + 4 && s[1] < s[5] - 4;
      let s = await screenOf(t.at[0], t.at[1]);
      // out of the frame: the camera is taken back by the wheel and carried toward the point by a drag with the right button, as the player would
      for (let n = 0; n < 3 && s && !onScreen(s); n++) {
        for (let k = 0; k < 4; k++) {
          await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: 240 });
          await pause(120);
        }
        const [fx, fy] = [Math.min(Math.max(s[0], s[2] + 20), s[4] - 20), Math.min(Math.max(s[1], s[3] + 20), s[5] - 20)];
        const steps = 10;
        await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: fx, y: fy });
        await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: fx, y: fy, button: "right", buttons: 2, clickCount: 1 });
        for (let k = 1; k <= steps; k++) await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: fx + ((w / 2 - fx) * k) / steps, y: fy + ((h / 2 - fy) * k) / steps, button: "right", buttons: 2 });
        await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: w / 2, y: h / 2, button: "right", buttons: 0, clickCount: 1 });
        await pause(2500);
        s = await screenOf(t.at[0], t.at[1]);
      }
      const seen = onScreen(s);
      if (!seen) {
        say(false, `вид сверху: ${t.name} не на экране [${s ? s.slice(0, 2).map(Math.round).join(", ") : "нет камеры"}]`);
        continue;
      }
      await press(s[0], s[1]);
      const opened = await until(async () => (await path()).startsWith(t.want), 20);
      await pause(1500);
      say(opened, `вид сверху: касание по ${t.name} в ${Math.round(s[0])}, ${Math.round(s[1])} открыло ${await path()}`);
      if (!opened) continue;
      await shoot(`above-tap-${t.name}`);
      await backTo("overview");
    }
    await key("Escape", "Escape", 27);
    await pause(1000);

    /* ---------- the walk ---------- */
    await click('[data-game="start.play"], [data-game="start.continue"]');
    // a new game opens the editor of the hero first
    for (let n = 0; n < 30 && !(await has('[data-game="look.done"]')) && (await state()) !== "walk"; n++) await pause(500);
    if (await has('[data-game="look.done"]')) await click('[data-game="look.done"]');
    await walking();
    say((await state()) === "walk", `прогулка [${await state()}]`);

    // from the south edge of the square, looking north over it at the oak and the houses of addition and subtraction
    await tab.evaluate(`window.__walkTo(${village.square.x + 3}, ${village.square.z + village.square.half[1]}, ${Math.PI}); "ok"`);
    await walking();
    await tab.evaluate(`window.__walk.turn(${Math.PI + 0.25}, 0.05); "ok"`);
    await shoot("square");

    for (const house of village.houses) {
      const [dx, dz] = house.door.out;
      // the walk's turn looks along (sin, cos) of the yaw: this looks against the way out, into the house
      const lookIn = Math.atan2(-dx, -dz);
      await tab.evaluate(`window.__walkTo(${house.door.x + dx * 6}, ${house.door.z + dz * 6}, ${lookIn}); "ok"`);
      await walking();
      await tab.evaluate(`window.__walk.turn(${lookIn}, -0.05); "ok"`);
      await shoot(`front-${house.id}-shut`);
      // on the porch, in front of the door
      await tab.evaluate(`window.__walkTo(${house.door.x + dx * 1.2}, ${house.door.z + dz * 1.2}, ${lookIn}); "ok"`);
      await walking();
      await tab.evaluate(`window.__walk.turn(${lookIn}, -0.05); "ok"`);
      // shut, the door stops the walker: the key "forward" for a while, and the hero is still outside
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
      await pause(1200);
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
      await pause(600);
      const stopped = await where();
      const ri = house.inside;
      say(!!stopped && !(stopped.x > ri.x0 && stopped.x < ri.x1 && stopped.z > ri.z0 && stopped.z < ri.z1), `${house.id}: закрытая дверь не пустила [${stopped ? `${stopped.x.toFixed(1)}, ${stopped.z.toFixed(1)}` : "нет"}]`);
      const before = await text('[data-walk="go"]');
      await key("KeyF", "f", 70);
      await pause(1200);
      const after = await text('[data-walk="go"]');
      say(before?.includes("Открыть") && after?.includes("Закрыть"), `${house.id}: строка у двери «${before}» → после F «${after}»`);
      // the hero steps back on foot (a jump by __walkTo makes the walk anew, and the doors with it), and the open door is shot
      await hold("KeyS", "s", 83, 1300);
      await tab.evaluate(`window.__walk.turn(${lookIn}, -0.05); "ok"`);
      await shoot(`front-${house.id}-open`);
      // into the house by the key "forward", through the open door
      await hold("KeyW", "w", 87, 3500);
      const at = await where();
      const r = house.inside;
      say(!!at && at.x > r.x0 && at.x < r.x1 && at.z > r.z0 && at.z < r.z1, `${house.id}: вошли пешком через открытую дверь [${at ? `${at.x.toFixed(1)}, ${at.z.toFixed(1)}` : "нет"}]`);
      if (house.id === "home-2") {
        // and out again on foot, and F shuts the door behind
        await hold("KeyS", "s", 83, 1600);
        const out = await where();
        await key("KeyF", "f", 70);
        await pause(1200);
        const again = await text('[data-walk="go"]');
        say(again?.includes("Открыть"), `${house.id}: вышли [${out ? `${out.x.toFixed(1)}, ${out.z.toFixed(1)}` : "нет"}], второе F закрыло дверь, строка «${again}»`);
        await hold("KeyS", "s", 83, 1000);
        await tab.evaluate(`window.__walk.turn(${lookIn}, -0.05); "ok"`);
        await shoot(`front-${house.id}-shut-again`);
      }
      if (house.kind === "home" && house.id === "home-1") {
        await tab.evaluate(`window.__walkTo(${house.door.x - dx * 1.2}, ${house.door.z - dz * 1.2}, ${lookIn}); "ok"`);
        await walking();
        await tab.evaluate(`window.__walk.turn(${lookIn}, -0.2); "ok"`);
        await shoot(`inside-${house.id}`);
      }
      if (house.kind === "training") {
        await tab.evaluate(`window.__walkTo(${house.board[0]}, ${house.board[1]}, ${lookIn}); "ok"`);
        await walking();
        await tab.evaluate(`window.__walk.turn(${lookIn}, -0.1); "ok"`);
        const prompt = await text('[data-game="sign.prompt"]');
        say(!!prompt && prompt.includes("Тренировка"), `${house.id}: у доски строка «${prompt}»`);
        await shoot(`prompt-${house.topic}`);
        const stood = await where();
        await key("KeyF", "f", 70);
        const opened = await until(async () => (await path()).startsWith(`/topics/${house.topic}/lesson`), 20);
        await pause(1500);
        say(opened, `${house.id}: F у доски открыло ${await path()}`);
        if (opened) {
          await shoot(`page-${house.topic}`);
          await backTo("walk");
          const back = await where();
          say(!!back && !!stood && Math.hypot(back.x - stood.x, back.z - stood.z) < 1, `${house.id}: героиня там же, где стояла [${back ? `${back.x.toFixed(1)}, ${back.z.toFixed(1)}` : "нет"}]`);
          if (house.topic === "addition") await shoot(`back-${house.topic}`);
        }
      }
    }

    // the sign of the sandbox, from the road beside it
    // looking west, at the board (the walk's turn looks along (sin, cos) of the yaw)
    await tab.evaluate(`window.__walkTo(${village.sign[0] + 1.6}, ${village.sign[1]}, ${-Math.PI / 2}); "ok"`);
    await walking();
    await tab.evaluate(`window.__walk.turn(${-Math.PI / 2}, -0.15); "ok"`);
    const prompt = await text('[data-game="sign.prompt"]');
    say(!!prompt && prompt.includes("песочнице"), `у таблички песочницы строка «${prompt}»`);
    await shoot("prompt-sandbox");
    await key("KeyF", "f", 70);
    const opened = await until(async () => (await path()).startsWith("/sandbox"), 20);
    await pause(2000);
    say(opened, `F у таблички песочницы открыло ${await path()}`);
    if (opened) {
      await shoot("page-sandbox");
      await backTo("walk");
      await shoot("back-sandbox");
    }

    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("code-split"))) console.log(`console ${l.slice(0, 300)}`);
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
