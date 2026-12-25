import { describe, expect, it } from "vitest";
import { buildLesson, emptyProgress, keep, next, occasionKey, start, submit } from "@/lessons/engine";
import type { Progress } from "@/lessons/engine";
import { houseOf } from "@/lessons/topics";
import { HOUSE_WHICH, PLOTS, houseDone, layoutOf, siteSizeOf } from "@/lessons/topics/plots";
import { pageOf, signNear, signsOf, spotAt } from "./castleSigns";

/**
 * the sign of a site in the walk (the key of action, F) and the site pressed in the view from above are two links to one action, building its house (the owner, 23.12.2026): both lead to
 * the page of the house, with the same address the page of the topic links to (TopicPage: /topics/<plot.houses>/house/<which>), and nowhere else
 */
/** the record of a device with every house of the village built: each house played to its end by the engine */
function allBuilt(): Progress {
  let progress = emptyProgress();
  for (const plot of PLOTS) {
    for (const which of HOUSE_WHICH) {
      const spec = houseOf(plot.houses, which);
      if (!spec) continue;
      const lesson = buildLesson(spec, 3);
      let run = start(lesson);
      while (run.phase !== "finished") run = run.phase === "solved" ? next(lesson, run) : submit(lesson, run, String(lesson.steps[run.step].answer));
      progress = keep(progress, occasionKey(`${plot.houses}/house/${which}`), lesson, run);
    }
  }
  return progress;
}

const EMPTY = emptyProgress();
describe.each([
  ["no house built yet", EMPTY],
  ["every house built (the sign says «build again», the top view has no dialogue of its own)", allBuilt()],
])("A site of the village opens the page of its house, from the walk and from above alike: %s", (_name, progress) => {
  const signs = signsOf(progress);
  const layout = layoutOf(siteSizeOf(progress));
  PLOTS.forEach((plot, row) => {
    for (const which of HOUSE_WHICH) {
      it(`${plot.id} ${which}`, () => {
        const page = { to: "/topics/$topic/house/$which", params: { topic: plot.houses, which } };
        const sign = signs.find((s) => s.id === `house.${plot.id}.${which}`);
        expect(sign).toBeDefined();
        // the walk: the hero stands at the sign, facing it from the road (south of it, looking north), and presses F
        const read = signNear(signs, sign!.x, sign!.z + 1.2, Math.PI);
        expect(read?.id).toBe(sign!.id);
        const fromWalk = pageOf(read!);
        // the view from above: the middle of the site is pressed
        const [x, z] = layout.site(row, which);
        const pressed = spotAt(progress, x, z);
        expect(pressed?.id).toBe(sign!.id);
        const fromAbove = pageOf(pressed!);
        expect(fromWalk).toEqual(page);
        expect(fromAbove).toEqual(page);
        // the record is the one the case says: built or not, the way is the same
        if (houseOf(plot.houses, which)) expect(houseDone(progress, plot, which)).toBe(progress !== EMPTY);
      });
    }
  });
});
