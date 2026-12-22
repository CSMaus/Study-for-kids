import { describe, expect, it } from "vitest";
import { RIVER } from "@/castle/outer/site/data";
import { stateAt } from "@/castle/walk/access";
import { canStand, routeOver, settle, type Stand } from "@/castle/walk/grid";
import { groundAt } from "@/castle/walk/minimap";
import { isSafe } from "@/castle/walk/session";
import { worldPlace } from "@/castle/walk/world";
import { parseSave } from "@/game/save";
import { emptyProgress, occasionKey, type Progress } from "@/lessons/engine";
import { parseProgress } from "@/lessons/engine/progress";
import { HOUSE_WHICH, PLOTS, VILLAGE_SQUARE, layoutOf, siteSizeOf, villagePicture } from "@/lessons/topics/plots";
import budgets from "@/world/budgets.json";
import { costOf, layStanding, standingOf } from "@/world/standing";
import { GROUND_TOP, describe as itemsOf, extentOf } from "@/world/vocabulary";
import { walkVillage } from "./sandboxYard";
import {
  BUILD_PLOTS,
  HOUSE,
  TRAINING_HOUSES,
  VILLAGER_HOMES,
  VILLAGE_GATES,
  VILLAGE_HOUSES,
  VILLAGE_LAND,
  boardOf,
  doorOf,
  groundOfHouse,
  houseWords,
  insideOf,
  petOf,
  placeOn,
  roadTiles,
  squareRect,
  turned,
  villageDressing,
  villageGround,
  woodTrees,
  type Rect,
} from "./villageMap";

/**
 * the village of the rabbits (docs/KIDS-TRAINING.md 2.1, the owner's decisions of 22.12.2026): one square in the middle, the four houses of the trainings and the three houses of the villagers
 * round it with their doors on it, the sites of the houses of the lessons west and east of them, six plots of sand, a wood
 */

const overlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const inRect = (r: Rect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const ALL_OPEN = new Set(VILLAGE_GATES.map((g) => g.id));

/** a record in which these houses were finished, as a save of before the village was laid out anew keeps it (the occasion the page of the house keeps it under) */
function built(...houses: [topic: string, which: "a" | "b", seed: number][]): Progress {
  const done: Record<string, Progress["done"][string]> = {};
  for (const [topic, which, seed] of houses) done[occasionKey(`${topic}/house/${which}`, seed)] = { form: "house", seed };
  return { ...emptyProgress(), done };
}
const allBuilt = built(["addition", "a", 3], ["addition", "b", 4], ["multiplication", "a", 5], ["multiplication", "b", 6]);

describe("The ground of the village", () => {
  it("gives every thing of the village its own ground: no site, lawn, house, plot of sand or the square lies on another, and no road crosses any but the square and the roads", () => {
    for (const progress of [emptyProgress(), allBuilt]) {
      const ground = villageGround(progress);
      const roadLike = (id: string) => id.startsWith("road.") || id === "square";
      ground.forEach((a, i) =>
        ground.slice(i + 1).forEach((b) => {
          if (roadLike(a.id) && roadLike(b.id)) return;
          expect(overlap(a.rect, b.rect), `${a.id} ${b.id}`).toBe(false);
        }),
      );
    }
  });

  it("sets the seven houses round the square, each with its door on the square's edge, and the four houses of the trainings one of each", () => {
    expect(VILLAGE_HOUSES.length).toBe(7);
    expect(new Set(TRAINING_HOUSES.map((h) => h.topic))).toEqual(new Set(["addition", "subtraction", "multiplication", "division"]));
    const square = squareRect();
    const tiles = new Set(roadTiles().map(([x, z]) => `${x},${z}`));
    for (const house of VILLAGE_HOUSES) {
      const door = doorOf(house);
      // the cell past the porch is a tile of the square or of a road out of it
      const step = [door.x + 2 * door.out[0], door.z + 2 * door.out[1]];
      expect(tiles.has(`${step[0]},${step[1]}`), house.id).toBe(true);
    }
    // the houses of the trainings face the square itself
    for (const house of TRAINING_HOUSES) {
      const door = doorOf(house);
      expect(inRect(square, door.x + 2 * door.out[0], door.z + 2 * door.out[1]), house.id).toBe(true);
    }
  });

  it("puts the four sites of the houses of the lessons in four parts of the village, west and east of the houses round the square", () => {
    const layout = layoutOf(siteSizeOf(emptyProgress()));
    const quarters = new Set<string>();
    PLOTS.forEach((_, row) =>
      HOUSE_WHICH.forEach((which) => {
        const [sx, sz] = layout.site(row, which);
        quarters.add(`${Math.sign(sx)}:${sz < VILLAGE_SQUARE.z ? "north" : "south"}`);
      }),
    );
    expect(quarters.size).toBe(4);
  });

  it("lies on this bank of the river, south of it, and the wood keeps off the village and off the river", () => {
    const riverSouth = Math.max(...RIVER.map((r) => r.z1));
    for (const g of villageGround(emptyProgress())) if (g.id !== "road.camp") expect(g.rect.z0, g.id).toBeGreaterThan(riverSouth);
    const ground = villageGround(emptyProgress());
    for (const t of woodTrees(emptyProgress())) {
      const spot: Rect = { x0: t.at[0] - 1.5, x1: t.at[0] + 1.5, z0: t.at[1] - 1.5, z1: t.at[1] + 1.5 };
      for (const g of ground) expect(overlap(spot, g.rect), `${t.at} ${g.id}`).toBe(false);
      expect(t.at[1] - 1.5).toBeGreaterThan(riverSouth);
    }
    expect(woodTrees(emptyProgress()).length).toBeGreaterThan(40);
  });

  it("lays each tile of the roads and the square once, and none on a site, a house or a plot of sand", () => {
    const tiles = roadTiles();
    expect(new Set(tiles.map(([x, z]) => `${x},${z}`)).size).toBe(tiles.length);
    const taken = villageGround(allBuilt).filter((g) => !g.id.startsWith("road.") && g.id !== "square");
    for (const [x, z] of tiles) for (const g of taken) expect(overlap({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 }, g.rect), `${x},${z} ${g.id}`).toBe(false);
  });
});

describe("What may be put where", () => {
  it("is anything on a plot of sand, only flowers on a site of a house of a lesson, and nothing on a road, the square or the grass between", () => {
    for (const p of BUILD_PLOTS) expect(placeOn(emptyProgress(), (p.x[0] + p.x[1]) / 2, (p.z[0] + p.z[1]) / 2), p.id).toBe("build");
    const layout = layoutOf(siteSizeOf(allBuilt));
    PLOTS.forEach((_, row) => HOUSE_WHICH.forEach((which) => expect(placeOn(allBuilt, ...layout.site(row, which))).toBe("flowers")));
    expect(placeOn(emptyProgress(), VILLAGE_SQUARE.x, VILLAGE_SQUARE.z)).toBeNull();
  });
});

describe("The houses round the square", () => {
  it("are big enough to walk in, each with a doorway three blocks high, a roof over the walker, windows and furniture, and a lamp inside", () => {
    const lesson = extentOf(villagePicture(allBuilt).filter((w) => w.word === "build"));
    for (const house of VILLAGE_HOUSES) {
      const words = houseWords(house);
      const box = extentOf(words) as NonNullable<ReturnType<typeof extentOf>>;
      expect(Math.max(box.x[1] - box.x[0], box.z[1] - box.z[0])).toBeGreaterThanOrEqual(2 * HOUSE.halfX + 1);
      expect(box.y[1] - box.y[0]).toBeGreaterThan(HOUSE.wall + 2);
      if (lesson) expect(box.y[1]).toBeGreaterThanOrEqual(lesson.y[1]);
      const items = itemsOf(words).items;
      // the doorway is open on the ground, three blocks high: no block in it
      const blocks = items.filter((i) => i.kind === "block");
      const [ax, az] = turned(house.door, [0, HOUSE.halfZ]);
      for (let y = 1; y <= HOUSE.doorHigh; y++) expect(blocks.some((b) => b.at[0] === house.at[0] + ax && b.at[1] === y && b.at[2] === house.at[1] + az), `${house.id} ${y}`).toBe(false);
      expect(items.filter((i) => i.kind === "box" && inRect(insideOf(house), i.at[0], i.at[2])).length).toBeGreaterThanOrEqual(6);
      expect(items.some((i) => i.kind === "lamp" && inRect(insideOf(house), i.at[0], i.at[2]))).toBe(true);
      expect(items.some((i) => i.kind === "block" && i.material === "window")).toBe(true);
    }
  });

  it("stand with their doors shut in the picture, and the walk is given them without the leaf, to draw it itself", () => {
    for (const house of VILLAGE_HOUSES) {
      const shut = itemsOf(houseWords(house, true)).items.filter((i) => i.kind === "box" && i.material === "doorLeaf");
      const open = itemsOf(houseWords(house, false)).items.filter((i) => i.kind === "box" && i.material === "doorLeaf");
      expect(shut.length, house.id).toBe(1);
      expect(open.length, house.id).toBe(0);
    }
    expect(VILLAGE_GATES.length).toBe(VILLAGE_HOUSES.length);
  });

  it("give each villager's house a small animal of its own in the room, on the rug or on the bed, looking toward the door", () => {
    expect(VILLAGER_HOMES.length).toBe(3);
    const looks = new Set<string>();
    for (const home of VILLAGER_HOMES) {
      const pets = itemsOf(houseWords(home)).items.filter((i) => i.kind === "pet");
      expect(pets).toHaveLength(1);
      const pet = pets[0];
      if (pet.kind === "pet") looks.add(`${pet.animal}:${pet.fur}:${pet.trim}`);
      expect(inRect(insideOf(home), pet.at[0], pet.at[2])).toBe(true);
      const word = petOf(home);
      expect(word.on).toBeGreaterThan(0);
      expect(word.facing).toBeCloseTo((home.door * Math.PI) / 2, 9);
    }
    expect(looks.size).toBe(VILLAGER_HOMES.length);
  });

  it("hang the board of each training on the wall across from the door, inside the room", () => {
    for (const house of TRAINING_HOUSES) {
      const [x, z] = boardOf(house);
      expect(inRect(insideOf(house), x, z), house.id).toBe(true);
    }
  });
});

describe("The walk through the village", () => {
  const picture = walkVillage(allBuilt, false, false);
  const shut = worldPlace({ picture, state: stateAt(0, [], false), gates: VILLAGE_GATES });
  const open = worldPlace({ picture, state: stateAt(0, [], false), gates: VILLAGE_GATES, open: ALL_OPEN });
  const from = open.spawns.village;

  it("goes from where the walk begins into every house by its door when the door is open, and not when it is shut", () => {
    expect(canStand(open.cells, from.x, from.z, from.floor)).toBe(true);
    for (const house of VILLAGE_HOUSES) {
      const middle = settle(open.cells, house.at[0], house.at[1], 0, 1.5) as Stand;
      expect(middle, house.id).not.toBeNull();
      expect(inRect(insideOf(house), middle.x, middle.z), house.id).toBe(true);
      expect(routeOver(open.cells, from, middle), house.id).not.toBeNull();
      const inShut = settle(shut.cells, house.at[0], house.at[1], 0, 1.5) as Stand;
      expect(inShut && routeOver(shut.cells, shut.spawns.village, inShut), house.id).toBeNull();
      // the walls are in the way
      const [wx, wz] = turned(house.door, [-HOUSE.halfX, 0]);
      expect(canStand(open.cells, house.at[0] + wx, house.at[1] + wz, 0)).toBe(false);
    }
  });

  it("finds the animals of the villagers in the way", () => {
    for (const home of VILLAGER_HOMES) {
      const pet = petOf(home);
      expect(open.solids.some((s) => s.part === "village.pet" && s.body.shape === "box" && s.body.min[0] <= pet.at[0] && s.body.max[0] >= pet.at[0] && s.body.min[2] <= pet.at[1] && s.body.max[2] >= pet.at[1])).toBe(true);
    }
  });

  it("goes to the sign of every site, to the square and to every plot of sand, and names the village on the small map all over it", () => {
    const land = settle(open.cells, VILLAGE_LAND[0], VILLAGE_LAND[1], 0, 1) as Stand;
    expect(land).not.toBeNull();
    expect(routeOver(open.cells, from, land)).not.toBeNull();
    expect(groundAt(open, land.x, land.z)).toBe("village");
    const layout = layoutOf(siteSizeOf(allBuilt));
    PLOTS.forEach((_, row) =>
      HOUSE_WHICH.forEach((which) => {
        const [x, z] = layout.site(row, which);
        const front = settle(open.cells, x + 1.5, z + layout.size[1] / 2 + 1.6, 0, 1) as Stand;
        expect(front, `${row} ${which}`).not.toBeNull();
        expect(routeOver(open.cells, from, front), `${row} ${which}`).not.toBeNull();
        expect(groundAt(open, front.x, front.z)).toBe("village");
      }),
    );
    for (const house of VILLAGE_HOUSES) {
      const g = groundOfHouse(house);
      expect(groundAt(open, (g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2)).toBe("village");
    }
  });
});

describe("A save of before the village was laid out anew", () => {
  // the houses a child had built, as an old save keeps them, and the hero where it stood in the old village: on the old sites, the old lawns, the old yard of the sandbox, by the old signs,
  // in the old houses of the villagers, and now in a wall or a house round the square
  const OLD_HERO_SPOTS: readonly [number, number][] = [
    [-12, -5],
    [5, -5],
    [-12, 9],
    [5, 9],
    [17, -5],
    [17, 9],
    [14.5, -15],
    [-3.5, 1.6],
    [13.5, 15.6],
    [-2, -9],
    [-14, -2.5],
    [14, -2.5],
    [-21, 18],
    [21, 18],
    [-26, -2.5],
    [-5.5, 31],
    [-8, -5],
    [8, 17],
    [-12, 6],
  ];

  it("keeps every house that was built, now standing on its site in the new village, whole", () => {
    const before = villagePicture(allBuilt);
    expect(before.filter((w) => w.word === "build").length).toBeGreaterThanOrEqual(4);
    const layout = layoutOf(siteSizeOf(allBuilt));
    PLOTS.forEach((_, row) =>
      HOUSE_WHICH.forEach((which) => {
        const [x, z] = layout.site(row, which);
        const site: Rect = { x0: x - layout.size[0] / 2, x1: x + layout.size[0] / 2, z0: z - layout.size[1] / 2, z1: z + layout.size[1] / 2 };
        expect(itemsOf(before).items.some((i) => i.kind === "block" && inRect(site, i.at[0], i.at[2])), `${row} ${which}`).toBe(true);
      }),
    );
    // the walk's village holds the very same houses
    expect(walkVillage(allBuilt, false).slice(0, before.length)).toEqual(before);
    expect(walkVillage(allBuilt, false, false).slice(0, before.length)).toEqual(before);
  });

  it("loads a whole old save of the village and puts the hero back where it stood when it can stand there, and else where the walk begins, never in a wall, a tree or a house", () => {
    // the doors stand shut, as the walk begins
    // the record of the lessons as an old save of the browser keeps it, read back as the app reads it: every house that was built is there
    const progress = parseProgress(JSON.parse(JSON.stringify(allBuilt)));
    expect(Object.keys(progress.done)).toEqual(Object.keys(allBuilt.done));
    const place = worldPlace({ picture: walkVillage(progress, false, false), state: stateAt(0, [], false), gates: VILLAGE_GATES });
    for (const [x, z] of OLD_HERO_SPOTS) {
      const doc = parseSave({ version: 1, hero: { place: "world", by: "village", x, z, floor: 0, yaw: 0, pitch: 0 } });
      expect(doc.hero, `${x},${z}`).not.toBeNull();
      const hero = doc.hero!;
      // as the walk does (WalkView.tsx, putBack): the saved point if it can be stood on, else the door of the village
      const at: Stand = canStand(place.cells, hero.x, hero.z, hero.floor) ? { x: hero.x, z: hero.z, floor: hero.floor } : place.spawns.village;
      expect(canStand(place.cells, at.x, at.z, at.floor), `${x},${z}`).toBe(true);
    }
    expect(isSafe(place, place.spawns.village)).toBe(true);
  });

  it("with what the sandbox kept in an old save still loads, and the village does not read it", () => {
    const record = { ...allBuilt, sandbox: { supply: 16, blocks: [{ cell: [0, 1, 0], material: "stone" }], flowers: [[3, 1]] } } as unknown as Progress;
    expect(walkVillage(record, false)).toEqual(walkVillage(allBuilt, false));
    expect(villageDressing(record)).toEqual(villageDressing(allBuilt));
  });
});

describe("What the village asks of the screen (world/budgets.json)", () => {
  it("lays the village of the walk, new and with every house built, within its budget of calls and triangles", () => {
    for (const progress of [emptyProgress(), allBuilt]) {
      const list = standingOf(itemsOf(walkVillage(progress, false)).items);
      const cost = costOf(layStanding(list, GROUND_TOP));
      expect(cost.draws).toBeLessThanOrEqual(budgets.village.draws);
      expect(cost.triangles).toBeLessThanOrEqual(budgets.village.triangles);
      // the same things as boxes of twelve triangles each were far more
      expect(cost.triangles).toBeLessThan(list.length * 12 * 0.7);
    }
  });
});
