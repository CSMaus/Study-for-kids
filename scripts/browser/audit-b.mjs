// a check of behaviour (not of looks) of the menu, the walk, the signs and the view from above: node scripts/browser/audit-b.mjs <part...> [WxH]
// parts: menu, signs, signsF, above, reload, wheel, phone. starts the headless shell on 9398 (browser.mjs), needs the dev server on :1273. out: shots/audit-b/
process.env.CDP_PORT = process.env.CDP_PORT || "9398";
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(900000, "audit-b");
const OUT = new URL("../../shots/audit-b/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const size = args.find((a) => /^\d+x\d+$/.test(a)) ?? "1280x800";
const parts = args.filter((a) => !/^\d+x\d+$/.test(a));
const [W, H] = size.split("x").map(Number);
const browser = await launchBrowser({ port: Number(process.env.CDP_PORT) });
const log = (...a) => console.log(...a);

const tab = await openTab(W, H, { mobile: args.includes("touch") });
const ev = (js) => tab.evaluate(js);
const state = () => ev(`window.__game?.state() ?? "none"`);
const path = () => ev(`location.pathname + location.search`);
const has = (sel) => ev(`!!document.querySelector(${JSON.stringify(sel)})`);
const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? null`);
const click = async (sel, wait = 500) => {
  const at = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (!at) return false;
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await pause(wait);
  return true;
};
const clickAt = async (x, y, wait = 600) => {
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  await pause(wait);
};
const KEYS = { KeyF: ["f", 70], Escape: ["Escape", 27], KeyC: ["c", 67], KeyM: ["m", 77], KeyV: ["v", 86], KeyW: ["w", 87] };
const key = async (code, wait = 600) => {
  const [k, vk] = KEYS[code];
  for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
  await pause(wait);
};
const waitState = async (want, tries = 60) => {
  for (let n = 0; n < tries; n++) {
    const s = await state();
    if (typeof want === "function" ? want(s) : s === want) return s;
    await pause(500);
  }
  return state();
};
const walking = async () => {
  const s = await waitState("walk");
  await pause(1200);
  return s;
};
const where = () => ev(`window.__walk ? JSON.stringify(window.__walk.where()) : null`).then((s) => (s ? JSON.parse(s) : null));
const shoot = (name) => tab.shoot(`${OUT}${name}-${W}x${H}.png`);
const overflow = () =>
  ev(`JSON.stringify([...document.querySelectorAll('button, [role="button"], [data-part="dialog"], [data-part="prompt"], [data-game], input')].filter((el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none") return false; return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map((el) => (el.dataset.game || el.dataset.setting || el.dataset.look || el.dataset.castle || el.tagName) + ":" + Math.round(el.getBoundingClientRect().bottom)).slice(0, 12))`);

const fresh = async () => {
  await tab.goto("/", 1500);
  await ev(`localStorage.clear(); "ok"`);
  await tab.goto("/", 5000);
  await waitState("start");
};
const intoWalk = async () => {
  await click('[data-game="start.play"], [data-game="start.continue"]', 800);
  const s = await waitState((x) => x === "walk" || x === "pause.hero");
  if (s === "pause.hero") await click('[data-game="look.done"]', 800);
  return walking();
};

/* ---------------------------------------------------------------- menu and settings */
if (parts.includes("menu")) {
  await fresh();
  log("start items:", await ev(`[...document.querySelectorAll('[data-game="start"] [data-game]')].map((e) => e.dataset.game).join(",")`));
  await shoot("start");
  // settings: change camera, time, cycle, language; check persistence after reload
  await click('[data-game="start.settings"]');
  log("settings rows:", await ev(`[...document.querySelectorAll('[data-setting]')].map((e) => e.dataset.setting).join(",")`));
  await shoot("settings");
  await click('[data-setting="camera.third"]');
  await click('[data-setting="time.night"]');
  await click('[data-setting="cycle"]');
  await click('[data-setting="icons.pixel"]');
  await click('[data-setting="language.en"]');
  log("after change:", JSON.stringify(await ev(`window.__game.settings()`)), "lang", await ev(`document.documentElement.lang`));
  log("overflow settings:", await overflow());
  await click('[data-game="start.page"] [data-game="menu.back"]');
  log("state after close:", await state());
  await tab.goto("/", 5000);
  await waitState("start");
  log("after reload:", JSON.stringify(await ev(`window.__game.settings()`)), "lang", await ev(`document.documentElement.lang`), "label play:", await text('[data-game="start.play"], [data-game="start.continue"]'));
  // back to russian and the day
  await click('[data-game="start.settings"]');
  await click('[data-setting="language.ru"]');
  await click('[data-setting="time.day"]');
  await click('[data-setting="camera.first"]');
  await click('[data-setting="cycle"]');
  await click('[data-setting="icons.silhouette"]');
  await click('[data-game="start.page"] [data-game="menu.back"]');
  // the hero editor from the start screen
  await click('[data-game="start.hero"]', 2500);
  log("hero editor open:", await has('[data-game="look"]'), "state", await state());
  await shoot("hero");
  log("overflow hero:", await overflow());
  await ev(`(() => { const el = document.querySelector('[data-look="name"]'); el.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "Тест"); el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
  await pause(300);
  await click('[data-look="sex.boy"], [data-look^="sex."]:not([aria-pressed="true"])');
  await click('[data-look="style.' + "x" + '"]');
  const styles = await ev(`[...document.querySelectorAll('[data-look^="style."]')].map((e) => e.dataset.look)`);
  if (styles?.[1]) await click(`[data-look="${styles[1]}"]`);
  const look1 = await ev(`JSON.stringify(window.__game.saved().look)`);
  log("look saved now:", look1);
  // keys typed in the name field must not move the hero or open menus: press KeyM / KeyC in the field
  await ev(`document.querySelector('[data-look="name"]').focus(); 1`);
  await key("KeyM", 400);
  await key("KeyC", 400);
  log("state after M/C in name field:", await state());
  await click('[data-game="look.done"]');
  log("after done:", await state());
  await tab.goto("/", 5000);
  await waitState("start");
  log("look after reload:", await ev(`JSON.stringify(window.__game.saved().look)`), "hello:", await text('[data-game="hello"]'));
  // controls and saves pages
  await click('[data-game="pause.controls"]');
  log("controls on start:", await state(), await has('[data-game="controls"]'));
  await key("Escape");
  log("esc from page ->", await state());
  await click('[data-game="start.saves"]');
  log("saves:", await state(), await ev(`[...document.querySelectorAll('[data-game^="saves."]')].map((e) => e.dataset.game).join(",")`));
  await key("Escape");
  await key("Escape");
  log("esc on start ->", await state());
  // play: a hero with a saved look and no walk yet: does it open the editor again?
  await click('[data-game="start.play"], [data-game="start.continue"]', 800);
  log("play (look made, no walk) ->", await waitState((x) => x === "walk" || x === "pause.hero"));
  if ((await state()) === "pause.hero") await click('[data-game="look.done"]', 800);
  await walking();
  log("walk; hud:", await ev(`[...document.querySelectorAll('[data-game^="hud."], [data-game="pause.button"]')].map((e) => e.dataset.game).join(",")`));
  await shoot("walk");
  // camera setting acts in the walk
  log("camera setting:", (await ev(`window.__game.settings()`)).camera);
  await key("KeyV", 800);
  log("after V camera:", (await ev(`window.__game.settings()`)).camera);
  await key("KeyV", 800);
  // pause, continue, to main menu, continue: hero place kept
  const p0 = await where();
  await click('[data-game="pause.button"]');
  log("pause ->", await state(), "items", await ev(`[...document.querySelectorAll('[data-game="pause"] [data-game]')].map((e) => e.dataset.game).join(",")`));
  await shoot("pause");
  await click('[data-game="start.continue"]');
  log("continue ->", await state());
  await key("KeyC", 800);
  log("C ->", await state(), "wheel items", await ev(`[...document.querySelectorAll('[data-game="wheel"] button')].map((e) => e.innerText.trim()).join("|")`));
  await shoot("wheel");
  await key("KeyC", 600);
  log("C again ->", await state());
  await key("KeyM", 1500);
  log("M ->", await state());
  await key("KeyM", 1000);
  log("M again ->", await state());
  await walking();
  const p1 = await where();
  log("pose before/after menus:", JSON.stringify([p0?.x, p0?.z]), JSON.stringify([p1?.x, p1?.z]));
}

/* ---------------------------------------------------------------- the signs: prompts that stand together, and F at each */
if (parts.includes("signs") || parts.includes("signsF")) {
  await fresh();
  await intoWalk();
  const signs = JSON.parse(await ev(`JSON.stringify(window.__signs())`));
  log("signs:", signs.map((s) => s.id).join(","));
  const pick = parts.includes("signsF") ? signs.filter((s, i, all) => s.kind !== "house" || all.filter((x) => x.kind === "house").indexOf(s) < 2) : signs;
  for (const sign of pick) {
    const d = Math.min(1.4, sign.reach * 0.5);
    await ev(`window.__walkTo(${sign.x}, ${sign.z + d}, Math.PI, true); "ok"`);
    await walking();
    const pose = await where();
    const row = {
      id: sign.id,
      at: pose ? `${pose.place} ${pose.x.toFixed(1)},${pose.z.toFixed(1)} far ${Math.hypot(pose.x - sign.x, pose.z - sign.z).toFixed(1)}` : "?",
      prompt: await ev(`document.querySelector('[data-game="sign.prompt"]')?.dataset.sign ?? null`),
      go: await ev(`document.querySelector('[data-walk="go"]')?.dataset.go ?? null`),
      pad: await ev(`[...document.querySelectorAll('[data-walk="sit"], [data-walk="open"], [data-walk="stand"]')].map((e) => e.dataset.walk).join(",")`),
      prompts: await ev(`document.querySelectorAll('[data-part="prompt"], [data-game="sign.prompt"], [data-walk="go"]').length`),
    };
    if (parts.includes("signsF") && row.prompt === sign.id) {
      const gateBefore = row.go;
      await key("KeyF", 3000);
      row.afterF = `${await state()} ${await path()}`;
      row.dialog = await ev(`document.querySelector('[data-game="sign.dialog"], [role="dialog"]')?.getAttribute("data-game") ?? null`);
      await shoot(`sign-${sign.id}`);
      if (!(await path()).startsWith("/?") && (await path()) !== "/") {
        // a page of its own: the round button of the corner and the link back
        row.pageHome = await has('[data-game="home"]');
        row.pageBack = await has('[data-game="back"]');
        await click('[data-game="home"]', 1500);
        row.backState = await waitState((x) => x === "walk" || x === "overview" || x === "start", 30);
        await pause(1500);
        const back = await where();
        row.backAt = back ? `${back.place} far ${Math.hypot(back.x - sign.x, back.z - sign.z).toFixed(1)}` : "?";
        row.backPrompt = await ev(`document.querySelector('[data-game="sign.prompt"]')?.dataset.sign ?? null`);
      } else if ((await state()) === "overview") {
        await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
        await click('[data-castle="walk"]', 1000);
        row.backState = await waitState("walk", 40);
        await pause(1200);
        const back = await where();
        row.backAt = back ? `${back.place} far ${Math.hypot(back.x - sign.x, back.z - sign.z).toFixed(1)}` : "?";
      } else if ((await state()) === "pause.task") {
        await key("Escape", 800);
        row.backState = await state();
      } else {
        row.gateNow = await ev(`document.querySelector('[data-walk="go"]')?.dataset.go ?? null`);
        row.gateBefore = gateBefore;
      }
      await walking();
    }
    log(JSON.stringify(row));
  }
}

/* ---------------------------------------------------------------- the view from above: presses on the ground; one page for one house */
if (parts.includes("above")) {
  await fresh();
  await intoWalk();
  // from the pause, the view from above
  await click('[data-game="pause.button"]');
  await click('[data-game="start.overview"]', 4000);
  log("overview from pause:", await state());
  await shoot("above");
  log("overview controls:", await ev(`[...document.querySelectorAll('[data-castle], [data-game]')].map((e) => e.dataset.castle || e.dataset.game).join(",")`));
  // press the ground at a grid of points; note what opens
  const seen = new Map();
  for (const fy of [0.3, 0.45, 0.6, 0.75]) {
    for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const before = await path();
      await clickAt(Math.round(W * fx), Math.round(H * fy), 1800);
      const after = await path();
      const dialog = await ev(`document.querySelector('[data-game="sign.dialog"]')?.dataset.sign ?? null`);
      const key = `${fx},${fy}`;
      seen.set(key, `${after}${dialog ? " dialog " + dialog : ""}`);
      if (after !== before) {
        log("press", key, "->", after);
        await click('[data-game="home"]', 1500);
        log("   home ->", await waitState((x) => x === "overview" || x === "walk" || x === "start", 30), await path());
        await pause(2500);
      } else if (dialog) {
        log("press", key, "-> dialog", dialog);
        await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
      }
    }
  }
  // Escape in the view from above and its "menu" button: where do they lead
  await key("Escape", 800);
  log("Escape in overview ->", await state());
  await click('[data-game="start.continue"]', 800);
  log("continue ->", await waitState("walk", 40));
}

/* ---------------------------------------------------------------- reload in the walk: the place and the night come back */
if (parts.includes("reload")) {
  await fresh();
  await intoWalk();
  await ev(`window.__walkTo(10, 10, 1, true); "ok"`);
  await walking();
  await key("KeyW", 200);
  await pause(2000);
  const p0 = await where();
  await tab.goto("/", 5000);
  await waitState("start");
  log("after reload label:", await text('[data-game="start.continue"], [data-game="start.play"]'));
  await click('[data-game="start.continue"], [data-game="start.play"]', 800);
  log("->", await waitState((x) => x === "walk" || x === "pause.hero"));
  await walking();
  const p1 = await where();
  log("pose before/after reload:", JSON.stringify([p0?.x?.toFixed(1), p0?.z?.toFixed(1), p0?.place]), JSON.stringify([p1?.x?.toFixed(1), p1?.z?.toFixed(1), p1?.place]));
}

/* ---------------------------------------------------------------- the phone on its side: what does not fit */
if (parts.includes("phone")) {
  await fresh();
  await shoot("phone-start");
  log("overflow start:", await overflow());
  for (const page of ["start.settings", "start.hero", "pause.controls", "start.saves"]) {
    await click(`[data-game="${page}"]`, 2500);
    await shoot(`phone-${page}`);
    log(`overflow ${page}:`, await overflow(), "scrollable:", await ev(`(() => { const p = document.querySelector('[data-game="start.page"] [data-page]'); if (!p) return null; let el = p; while (el && el !== document.body) { const cs = getComputedStyle(el); if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight) return el.scrollHeight + ">" + el.clientHeight; el = el.parentElement; } return "none"; })()`));
    await key("Escape", 600);
  }
  await click('[data-game="start.overview"]', 4000);
  await shoot("phone-above");
  log("overflow above:", await overflow());
  await key("Escape", 800);
  await intoWalk();
  await shoot("phone-walk");
  log("overflow walk:", await overflow());
  const signs = JSON.parse(await ev(`JSON.stringify(window.__signs())`));
  const castle = signs.find((s) => s.id === "castle.sign");
  await ev(`window.__walkTo(${castle.x}, ${castle.z + 2}, Math.PI, true); "ok"`);
  await walking();
  await click('[data-game="sign.prompt"]', 4000);
  await waitState("overview", 20);
  await pause(2000);
  await shoot("phone-castle-dialog");
  log("overflow castle dialog:", await overflow());
  await click('[data-castle="aim"]', 2500);
  await shoot("phone-castle-task");
  log("overflow castle task:", await overflow());
  await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
  await click('[data-castle="walk"]', 1000);
  await walking();
  await click('[data-game="pause.button"]');
  await shoot("phone-pause");
  log("overflow pause:", await overflow());
  await click('[data-game="start.continue"]');
  await click('[data-game="hud.wheel"]', 800);
  await shoot("phone-wheel");
  log("overflow wheel:", await overflow());
}

for (const l of [...new Set(tab.lines)].slice(0, 30)) log(`console ${l}`);
await tab.close();
await browser.stop();
process.exit(0);
