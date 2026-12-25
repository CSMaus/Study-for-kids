// where the things of a house's last picture stand, for choosing the dragon's place by the field of a house (work A, .local/sandbox/spec-table-dragon.md 2.1):
//   CDP_PORT=9400 node scripts/browser/dragon-house-layout.mjs
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273; prints, for each house, the box of what it names and the cells of the ground taken
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
const { limit, openTab } = await import("./castle-cdp.mjs");
limit(120000, "dragon-house-layout");
const b = await launchBrowser({ port: PORT });
try {
  const tab = await openTab(800, 600);
  await tab.goto("/", 3000);
  const out = await tab.evaluate(`(async () => {
    const [{ buildLesson }, { HOUSES, HOUSE_FINALES }, { worldPicture }, voc] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts"), import("/src/lib/picture.ts"), import("/src/world/vocabulary.ts")]);
    const rows = [];
    for (const topic of Object.keys(HOUSES)) for (const which of ["a", "b"]) {
      const spec = HOUSES[topic]?.[which];
      if (!spec) continue;
      const lesson = buildLesson(spec, 31);
      const first = worldPicture(lesson.steps[0].picture ?? lesson.steps[0].after);
      const last = worldPicture(lesson.steps[lesson.steps.length - 1].after);
      const fin = HOUSE_FINALES[topic] ? HOUSE_FINALES[topic](which, 31, lesson.ids) : last;
      const items = voc.describe(fin).items;
      const leftFront = items.filter((i) => i.at && i.at[0] < -3 && i.at[2] > 1).map((i) => i.kind + "@" + i.at.map((v) => Math.round(v * 10) / 10).join(","));
      rows.push({ topic, which, named: voc.extentOf(fin), first: voc.extentOf(first), standing0: voc.extentOf(first, "standing"), leftFront: [...new Set(leftFront)].slice(0, 40) });
    }
    return JSON.stringify(rows, null, 1);
  })()`);
  console.log(process.argv.includes("--dragon") ? "" : out);
  // the dragon lying, in units of its own body (scale 1, at the origin, facing +x): the box of its body and where its head is
  const body = await tab.evaluate(`(async () => {
    const THREE = await import("/node_modules/.vite/deps/three.js").catch(() => import("three"));
    const { createDragon } = await import("/src/castle/dragon/dragon.ts");
    const d = createDragon({ raw: false });
    d.place(new THREE.Vector3(0, 0, 0), 0, 1);
    d.set("lie");
    for (let i = 0; i < 400; i++) d.advance({ time: i / 30, dt: 1 / 30, still: false, night: 0 });
    d.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(d.root, true);
    const head = new THREE.Vector3(); d.rig.head.getWorldPosition(head);
    const hc = new THREE.Vector3(); d.rig.headComp.getWorldPosition(hc);
    const r = (v) => [v.x, v.y, v.z].map((n) => Math.round(n * 100) / 100);
    return JSON.stringify({ state: d.state(), min: r(box.min), max: r(box.max), head: r(head), headComp: r(hc) });
  })()`);
  console.log("dragon lying, own units:", body);
  for (const l of tab.lines) console.log("console", l.slice(0, 200));
  await tab.close();
} finally {
  await b.stop();
}
