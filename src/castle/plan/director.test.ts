import { describe, expect, it, vi } from "vitest";
import type { Tick } from "@/world/guest";
import type { OuterCastle } from "../outer/castle/castle";
import { PART_IDS, type PartId } from "../outer/castle/data";
import type { Site } from "../outer/site/site";
import { createDirector } from "./director";
import { PLAN } from "./plan";
import { seriesOf, startOf, type Item } from "./series";

/** a castle that only keeps the list of the parts it is told to build and says which one grows until the test says it has grown */
function fakes() {
  const state = { built: [] as PartId[], growing: null as PartId | null };
  const castle = {
    built: () => state.built,
    growing: () => state.growing,
    setBuilt: vi.fn((list: readonly PartId[], animate?: boolean) => {
      // a part that is taken away does not grow any more, as in the castle
      if (state.growing && !list.includes(state.growing)) state.growing = null;
      const fresh = list.find((id) => !state.built.includes(id));
      state.built = [...list];
      if (animate && fresh) state.growing = fresh;
    }),
  };
  const site = { setBuilt: vi.fn() };
  const director = createDirector(castle as unknown as OuterCastle, site as unknown as Site);
  const told: string[] = [];
  director.onPart((part, grows) => told.push(`${part}:${grows ? "grows" : "stands"}`));
  return { state, castle, site, director, told };
}

const tick = (dt: number, still = false): Tick => ({ time: 0, dt, still, night: 0 });

describe("The director of the building", () => {
  it("builds the new parts of a list one after the other, each when the one before has grown", () => {
    const { state, director, told } = fakes();
    director.show(["moat", "wall-front", "walls"], true);
    // the first begins at once, the others wait
    expect(told).toEqual(["moat:grows"]);
    expect(director.waiting()).toEqual(["wall-front", "walls"]);
    director.advance(tick(0.1));
    expect(told).toEqual(["moat:grows"]);
    state.growing = null;
    director.advance(tick(0.1));
    expect(told).toEqual(["moat:grows", "wall-front:grows"]);
    state.growing = null;
    director.advance(tick(0.1));
    expect(told).toEqual(["moat:grows", "wall-front:grows", "walls:grows"]);
    state.growing = null;
    expect(director.advance(tick(0.1))).toBe(false);
    expect(state.built).toEqual(["moat", "wall-front", "walls"]);
  });

  it("says once that the step is built when its last part has grown, and not while a part grows or waits", () => {
    const { state, director } = fakes();
    const settled = vi.fn();
    director.onSettled(settled);
    director.show(["moat", "wall-front"], true);
    director.advance(tick(0.1));
    expect(settled).not.toHaveBeenCalled();
    // the first has grown, the second begins
    state.growing = null;
    expect(director.advance(tick(0.1))).toBe(true);
    expect(settled).not.toHaveBeenCalled();
    // the second has grown: it is told once, and the director moves until it has told
    state.growing = null;
    expect(director.advance(tick(0.1))).toBe(false);
    expect(settled).toHaveBeenCalledTimes(1);
    director.advance(tick(0.1));
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("says nothing of a step that stood at once, and nothing when the world stands", () => {
    const { director } = fakes();
    const settled = vi.fn();
    director.onSettled(settled);
    director.show(["moat"], false);
    director.advance(tick(0.1));
    director.show(["moat", "wall-front"], true);
    director.advance(tick(0.1, true));
    director.advance(tick(0.1));
    expect(settled).not.toHaveBeenCalled();
  });

  it("builds everything at once when nothing is to grow, telling each part that stands", () => {
    const { state, director, told, site } = fakes();
    director.show(["moat", "wall-front"], false);
    expect(state.built).toEqual(["moat", "wall-front"]);
    expect(told).toEqual(["moat:stands", "wall-front:stands"]);
    expect(director.waiting()).toEqual([]);
    expect(site.setBuilt).toHaveBeenLastCalledWith(["moat", "wall-front"], false);
  });

  it("takes away what is not in the list at once, even while others grow", () => {
    const { state, director } = fakes();
    director.show(["moat", "wall-front"], false);
    director.show(["moat"], true);
    expect(state.built).toEqual(["moat"]);
    expect(director.waiting()).toEqual([]);
  });

  it("finishes the parts that were waiting and the one that grows at once when a new list comes, and the new part begins to grow on that list", () => {
    const { state, director, told } = fakes();
    director.show(["moat", "wall-front", "walls"], true);
    expect(director.waiting()).toEqual(["wall-front", "walls"]);
    director.show(["moat", "wall-front", "walls", "towers-front"], true);
    // the moat, wall-front and walls stand; the tower grows now and waits for nothing
    expect(state.built).toEqual(["moat", "wall-front", "walls", "towers-front"]);
    expect(state.growing).toBe("towers-front");
    expect(director.waiting()).toEqual([]);
    expect(told[told.length - 1]).toBe("towers-front:grows");
  });

  it("does everything at once when the world stands: the queue and what was asked for later", () => {
    const { state, director, told } = fakes();
    const call = vi.fn();
    director.show(["moat", "wall-front", "walls"], true);
    director.after(5, call);
    expect(director.advance(tick(0.1, true))).toBe(true);
    expect(state.built).toEqual(["moat", "wall-front", "walls"]);
    expect(told).toEqual(["moat:grows", "wall-front:stands", "walls:stands"]);
    expect(call).toHaveBeenCalledTimes(1);
    expect(director.advance(tick(0.1, true))).toBe(false);
  });

  it("calls what was asked for later when the time of the world has gone by, once, and says it moves until then", () => {
    const { director } = fakes();
    const call = vi.fn();
    director.after(1, call);
    expect(director.advance(tick(0.4))).toBe(true);
    expect(director.advance(tick(0.4))).toBe(true);
    expect(call).not.toHaveBeenCalled();
    expect(director.advance(tick(0.4))).toBe(false);
    expect(call).toHaveBeenCalledTimes(1);
    director.advance(tick(1));
    expect(call).toHaveBeenCalledTimes(1);
  });
});

/* ---------- the whole row of the series, at 10, 14 and 20 steps ---------- */

/** the parts the castle shows after the items up to `count` of the series are done: what the page tells the picture */
function partsAfter(items: readonly Item[], count: number): PartId[] {
  const state = startOf(items, count);
  return PART_IDS.filter((id) => (state.built as readonly string[]).includes(id) || (state.annexes as readonly string[]).includes(id));
}

describe("The director through the whole series", () => {
  const COUNTS = [10, 14, 20];

  it.each(COUNTS)("shows, with %i steps, the parts of all the items up to the one that was done, and the first part of this item grows on this item", (count) => {
    const { state, director } = fakes();
    const items = seriesOf(PLAN, count);
    // the world draws a growth to its end: the part that grows has grown at the next frame
    const settle = () => {
      for (let i = 0; i < 80; i++) {
        state.growing = null;
        if (!director.advance(tick(0.5))) return;
      }
    };
    let before: PartId[] = [];
    for (let n = 1; n <= items.length; n++) {
      const want = partsAfter(items, n);
      const fresh = want.filter((id) => !before.includes(id));
      director.show(want, true);
      // at once, on this item: everything of the items before stands, and the first part that is new is the one that grows
      expect(state.built, `item ${n} of ${count}`).toEqual(PART_IDS.filter((id) => before.includes(id) || id === fresh[0]));
      if (fresh.length > 0) expect(state.growing, `item ${n} of ${count}`).toBe(fresh[0]);
      settle();
      // settled: exactly the parts of all the items up to this one
      expect(state.built, `item ${n} of ${count} settled`).toEqual(want);
      expect(state.growing).toBeNull();
      before = want;
    }
  });

  it.each(COUNTS)("does not fall behind when the items are pressed quickly one after the other, with %i steps, and goes back by exactly the part of the last item", (count) => {
    const { state, director } = fakes();
    const items = seriesOf(PLAN, count);
    for (let n = 1; n <= items.length; n++) {
      const want = partsAfter(items, n);
      director.show(want, true);
      // a moment of growth only, and the next press
      director.advance(tick(0.2));
      const before = partsAfter(items, n - 1);
      expect(state.built, `item ${n} of ${count}`).toEqual(expect.arrayContaining(before));
    }
    for (let n = items.length - 1; n >= 0; n--) {
      const want = partsAfter(items, n);
      director.show(want, true);
      expect(state.built, `back to ${n} of ${count}`).toEqual(want);
      expect(director.waiting()).toEqual([]);
    }
    expect(state.built).toEqual([]);
  });

  it.each(COUNTS)("shows all at once when the world stands, with %i steps", (count) => {
    const { state, director } = fakes();
    const items = seriesOf(PLAN, count);
    for (let n = 1; n <= items.length; n++) {
      const want = partsAfter(items, n);
      director.show(want, true);
      director.advance(tick(0.1, true));
      expect(state.built, `item ${n} of ${count}`).toEqual(want);
    }
  });
});
