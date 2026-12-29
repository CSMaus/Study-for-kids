import { describe, expect, it } from "vitest";
import { MATERIALS, SEE_THROUGH, TEXTURE_IDS, TILE, faceTextures, luma, paint, type MaterialId } from "./materials";
import { waterFrame } from "./water";

/** the lightness of every pixel of a texture, row by row */
function lightness(id: string): number[] {
  const px = paint(id);
  const out: number[] = [];
  for (let i = 0; i < px.length; i += 4) out.push(luma(px[i], px[i + 1], px[i + 2]));
  return out;
}

const onRing = (i: number): boolean => {
  const x = i % TILE;
  const y = Math.floor(i / TILE);
  return x === 0 || y === 0 || x === TILE - 1 || y === TILE - 1;
};

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

/** how alike two patterns are once their average lightness is taken away, from -1 to 1 */
function alike(a: number[], b: number[]): number {
  const ma = mean(a);
  const mb = mean(b);
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((v, i) => {
    ab += (v - ma) * (b[i] - mb);
    aa += (v - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  });
  return ab / Math.sqrt(aa * bb);
}

describe("The textures of the materials", () => {
  it("are 16 by 16 pixels, fully opaque but the water, and the same every time they are drawn", () => {
    for (const id of TEXTURE_IDS) {
      const px = paint(id);
      expect(px.length, id).toBe(TILE * TILE * 4);
      if (!SEE_THROUGH.includes(id as MaterialId)) for (let i = 3; i < px.length; i += 4) expect(px[i], id).toBe(255);
      expect(Array.from(paint(id)), id).toEqual(Array.from(px));
    }
  });

  it("paint the water as the river and the moat are painted, the first picture of their shimmer, partly seen through", () => {
    expect(SEE_THROUGH).toEqual(["water"]);
    expect(Array.from(paint("water"))).toEqual(Array.from(waterFrame(0)));
    const alpha = Array.from(paint("water")).filter((_, i) => i % 4 === 3);
    expect(Math.max(...alpha)).toBeLessThan(255);
  });

  it("pave the square with a texture of its own, not the tiles of the roads", () => {
    expect(TEXTURE_IDS).toContain("squareTile");
    const inner = (id: string) => lightness(id).filter((_, i) => !onRing(i));
    expect(Math.abs(alike(inner("squareTile"), inner("pathTile")))).toBeLessThan(0.6);
    expect(Array.from(paint("squareTile"))).not.toEqual(Array.from(paint("pathTile")));
  });

  it("are there for every face of every material", () => {
    for (const material of MATERIALS) {
      const faces = faceTextures(material);
      for (const id of [faces.top, faces.side, faces.bottom]) expect(TEXTURE_IDS, `${material} ${id}`).toContain(id);
    }
  });

  it("have a dark border all round every face, so blocks side by side are counted one by one (W1)", () => {
    for (const id of TEXTURE_IDS) {
      // the grass of the ground has none (W2), and water has none, as in a game of blocks: a pool is one water
      if (id === "grass.top" || id === "water") continue;
      const l = lightness(id);
      const ring = mean(l.filter((_, i) => onRing(i)));
      const inside = mean(l.filter((_, i) => !onRing(i)));
      expect(ring / inside, id).toBeLessThan(0.9);
    }
  });

  it("have no dark border at all on the grass of the ground: its edge is the same green as its middle, so the field is no grid far off (W2)", () => {
    const px = paint("grass.top");
    const edge = new Set<string>();
    const colour = (i: number) => `${px[i * 4]},${px[i * 4 + 1]},${px[i * 4 + 2]}`;
    for (let i = 0; i < TILE * TILE; i++) if (onRing(i)) edge.add(colour(i));
    expect(edge.size).toBe(1);
    const l = lightness("grass.top");
    const ring = mean(l.filter((_, i) => onRing(i)));
    const inside = mean(l.filter((_, i) => !onRing(i)));
    expect(ring / inside).toBeGreaterThan(0.95);
  });

  it("give the top of a block of grass a border of its own, so a block of grass is one block and not a strip of the lawn", () => {
    const l = lightness("grass.cap");
    const ring = mean(l.filter((_, i) => onRing(i)));
    const inside = mean(l.filter((_, i) => !onRing(i)));
    expect(ring / inside).toBeLessThan(0.9);
    expect(faceTextures("grass").top).toBe("grass.cap");
    expect(faceTextures("grass").side).toBe("grass.side");
  });

  it("keep the grass calm: one even green with a fine grain of small tufts, spread over the whole tile, no flower that repeats block by block, no noise (W2, 23.12.2026)", () => {
    const px = paint("grass.top");
    const colours = new Set<string>();
    const counts = new Map<string, number>();
    for (let i = 0; i < px.length; i += 4) {
      const key = `${px[i]},${px[i + 1]},${px[i + 2]}`;
      colours.add(key);
      if (!onRing(i / 4)) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(colours.size).toBeLessThanOrEqual(3);
    const inside = (TILE - 2) ** 2;
    expect(Math.max(...counts.values()) / inside).toBeGreaterThan(0.7);
    expect(colours.has("255,255,255")).toBe(false);
    expect(colours.has("255,217,90")).toBe(false);
    // every quarter of the tile has its tufts: the grain is even, so far off the field is one green
    const lawn = px.slice(0, 3).join(",");
    for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      let marked = 0;
      for (let y = qy * (TILE / 2); y < (qy + 1) * (TILE / 2); y++) for (let x = qx * (TILE / 2); x < (qx + 1) * (TILE / 2); x++) if (px.slice((y * TILE + x) * 4, (y * TILE + x) * 4 + 3).join(",") !== lawn) marked++;
      expect(marked, `quarter ${qx},${qy}`).toBeGreaterThanOrEqual(6);
    }
  });

  it("tell stone, planks, earth and roof tiles apart by their pattern alone, without colour (W3)", () => {
    // the border is the same on all of them, so it is left out of the comparison
    const inner = (id: string) => lightness(id).filter((_, i) => !onRing(i));
    const ids = ["stone", "planks", "earth", "roofPink"];
    for (const a of ids) {
      for (const b of ids) if (a < b) expect(Math.abs(alike(inner(a), inner(b))), `${a} ${b}`).toBeLessThan(0.6);
    }
  });

  it("draw the two roofs with one pattern in two colours", () => {
    expect(alike(lightness("roofPink"), lightness("roofBlue"))).toBeGreaterThan(0.85);
    expect(Array.from(paint("roofPink"))).not.toEqual(Array.from(paint("roofBlue")));
  });

  it("draw the lid as one solid colour inside its border, with nothing on it to count by", () => {
    const px = paint("lid");
    const inner = new Set<string>();
    for (let y = 1; y < TILE - 1; y++) for (let x = 1; x < TILE - 1; x++) inner.add(`${px[(y * TILE + x) * 4]},${px[(y * TILE + x) * 4 + 1]},${px[(y * TILE + x) * 4 + 2]}`);
    expect(inner.size).toBe(1);
  });

  it("have every material of the brief", () => {
    // "charred": the blocks the dragon's fire scorches by the field of a house (.local/sandbox/spec-table-dragon.md 2.3, work A subtask 4)
    expect([...MATERIALS].sort()).toEqual(["amber", "blossom", "brick", "charred", "chest", "door", "doorLeaf", "earth", "flowerBox", "grass", "leaves", "lid", "log", "moonstone", "pathTile", "planks", "plaster", "porch", "roofBlue", "roofPink", "sand", "slab", "squareTile", "stone", "water", "window"]);
  });

  it("draw a scorched block coal dark, darker than any material a house is built of, with a few embers glowing in its cracks", () => {
    const inside = (id: string) => mean(lightness(id).filter((_, i) => !onRing(i)));
    for (const id of ["stone", "planks", "plaster", "brick", "roofPink", "roofBlue", "log.side", "door", "window"]) expect(inside("charred"), id).toBeLessThan(inside(id) * 0.6);
    const px = paint("charred");
    let embers = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 180 && px[i] > px[i + 2] * 2) embers++;
    expect(embers).toBeGreaterThanOrEqual(3);
    expect(faceTextures("charred")).toEqual({ top: "charred", side: "charred", bottom: "charred" });
  });

  it("draw the blossom with the pattern of the leaves in pink", () => {
    expect(alike(lightness("blossom"), lightness("leaves"))).toBeGreaterThan(0.85);
    expect(Array.from(paint("blossom"))).not.toEqual(Array.from(paint("leaves")));
  });

  it("draw the house materials, the door leaf and the flower box with their own textures", () => {
    for (const id of ["plaster", "doorLeaf", "pathTile", "brick", "flowerBox", "flowerBox.top", "porch"]) expect(TEXTURE_IDS, id).toContain(id);
    expect(faceTextures("flowerBox").top).toBe("flowerBox.top");
    expect(faceTextures("flowerBox").side).toBe("flowerBox");
    expect(faceTextures("flowerBox").bottom).toBe("flowerBox");
  });

  it("tell the house materials apart from the old ones and from each other by their pattern alone, without colour", () => {
    const inner = (id: string) => lightness(id).filter((_, i) => !onRing(i));
    const ids = ["stone", "planks", "earth", "roofPink", "plaster", "doorLeaf", "pathTile", "brick", "flowerBox", "flowerBox.top", "porch"];
    for (const a of ids) {
      for (const b of ids) if (a < b) expect(Math.abs(alike(inner(a), inner(b))), `${a} ${b}`).toBeLessThan(0.6);
    }
  });

  it("give the door leaf a gold handle and the top of the flower box pink flowers", () => {
    const has = (id: string, test: (r: number, g: number, b: number) => boolean): boolean => {
      const px = paint(id);
      for (let i = 0; i < px.length; i += 4) if (test(px[i], px[i + 1], px[i + 2])) return true;
      return false;
    };
    expect(has("doorLeaf", (r, g, b) => r === 255 && g === 217 && b === 90)).toBe(true);
    expect(has("flowerBox.top", (r, g, b) => r === 255 && g === 156 && b === 194)).toBe(true);
  });
});
