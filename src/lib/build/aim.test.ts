import { describe, expect, it } from "vitest";
import { QUARTER, SPADE, aboveAt, aboveOf, aimOf, columnAt, mixStand, moved, onPicture, rayOf, standOf, stepOf, type PlotBox } from "./aim";
import { PLOT_HIGH, type Block, type PlotSpec } from "./plots";

const BOX: PlotBox = { x0: -12.5, z0: 36.5, base: 0.64, wide: 10, deep: 10 };
const SPEC: PlotSpec = { name: "plot.1", wide: 10, deep: 10 };
const SIZES = [
  { name: "844×390", aspect: 844 / 390, foot: 104 / 390 },
  { name: "1280×800", aspect: 1280 / 800, foot: 104 / 800 },
  { name: "390×844", aspect: 390 / 844, foot: 104 / 844 },
];
const tower = (x: number, z: number, high: number): Block[] => Array.from({ length: high }, (_, y) => ({ x, y, z, material: "cobble" as const }));
/** the middle of the top of a column, as a point of the picture */
const topOf = (blocks: readonly Block[], x: number, z: number, aspect: number, foot: number) => {
  const cam = aboveOf(BOX, aspect, foot);
  const high = blocks.filter((b) => b.x === x && b.z === z).length;
  return { cam, at: onPicture(cam, aspect, [BOX.x0 + x + 0.5, BOX.base + high, BOX.z0 + z + 0.5]) };
};

describe("The camera over a plot", () => {
  it.each(SIZES)("keeps the whole plot in the picture, clear of the belt at the foot ($name)", ({ aspect, foot }) => {
    const cam = aboveOf(BOX, aspect, foot);
    for (const x of [BOX.x0, BOX.x0 + BOX.wide]) {
      for (const z of [BOX.z0, BOX.z0 + BOX.deep]) {
        const p = onPicture(cam, aspect, [x, BOX.base, z]);
        expect(Math.abs(p.nx)).toBeLessThan(1);
        expect(p.ny).toBeLessThan(1);
        expect(p.ny).toBeGreaterThan(-1 + 2 * foot);
      }
    }
    // from the south and above: the far side of the plot is higher on the picture than the near side
    expect(cam.position[1]).toBeGreaterThan(BOX.base + 5);
    expect(cam.position[2]).toBeGreaterThan(BOX.z0 + BOX.deep);
  });
});

describe("A press on the picture", () => {
  it.each(SIZES)("finds the cell of sand it points at, every cell of the plot ($name)", ({ aspect, foot }) => {
    for (let x = 0; x < BOX.wide; x++) {
      for (let z = 0; z < BOX.deep; z++) {
        const { cam, at } = topOf([], x, z, aspect, foot);
        expect(columnAt(BOX, [], rayOf(cam, aspect, at.nx, at.ny))).toEqual({ x, z });
      }
    }
  });

  it("finds a column by its top and by its side, and misses the plot outside it", () => {
    const { aspect, foot } = SIZES[0];
    const blocks = tower(4, 4, 3);
    const { cam, at } = topOf(blocks, 4, 4, aspect, foot);
    expect(columnAt(BOX, blocks, rayOf(cam, aspect, at.nx, at.ny))).toEqual({ x: 4, z: 4 });
    // the south face of the tower, half a block up: the camera looks from the south, so the ray meets the tower before the sand behind it
    const side = onPicture(cam, aspect, [BOX.x0 + 4.5, BOX.base + 1.5, BOX.z0 + 5]);
    expect(columnAt(BOX, blocks, rayOf(cam, aspect, side.nx, side.ny))).toEqual({ x: 4, z: 4 });
    const out = onPicture(cam, aspect, [BOX.x0 - 3, BOX.base, BOX.z0 + 5]);
    expect(columnAt(BOX, blocks, rayOf(cam, aspect, out.nx, out.ny))).toBeNull();
  });
});

/** the phone held on its side: the belt stands at the left there (ui-kit build-belt.css), so the plot has all the height */
const PHONE = { aspect: 844 / 390, foot: 0, side: 176 / 844, wide: 844, high: 390 };

describe("The camera near the plot (item 7a)", () => {
  it("fills the height of a phone on its side with the plot, clear of the belt at the left", () => {
    const cam = aboveOf(BOX, PHONE.aspect, PHONE.foot, 0, PHONE.side);
    const px = (p: readonly [number, number, number]) => {
      const at = onPicture(cam, PHONE.aspect, p);
      return { x: ((at.nx + 1) / 2) * PHONE.wide, y: ((1 - at.ny) / 2) * PHONE.high };
    };
    const corners = [BOX.x0, BOX.x0 + BOX.wide].flatMap((x) => [BOX.z0, BOX.z0 + BOX.deep].map((z) => px([x, BOX.base, z])));
    for (const c of corners) {
      expect(c.x).toBeGreaterThan(PHONE.side * PHONE.wide);
      expect(c.x).toBeLessThan(PHONE.wide);
      expect(c.y).toBeGreaterThan(0);
      expect(c.y).toBeLessThan(PHONE.high);
    }
    // the plot takes nearly all the height: four fifths of it, the rest is the room for a block at the far side and the edges
    const ys = corners.map((c) => c.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(PHONE.high * 0.78);
    // a cell in the middle of the plot: its width, and its depth (the short side under this tilt). ten cells cannot be 40 pixels deep in 390 pixels of height; the width is
    const [a, east, south] = [px([BOX.x0 + 5, BOX.base, BOX.z0 + 5]), px([BOX.x0 + 6, BOX.base, BOX.z0 + 5]), px([BOX.x0 + 5, BOX.base, BOX.z0 + 6])];
    expect(east.x - a.x).toBeGreaterThanOrEqual(38);
    expect(south.y - a.y).toBeGreaterThanOrEqual(31);
    // the far row is the smallest
    const [f, fs] = [px([BOX.x0 + 5, BOX.base, BOX.z0]), px([BOX.x0 + 5, BOX.base, BOX.z0 + 1])];
    const [n, ne, ns] = [px([BOX.x0 + 5, BOX.base, BOX.z0 + 9]), px([BOX.x0 + 6, BOX.base, BOX.z0 + 9]), px([BOX.x0 + 5, BOX.base, BOX.z0 + 10])];
    const [fe] = [px([BOX.x0 + 6, BOX.base, BOX.z0])];
    expect(fs.y - f.y).toBeGreaterThanOrEqual(27);
    expect(fe.x - f.x).toBeGreaterThanOrEqual(34);
    console.info(`a cell at 844×390, wide by deep in pixels: far row ${(fe.x - f.x).toFixed(1)} × ${(fs.y - f.y).toFixed(1)}, middle ${(east.x - a.x).toFixed(1)} × ${(south.y - a.y).toFixed(1)}, near row ${(ne.x - n.x).toFixed(1)} × ${(ns.y - n.y).toFixed(1)}; the plot ${(Math.max(...ys) - Math.min(...ys)).toFixed(0)} of ${PHONE.high} high`);
  });
});

describe("The camera turned round the plot (item 7b)", () => {
  it.each([0, 1, 2, 3])("finds every cell of sand and a tower from the side %i", (turn) => {
    for (const size of [PHONE, { ...SIZES[1], side: 0 }]) {
      const cam = aboveOf(BOX, size.aspect, size.foot, turn, size.side);
      for (let x = 0; x < BOX.wide; x++) {
        for (let z = 0; z < BOX.deep; z++) {
          const at = onPicture(cam, size.aspect, [BOX.x0 + x + 0.5, BOX.base, BOX.z0 + z + 0.5]);
          expect(Math.abs(at.nx)).toBeLessThan(1);
          expect(Math.abs(at.ny)).toBeLessThan(1);
          expect(columnAt(BOX, [], rayOf(cam, size.aspect, at.nx, at.ny))).toEqual({ x, z });
        }
      }
      const blocks = tower(4, 6, 3);
      const top = onPicture(cam, size.aspect, [BOX.x0 + 4.5, BOX.base + 3, BOX.z0 + 6.5]);
      expect(columnAt(BOX, blocks, rayOf(cam, size.aspect, top.nx, top.ny))).toEqual({ x: 4, z: 6 });
    }
  });

  it("stands at the four sides in turn, and a turn half done is between two of them", () => {
    const stand = standOf(BOX, PHONE.aspect, 0, 0, 0);
    const middle = [BOX.x0 + BOX.wide / 2, BOX.z0 + BOX.deep / 2];
    const from = (turn: number) => {
      const cam = aboveAt(BOX, stand, turn * QUARTER);
      return [Math.sign(Math.round(cam.position[0] - middle[0])), Math.sign(Math.round(cam.position[2] - middle[1]))];
    };
    expect([from(0), from(1), from(2), from(3)]).toEqual([[0, 1], [1, 0], [0, -1], [-1, 0]]);
    expect(from(0.5)).toEqual([1, 1]);
    expect(mixStand({ far: 10, back: 0, aside: 0 }, { far: 20, back: 2, aside: -2 }, 0.5)).toEqual({ far: 15, back: 1, aside: -1 });
  });

  it("moves the cell by the arrows as the child sees it from each side", () => {
    // from the south: right is east, away is north
    expect(stepOf(0, 1, 0)).toEqual({ x: 1, z: 0 });
    expect(stepOf(0, 0, 1)).toEqual({ x: 0, z: -1 });
    // from the east: right is north, away is west
    expect(stepOf(1, 1, 0)).toEqual({ x: 0, z: -1 });
    expect(stepOf(1, 0, 1)).toEqual({ x: -1, z: 0 });
    expect(stepOf(-1, 1, 0)).toEqual(stepOf(3, 1, 0));
    // the arrows agree with the picture: a step to the right goes to the right on it
    for (const turn of [0, 1, 2, 3]) {
      const cam = aboveOf(BOX, 1.6, 0.1, turn);
      const step = stepOf(turn, 1, 0);
      const a = onPicture(cam, 1.6, [BOX.x0 + 5, BOX.base, BOX.z0 + 5]);
      const b = onPicture(cam, 1.6, [BOX.x0 + 5 + step.x, BOX.base, BOX.z0 + 5 + step.z]);
      expect(b.nx).toBeGreaterThan(a.nx);
    }
  });
});

describe("What a press does with the thing in the hand", () => {
  it("puts a block on the top of the column, and nothing on a column that is full", () => {
    expect(aimOf([], { x: 2, z: 3 }, "planks")).toEqual({ kind: "put", cell: { x: 2, y: 0, z: 3 }, material: "planks" });
    expect(aimOf(tower(2, 3, 2), { x: 2, z: 3 }, "turf")).toEqual({ kind: "put", cell: { x: 2, y: 2, z: 3 }, material: "turf" });
    expect(aimOf(tower(2, 3, PLOT_HIGH), { x: 2, z: 3 }, "sand")).toBeNull();
  });

  it("takes the top block with the spade, and nothing off bare sand", () => {
    expect(aimOf(tower(2, 3, 2), { x: 2, z: 3 }, SPADE)).toEqual({ kind: "take", cell: { x: 2, y: 1, z: 3 }, material: "cobble" });
    expect(aimOf([], { x: 2, z: 3 }, SPADE)).toBeNull();
  });

  it("gives the blocks after the move by the rules of the plot", () => {
    const put = aimOf([], { x: 2, z: 3 }, "planks")!;
    const one = moved(SPEC, [], put)!;
    expect(one).toEqual([{ x: 2, y: 0, z: 3, material: "planks" }]);
    expect(moved(SPEC, one, aimOf(one, { x: 2, z: 3 }, SPADE)!)).toEqual([]);
    expect(moved(SPEC, one, put)).toBeNull();
  });
});
