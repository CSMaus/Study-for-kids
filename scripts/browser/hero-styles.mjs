// the hero from all sides in the editor: every hairstyle from the front and from behind, a few beards and pictures of the top (a small sheet; every beard: beard-sheet.mjs)
//   CDP_PORT=9398 node scripts/browser/hero-styles.mjs
// needs the dev server on :1273. out: shots/hero/styles.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { PORT, limit, openTab, pause } from "./castle-cdp.mjs";

limit(120000, "hero-styles");
const OUT = new URL("../../shots/hero/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
const tab = await openTab(1280, 800, { reduced: true });
const press = (selector) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "none"; el.click(); return "ok"; })()`);
const choose = async (part, id) => {
  if (id.includes(".")) return press(`[data-look="${id}"]`);
  await press(`[data-look="${part}"]`);
  await pause(80);
  const ok = await press(`[data-look="${part}.${id}"]`);
  await pause(80);
  return ok;
};
/** the picture of the editor is copied right after it is drawn, turned by a drag of `px` */
const seen = (px) => tab.evaluate(`new Promise((done) => {
  const box = document.querySelector('[data-game="look.preview"]');
  const at = box.getBoundingClientRect();
  const send = (type, x) => box.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "touch", clientX: x, clientY: at.top + 40, bubbles: true }));
  box.setPointerCapture = () => {};
  send("pointerdown", 300); send("pointermove", 300 + ${px}); send("pointerup", 300 + ${px});
  requestAnimationFrame(() => {
    const from = box.querySelector("canvas");
    const to = document.createElement("canvas");
    to.width = 300; to.height = Math.round((300 * from.height) / from.width);
    to.getContext("2d").drawImage(from, 0, 0, to.width, to.height);
    done(to.toDataURL());
  });
})`);
try {
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/castle", 6000);
  await press('[data-game="start.play"]');
  for (let i = 0; i < 60 && (await tab.evaluate(`window.__game?.state()`)) !== "pause.hero"; i++) await pause(500);
  await pause(2000);
  const cells = [];
  const drag = Number(await tab.evaluate(`import("/src/game/look.ts").then((m) => Math.PI / m.PREVIEW.drag)`));
  const add = async (name, back = false) => {
    cells.push([name, await seen(0)]);
    if (!back) return;
    cells.push([`${name}, behind`, await seen(drag)]);
    await seen(-drag);
  };
  for (const style of ["ponytail", "short", "long", "pigtails"]) {
    await choose("style", `style.${style}`);
    await add(style, true);
  }
  // BEARDS=1: the beards in place of the hairstyles
  if (process.env.BEARDS) {
    cells.length = 0;
    await choose("style", "style.short");
    for (const [beard, moustache] of [["wide", "handlebar"], ["bushy", "brush"], ["goatee", "droopy"], ["sparse", "pencil"], ["narrow", "thin"], ["chinstrap", "none"], ["square", "brush"], ["none", "handlebar"], ["none", "droopy"], ["none", "thin"]]) {
      await choose("beard", beard);
      if (cells.length === 0) await choose("beardColour", "chestnut");
      await choose("moustache", moustache);
      await add(`${beard} ${moustache}`);
    }
  }
  const tree = await tab.send("Page.getFrameTree");
  const html = `<body style="margin:0;background:#dfe6ee;font:16px sans-serif"><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px">${cells.map(([n, src]) => `<figure style="margin:0"><img style="width:100%;height:370px;object-fit:cover" src="${src}"><figcaption>${n}</figcaption></figure>`).join("")}</div></body>`;
  await tab.send("Page.setDocumentContent", { frameId: tree.result.frameTree.frame.id, html });
  await pause(800);
  await tab.shoot(`${OUT}styles.png`);
  console.log(`${cells.length} pictures`);
  await tab.close();
} finally {
  await browser.stop();
}
