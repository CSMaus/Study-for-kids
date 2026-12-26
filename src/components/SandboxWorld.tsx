import { lazy, useEffect, useMemo, useRef, useState } from "react";
import type { Box3, FreeBlock, Vec3 } from "@/world/vocabulary";
import type { WorldProps } from "@/world/World";
import type { Cue, ExampleStage, Tally } from "@/world/example/guest";
import { MATERIAL_DEBRIS } from "@/world/example/palette";
import { GROUND, LABEL_LIFT, LABEL_SIZE, type Leave, type Thing } from "@/world/example/scene";
import { boxOfParts } from "@/lib/example/steps";

// the world and the stage of the examples load on demand, so that three is not in the pack of the first page
const World = lazy(() => import("@/world/World").then((m) => ({ default: m.World })));

/** one scene of an example: `key` changes when another scene is to be shown */
/** `way` is the way of showing the scene is of, by its name: what the blocks of its numbers are made of follows it (world/example/stuff.ts) */
export type SandboxScene = { key: string; way: string | null; things: readonly Thing[]; leave: Leave; instant: boolean; heads: readonly { text: string; at: Vec3 }[]; tally?: Tally | null };

export type SandboxWorldProps = WorldProps & {
  /** the scene of the tab "Пример", or null in the free building and before an example is shown */
  scene: SandboxScene | null;
  /**
   * the ground of the tab "Пример": the box all the steps of the example shown take, or the place it will stand before one is shown; null in the free building. the camera holds it,
   * a bed of sand lies under it, and the trees, the bushes and the animals keep away from it
   */
  area: Box3 | null;
  /**
   * what the camera holds at the step shown: its things, their numbers and its words, part by part (steps.ts, `partsOfStep`); null holds the whole area. the camera comes as near as
   * these let it, so the numbers are read on a phone (the owner, 23.12.2026), and glides to the next step's parts
   */
  focus?: readonly Box3[] | null;
  /** the blocks of the free building: a block that is gone bursts into pieces */
  blocks?: readonly FreeBlock[];
  onCue?: (cue: Cue, rate?: number) => void;
  onSettled?: () => void;
};

/** at most this many blocks burst at once (a wall taken away whole): the rest go quietly, so the pieces stay in their pool */
const MOST_BURSTS = 24;
const NO_BLOCKS: readonly FreeBlock[] = [];
/** the bed of sand reaches this far past the example, and the trees and the animals keep this far from it */
const BED_ROOM = 1;
const CLEAR_ROOM = 3;

/**
 * the world of the sandbox: the world itself, and with it the stage of the examples, a guest that draws the scenes of a way of showing (src/world/example/guest.ts) and the pieces of a
 * block that bursts. in the free building a block that is taken away bursts and a new one pops in with a sound; in the tab "Пример" the camera holds the whole of the way shown, with
 * the numbers over it, on a clean bed of sand.
 */
export function SandboxWorld({ scene, area, focus = null, blocks = NO_BLOCKS, onCue, onSettled, ...world }: SandboxWorldProps) {
  const [stage, setStage] = useState<ExampleStage | null>(null);
  useEffect(() => {
    let alive = true;
    let made: ExampleStage | null = null;
    void import("@/world/example/guest").then((m) => {
      if (!alive) return;
      made = m.createExampleStage();
      setStage(made);
    });
    return () => {
      alive = false;
      made?.dispose();
    };
  }, []);
  useEffect(() => stage?.setListener({ cue: onCue, settled: onSettled }), [stage, onCue, onSettled]);

  // the camera holds the ground of the example with the signs of its numbers over it; the box is read by its record, so a new object with the same numbers moves nothing
  const areaKey = JSON.stringify(area);
  const focusKey = JSON.stringify(focus && focus.length > 0 ? focus : null);
  const guests = useMemo(() => {
    if (!stage) return [];
    const box = JSON.parse(areaKey) as Box3 | null;
    if (!box) return [{ ...stage.guest([]) }];
    const clear = { x0: box.x[0] - CLEAR_ROOM, x1: box.x[1] + CLEAR_ROOM, z0: box.z[0] - CLEAR_ROOM, z1: box.z[1] + CLEAR_ROOM };
    const parts = JSON.parse(focusKey) as Box3[] | null;
    const around = parts ? boxOfParts(parts) : null;
    if (parts && around) return [{ ...stage.guest([clear]), holds: around, holdParts: parts }];
    const holds: Box3 = { x: box.x, y: [box.y[0], box.y[1] + LABEL_LIFT + LABEL_SIZE], z: box.z };
    return [{ ...stage.guest([clear]), holds }];
  }, [stage, areaKey, focusKey]);
  useEffect(() => {
    const box = JSON.parse(areaKey) as Box3 | null;
    stage?.platform(box ? { x0: box.x[0] - BED_ROOM, x1: box.x[1] + BED_ROOM, z0: box.z[0] - BED_ROOM, z1: box.z[1] + BED_ROOM } : null);
  }, [stage, areaKey]);

  // a scene is shown once, when its key comes; a stage that comes later shows the scene there is
  const shown = useRef<{ stage: ExampleStage | null; key: string | null }>({ stage: null, key: null });
  useEffect(() => {
    if (!stage) return;
    const was = shown.current;
    if (!scene) {
      if (was.stage === stage && was.key !== null) stage.show([], "shrink", true);
      stage.heads([]);
      shown.current = { stage, key: null };
      return;
    }
    // the words over the columns, and the running count, follow the language even within a step
    stage.heads(scene.heads);
    if (was.stage === stage && was.key === scene.key) {
      stage.retally(scene.tally ?? null);
      return;
    }
    shown.current = { stage, key: scene.key };
    stage.theme(scene.way);
    stage.show(scene.things, scene.leave, scene.instant || world.reducedMotion === true || was.stage !== stage, scene.tally ?? null);
  }, [stage, scene, world.reducedMotion]);

  // in development, for the measure of the cost of many blocks (scripts/browser/blocks-cost.mjs, .local/sandbox/blocks-ice-fire.md, section 6б): window.__blocksTest(count, cheap)
  // stands a wall of so many blocks, half ice and half heat, each with its number, where the example stands, ten wide, ten high and as many rows deep as it takes
  useEffect(() => {
    if (!import.meta.env.DEV || !stage) return;
    const box = JSON.parse(areaKey) as Box3 | null;
    const w = window as Window & { __blocksTest?: (count: number, cheap?: boolean, gems?: boolean) => number };
    w.__blocksTest = (count, cheap = true, gems = false) => {
      stage.theme(gems ? "sample" : null);
      const x0 = box ? (box.x[0] + box.x[1]) / 2 - 4.5 : 0;
      const z0 = box ? box.z[1] : 0;
      const things: Thing[] = Array.from({ length: count }, (_, i) => ({ id: `test-${i}`, look: "cube", tone: gems ? (i % 10 < 5 ? "a" : "b") : i % 10 < 5 ? "ice" : "fire", at: [x0 + (i % 10), GROUND + 0.5 + (Math.floor(i / 10) % 10), z0 - Math.floor(i / 100)], num: (i % 99) + 1 }));
      // with the gems, twenty beams of ten and five slabs of a hundred beside the wall: the cost of the long shapes is measured with it
      if (gems) {
        for (let k = 0; k < 20; k++) things.push({ id: `test-bar-${k}`, look: "ten", tone: k % 2 ? "b" : "a", at: [x0 - 2 - (k % 10) * 1.1, GROUND + 5, z0 - Math.floor(k / 10) * 1.2] });
        for (let k = 0; k < 5; k++) things.push({ id: `test-plate-${k}`, look: "hundred", tone: "a", at: [x0 + 16, GROUND + 5, z0 - k * 1.2] });
      }
      stage.cheap(cheap);
      stage.show(things, "shrink", true);
      return things.length;
    };
    // window.__blocksLook(): one pair of each stuff side by side, with numbers, for a look at them (scripts/browser/numbers-shots.mjs, the job's `eval`)
    const look = window as Window & { __blocksLook?: (gems?: boolean) => number };
    look.__blocksLook = (gems) => {
      const z0 = box ? (box.z[0] + box.z[1]) / 2 : 0;
      const tones = gems === true ? (["a", "a", "b", "b", "ice", "c", "take"] as const) : (["ice", "fire", "a", "b", "c", "take", "rest"] as const);
      const x0 = box ? (box.x[0] + box.x[1]) / 2 - tones.length + 0.5 : 0;
      const things: Thing[] = tones.flatMap((tone, k) => [0, 1].map((j): Thing => ({ id: `look-${k}-${j}`, look: "cube", tone, at: [x0 + k * 2, GROUND + 0.5 + j, z0], num: tone === "rest" || (gems === true && tone === "ice") ? 3 + j : k * 2 + j + 1 })));
      stage.theme("sample");
      stage.show(things, "shrink", true);
      return things.length;
    };
    return () => {
      delete w.__blocksTest;
      delete look.__blocksLook;
    };
  }, [stage, areaKey]);

  // the free building: what is gone bursts, what is new is heard (the view springs it in)
  const before = useRef(blocks);
  useEffect(() => {
    const was = before.current;
    before.current = blocks;
    if (was === blocks) return;
    const keyOf = (b: FreeBlock) => b.cell.join(",");
    const now = new Set(blocks.map(keyOf));
    const old = new Set(was.map(keyOf));
    const gone = was.filter((b) => !now.has(keyOf(b)));
    if (gone.length > 0 && stage && world.reducedMotion !== true) gone.slice(-MOST_BURSTS).forEach((b) => stage.burst(b.cell, MATERIAL_DEBRIS[b.material] ?? MATERIAL_DEBRIS.stone));
    else if (gone.length > 0) onCue?.("burst");
    if (blocks.some((b) => !old.has(keyOf(b)))) onCue?.("pop");
  }, [blocks, stage, onCue, world.reducedMotion]);

  return <World {...world} guests={guests} />;
}
