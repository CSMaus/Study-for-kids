import { describe, expect, it } from "vitest";
import { BUILD_PLOTS, PLOT_SPECS } from "./ground";
import { BUILD_FIRST, BUILD_MATERIALS, BUILD_VERSION, NOTHING_BUILT, NO_STOCK, PLOT_HIGH, STOCK_MOST, blockAt, columnHigh, countBuilt, gained, inStock, joinStock, keep, kept, keptStock, place, remove, sameStock, spent, withPlot, type Block, type Built, type PlotSpec, type Stock } from "./plots";

/** what the child builds on the plots of the village, as data (src/lib/build/plots.ts): the moves, the edges, and the text a record keeps */

const plot: PlotSpec = PLOT_SPECS[0];
const small: PlotSpec = { name: "plot.small", wide: 3, deep: 2 };
const put = (spec: PlotSpec, blocks: readonly Block[], x: number, y: number, z: number, material: Block["material"] = "planks"): readonly Block[] => {
  const next = place(spec, blocks, { x, y, z, material });
  if (!next) throw new Error(`no block at ${x},${y},${z}`);
  return next;
};
/** a tower two by two and three high, of two materials */
const tower = (spec: PlotSpec): readonly Block[] => {
  let blocks: readonly Block[] = [];
  for (let y = 0; y < 3; y++) for (const [x, z] of [[4, 4], [5, 4], [4, 5], [5, 5]]) blocks = put(spec, blocks, x, y, z, y < 2 ? "cobble" : "planks");
  return blocks;
};

describe("The plots the child builds on", () => {
  it("take their size from the village's own plots, are named for keeping apart from where they lie, and name four materials to begin with", () => {
    expect(PLOT_SPECS.map((p) => p.name)).toEqual(["plot.1", "plot.2", "plot.3", "plot.4", "plot.5", "plot.6"]);
    PLOT_SPECS.forEach((p, n) => {
      expect(p.wide).toBe(BUILD_PLOTS[n].x[1] - BUILD_PLOTS[n].x[0] + 1);
      expect(p.deep).toBe(BUILD_PLOTS[n].z[1] - BUILD_PLOTS[n].z[0] + 1);
    });
    expect(PLOT_HIGH).toBe(8);
    expect(BUILD_MATERIALS.map((m) => m.id)).toEqual(["sand", "planks", "cobble", "turf", "brick", "tile", "glass", "amber", "moonstone", "lantern", "flowers"]);
    // a letter is a material's for ever: a record of before reads as it was written (the first four are step 1's, and stand first)
    expect(BUILD_MATERIALS.map((m) => m.letter)).toEqual(["s", "p", "c", "t", "b", "r", "g", "a", "m", "l", "f"]);
    expect(new Set(BUILD_MATERIALS.map((m) => m.letter)).size).toBe(BUILD_MATERIALS.length);
  });

  it("put a block on the sand or on a block, never in the air, in a cell twice or outside the plot", () => {
    const one = put(small, [], 1, 0, 1);
    expect(one).toEqual([{ x: 1, y: 0, z: 1, material: "planks" }]);
    expect(place(small, one, { x: 1, y: 0, z: 1, material: "sand" })).toBeNull();
    expect(place(small, one, { x: 0, y: 1, z: 0, material: "sand" })).toBeNull();
    expect(place(small, one, { x: 1, y: 2, z: 1, material: "sand" })).toBeNull();
    const two = put(small, one, 1, 1, 1, "turf");
    expect(columnHigh(two, 1, 1)).toBe(2);
    expect(columnHigh(two, 0, 0)).toBe(0);
    for (const [x, y, z] of [[-1, 0, 0], [3, 0, 0], [0, 0, -1], [0, 0, 2], [0, -1, 0], [0.5, 0, 0]]) expect(place(small, [], { x, y, z, material: "sand" }), `${x},${y},${z}`).toBeNull();
    expect(place(small, [], { x: 0, y: 0, z: 0, material: "gold" as Block["material"] })).toBeNull();
    // a move that cannot be made leaves the blocks as they were
    expect(one).toEqual([{ x: 1, y: 0, z: 1, material: "planks" }]);
  });

  it("are built to eight blocks high and no higher, to every edge of the plot", () => {
    let blocks: readonly Block[] = [];
    for (let y = 0; y < PLOT_HIGH; y++) blocks = put(plot, blocks, plot.wide - 1, y, plot.deep - 1);
    expect(blocks.length).toBe(PLOT_HIGH);
    expect(place(plot, blocks, { x: plot.wide - 1, y: PLOT_HIGH, z: plot.deep - 1, material: "planks" })).toBeNull();
    expect(place(plot, [], { x: plot.wide, y: 0, z: 0, material: "planks" })).toBeNull();
    expect(place(plot, [], { x: 0, y: 0, z: plot.deep, material: "planks" })).toBeNull();
    expect(place(plot, [], { x: 0, y: 0, z: 0, material: "planks" })).not.toBeNull();
  });

  it("take off only a block that has nothing on it", () => {
    const blocks = tower(plot);
    expect(blocks.length).toBe(12);
    expect(remove(plot, blocks, { x: 4, y: 0, z: 4 })).toBeNull();
    expect(remove(plot, blocks, { x: 4, y: 1, z: 4 })).toBeNull();
    expect(remove(plot, blocks, { x: 0, y: 0, z: 0 })).toBeNull();
    expect(remove(plot, blocks, { x: 4, y: 3, z: 4 })).toBeNull();
    const less = remove(plot, blocks, { x: 4, y: 2, z: 4 })!;
    expect(less.length).toBe(11);
    expect(blockAt(less, { x: 4, y: 2, z: 4 })).toBeNull();
    expect(blockAt(less, { x: 5, y: 2, z: 4 })?.material).toBe("planks");
    // then the one under it can go
    expect(remove(plot, less, { x: 4, y: 1, z: 4 })?.length).toBe(10);
  });

  it("are kept as a text and read back the same, whatever order the blocks were put in, and a plot left empty is not written", () => {
    const built: Built = withPlot(withPlot(NOTHING_BUILT, "plot.1", tower(plot)), "plot.4", put(PLOT_SPECS[3], [], 9, 0, 9, "turf"));
    const text = keep(built);
    expect(kept(text, PLOT_SPECS)).toEqual(built);
    expect(keep(kept(text, PLOT_SPECS))).toBe(text);
    expect(JSON.parse(text)).toEqual({ version: BUILD_FIRST, plots: { "plot.1": expect.any(String) as string, "plot.4": "909t" } });
    // the same tower put the other way round gives the same text
    let other: readonly Block[] = [];
    for (let y = 0; y < 3; y++) for (const [x, z] of [[5, 5], [4, 5], [5, 4], [4, 4]]) other = put(plot, other, x, y, z, y < 2 ? "cobble" : "planks");
    expect(keep(withPlot(withPlot(NOTHING_BUILT, "plot.4", built["plot.4"]), "plot.1", other))).toBe(text);
    expect(countBuilt(built)).toBe(13);
    // a plot whose last block was taken off has no entry, and nothing built at all is a text with no plots
    expect(withPlot(built, "plot.4", [])).toEqual({ "plot.1": built["plot.1"] });
    expect(keep(NOTHING_BUILT)).toBe(JSON.stringify({ version: BUILD_FIRST, plots: {} }));
    expect(kept(keep(NOTHING_BUILT), PLOT_SPECS)).toEqual({});
  });

  it("keep a plot built full, every cell of it to the top", () => {
    let blocks: readonly Block[] = [];
    // every material is in it; those nothing is put on (a lantern, flowers) are in the upper row only
    const solid = BUILD_MATERIALS.filter((m) => !m.bare);
    for (let y = 0; y < 2; y++) for (let z = 0; z < plot.deep; z++) for (let x = 0; x < plot.wide; x++) blocks = put(plot, blocks, x, y, z, (y === 0 ? solid : BUILD_MATERIALS)[(x + z + y) % (y === 0 ? solid : BUILD_MATERIALS).length].id);
    const built = { [plot.name]: blocks };
    expect(kept(keep(built), PLOT_SPECS)).toEqual(built);
  });

  it("put nothing on a lantern or on a bed of flowers", () => {
    for (const bare of ["lantern", "flowers"] as const) {
      const one = put(plot, [], 3, 0, 3, bare);
      expect(place(plot, one, { x: 3, y: 1, z: 3, material: "planks" })).toBeNull();
      // and a text that says so is read without the block that could not stand there
      expect(kept(JSON.stringify({ version: BUILD_VERSION, plots: { "plot.1": `303${bare[0]}313p` } }), PLOT_SPECS)).toEqual({ "plot.1": one });
    }
  });
});

describe("The stock of the materials that are earned (step 2)", () => {
  const brick = put(plot, [], 1, 0, 1, "brick");

  it("counts the earned materials alone: a free one is had without end and is never in the stock", () => {
    expect(BUILD_MATERIALS.filter((m) => m.free).map((m) => m.id)).toEqual(["sand", "planks", "cobble", "turf"]);
    expect(BUILD_MATERIALS.filter((m) => !m.free).map((m) => m.id)).toEqual(["brick", "tile", "glass", "amber", "moonstone", "lantern", "flowers"]);
    expect(inStock(NO_STOCK, "sand")).toBe(Infinity);
    expect(inStock(NO_STOCK, "brick")).toBe(0);
    expect(gained(NO_STOCK, "sand", 5)).toBe(NO_STOCK);
    expect(spent(NO_STOCK, "sand")).toBe(NO_STOCK);
  });

  it("grows by a crate, is spent block by block, and never goes under nothing", () => {
    const five = gained(NO_STOCK, "brick", 5);
    expect(five).toEqual({ brick: 5 });
    expect(inStock(five, "brick")).toBe(5);
    expect(spent(five, "brick")).toEqual({ brick: 4 });
    expect(spent(gained(NO_STOCK, "glass", 1), "glass")).toEqual({});
    expect(spent(NO_STOCK, "brick")).toBeNull();
    expect(gained(five, "brick", 0)).toBe(five);
    expect(gained(five, "brick", -3)).toBe(five);
    expect(gained(five, "brick", 5000)).toEqual({ brick: STOCK_MOST });
  });

  it("is joined by the larger number of each material", () => {
    expect(joinStock({ brick: 5, glass: 2 }, { brick: 3, amber: 6 })).toEqual({ brick: 5, glass: 2, amber: 6 });
    expect(joinStock(NO_STOCK, NO_STOCK)).toEqual({});
    expect(sameStock({ brick: 1 }, { brick: 1 })).toBe(true);
    expect(sameStock({ brick: 1 }, {})).toBe(false);
  });

  it("is kept in the same text as the plots and read back; the text of a child who earned nothing is letter for letter the text of step 1", () => {
    const free: Built = { "plot.1": tower(plot) };
    // step 1 wrote exactly this, and so does this app while nothing is earned
    expect(keep(free)).toBe(JSON.stringify({ version: 1, plots: { "plot.1": JSON.parse(keep(free)).plots["plot.1"] as string } }));
    expect(keep(free, NO_STOCK)).toBe(keep(free));
    expect(keep(free, { brick: 0 } as Stock)).toBe(keep(free));
    expect(keptStock(keep(free))).toEqual({});
    // something earned: the next form, with the stock beside the plots
    const text = keep(free, { brick: 5, flowers: 2 });
    expect(JSON.parse(text)).toEqual({ version: BUILD_VERSION, plots: { "plot.1": expect.any(String) as string }, stock: { b: 5, f: 2 } });
    expect(keptStock(text)).toEqual({ brick: 5, flowers: 2 });
    expect(kept(text, PLOT_SPECS)).toEqual(free);
    expect(keep(kept(text, PLOT_SPECS), keptStock(text))).toBe(text);
    // the last brick was put: none in hand, but the brick on the plot is of the next form still
    const used = keep({ "plot.1": brick });
    expect(JSON.parse(used)).toEqual({ version: BUILD_VERSION, plots: { "plot.1": "101b" }, stock: {} });
    expect(kept(used, PLOT_SPECS)).toEqual({ "plot.1": brick });
  });

  it("reads a text of step 1 as no stock, and rubbish in the stock as nothing of that material; never throws", () => {
    const old = JSON.stringify({ version: 1, plots: { "plot.1": "000s" } });
    expect(keptStock(old)).toEqual({});
    expect(kept(old, PLOT_SPECS)).toEqual({ "plot.1": [{ x: 0, y: 0, z: 0, material: "sand" }] });
    // a stock written into a text of step 1 by hand is not read: step 1 knew none
    expect(keptStock(JSON.stringify({ version: 1, plots: {}, stock: { b: 5 } }))).toEqual({});
    for (const text of [undefined, null, 5, "", "not json", JSON.stringify({ version: BUILD_VERSION }), JSON.stringify({ version: BUILD_VERSION, stock: [] }), JSON.stringify({ version: BUILD_VERSION, stock: "b5" }), JSON.stringify({ version: BUILD_VERSION + 1, plots: {}, stock: { b: 5 } })]) {
      expect(keptStock(text), String(text)).toEqual({});
    }
    // a free material, an unknown letter, a negative number, a fraction and a text are left out; a number too large is cut
    const text = JSON.stringify({ version: BUILD_VERSION, plots: {}, stock: { b: 5, s: 9, z: 4, g: -2, a: 1.5, m: "7", l: 100000 } });
    expect(keptStock(text)).toEqual({ brick: 5, lantern: STOCK_MOST });
  });

  it("read rubbish and a text of another version as empty plots, and never throw", () => {
    for (const text of [undefined, null, 5, {}, [], "", "not json", "[]", "null", '{"plots":{"plot.1":"000s"}}', JSON.stringify({ version: BUILD_VERSION + 1, plots: { "plot.1": "000s" } }), JSON.stringify({ version: "1", plots: {} }), JSON.stringify({ version: BUILD_VERSION, plots: [] }), JSON.stringify({ version: BUILD_VERSION })]) {
      expect(kept(text, PLOT_SPECS), String(text)).toEqual({});
    }
  });

  it("read what can be read of a text that is partly rubbish: a block that is unknown, outside, twice or in the air is left out", () => {
    const text = JSON.stringify({
      version: BUILD_VERSION,
      plots: {
        // a good block, a material of a later app, a block in the air, the good block again, a block outside, a tail cut short
        "plot.1": "000s" + "100z" + "050p" + "000p" + "z00s" + "20",
        "plot.2": 7,
        "plot.9": "000s",
        "plot.3": "010s",
      },
    });
    expect(kept(text, PLOT_SPECS)).toEqual({ "plot.1": [{ x: 0, y: 0, z: 0, material: "sand" }] });
  });
});
