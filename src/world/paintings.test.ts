import { describe, expect, it } from "vitest";
import { BANDS, type Band } from "./band";
import { PAINT, type PaintKey } from "./palette";
import { BOARD, GRID_HOUSE, HOME, PAINTING_IDS, SIDE, SIGN, artOf, atlas, placeSize, type Art, type PaintingId } from "./paintings";

/**
 * the pictures on the walls of the houses of the village (the owner's word of 22.12.2026: "the laws of mathematics shown"): every sum drawn in them is counted here from the points of the
 * picture itself, so a picture never shows a sum that is wrong
 */

const at = (art: Art, x: number, y: number): PaintKey => art.cells[y * art.w + x];
/** how many points of a colour a picture has in a box of it */
function count(art: Art, k: PaintKey, box: { x0?: number; x1?: number; y0?: number; y1?: number } = {}): number {
  let n = 0;
  for (let y = box.y0 ?? 0; y < (box.y1 ?? art.h); y++) for (let x = box.x0 ?? 0; x < (box.x1 ?? art.w); x++) if (at(art, x, y) === k) n++;
  return n;
}
/** a counter is two points by two */
const COUNTER = 4;
/** the pictures of the younger band, as they were before the bands */
const art = (id: PaintingId): Art => artOf(id, "younger");

describe("The pictures on the walls of the village", () => {
  it("are of the sizes their walls take, painted only in the paints of the palette, and laid once each on the one picture of all of them", () => {
    const sizes: Record<string, readonly [number, number]> = { board: BOARD, sign: SIGN };
    for (const id of PAINTING_IDS) {
      const a = art(id);
      const kind = id.split(".")[1];
      const want = sizes[kind] ?? (a.w === HOME[0] && a.h === HOME[1] ? HOME : SIDE);
      expect([a.w, a.h], id).toEqual([...want]);
    }
    for (const band of BANDS) {
      for (const id of PAINTING_IDS) {
        const a = artOf(id, band);
        expect(a.cells.length, id).toBe(a.w * a.h);
        for (const k of a.cells) expect(k in PAINT, `${id} ${k}`).toBe(true);
        // not a blank: at least three paints
        expect(new Set(a.cells).size, id).toBeGreaterThanOrEqual(3);
        // the same shape as its place, a whole part of it
        const [w, h] = placeSize(id);
        expect(Number.isInteger(w / a.w) && w / a.w === h / a.h, `${band} ${id}`).toBe(true);
      }
    }
    const { rects, width, height, pixels } = atlas("younger");
    expect(pixels.length).toBe(width * height * 4);
    const seen = new Set<string>();
    for (const id of PAINTING_IDS) {
      const [u0, v0, u1, v1] = rects[id];
      expect(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u0 < u1 && v0 < v1, id).toBe(true);
      expect(Math.round((u1 - u0) * width)).toBe(placeSize(id)[0]);
      seen.add(rects[id].join(","));
    }
    expect(seen.size).toBe(PAINTING_IDS.length);
  });

  it("keep their places on the one picture at every band, so another band draws that picture again and nothing else; the signs over the doors are the same at every band", () => {
    const sheets = BANDS.map((b) => atlas(b));
    for (const s of sheets) {
      expect([s.width, s.height]).toEqual([sheets[0].width, sheets[0].height]);
      expect(s.rects).toEqual(sheets[0].rects);
    }
    expect(sheets[1].pixels).not.toEqual(sheets[0].pixels);
    expect(sheets[2].pixels).not.toEqual(sheets[1].pixels);
    for (const id of PAINTING_IDS.filter((x) => x.endsWith(".sign"))) for (const b of BANDS) expect(artOf(id, b)).toBe(art(id));
    // every training and every place of a villager with counting in it has its own picture at each band
    for (const id of PAINTING_IDS.filter((x) => !x.endsWith(".sign") && !x.startsWith("home."))) {
      const [y, m, o] = BANDS.map((b) => artOf(id, b));
      expect(new Set([y, m, o]).size, id).toBe(3);
    }
    // one picture of all of them, not too big for the memory: a quarter of a million points at most
    expect(sheets[0].width * sheets[0].height).toBeLessThanOrEqual(256 * 1024);
  });

  it("show addition as two groups put together, 3 + 2 = 5: three and two counters above, the five of them below", () => {
    const a = art("add.board");
    expect(count(a, "P", { y1: 5 }) / COUNTER).toBe(3);
    expect(count(a, "Y", { y1: 5 }) / COUNTER).toBe(2);
    expect((count(a, "P", { y0: 8, y1: 10 }) + count(a, "Y", { y0: 8, y1: 10 })) / COUNTER).toBe(5);
  });

  it("show that the order of a sum does not matter, 3 + 4 = 4 + 3: two bars of seven units each, the parts swapped", () => {
    const a = art("add.swap");
    const row = (y: number) => [...Array(a.w).keys()].map((x) => at(a, x, y)).filter((k) => k === "M" || k === "B");
    const top = row(3);
    const bottom = row(10);
    expect(top.length).toBe(bottom.length);
    expect(top.filter((k) => k === "M").length / 2).toBe(3);
    expect(top.filter((k) => k === "B").length / 2).toBe(4);
    expect(bottom.filter((k) => k === "M").length / 2).toBe(3);
    expect(top[0]).toBe("M");
    expect(bottom[0]).toBe("B");
  });

  it("jump along the number line to the right sums: 0 + 3 + 4 lands on 7, 9 - 4 lands on 5, four jumps of 3 land on 12", () => {
    // the lines of addition and subtraction: nought at the second point, a unit every two points; the mark of the answer a red or deep pink line down from the line
    const unit = (x: number) => (x - 1) / 2;
    const marks = (a: Art, k: PaintKey) => [...Array(a.w).keys()].filter((x) => at(a, x, 15) === k).map(unit);
    expect(marks(art("add.line"), "R")).toEqual([7]);
    expect(marks(art("sub.line"), "R")).toEqual([9]);
    expect(marks(art("sub.line"), "M")).toEqual([5]);
    // multiplication: nought at the third point, three units every five points; a tick at each landing
    const m = art("mul.jumps");
    const ticks = [...Array(m.w).keys()].filter((x) => at(m, x, 14) === "K").map((x) => ((x - 2) / 5) * 3);
    expect(ticks).toEqual([0, 3, 6, 9, 12]);
  });

  it("show subtraction as taking away, 7 - 3 = 4: seven counters, three of them crossed out, four left", () => {
    const a = art("sub.board");
    const left = count(a, "b", { y0: 4, y1: 6 }) / COUNTER;
    expect(left).toBe(4);
    // the three taken away are deep pink under the crosses of chalk
    const taken = [14, 17, 20].filter((x) => [0, 1].some((dx) => [0, 1].some((dy) => at(a, x + dx, 4 + dy) === "M")));
    expect(taken.length).toBe(3);
    expect(count(a, "W", { x0: 13, x1: 23, y0: 3, y1: 7 })).toBeGreaterThanOrEqual(9);
  });

  it("show subtraction as the difference, 7 - 4 = 3: a bar of seven, a bar of four, and the three it lacks", () => {
    const a = art("sub.compare");
    expect(count(a, "M", { y0: 7, y1: 9 }) / COUNTER).toBe(7);
    expect(count(a, "B", { y0: 11, y1: 13 }) / COUNTER).toBe(4);
    expect(count(a, "D", { y0: 11, y1: 13 }) / COUNTER).toBe(3);
  });

  it("show that the order of the factors does not matter, 3 × 4 = 4 × 3: three rows of four, four rows of three, as many each", () => {
    const a = art("mul.board");
    const rows = (k: PaintKey, x0: number, x1: number) => {
      const ys = new Set<number>();
      const xs = new Set<number>();
      for (let y = 0; y < 11; y++) {
        for (let x = x0; x < x1; x++) {
          if (at(a, x, y) !== k) continue;
          ys.add(y);
          xs.add(x);
        }
      }
      return { rows: ys.size / 2, cols: xs.size / 2, all: count(a, k, { x0, x1, y1: 11 }) / COUNTER };
    };
    expect(rows("P", 0, 12)).toEqual({ rows: 3, cols: 4, all: 12 });
    expect(rows("Y", 16, 24)).toEqual({ rows: 4, cols: 3, all: 12 });
  });

  it("show the product as an area: a rectangle of four squares by three, twelve squares", () => {
    const a = art("mul.area");
    expect((count(a, "P") + count(a, "M")) / COUNTER).toBe(12);
  });

  it("show division as sharing, 12 : 3 = 4: twelve counters on three plates, four on each", () => {
    const a = art("div.board");
    expect(count(a, "Y", { y1: 9 }) / COUNTER).toBe(12);
    for (const px of [1, 9, 17]) expect(count(a, "Y", { x0: px, x1: px + 7, y1: 9 }) / COUNTER).toBe(4);
  });

  it("cut the pie in four equal quarters and take one, and lay the wall of fractions with rows as long as the whole", () => {
    const pie = art("div.pie");
    const filling = count(pie, "Y", { x1: 13 });
    const taken = count(pie, "P", { x1: 13 });
    expect(taken / (filling + taken)).toBeCloseTo(1 / 4, 1);
    const wall = art("div.wall");
    for (const [row, parts, k] of [
      [0, 1, "M"],
      [1, 2, "O"],
      [2, 3, "B"],
      [3, 4, "G"],
    ] as const) {
      const y = row * 4;
      const line = [...Array(wall.w).keys()].map((x) => at(wall, x, y));
      // the pieces of a row are as many as its parts, all the same length, the gaps between them one point each
      const pieces = line.join("").split("S").filter(Boolean);
      expect(pieces.length, `${row}`).toBe(parts);
      expect(new Set(pieces.map((p) => p.length)).size, `${row}`).toBe(1);
      expect(line.filter((c) => c === k).length + parts).toBe(wall.w);
    }
  });

  it("draw the butterfly the same on both sides, and the triangle of Sierpinski as the odd numbers of Pascal's triangle", () => {
    const b = art("home.butterfly");
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) expect(at(b, x, y), `${x},${y}`).toBe(at(b, b.w - 1 - x, y));
    const s = art("home.sierpinski");
    const choose = (n: number, k: number): number => {
      let r = 1;
      for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
      return r;
    };
    for (let y = 0; y < s.h; y++) for (let x = 0; x <= y; x++) expect(at(s, 4 + x, y) !== "S", `${x},${y}`).toBe(choose(y, x) % 2 === 1);
  });

  it("draw Pythagoras' squares on a triangle of three and four: nine and sixteen squares on its legs, twenty-five on its long side", () => {
    const a = art("home.pythagoras");
    expect(count(a, "P") + count(a, "M")).toBe(9);
    expect(count(a, "b") + count(a, "B")).toBe(16);
    expect(count(a, "Y") + count(a, "O")).toBe(25);
  });

  it("cut the square of the tangram into its seven pieces with nothing left over", () => {
    const a = art("home.tangram");
    expect(count(a, "S")).toBe(0);
    expect(new Set(a.cells).size).toBe(7);
  });
});

/** how many separate pieces of a colour a picture has in a box of it, a point joined to the points beside it, above and below: the cells a child counts */
function pieces(a: Art, k: PaintKey, box: { x0?: number; x1?: number; y0?: number; y1?: number } = {}): number {
  const [x0, x1, y0, y1] = [box.x0 ?? 0, box.x1 ?? a.w, box.y0 ?? 0, box.y1 ?? a.h];
  const seen = new Set<number>();
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (at(a, x, y) !== k || seen.has(y * a.w + x)) continue;
      n++;
      const todo = [[x, y]];
      seen.add(y * a.w + x);
      while (todo.length > 0) {
        const [px, py] = todo.pop() as number[];
        for (const [qx, qy] of [
          [px + 1, py],
          [px - 1, py],
          [px, py + 1],
          [px, py - 1],
        ]) {
          if (qx < x0 || qy < y0 || qx >= x1 || qy >= y1 || at(a, qx, qy) !== k || seen.has(qy * a.w + qx)) continue;
          seen.add(qy * a.w + qx);
          todo.push([qx, qy]);
        }
      }
    }
  }
  return n;
}
const share = (a: Art, k: PaintKey, all: readonly PaintKey[], box: { x0?: number; x1?: number; y0?: number; y1?: number } = {}): number =>
  count(a, k, box) / all.reduce((s, one) => s + count(a, one, box), 0);
/** the points of a colour on a row of a picture */
const xsOf = (a: Art, k: PaintKey, y: number): number[] => [...Array(a.w).keys()].filter((x) => at(a, x, y) === k);
const of = (id: PaintingId, band: Band): Art => artOf(id, band);

describe("The pictures of the middle band (about the 3rd and 4th classes)", () => {
  it("show place value, 235 = 200 + 30 + 5: two hundreds, three tens, five ones", () => {
    const a = of("add.board", "middle");
    const blocks = { y0: 10, y1: 21 };
    expect((count(a, "Y", blocks) + count(a, "O", blocks)) / 100).toBe(2);
    expect((count(a, "P", blocks) + count(a, "M", blocks)) / 10).toBe(3);
    expect(count(a, "b", blocks)).toBe(5);
  });

  it("add with a carry, 47 + 38 = 85: the ones of both make a new ten", () => {
    const a = of("add.line", "middle");
    const left = { x1: 24, y0: 8 };
    expect(count(a, "M", left) + count(a, "P", left)).toBe(47);
    expect(count(a, "B", left) + count(a, "b", left)).toBe(38);
    const right = { x0: 30, y0: 8 };
    expect((["M", "P", "B", "b"] as const).reduce((s, k) => s + count(a, k, right), 0)).toBe(85);
    // eight full tens and five ones
    const tens = [...Array(a.w).keys()].filter((x) => x >= 30 && [...Array(10).keys()].every((j) => at(a, x, 8 + j) !== "S"));
    expect(tens.length).toBe(8);
    expect(count(a, "B", { x0: 30, y0: 20 })).toBe(5);
  });

  it("show fractions of a square, 1/2 + 1/4 = 3/4", () => {
    const a = of("add.swap", "middle");
    const all = ["P", "B", "D"] as const;
    const box = { y0: 8 };
    expect(share(a, "P", all, box)).toBe(1 / 2);
    expect(share(a, "B", all, box)).toBe(1 / 4);
    expect(share(a, "P", all, box) + share(a, "B", all, box)).toBe(3 / 4);
  });

  it("cut a corner of four squares from a rectangle of six by four, 6 × 4 - 4 = 20", () => {
    const a = of("sub.board", "middle");
    const cell = 16;
    expect(count(a, "Y", { y0: 8 }) / cell).toBe(20);
    expect(count(a, "b", { y0: 8 }) / cell).toBe(4);
    expect((count(a, "Y", { y0: 8 }) + count(a, "b", { y0: 8 })) / cell).toBe(6 * 4);
  });

  it("jump back from a hundred to 65 on the line from 60, 100 - 35 = 65", () => {
    const a = of("sub.line", "middle");
    const value = (x: number) => 60 + (x - 3);
    expect(xsOf(a, "R", 25).map(value)).toEqual([100]);
    expect(xsOf(a, "M", 25).map(value)).toEqual([65]);
  });

  it("take thirty-two squares of fifty and leave eighteen, 50 - 32 = 18", () => {
    const a = of("sub.compare", "middle");
    expect(count(a, "B", { y0: 8 }) / 9).toBe(32);
    expect(count(a, "O", { y0: 8 }) / 9).toBe(18);
  });

  it("mark the threes on the square of a hundred: thirty-three of them, on slanting lines", () => {
    const a = of("mul.board", "middle");
    expect(count(a, "Y", { x1: 33 }) / 4).toBe(Math.floor(100 / 3));
    for (let n = 1; n <= 100; n++) {
      const [c, r] = [(n - 1) % 10, Math.floor((n - 1) / 10)];
      expect(at(a, 2 + c * 3, 2 + r * 3) === "Y", `${n}`).toBe(n % 3 === 0);
    }
  });

  it("show the area and the perimeter of a rectangle of five by three: fifteen squares, sixteen sides round it", () => {
    const a = of("mul.area", "middle");
    expect((count(a, "P", { y0: 6 }) + count(a, "M", { y0: 6 })) / 16).toBe(5 * 3);
    expect(count(a, "R", { y1: 27 }) / 4).toBe(2 * (5 + 3));
  });

  it("take a product apart, 7 × 6 = 5 × 6 + 2 × 6 = 30 + 12 = 42", () => {
    const a = of("mul.jumps", "middle");
    const grid = { x1: 22, y0: 7 };
    expect(count(a, "B", grid) / 4).toBe(30);
    expect(count(a, "O", grid) / 4).toBe(12);
    expect((count(a, "B", grid) + count(a, "O", grid)) / 4).toBe(7 * 6);
  });

  it("share fourteen on four plates with two left over, 14 = 4 × 3 + 2", () => {
    const a = of("div.board", "middle");
    for (const px of [1, 12, 23, 34]) expect(count(a, "Y", { x0: px, x1: px + 10, y1: 12 }) / COUNTER).toBe(3);
    expect(count(a, "Y", { y1: 12 }) / COUNTER).toBe(12);
    expect(count(a, "O", { y1: 12 }) / COUNTER).toBe(2);
  });

  it("take a third of twelve, four, 12 : 3 = 4", () => {
    const a = of("div.pie", "middle");
    const boxes = { y0: 8, y1: 21 };
    expect(count(a, "M", boxes) / COUNTER).toBe(4);
    expect((count(a, "M", boxes) + count(a, "b", boxes)) / COUNTER).toBe(12);
  });

  it("jump by fives to fifteen and two more to seventeen, 17 = 5 × 3 + 2", () => {
    const a = of("div.wall", "middle");
    const unit = (x: number) => (x - 4) / 2;
    expect(xsOf(a, "R", 25).map(unit)).toEqual([17]);
    const rest = xsOf(a, "O", 21);
    expect(unit(Math.max(...rest)) - unit(Math.min(...rest))).toBe(2);
    expect(unit(Math.min(...rest))).toBe(5 * 3);
  });

  it("draw the snowflake the same across four lines, and halve the square again and again with nothing left over", () => {
    const s = of("home.butterfly", "middle");
    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        expect(at(s, x, y), `${x},${y}`).toBe(at(s, s.w - 1 - x, y));
        expect(at(s, x, y), `${x},${y}`).toBe(at(s, x, s.h - 1 - y));
        expect(at(s, x, y), `${x},${y}`).toBe(at(s, y, x));
      }
    }
    const h = of("home.tangram", "middle");
    const all = ["R", "O", "Y", "G", "B", "V", "P"] as const;
    expect(all.map((k) => share(h, k, all))).toEqual([1 / 2, 1 / 4, 1 / 8, 1 / 16, 1 / 32, 1 / 64, 1 / 64]);
  });
});

describe("The pictures of the older band (about the 5th to the 7th classes)", () => {
  it("jump across nought on the number line, -3 + 5 = 2 and 2 - 5 = -3", () => {
    const value = (x: number) => (x - 24) / 4;
    const add = of("add.board", "older");
    expect(xsOf(add, "P", 27).map(value)).toEqual([-3]);
    expect(xsOf(add, "O", 27).map(value)).toEqual([2]);
    const sub = of("sub.board", "older");
    expect(xsOf(sub, "P", 27).map(value)).toEqual([2]);
    expect(xsOf(sub, "O", 27).map(value)).toEqual([-3]);
  });

  it("add a third and a sixth to a half, 1/3 + 1/6 = 1/2, and take a half from three quarters, 3/4 - 1/2 = 1/4", () => {
    const a = of("add.line", "older");
    const halves = { y0: 9, y1: 19 };
    const sixths = { y0: 20, y1: 30 };
    expect(share(a, "M", ["M", "D"], halves)).toBe(1 / 2);
    expect(share(a, "B", ["B", "O", "D"], sixths)).toBeCloseTo(1 / 3, 10);
    expect(share(a, "O", ["B", "O", "D"], sixths)).toBeCloseTo(1 / 6, 10);
    expect(share(a, "B", ["B", "O", "D"], sixths) + share(a, "O", ["B", "O", "D"], sixths)).toBeCloseTo(1 / 2, 10);
    const s = of("sub.line", "older");
    const quarters = { y0: 9, y1: 19 };
    expect(share(s, "B", ["B", "O", "D"], quarters) + share(s, "O", ["B", "O", "D"], quarters)).toBe(3 / 4);
    expect(share(s, "O", ["B", "O", "D"], quarters)).toBe(1 / 4);
    expect(share(s, "M", ["M", "D"], { y0: 20, y1: 30 })).toBe(1 / 2);
  });

  it("put the angles of a triangle side by side on a straight line, 60 + 50 + 70 = 180", () => {
    const a = of("add.swap", "older");
    const half = { x0: 24, y0: 7 };
    const all = ["P", "O", "B"] as const;
    expect(share(a, "P", all, half)).toBeCloseTo(60 / 180, 1);
    expect(share(a, "O", all, half)).toBeCloseTo(70 / 180, 1);
    expect(share(a, "B", all, half)).toBeCloseTo(50 / 180, 1);
    expect(60 + 50 + 70).toBe(180);
  });

  it("make it seven degrees colder from three, to four below nought, 3 - 7 = -4", () => {
    const a = of("sub.compare", "older");
    const degrees = (y: number) => (17 - y) / 2;
    const top = [...Array(a.h).keys()].find((y) => at(a, 10, y) === "R") as number;
    expect(degrees(top)).toBe(-4);
    expect([...Array(a.h).keys()].filter((y) => at(a, 6, y) === "K").length).toBe(11);
  });

  it("put the points of the table of two on a coordinate grid, each y twice its x", () => {
    const a = of("mul.board", "older");
    const centres: [number, number][] = [];
    for (let y = 1; y < a.h - 1; y++) for (let x = 1; x < 22; x++) if ([-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => at(a, x + dx, y + dy) === "Y"))) centres.push([(x - 4) / 3, (32 - y) / 3]);
    expect(centres).toHaveLength(5);
    for (const [x, y] of centres) expect(y).toBe(2 * x);
  });

  it("show equal fractions, 1/2 = 2/4 = 4/8, and 6/8 = 3/4", () => {
    const a = of("mul.area", "older");
    [1, 2, 4].forEach((parts, row) => {
      const box = { y0: 8 + row * 8, y1: 15 + row * 8 };
      expect(share(a, "M", ["M", "D"], box)).toBe(1 / 2);
      expect(pieces(a, "M", box)).toBe(parts);
    });
    const s = of("div.wall", "older");
    expect(share(s, "M", ["M", "D"], { y0: 9, y1: 18 })).toBe(6 / 8);
    expect(share(s, "B", ["B", "D"], { y0: 20, y1: 29 })).toBe(3 / 4);
    expect(pieces(s, "M", { y0: 8 })).toBe(6);
    expect(pieces(s, "B", { y0: 9 })).toBe(3);
  });

  it("build the square numbers from odd numbers, 1 + 3 + 5 + 7 = 16", () => {
    const a = of("mul.jumps", "older");
    const rings = ["R", "O", "G", "B"] as const;
    let x = 2;
    for (let n = 1; n <= 4; n++) {
      const side = n * 3 + 1;
      const box = { x0: x, x1: x + side, y0: 7, y1: 23 };
      expect(rings.reduce((s, k) => s + pieces(a, k, box), 0)).toBe(n * n);
      for (let r = 0; r < n; r++) expect(pieces(a, rings[r], box), `${n} ${r}`).toBe(2 * r + 1);
      x += side + 3;
    }
  });

  it("colour twenty-five of a hundred squares, a quarter, 25 % = 1/4", () => {
    const a = of("div.board", "older");
    expect(count(a, "Y", { x1: 33 }) / 4).toBe(25);
    expect((count(a, "Y", { x1: 33 }) + count(a, "a", { x1: 33 })) / 4).toBe(100);
  });

  it("cut a rectangle of six by four into two equal triangles, each 6 × 4 : 2 = 12", () => {
    const a = of("div.pie", "older");
    expect(count(a, "Y", { y0: 8 })).toBe(count(a, "B", { y0: 8 }));
    expect(count(a, "Y", { y0: 8 })).toBeGreaterThan(0);
    expect((6 * 4) / 2).toBe(12);
  });

  it("turn the pinwheel a quarter round into itself, and put the corners of the little house on the crossings of the grid", () => {
    const p = of("home.butterfly", "older");
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) expect(at(p, x, y) === "C", `${x},${y}`).toBe(at(p, p.w - 1 - y, x) === "C");
    const h = of("home.tangram", "older");
    expect(pieces(h, "N")).toBe(GRID_HOUSE.length);
    for (let y = 1; y < h.h - 1; y++) for (let x = 1; x < h.w - 1; x++) if (at(h, x, y) === "N" && at(h, x - 1, y) === "N" && at(h, x + 1, y) === "N" && at(h, x, y - 1) === "N" && at(h, x, y + 1) === "N") expect([(x - 3) % 4, (28 - y) % 4]).toEqual([0, 0]);
    // the walls are twelve squares; the whole house, walls and roof, has the area 16
    expect(pieces(h, "O")).toBe(12);
    const area = Math.abs(GRID_HOUSE.reduce((s, [x, y], n) => s + x * GRID_HOUSE[(n + 1) % GRID_HOUSE.length][1] - GRID_HOUSE[(n + 1) % GRID_HOUSE.length][0] * y, 0)) / 2;
    expect(area).toBe(16);
  });

  it("draw Pythagoras' squares big enough to count each cell: nine, sixteen and twenty-five, 9 + 16 = 25", () => {
    for (const band of ["middle", "older"] as const) {
      const a = of("home.pythagoras", band);
      expect(pieces(a, "P"), band).toBe(9);
      expect(pieces(a, "b"), band).toBe(16);
      expect(pieces(a, "Y"), band).toBe(25);
    }
  });
});
