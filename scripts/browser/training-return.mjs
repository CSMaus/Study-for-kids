// the way back from a page the game opened (the sandbox, a training, a house): node scripts/browser/training-return.mjs
// the game's leaving is made by the page's own module (src/lib/walkReturn.ts, loaded from the dev server, the same module as the app's), as the village does it before it opens the page.
// then the way back is taken three ways, and each must bring the view from above again (the game's page "/" with the castle's stage, not the main menu):
//   - the round button of the corner; - the button "В деревню" of the sandbox; - the key Escape.
// and Escape while the hint of the camera is open closes the hint only. nothing may be thrown in the console.
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9396 when not given), needs the dev server on :1273.
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(240000, "training-return");

const LEAVE = `import("/src/lib/walkReturn.ts").then((m) => { m.leaveGame("above"); return "ok"; })`;
// the client-side way to a page, so the module's memory stays (a reload would forget it, as it should)
const go = (to) => `(() => { history.pushState({}, "", ${JSON.stringify(to)}); dispatchEvent(new PopStateEvent("popstate")); return "ok"; })()`;
const WHERE = `JSON.stringify({ path: location.pathname, search: location.search, above: !!document.querySelector('[data-slot="stage"] [data-slot="castle-view"], [data-slot="stage"][data-beside], [data-slot="stage"] canvas') && !document.querySelector('[data-slot="game-menu"][data-part="main"]'), menu: !!document.querySelector('[data-slot="game-menu"][data-part="main"]') })`;
const key = async (tab, k) => {
  for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, key: k, code: k, windowsVirtualKeyCode: k === "Escape" ? 27 : 0 });
};

let red = 0;
const say = (ok, line) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${line}`);
};
const browser = await launchBrowser({ port: PORT });
try {
  const tab = await openTab(1280, 800);
  await tab.goto("/", 5000);
  const ways = [
    { name: "круглая кнопка", page: "/topics/addition/lesson", act: () => tab.evaluate(`(() => { document.querySelector('[data-game="home"]').click(); return "ok"; })()`) },
    { name: "кнопка «В деревню»", page: "/sandbox", act: () => tab.evaluate(`(() => { document.querySelector('[data-slot="side"] [data-game="back"]').click(); return "ok"; })()`) },
    { name: "Escape", page: "/topics/multiplication/house/a", act: () => key(tab, "Escape") },
  ];
  if (process.env.REVERSE) ways.reverse();
  for (const way of ways) {
    await tab.evaluate(LEAVE);
    await tab.evaluate(go(way.page));
    await pause(3500);
    const at = await tab.evaluate("location.pathname");
    if (way.name === "Escape" && !process.env.NO_TIP) {
      // the hint of the camera open: Escape closes it and the page stays
      await tab.evaluate(`(() => { document.querySelector('[data-slot="tool-help"] button').click(); return "ok"; })()`);
      await pause(300);
      await key(tab, "Escape");
      await pause(800);
      const stayed = await tab.evaluate(`JSON.stringify({ path: location.pathname, open: !!document.querySelector('[data-slot="tool-help"][data-open]') })`);
      const s = JSON.parse(stayed);
      say(s.path === way.page && !s.open, `Escape при открытой подсказке камеры закрывает подсказку и остаётся на странице (${s.path}, подсказка ${s.open ? "открыта" : "закрыта"})`);
    }
    await way.act();
    await pause(4000);
    const w = JSON.parse(await tab.evaluate(WHERE));
    if (process.env.DEBUG) console.log(await tab.evaluate(`JSON.stringify(window.__game?.trace?.() ?? null)`));
    say(at === way.page && w.path === "/" && w.above && !w.menu, `${way.name}: ${way.page} → ${w.path}${w.search} (вид сверху: ${w.above ? "да" : "нет"}, главное меню: ${w.menu ? "да" : "нет"})`);
    await tab.shoot(new URL(`../../shots/training-after/return-${way.name === "Escape" ? "escape" : way.page.includes("sandbox") ? "village-button" : "round"}.png`, import.meta.url).pathname);
  }
  // a page opened by its address: the way back is the main menu
  await tab.goto("/sandbox", 4000);
  await key(tab, "Escape");
  await pause(3000);
  const plain = JSON.parse(await tab.evaluate(WHERE));
  say(plain.path === "/" && plain.menu, `Escape на песочнице, открытой по адресу: главное меню (${plain.path}, меню ${plain.menu ? "да" : "нет"})`);
  const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
  for (const l of lines) say(false, `console ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
