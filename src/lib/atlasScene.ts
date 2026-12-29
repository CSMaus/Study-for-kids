import type { AtlasRoom, AtlasScene, AtlasSite, AtlasSpot, AtlasTraining } from "@kit/components/castle-atlas";
import { LINKS, ROOM_IDS, type DoorId, type RoomId } from "@/castle/ids";
import { mapOf } from "@/castle/state/map";
import { roomName } from "@/castle/state/notice";
import { hasChest } from "@/castle/state/rules";
import type { CastleState } from "@/castle/types";
import { lineText } from "@/explain/texts";
import type { Progress } from "@/lessons/engine";
import { HOUSE_WHICH, PLOTS, houseDone, layoutOf, lessonDone, siteSizeOf } from "@/lessons/topics/plots";
import { isHard, spokenOf } from "@/lib/castleRooms";
import { TRAINING_HOUSES, VILLAGER_HOMES } from "@/lib/villageMap";
import { atlasPlaces, farPlaces, type AtlasPlace } from "./atlasPlaces";
import { atlasWorld } from "./atlasWorld";

/**
 * what the atlas of the castle shows (the kit's castle-atlas.tsx draws it): the rooms of the castle as the small map knew them (`mapOf`: only the rooms that are built, shut or open, the
 * chest, the finds, the room the child is in), with the notes of the margins (what opens a sealed door, what still waits) and the lines of the list of a phone; and the village: its four
 * houses of the trainings (a training that was done has its seal), the houses of the villagers, the sites of the houses the child builds (built or waiting), the hero when it is there.
 * every word is from the approved files (src/explain/castle/atlas.*.json, map.*.json and the names of the rooms).
 */

const say = (id: string, values?: Record<string, string | number>): string => lineText("castle/atlas", id, values);
const lines = (id: string, values?: Record<string, string | number>): string[] => say(id, values).split("\n");

/** the part of the village the atlas shows, in blocks of the world: the hero is marked only inside it */
const VILLAGE_SEEN = { x0: -47, x1: 47, z0: -37, z1: 51 } as const;

/** the picture over the sealed door of a room, which says what examples open it */
const pictureOf = (room: RoomId) => (Object.keys(LINKS) as DoorId[]).map((door) => LINKS[door]).find((link) => link.to === room && link.picture)?.picture ?? null;

export type AtlasInput = {
  state: CastleState;
  here: RoomId | null;
  progress: Progress;
  /** where the hero stands outside, in blocks of the world, when the page knows it */
  hero: { x: number; z: number } | null;
  /** the rooms can be pressed (the page goes there) */
  pressable: boolean;
  /** the hero can be set down at the castle and in the village (the page gives a way) */
  places?: boolean;
};

export function atlasScene({ state, here, progress, hero, pressable, places = false }: AtlasInput): AtlasScene {
  const rooms: AtlasRoom[] = mapOf(state, here, isHard).map((room) => {
    const open = room.status === "open";
    const picture = pictureOf(room.room);
    const chest = hasChest(room.room) && open;
    const note: AtlasRoom["note"] = !open && picture ? { lines: lines(`note.door.${picture}`), kind: "door" } : chest && room.chest !== "done" ? { lines: lines("note.chest"), kind: "wait" } : chest && !room.found ? { lines: lines("note.finds"), kind: "wait" } : null;
    const row: AtlasRoom["row"] = !open && picture
      ? { text: say(`row.door.${picture}`), kind: "door" }
      : chest && room.chest !== "done"
        ? { text: say("row.chest"), kind: "wait" }
        : chest && !room.found
          ? { text: say("row.finds"), kind: "wait" }
          : chest
            ? { text: say("row.done"), kind: "done" }
            : null;
    return {
      id: room.room,
      name: roomName(room.room),
      short: say(`short.${room.room}`),
      spoken: spokenOf(room),
      open,
      chest: room.chest,
      found: room.found,
      here: room.here,
      pressable: pressable && open,
      note,
      row,
    };
  });
  const seals = rooms.reduce((n, room) => n + (room.chest === "done" ? 1 : 0) + (room.found ? 1 : 0), 0);

  const trainings: AtlasTraining[] = TRAINING_HOUSES.map((house) => {
    const done = lessonDone(progress, house.topic);
    const name = say(`training.${house.topic}`);
    return { id: house.id, name, at: house.at, done, note: null, row: say(done ? "row.training.done" : "row.training.wait") };
  });
  const waiting = trainings.find((t) => !t.done);
  if (waiting) waiting.note = lines("note.training", { name: waiting.name });

  const layout = layoutOf(siteSizeOf(progress));
  const sites: AtlasSite[] = PLOTS.flatMap((plot, row) =>
    HOUSE_WHICH.map((which) => ({ id: `${plot.id}-${which}`, at: layout.site(row, which), built: houseDone(progress, plot, which), name: row === 0 ? say(`site.${which}`) : null, note: null as string[] | null })),
  );
  const empty = sites.find((s) => !s.built);
  if (empty) empty.note = lines("note.site");
  const seen = hero && hero.x > VILLAGE_SEEN.x0 && hero.x < VILLAGE_SEEN.x1 && hero.z > VILLAGE_SEEN.z0 && hero.z < VILLAGE_SEEN.z1;
  // the places of the village the hero can be taken to, each by its name
  const nameOf = (p: AtlasPlace): string => (p.kind === "square" ? say("atlas.square") : p.kind === "camp" ? say("atlas.camp") : say("atlas.sandbox"));
  const spots = places ? atlasPlaces().map((p) => ({ id: p.id, place: p.place, at: [p.at[0], p.at[1]] as [number, number], name: nameOf(p) })) : [];
  // the places past the village: on the whole map, and the gate of the dragons and the cave of their mine on the spread of their settlement too
  const far: AtlasSpot[] = places
    ? farPlaces().map((p) => ({ id: p.id, place: p.place, at: [p.at[0], p.at[1]], name: say(p.kind === "dragons" ? "atlas.dragonGate" : p.kind === "mine" ? "atlas.cave" : "atlas.sea"), on: p.kind === "sea" ? ["world"] : ["world", "mountain"] }))
    : [];

  return {
    rooms,
    seals,
    places,
    village: { trainings, homes: VILLAGER_HOMES.map((home) => home.at), sites, hero: seen ? [hero.x, hero.z] : null, spots },
    world: { ...atlasWorld(progress, hero, here !== null), spots: far },
    words: {
      title: say("atlas.title"),
      castleTab: say("atlas.castle"),
      villageTab: say("atlas.village"),
      go: say("atlas.go"),
      worldTab: say("atlas.world"),
      worldAbout: say("atlas.worldAbout"),
      dragons: say("atlas.dragons"),
      mountainTab: say("atlas.mountainTab"),
      mountain: say("atlas.mountain"),
      sea: say("atlas.sea"),
      sandbox: say("atlas.sandbox"),
      castleAbout: say("atlas.castleAbout"),
      villageAbout: say("atlas.villageAbout"),
      castleCount: say("atlas.castleCount", { open: rooms.filter((r) => r.open).length, all: ROOM_IDS.length }),
      seals: say("atlas.seals", { count: seals }),
      villageCount: say("atlas.villageCount", { built: sites.filter((s) => s.built).length, all: sites.length, done: trainings.filter((t) => t.done).length, trainings: trainings.length }),
      toVillage: say("atlas.toVillage"),
      toCastle: say("atlas.toCastle"),
      camp: say("atlas.camp"),
      campShort: say("atlas.campShort"),
      campRow: say("atlas.campRow"),
      square: say("atlas.square"),
      constellation: say("atlas.constellation"),
      legendOpen: say("atlas.legend.open"),
      legendSealed: say("atlas.legend.sealed"),
      legendDoor: say("atlas.legend.door"),
      legendSeal: say("atlas.legend.seal"),
      close: say("atlas.close"),
      here: lineText("castle/map", "map.here"),
      empty: lineText("castle/map", "map.empty"),
      hint: say("atlas.hint"),
    },
  };
}
