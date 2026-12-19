// the frame time and the weight of the castle's pages (docs/story-pack-k2-cas/90-ACCEPTANCE.md, section 7), the same measure as the village's numbers in docs/KIDS-CASTLE-MAP.md, Z7:
// the window is 4 s after 6 s of loading; the intervals are those of requestAnimationFrame; the calls to draw and the triangles are counted by the wrap of the draw methods of the WebGL2 context
// (the median of the frames that drew). frame-probe.mjs does not open the castle and does not count calls, so this one does.
// usage: node castle-probe.mjs [width] [name-part...]   (names from the table below; none given means all). result lines: shots/castle-q1/probe-<width>.log is written by the caller of the script
import { limit, openTab } from "./castle-cdp.mjs";

const PLACES = [
  ["village", "/"],
  ["sandbox", "/sandbox"],
  ["outer-front", "/castle-outer?stage=20&annexes=all&camera=front"],
  ["outer-village", "/castle-outer?stage=20&annexes=all&camera=village"],
  ["site-front", "/castle-site?stage=20&camera=front"],
  ["throne", "/castle-gallery?room=throne&view=main"],
  ["bedroom", "/castle-gallery?room=bedroom&view=main"],
  ["vestibule", "/castle-gallery?room=vestibule&view=main"],
  ["music", "/castle-gallery?room=music&view=main"],
  ["library", "/castle-gallery?room=library&view=main"],
  ["kitchen", "/castle-gallery?room=kitchen&view=main"],
  ["greenhouse", "/castle-gallery?room=greenhouse&view=main"],
  ["tower", "/castle-gallery?room=tower&view=main"],
  ["nest", "/castle-gallery?room=nest&view=main"],
  ["nest-fire", "/castle-dragon?state=fire&view=main"],
  ["dragon-world", "/castle-dragon?mode=world&state=auto&view=main"],
  ["walk-court", "/castle-walk?place=world&by=village&stages=20&annexes=all&done=1"],
  ["walk-vestibule", "/castle-walk?place=vestibule&by=gate&stages=20&annexes=all&done=1"],
  ["walk-library", "/castle-walk?place=library&by=vestibule&stages=20&annexes=all&done=1"],
  ["still-library", "/castle-gallery?room=library&view=main&still=1"],
  ["still-outer", "/castle-outer?stage=20&annexes=all&camera=front&still=1"],
];
const [first, ...rest] = process.argv.slice(2);
const width = Number(first) > 0 ? Number(first) : 1200;
const names = Number(first) > 0 ? rest : [first, ...rest].filter(Boolean);
const chosen = PLACES.filter(([n]) => !names.length || names.some((x) => n.includes(x)));
limit(60000 + chosen.length * 25000, "castle-probe");

const tab = await openTab(width, width <= 600 ? 844 : 800, { mobile: width <= 600 });
console.log(`w${width} place | draws | triangles | mean ms | worst ms | over 50 ms | frames | frames that drew | console`);
for (const [name, path] of chosen) {
  const before = tab.lines.length;
  const t0 = Date.now();
  await tab.goto(path, 6000);
  const m = await tab.measure(4000);
  const canvas = await tab.evaluate(`(() => { const c = document.querySelector("canvas"); return c ? c.width + "x" + c.height : "none"; })()`);
  const verdict = m.mean <= 20 && m.slow === 0 ? "ok" : "RED";
  console.log(`w${width} ${name} | ${m.draws} | ${m.tris} | ${m.mean} | ${m.worst} | ${m.slow} | ${m.frames} | ${m.drawn} | ${tab.lines.length - before} | canvas ${canvas} | ${verdict} | ${Math.round((Date.now() - t0) / 1000)} s`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
