import { describe, expect, it } from "vitest";
import { MATERIALS, TEXTURE_IDS, TILE, faceTextures, luma, paint } from "./materials";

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
  it("are 16 by 16 pixels, fully opaque, and the same every time they are drawn", () => {
    for (const id of TEXTURE_IDS) {
      const px = paint(id);
      expect(px.length, id).toBe(TILE * TILE * 4);
      for (let i = 3; i < px.length; i += 4) expect(px[i], id).toBe(255);
      expect(Array.from(paint(id)), id).toEqual(Array.from(px));
    }
  });

  it("are there for every face of every material", () => {
    for (const material of MATERIALS) {
      const faces = faceTextures(material);
      for (const id of [faces.top, faces.side, faces.bottom]) expect(TEXTURE_IDS, `${material} ${id}`).toContain(id);
    }
  });

  it("have a dark border all round every face, so blocks side by side are counted one by one (W1)", () => {
    for (const id of TEXTURE_IDS) {
      if (id === "grass.top") continue;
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

  it("keep the grass calm: one even green, a few blades, one white and one yellow flower, no noise (W2)", () => {
    const px = paint("grass.top");
    const colours = new Set<string>();
    const counts = new Map<string, number>();
    for (let i = 0; i < px.length; i += 4) {
      const key = `${px[i]},${px[i + 1]},${px[i + 2]}`;
      colours.add(key);
      if (!onRing(i / 4)) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(colours.size).toBeLessThanOrEqual(6);
    const inside = (TILE - 2) ** 2;
    expect(Math.max(...counts.values()) / inside).toBeGreaterThan(0.88);
    expect(colours.has("255,255,255")).toBe(true);
    expect(colours.has("255,217,90")).toBe(true);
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
    expect([...MATERIALS].sort()).toEqual(["blossom", "brick", "chest", "door", "doorLeaf", "earth", "flowerBox", "grass", "leaves", "lid", "log", "pathTile", "planks", "plaster", "porch", "roofBlue", "roofPink", "sand", "slab", "stone", "window"]);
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
