import { describe, expect, it } from "vitest";
import { buildLesson, emptyProgress, occasionKey } from "@/lessons/engine";
import type { Progress } from "@/lessons/engine";
import { HOUSES } from "@/lessons/topics";
import { HOUSE_WHICH, PLOTS, villagePicture } from "@/lessons/topics/plots";
import { BANDS, currentBand, setBand } from "@/world/band";
import { boxesOf, type Solid } from "@/world/solids";
import { describe as sceneOf, type Picture } from "@/world/vocabulary";
import { worldPicture } from "./picture";
import { villageDressing } from "./villageMap";

/**
 * every picture on a wall hangs on something (the owner's word of 23.12.2026: a picture of «4x3» hung in the air over the village, the picture of the room of a built house left where the
 * house was drawn when the house was put on its site): right behind every point of its face there is a solid, its frame or its wall, with no gap. asked of the village with every house
 * built, by day and by night, of the houses round the square, and of every picture of the building of every house of a lesson, at every band of classes.
 */

/** how far behind the face of a picture its frame or its wall is looked for: the face stands a little off the frame */
const BEHIND = 0.05;
/** the points of a face asked, each way, and how far inside its edge the outer ones are */
const POINTS = 5;
const INSET = 0.01;
const SEEDS = [1, 7, 21, 33];

type Hole = { art: string; at: readonly number[]; point: readonly number[] };

/** the points of the faces of the pictures of a picture that have nothing solid right behind them */
function holesOf(picture: Picture): Hole[] {
  const items = sceneOf(picture).items;
  const solids: Solid[] = items.flatMap((item) => boxesOf(item));
  const solidAt = (p: readonly number[]): boolean => solids.some((b) => p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2]);
  const holes: Hole[] = [];
  for (const item of items) {
    if (item.kind !== "painting") continue;
    const turn = (((item.facing % 4) + 4) % 4) * (Math.PI / 2);
    const out = [Math.sin(turn), 0, Math.cos(turn)];
    const right = [Math.cos(turn), 0, -Math.sin(turn)];
    for (let i = 0; i < POINTS; i++) {
      for (let j = 0; j < POINTS; j++) {
        const u = (i / (POINTS - 1) - 1 / 2) * (item.size[0] - 2 * INSET);
        const v = (j / (POINTS - 1) - 1 / 2) * (item.size[1] - 2 * INSET);
        const point = [item.at[0] + right[0] * u - out[0] * BEHIND, item.at[1] + v, item.at[2] + right[2] * u - out[2] * BEHIND];
        if (!solidAt(point)) holes.push({ art: item.art, at: item.at, point: point.map((n) => Math.round(n * 100) / 100) });
      }
    }
  }
  return holes;
}

/** a record in which every house of every plot was built, from a seed */
function allBuilt(seed: number): Progress {
  const done: Record<string, { form: "house"; seed: number }> = {};
  for (const plot of PLOTS) for (const which of HOUSE_WHICH) done[occasionKey(`${plot.houses}/house/${which}`, seed)] = { form: "house", seed };
  return { ...emptyProgress(), done };
}

const paintingsIn = (picture: Picture): number => picture.filter((word) => word.word === "painting").length;

describe("The pictures on the walls", () => {
  for (const band of BANDS) {
    describe(`at the band ${band}`, () => {
      const around = <T>(make: () => T): T => {
        const was = currentBand();
        setBand(band);
        try {
          return make();
        } finally {
          setBand(was);
        }
      };

      it("of the village with every house built, by day and by night, and of the houses round the square, hang on a frame or a wall", () => {
        around(() => {
          for (const seed of SEEDS) {
            for (const night of [false, true]) {
              const village = villagePicture(allBuilt(seed), undefined, night);
              // the four houses built each have a picture in the room, and the board of the sign of each site the sign of its topic
              expect(paintingsIn(village), `seed ${seed}`).toBe(2 * PLOTS.length * HOUSE_WHICH.length);
              expect(holesOf(village), `seed ${seed}, night ${night}`).toEqual([]);
            }
          }
          const dressing = villageDressing(emptyProgress());
          expect(paintingsIn(dressing)).toBeGreaterThan(0);
          expect(holesOf(dressing)).toEqual([]);
        });
      });

      it("of every picture of the building of every house of a lesson hang on a frame or a wall", () => {
        around(() => {
          for (const [topic, houses] of Object.entries(HOUSES)) {
            for (const which of HOUSE_WHICH) {
              for (const seed of SEEDS) {
                const lesson = buildLesson(houses[which], seed);
                lesson.steps.forEach((step, n) => {
                  for (const [name, picture] of [
                    ["before", step.before],
                    ["after", step.after],
                  ] as const) {
                    expect(holesOf(worldPicture(picture)), `${topic} ${which} seed ${seed} step ${n} ${name}`).toEqual([]);
                  }
                });
              }
            }
          }
        });
      });
    });
  }
});
