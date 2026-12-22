import { DEFAULT_LOOK, cleanLook, type Look } from "./look";
import { cleanValues, storedValues, type SettingDef, type SettingValues, SETTINGS } from "./settings";

/**
 * the save of the game (docs/story-pack-k2-cas-fix/96-PORTABILITY.md, 95-NOT-NOW.md): one plain document with a number of version, and two things to do with it, save and load. the game talks
 * to this and to nothing else, so where the document lies can be changed (today the device, later a server or the cloud of a shop of games) by giving another `SaveBackend`, with no change
 * to the game. the document holds where the hero is and how it is turned, and the settings; what is built and opened in the castle is another record, kept as before. nothing here reads the page.
 */

export const SAVE_VERSION = 1;

/** where the hero is: the place ("world" or the id of a room), the door it last came in by (where it is put when the exact point cannot be stood on), the point and the look */
export type HeroSave = { place: string; by: string; x: number; z: number; floor: number; yaw: number; pitch: number };

/** `look` is how the hero looks (look.ts): a document kept before the editor of the hero has none, and reads as the hero as it always was */
export type SaveDoc = { version: typeof SAVE_VERSION; hero: HeroSave | null; settings: SettingValues; look: Look };

/** where a document is kept: read gives what was written last (anything, or nothing), write keeps a document and says whether it was kept */
export type SaveBackend = { read(): unknown; write(doc: SaveDoc): boolean };

export type Saves = { load(): SaveDoc; save(doc: SaveDoc): boolean };

export function emptySave(list: readonly SettingDef[] = SETTINGS): SaveDoc {
  return { version: SAVE_VERSION, hero: null, settings: storedValues(cleanValues(null, list), list), look: { ...DEFAULT_LOOK } };
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

function heroOf(raw: unknown): HeroSave | null {
  if (!isRecord(raw)) return null;
  const { place, by, x, z, floor, yaw, pitch } = raw;
  if (typeof place !== "string" || !place || typeof by !== "string") return null;
  if (!isNumber(x) || !isNumber(z) || !isNumber(floor) || !isNumber(yaw) || !isNumber(pitch)) return null;
  return { place, by, x, z, floor, yaw, pitch };
}

/** the document that was kept, with every part that is not as expected put back to its empty value; a document of another version, a broken one or none reads as the empty one. never throws */
export function parseSave(raw: unknown, list: readonly SettingDef[] = SETTINGS): SaveDoc {
  if (!isRecord(raw) || raw.version !== SAVE_VERSION) return emptySave(list);
  return { version: SAVE_VERSION, hero: heroOf(raw.hero), settings: storedValues(cleanValues(raw.settings, list), list), look: cleanLook(raw.look) };
}

/** save and load over a backend; a backend that throws is a backend that kept nothing */
export function createSaves(backend: SaveBackend, list: readonly SettingDef[] = SETTINGS): Saves {
  return {
    load() {
      try {
        return parseSave(backend.read(), list);
      } catch {
        return emptySave(list);
      }
    },
    save(doc) {
      try {
        return backend.write({ version: SAVE_VERSION, hero: doc.hero, settings: storedValues(doc.settings, list), look: cleanLook(doc.look) });
      } catch {
        return false;
      }
    },
  };
}
