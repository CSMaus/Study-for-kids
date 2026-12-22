import { MOAT_WATER, TERRACE, WX, WZ } from "@/castle/outer/castle/data";
import { CASTLE_AT, CASTLE_HALF, GATE_OFFSET_Z, toWorld } from "@/castle/outer/place";
import { BRIDGES, PATH, RINGS, RIVER, WOOD } from "@/castle/outer/site/data";
import type { Progress } from "@/lessons/engine";
import { HOUSE_WHICH, PLOTS, VILLAGE_SQUARE, layoutOf, siteSizeOf } from "@/lessons/topics/plots";
import { PLATFORM_HALF } from "@/world/layout";
import { BUILD_PLOTS, ROADS, VILLAGE_HOUSES, VILLAGE_BOUNDS, VILLAGE_LAND, groundOfHouse, squareRect, villageGround, woodTrees } from "./villageMap";

/**
 * the places of the world the map of the menu names, and the sheet it is drawn on. the places are the two the hero can be taken to (the owner's decisions of 22.12.2026): the castle, and
 * the village, which is one place (its houses and its plots of sand, the village of the rabbits). the sheet is the world seen from above with the north up, drawn from the world's own data
 * (the castle with its moat, the river and its bridges, the village with its square, roads, sites, houses, plots of sand and its wood), so the map looks like the world and not like a scheme.
 */
export type WorldPlace = {
  id: "village" | "castle";
  /** the middle of the place, for "you are here" */
  x: number;
  z: number;
  /** where its label stands on the sheet, and on which side of that point: in the middle of it, or beside it to the west or to the east */
  label: { x: number; z: number; side: "middle" | "left" | "right" };
  /** where the hero is set down, and which way it looks (0 is south, a half turn is north) */
  land: { x: number; z: number; yaw: number };
};

/** the room of lawn round what the sheet shows, in blocks */
const MARGIN = 4;
/** the edges of the world the sheet shows, in blocks: the castle with its moat in the north, the platform of the village and the sand of the sandbox in the south */
const SHEET = {
  west: Math.min(CASTLE_AT.x - CASTLE_HALF.x, -PLATFORM_HALF, VILLAGE_BOUNDS.x0) - MARGIN,
  east: Math.max(CASTLE_AT.x + CASTLE_HALF.x, PLATFORM_HALF, VILLAGE_BOUNDS.x1) + MARGIN,
  north: CASTLE_AT.z - CASTLE_HALF.z - MARGIN,
  south: Math.max(PLATFORM_HALF, VILLAGE_BOUNDS.z1) + MARGIN,
} as const;
const WIDE = SHEET.east - SHEET.west;
const DEEP = SHEET.south - SHEET.north;
/** the width of the sheet for its height, so a block is as wide as it is deep on the screen */
export const SHEET_RATIO = WIDE / DEEP;

/** how far south of the gate the hero is set down, on the road past the moat */
const GATE_ROAD = 13;
const NORTH = Math.PI;

export function worldPlaces(): WorldPlace[] {
  const [gx, gz] = toWorld(0, GATE_OFFSET_Z + GATE_ROAD);
  return [
    // the village is one place (the owner's decision of 22.12.2026): its houses and its plots of sand; the hero is set down on its square, looking north at the oak
    { id: "village", x: VILLAGE_SQUARE.x, z: VILLAGE_SQUARE.z, label: { x: VILLAGE_SQUARE.x, z: VILLAGE_SQUARE.z, side: "middle" }, land: { x: VILLAGE_LAND[0], z: VILLAGE_LAND[1], yaw: NORTH } },
    { id: "castle", x: CASTLE_AT.x, z: CASTLE_AT.z, label: { x: CASTLE_AT.x, z: CASTLE_AT.z, side: "middle" }, land: { x: gx, z: gz, yaw: NORTH } },
  ];
}

/** a point of the world as shares of the sheet, 0 to 1 across and down */
export function onSheet(x: number, z: number): { x: number; y: number } {
  return { x: (x - SHEET.west) / WIDE, y: (z - SHEET.north) / DEEP };
}

/** a thing drawn on the sheet: its kind (the sheet's style colours it) and its outline as a path of svg on a field of 100 by 100 */
export type SheetShape = { kind: "wood" | "water" | "terrace" | "court" | "tower" | "path" | "bridge" | "village" | "site" | "house" | "sand"; d: string };

const HUNDRED = 100;
const HALF_BLOCK = 0.5;
const at = (x: number, z: number): string => {
  const p = onSheet(x, z);
  return `${round(p.x * HUNDRED)} ${round(p.y * HUNDRED)}`;
};
const round = (n: number): number => Math.round(n * HUNDRED) / HUNDRED;
/** a rectangle of the world, cut to the sheet */
function box(x0: number, x1: number, z0: number, z1: number): string {
  const [w, e] = [Math.max(SHEET.west, Math.min(x0, x1)), Math.min(SHEET.east, Math.max(x0, x1))];
  const [n, s] = [Math.max(SHEET.north, Math.min(z0, z1)), Math.min(SHEET.south, Math.max(z0, z1))];
  return w < e && n < s ? `M${at(w, n)} L${at(e, n)} L${at(e, s)} L${at(w, s)} Z` : "";
}
/** a round of the world (a tower), which is an ellipse on the field of 100 by 100 since the sheet is not square */
function ring(x: number, z: number, radius: number): string {
  const rx = round((radius / WIDE) * HUNDRED);
  const ry = round((radius / DEEP) * HUNDRED);
  return `M${at(x - radius, z)} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
}

/** how far the crown of a tree of the village's wood reaches on the sheet, in blocks */
const TREE_CROWN = 1.5;

/**
 * what the sheet shows, from the world's own data: the wood, the river with its bridges, the castle (its moat, its terrace, the court in its walls, its towers), the path from the village
 * to the gate, and the village: its ground, the trees of its wood, its roads and round square, the sites of its houses (where they stand for the child's progress), the houses of its
 * villagers and its plots of sand
 */
export function worldSheet(progress: Progress): SheetShape[] {
  const castle = (x0: number, x1: number, z0: number, z1: number): string => {
    const [a, b] = [toWorld(x0, z0), toWorld(x1, z1)];
    return box(a[0], b[0], a[1], b[1]);
  };
  const layout = layoutOf(siteSizeOf(progress));
  const [siteW, siteD] = layout.size;
  const gate = toWorld(0, GATE_OFFSET_Z);
  const shapes: SheetShape[] = [
    { kind: "wood", d: box(WOOD.x0, WOOD.x1, WOOD.z0, WOOD.z1) },
    ...RIVER.map((r) => ({ kind: "water" as const, d: box(r.x0, r.x1, r.z0, r.z1) })),
    ...MOAT_WATER.map((r) => ({ kind: "water" as const, d: castle(r.x0, r.x1, r.z0, r.z1) })),
    { kind: "terrace", d: castle(-TERRACE.x, TERRACE.x, -TERRACE.z, TERRACE.z) },
    { kind: "court", d: castle(-WX, WX, -WZ, WZ) },
    ...RINGS.map((r) => {
      const [x, z] = toWorld(r.at[0], r.at[1]);
      return { kind: "tower" as const, d: ring(x, z, r.radius) };
    }),
    { kind: "village", d: box(...villageSpread(progress)) },
    // the trees of the village's wood, each a round of its crown
    ...woodTrees(progress).map((t) => ({ kind: "wood" as const, d: ring(t.at[0], t.at[1], TREE_CROWN) })),
    { kind: "path", d: `M${[...PATH.points, [gate[0], gate[1]] as const].map(([x, z]) => at(x, z)).join(" L")}` },
    // the roads of the village along their middles, and the round of its square
    ...ROADS.map((road) => {
      const along = road.x[1] - road.x[0] >= road.z[1] - road.z[0];
      const [mx, mz] = [(road.x[0] + road.x[1]) / 2, (road.z[0] + road.z[1]) / 2];
      return { kind: "path" as const, d: along ? `M${at(road.x[0], mz)} L${at(road.x[1], mz)}` : `M${at(mx, road.z[0])} L${at(mx, road.z[1])}` };
    }),
    { kind: "path", d: (({ x0, x1, z0, z1 }) => box(x0, x1, z0, z1))(squareRect()) },
    // the decks lie on whole blocks, each centred on a whole number: their edges are half a block out
    ...BRIDGES.map((one) => ({ kind: "bridge" as const, d: box(one.x[0] - HALF_BLOCK, one.x[1] + HALF_BLOCK, one.z[0] - HALF_BLOCK, one.z[1] + HALF_BLOCK) })),
    ...PLOTS.flatMap((_, row) =>
      HOUSE_WHICH.map((which) => {
        const [x, z] = layout.site(row, which);
        return { kind: "site" as const, d: box(x - siteW / 2, x + siteW / 2, z - siteD / 2, z + siteD / 2) };
      }),
    ),
    ...VILLAGE_HOUSES.map((home) => {
      const g = groundOfHouse(home);
      return { kind: "house" as const, d: box(g.x0, g.x1, g.z0, g.z1) };
    }),
    ...BUILD_PLOTS.map((plot) => ({ kind: "sand" as const, d: box(plot.x[0] - HALF_BLOCK, plot.x[1] + HALF_BLOCK, plot.z[0] - HALF_BLOCK, plot.z[1] + HALF_BLOCK) })),
  ];
  return shapes.filter((shape) => shape.d !== "");
}

/** the ground of the village on the sheet: the box round its sites, houses, plots, square and roads (src/lib/villageMap.ts), with the room of a block round them */
function villageSpread(progress: Progress): [number, number, number, number] {
  const rects = villageGround(progress).map((g) => g.rect);
  return [Math.min(...rects.map((r) => r.x0)) - 1, Math.max(...rects.map((r) => r.x1)) + 1, Math.min(...rects.map((r) => r.z0)) - 1, Math.max(...rects.map((r) => r.z1)) + 1];
}

/** the place the hero is in: the nearest one */
export function placeNear(places: readonly WorldPlace[], x: number, z: number): WorldPlace["id"] {
  let best = places[0];
  for (const place of places) if (Math.hypot(place.x - x, place.z - z) < Math.hypot(best.x - x, best.z - z)) best = place;
  return best.id;
}
