import { GROUND_TOP, LID_KNOB_HEIGHT, PLATE_SIZE, SIGN_HEIGHT, type Highlight, type Item, type Vec3 } from "./vocabulary";

/**
 * the boxes the things of a scene are drawn as: one list of sizes for the picture and for the tests that look for two
 * faces in one plane (which flicker when the camera turns). pure data, no drawing. a flower, a bush and a cat are models
 * of many small boxes and are not here.
 */

/** an axis-aligned box, by its lowest and highest corner */
export type Solid = { min: Vec3; max: Vec3 };

export const SLAB_SIZE: Vec3 = [0.96, 0.1, 0.96];
export const POST_SIZE: Vec3 = [0.28, 0.9, 0.28];
export const LAMP_POST_SIZE: Vec3 = [0.2, 1.1, 0.2];
export const LAMP_BULB_SIZE: Vec3 = [0.45, 0.45, 0.45];
/** how high over the foot of a lamp the middle of its post and of its bulb are */
export const LAMP_POST_RISE = 0.55;
export const LAMP_BULB_RISE = 1.3;
export const KNOB_SIZE: Vec3 = [0.5, 0.25, 0.5];
export const CHEST_BASE: Vec3 = [1.3, 0.9, 1];
export const CHEST_TOP: Vec3 = [1.38, 0.32, 1.08];
export const CHEST_LOCK: Vec3 = [0.22, 0.28, 0.1];
export const CHEST_TOP_RISE = 1.06;
export const CHEST_LOCK_RISE = 0.8;
export const CHEST_LOCK_FRONT = 0.53;
export const SIGN_POST = 0.16;
export const SIGN_BOARD_SIZE: Vec3 = [1.5, 0.7, 0.1];

/** the frame that shows a cell: four bars on the edge of the cell, a little inside it, and how high and wide they are */
export const HIGHLIGHT_BAR = 0.1;
export const HIGHLIGHT_HEIGHT = 0.12;
export const HIGHLIGHT_INSET = 0.06;
/** the glow round a block that has just been set: this much larger than the block on every side */
export const GLOW_GROWTH = 0.04;

const box = (at: Vec3, size: Vec3): Solid => ({ min: [at[0] - size[0] / 2, at[1] - size[1] / 2, at[2] - size[2] / 2], max: [at[0] + size[0] / 2, at[1] + size[1] / 2, at[2] + size[2] / 2] });
const unit: Vec3 = [1, 1, 1];

/** the boxes a thing is drawn as, in the world */
export function boxesOf(item: Item): Solid[] {
  switch (item.kind) {
    case "block":
      return [box(item.at, unit)];
    case "slab":
      return [box(item.at, item.material === undefined ? SLAB_SIZE : PLATE_SIZE)];
    case "box":
    case "rail":
    case "kerb":
    case "turf":
    case "lid": {
      const size = item.size;
      const solids = [box(item.at, size)];
      if (item.kind === "lid") solids.push(box([item.at[0], LID_KNOB_HEIGHT, item.at[2]], KNOB_SIZE));
      return solids;
    }
    case "post":
      return [box(item.at, POST_SIZE)];
    case "lamp":
      return [box([item.at[0], item.at[1] + LAMP_POST_RISE, item.at[2]], LAMP_POST_SIZE), box([item.at[0], item.at[1] + LAMP_BULB_RISE, item.at[2]], LAMP_BULB_SIZE)];
    case "chest":
      return [
        box([item.at[0], item.at[1] + CHEST_BASE[1] / 2, item.at[2]], CHEST_BASE),
        box([item.at[0], item.at[1] + CHEST_TOP_RISE, item.at[2]], CHEST_TOP),
        box([item.at[0], item.at[1] + CHEST_LOCK_RISE, item.at[2] + CHEST_LOCK_FRONT], CHEST_LOCK),
      ];
    case "sign":
      return [
        box([item.at[0], item.at[1] + SIGN_HEIGHT / 2, item.at[2]], [SIGN_POST, SIGN_HEIGHT, SIGN_POST]),
        box([item.at[0], item.at[1] + SIGN_HEIGHT - SIGN_BOARD_SIZE[1] / 2, item.at[2] + SIGN_POST / 2 + SIGN_BOARD_SIZE[2] / 2], SIGN_BOARD_SIZE),
      ];
    default:
      return [];
  }
}

/** the four bars of the frame of a cell: on the ground for a cell of two numbers, round the block of a cell of three (its middle height the third) */
export function highlightBoxes(highlight: Highlight): Solid[] {
  const [x, z] = highlight.cell;
  const foot = highlight.cell.length === 3 ? highlight.cell[2] - 0.5 : GROUND_TOP;
  const y = foot + HIGHLIGHT_HEIGHT / 2;
  const half = 0.5 - HIGHLIGHT_INSET;
  const long = half * 2;
  const near = half - HIGHLIGHT_BAR / 2;
  return [
    box([x, y, z - near], [long, HIGHLIGHT_HEIGHT, HIGHLIGHT_BAR]),
    box([x, y, z + near], [long, HIGHLIGHT_HEIGHT, HIGHLIGHT_BAR]),
    box([x - near, y, z], [HIGHLIGHT_BAR, HIGHLIGHT_HEIGHT, long - HIGHLIGHT_BAR * 2]),
    box([x + near, y, z], [HIGHLIGHT_BAR, HIGHLIGHT_HEIGHT, long - HIGHLIGHT_BAR * 2]),
  ];
}

/** the box of a solid as a middle and a size, for a mesh */
export function middleOf(solid: Solid): { at: Vec3; size: Vec3 } {
  return {
    at: [(solid.min[0] + solid.max[0]) / 2, (solid.min[1] + solid.max[1]) / 2, (solid.min[2] + solid.max[2]) / 2],
    size: [solid.max[0] - solid.min[0], solid.max[1] - solid.min[1], solid.max[2] - solid.min[2]],
  };
}
