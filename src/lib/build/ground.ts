import type { Vec2 } from "@/world/vocabulary";
import type { PlotSpec } from "./plots";

/**
 * the six plots where the child builds (28.12.2026: nowhere but on them, and they were made larger for it): each ten cells by ten, by its first and last cell each way, south of the
 * lane, four in a row along it and two behind the first two, by the end of the road of the south. no house, road or square was moved for them. `id` names the ground of the plot in the
 * village; `plot` is the name what the child built on it is kept under (src/lib/build/plots.ts), which stays with the plot wherever the village lays it later. the file is light (numbers
 * alone), so the page of saving reads the plots without the village
 */
export const BUILD_PLOTS: readonly { id: string; plot: string; x: Vec2; z: Vec2 }[] = [
  { id: "build-1", plot: "plot.1", x: [-12, -3], z: [37, 46] },
  { id: "build-2", plot: "plot.2", x: [3, 12], z: [37, 46] },
  { id: "build-3", plot: "plot.3", x: [-24, -15], z: [37, 46] },
  { id: "build-4", plot: "plot.4", x: [15, 24], z: [37, 46] },
  { id: "build-5", plot: "plot.5", x: [-12, -3], z: [49, 58] },
  { id: "build-6", plot: "plot.6", x: [3, 12], z: [49, 58] },
];

/** how near a plot, in blocks from its rim, the key of action begins the building (src/components/VillageBuild.tsx); the rim is half a block past the first and last cell */
const PLOT_NEAR = 2.1;
/** the ground round each plot where the key of action is the building's: the walk offers no action of its own there (an animal that followed the hero to a plot is not stroked there) */
export const PLOT_GROUNDS: readonly { x0: number; x1: number; z0: number; z1: number }[] = BUILD_PLOTS.map((p) => ({ x0: p.x[0] - PLOT_NEAR, x1: p.x[1] + PLOT_NEAR, z0: p.z[0] - PLOT_NEAR, z1: p.z[1] + PLOT_NEAR }));

/** the plots as the data of building takes them: the name, and the size the village gives each */
export const PLOT_SPECS: readonly PlotSpec[] = BUILD_PLOTS.map((p) => ({ name: p.plot, wide: p.x[1] - p.x[0] + 1, deep: p.z[1] - p.z[0] + 1 }));
