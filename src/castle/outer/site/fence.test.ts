import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { stateAt } from "../../walk/access";
import { settle } from "../../walk/grid";
import { NO_INTENT, stepWalker, walkerAt, type Walker } from "../../walk/walker";
import { insideFence, worldPlace } from "../../walk/world";
import { FRONT, wayAt } from "../dragons/plan";
import { FENCE } from "./data";
import { fenceLine, fenceOf, inWicket, insideLine, onShore, wicketBodies } from "./fence";
import { createFenceView } from "./fenceView";
import { sitePlan } from "./scatter";

// (no file of a model can be fetched here: none is asked for, and the trees are drawn by their blocks)
vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new", MODELS_AHEAD: [] }));
vi.mock("@/look/models", async (real) => ({ ...(await real<typeof import("@/look/models")>()), hasModel: () => false, model: () => {} }));

const fence = fenceOf(sitePlan().trees);
const line = fenceLine();
const far = (a: readonly [number, number], b: readonly [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const DT = 1 / 60;

describe("the fence of the village and its wicket gate", () => {
  it("goes round the whole village: it is open at the shore of the sea and at the wicket gate, and nowhere else", () => {
    // (a span is straight and cuts the round of a corner by a block or so)
    const covered = (p: readonly [number, number]): boolean => [...fence.spans, ...fence.arches].some(({ a, b }) => far(a, p) + far(b, p) < far(a, b) + 1.5);
    expect(line.filter((p) => !onShore(p) && !inWicket(p) && !covered(p))).toEqual([]);
    expect(fence.wicket).not.toBeNull();
    const [a, b] = fence.wicket?.posts ?? [[0, 0], [0, 0]];
    expect(far(a, b)).toBeGreaterThan(3);
    expect(far(a, b)).toBeLessThan(5);
  });

  it("is drawn with whole numbers of its own, and its gate opens outward before the hero and shuts behind it, heard once each time", () => {
    const stuff = new THREE.MeshLambertMaterial();
    const view = createFenceView(fence, { log: stuff, leaves: stuff });
    view.object.traverse((o) => {
      const { geometry } = o as THREE.Mesh;
      if (geometry) expect(Array.from(geometry.attributes.position.array).every(Number.isFinite), o.name).toBe(true);
    });
    const leaves = view.object.children.filter((o) => o.name === "fence.wicket");
    expect(leaves.length).toBe(2);
    /** where the free end of a leaf is along x */
    const end = (): number[] => leaves.map((o) => o.position.x + Math.cos(o.rotation.y) * (fence.wicket?.long ?? 0));
    expect(Math.min(...end())).toBeGreaterThan(FENCE.wicket.x - 1);
    for (let t = 0; t < 1; t += DT) view.advance({ dt: DT, still: false }, { x: FENCE.wicket.x + 3, z: 0 });
    expect(Math.max(...end())).toBeLessThan(FENCE.wicket.x - 1);
    expect(view.heard()).toEqual(["open"]);
    for (let t = 0; t < 1; t += DT) view.advance({ dt: DT, still: false }, { x: FENCE.wicket.x + 30, z: 0 });
    expect(Math.min(...end())).toBeGreaterThan(FENCE.wicket.x - 1);
    expect(view.heard()).toEqual(["shut"]);
    view.dispose();
  });

  it("lets the hero out by the gate and along the road to the gate of the dragons, and by no other place of the west side", () => {
    const place = worldPlace({ picture: [], state: stateAt(0, [], false) });
    const from = settle(place.cells, -62, 0, 0, 2);
    expect(from).not.toBeNull();
    const w: Walker = walkerAt({ ...(from as NonNullable<typeof from>), yaw: -Math.PI / 2 });
    for (let t = 0; t < 40 && w.x > FRONT - 6; t += DT) {
      // it looks a little way ahead along the middle of the road
      const x = w.x - 2;
      w.yaw = Math.atan2(x - w.x, wayAt(x).z - w.z);
      stepWalker(place, w, { ...NO_INTENT, forward: 1 }, DT, true);
    }
    expect(w.x).toBeLessThanOrEqual(FRONT - 6);
    for (const z of [-40, -20, -8, 8, 20, 40, 60]) {
      const at = settle(place.cells, -64, z, 0, 3);
      if (!at) continue;
      const other = walkerAt({ ...at, yaw: -Math.PI / 2 });
      for (let t = 0; t < 4; t += DT) stepWalker(place, other, { ...NO_INTENT, forward: 1 }, DT, true);
      expect(insideLine(line, other.x, other.z), `${z}`).toBe(true);
    }
  });

  it("stands beside the road, and the trees of the road are bodies on the ground that is walked", () => {
    for (const b of wicketBodies(fence)) expect(Math.min(Math.abs(b.min[2]), Math.abs(b.max[2]))).toBeGreaterThan(1.3);
    const reached = fence.trees.outer.filter((t) => insideFence(t.at[0], t.at[1]));
    expect(reached.map((t) => t.at)).toEqual([]);
  });
});
