import type { Builder } from "../../kit/builder";
import { furniture } from "./build-furniture";
import { ground, type Planting } from "./build-ground";
import { set } from "./build-set";
import { shell } from "./build-shell";
import { POOL } from "./data";
import * as C from "./palette";
import { makeGarden } from "./parts";

/**
 * the greenhouse, placed with the builder (the prototype's "оранжерея"): a hall of glass and white bars with a stone east wall, paved paths in a ring round an
 * island with a pool and a fountain, raised beds thick with plants, six palms, two benches, a work table, a chest; the set "Зимний сад" (a tea table, an arch,
 * four lanterns, three baskets, two rabbits); the finds (a glowing flower under a glass bell, a sundial). the layers are the prototype's own groups.
 * the prototype's numbers are kept; the names of the things are new.
 */

/** the two point lights of the room: the warm white one over the pool is there at once, the golden one near it comes with the set */
const LAMP_HEIGHT = 6;
const LAMP_SET_HEIGHT = 5.8;
const LAMP_SET_ASIDE = 3;
const LAMP_REACH = 26;

export function build(b: Builder): void {
  const plants: Planting = { always: { sprites: [], crowns: [] }, set: { sprites: [], crowns: [] } };

  ground(b, plants);
  shell(b);
  furniture(b, plants);
  // every plant of the beds and the pots is drawn as one thing, whatever place it stands in
  b.into("always").as("plants");
  b.custom(() => makeGarden(plants.always.sprites, plants.always.crowns), "none");

  set(b, plants);

  b.into("always").as("lights");
  b.light(POOL.x, LAMP_HEIGHT, 0, C.LAMP_ROOM, LAMP_REACH, 0.7);
  b.into("set").as("lights");
  b.light(POOL.x + LAMP_SET_ASIDE, LAMP_SET_HEIGHT, 0, C.LAMP_SET, LAMP_REACH, 0.9);
}
