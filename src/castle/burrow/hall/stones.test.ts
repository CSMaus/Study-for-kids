import { describe, expect, it } from "vitest";
import { EDGE, HALL, groundAt } from "./data";
import { reliefSkins, screeSkin } from "./relief";
import { stoneBoxes, stoneSkin } from "./stones";

/** the stones of the walls of the hall (stones.ts) are held to their price and to the rule of the walk: what stands out of a wall as far as a hold, where the hero comes, has a body */
const MOST_TRIANGLES = 18000;
const [LEAST, MOST] = [600, 1100];
const [SMALLEST, BIGGEST] = [0.1, 1.1];
const HOLD = 0.3;
const HEAD = 2.2;
const CORNERS = 3;

/** the relief of the walls and the vault (relief.ts): its price, and how far it stands out where the hero comes */
const RELIEF_MOST = 34000;
const SCREE_LEAST = 40;
const QUARTER = [0.2, 0.3];

describe("the relief of the walls and the vault of the hall", () => {
  const skins = reliefSkins();
  const scree = screeSkin();

  it("costs no more than its price, a weak device draws a quarter of it, and the scree lies at the foot of the walls", () => {
    const whole = skins.reduce((sum, s) => sum + (s.index.length - s.lite) / CORNERS, 0);
    const coarse = skins.reduce((sum, s) => sum + s.lite / CORNERS, 0);
    expect(whole, `${whole} triangles, ${coarse} coarse, the scree ${scree.index.length / CORNERS}`).toBeLessThanOrEqual(RELIEF_MOST);
    expect(coarse / whole).toBeGreaterThan(QUARTER[0]);
    expect(coarse / whole).toBeLessThan(QUARTER[1]);
    expect(scree.index.length / CORNERS, `the scree ${scree.index.length / CORNERS}`).toBeGreaterThanOrEqual(SCREE_LEAST);
  });

  it("stands out of a wall less than a hold wherever the hero comes, and never goes through the wall behind it", () => {
    for (const s of skins) {
      if (s.name === "v") continue;
      for (let k = 0; k < s.position.length; k += CORNERS) {
        const [x, y, z] = [s.position[k], s.position[k + 1], s.position[k + 2]];
        const out = s.name === "n" ? z - EDGE.north : s.name === "s" ? EDGE.south - z : s.name === "w" ? x - EDGE.west : EDGE.east - x;
        expect(out).toBeGreaterThan(-1);
        const ground = groundAt(Math.max(EDGE.west, Math.min(EDGE.east, x)), Math.max(EDGE.north, Math.min(EDGE.south, z)));
        if (y < ground + HEAD) expect(out, `the ${s.name} wall at ${x} ${y} ${z}`).toBeLessThan(HOLD);
      }
    }
  });
});

describe("the stones of the walls of the hall", () => {
  const boxes = stoneBoxes();
  const skin = stoneSkin();

  it("are many, of many sizes, and cost no more than their price", () => {
    expect(boxes.length, `${boxes.length} stones, ${skin.index.length / CORNERS} triangles`).toBeGreaterThanOrEqual(LEAST);
    expect(boxes.length).toBeLessThanOrEqual(MOST);
    expect(skin.index.length / CORNERS).toBeLessThanOrEqual(MOST_TRIANGLES);
    for (const b of boxes) {
      expect(b.long).toBeGreaterThanOrEqual(SMALLEST);
      expect(b.long).toBeLessThanOrEqual(BIGGEST);
    }
    expect(boxes.some((b) => b.long > 0.6)).toBe(true);
    expect(boxes.some((b) => b.long < 0.3)).toBe(true);
    // a weak device draws about half of them
    expect(skin.lite / skin.index.length).toBeGreaterThan(0.35);
    expect(skin.lite / skin.index.length).toBeLessThan(0.65);
  });

  it("stand out of a wall less than a hold wherever the hero comes, and none is in another", () => {
    for (const b of boxes) {
      if (b.side === "v") continue;
      const ground = groundAt(Math.max(EDGE.west, Math.min(EDGE.east, (b.min[0] + b.max[0]) / 2)), Math.max(EDGE.north, Math.min(EDGE.south, (b.min[2] + b.max[2]) / 2)));
      if (b.min[1] < ground + HEAD) expect(b.out, `a stone at ${b.min.join(" ")}`).toBeLessThan(HOLD);
      expect(b.max[1]).toBeLessThan(HALL.vault);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) expect([0, 1, 2].every((k) => boxes[i].min[k] < boxes[j].max[k] && boxes[j].min[k] < boxes[i].max[k]), `stones ${i} and ${j}`).toBe(false);
  });

  it("are the same every time, and every face of one is flat and looks out of it", () => {
    expect(stoneSkin().position).toEqual(skin.position);
    const at = (k: number): [number, number, number] => [skin.position[k * CORNERS], skin.position[k * CORNERS + 1], skin.position[k * CORNERS + 2]];
    let turned = 0;
    for (let n = 0; n < skin.index.length; n += CORNERS) {
      const [a, b, c] = [at(skin.index[n]), at(skin.index[n + 1]), at(skin.index[n + 2])];
      const [e, f] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
      const cross = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const k = skin.index[n] * CORNERS;
      if (cross[0] * skin.normal[k] + cross[1] * skin.normal[k + 1] + cross[2] * skin.normal[k + 2] < 0) turned++;
    }
    expect(turned).toBe(0);
  });
});
