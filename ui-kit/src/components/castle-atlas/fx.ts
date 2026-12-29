import { riverY } from "./core";
import type { AtlasKind, AtlasPage, AtlasScene } from "./types";

/** where the water of a page glints (the Fx layer of dress.tsx), in points of the page: along the moat and the lakes of the whole map within its frame, along the river of the village */
export function fxOf(kind: AtlasKind, page: AtlasPage, scene: AtlasScene): { glints: [number, number][] } {
  const m = page.map;
  const glints: [number, number][] = [];
  if (kind === "world" && scene.world) {
    const F = scene.world.frame;
    for (const q of scene.world.water) {
      const long = q.x1 - q.x0 > q.z1 - q.z0;
      const n = Math.max(1, Math.round((long ? q.x1 - q.x0 : q.z1 - q.z0) / 9));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = long ? q.x0 + (q.x1 - q.x0) * t : (q.x0 + q.x1) / 2,
          z = long ? (q.z0 + q.z1) / 2 : q.z0 + (q.z1 - q.z0) * t;
        if (x < F.x0 || x > F.x1 || z < F.z0 || z > F.z1) continue;
        glints.push([m.x + x * m.k, m.y + z * m.k]);
      }
    }
  } else if (kind === "mountain") {
    // the hot pool of the dragons and the water falling to it
    const far = scene.world?.wild?.mountain;
    for (const [x, z] of far ? [...far.pools.map((p) => p.at), far.fall.foot] : []) glints.push([m.x + x * m.k, m.y + z * m.k]);
  } else if (kind === "village") for (let x = -40; x <= 40; x += 7) if (Math.abs(x) > 4 && Math.abs(x - 22) > 4) glints.push([m.x + x * m.k, m.y + riverY(x) * m.k]);
  return { glints };
}
