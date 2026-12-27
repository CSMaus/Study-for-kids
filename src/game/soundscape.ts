import data from "./soundscape.json";

/**
 * the sound picture of the game made of recorded files (.local/sound/sound-pack.md) as rules: every folder of the pack and the kind of sound it holds, what each place sounds like (its bed by day
 * and by night, the short accents that come by themselves, the sources that are louder near them, its music), the creatures heard near the hero and the short tunes of a reward. nothing here
 * plays or reads the page: the engine (src/lib/castleSound.ts) and the picture (src/lib/soundscape.ts) do, by this table.
 */

/** the kind of a sound: the file is brought to the loudness of its kind (`LOUDNESS`), so no sound is plainly louder than its neighbours */
export type LoudKind = "step" | "thing" | "creature" | "bed" | "accent" | "point" | "cue" | "ui" | "travel" | "music";

export type Folder = { id: string; kind: LoudKind };

export type DayNight = { day: string; night: string };

/** an accent: a short sound that comes by itself every `every[0]` to `every[1]` seconds, by day, by night or at any time */
export type Accent = { folder: string; every: readonly [number, number]; time: "day" | "night" | "any"; gain?: number };

export type PlaceSound = {
  amb?: DayNight;
  /** a bed heard over a menu (the atlas): its own mix; else the world's, silent under a pause */
  mix?: "world" | "menu";
  accents?: readonly Accent[];
  points?: readonly string[];
  music?: DayNight;
};

/** a source in the world: its loop, heard fully nearer than `near` blocks and not at all beyond `radius` */
export type PointSound = { folder: string; radius: number; near: number; gain: number; /** heard only by night, as loud as the night is */ time?: "night" };

export type CreatureSound = { sound?: string; folder?: string; radius: number; near?: number; gain?: number; gap?: number; every?: readonly [number, number]; flying?: number };

export type Sting = { on: string; when?: Readonly<Record<string, string | number | boolean>>; folder: string };

export const SOUND_FOLDERS: readonly Folder[] = data.folders as Folder[];
export const FOLDER_KIND: Readonly<Record<string, LoudKind>> = Object.fromEntries(SOUND_FOLDERS.map((f) => [f.id, f.kind]));
/** the loudness each kind is brought to, as dB of the mean power of the body of the sound */
export const LOUDNESS: Readonly<Record<LoudKind, number>> = data.loudness as Record<LoudKind, number>;
/** below this a sample is silence: the silence a file begins with is skipped when it is played (not in a loop), and is left out of its loudness */
export const SILENCE_DB: number = data.silenceDb;
/** the seconds after which the sounds of a place the hero has left are let go of */
export const UNLOAD_AFTER: number = data.unloadAfter;
export const BED = data.bed as { fade: number; travelDuck: number; crossfade: number; gain: number };
export const MUSIC = data.music as { crossfade: number; duck: number; duckBack: number; gain: number; master: number };
export const ACCENT_PAN: number = data.accentPan;
export const ACCENT_GAIN = data.accentGain as unknown as readonly [number, number];
export const PLACES: Readonly<Record<string, PlaceSound>> = data.places as unknown as Record<string, PlaceSound>;
export const POINTS: Readonly<Record<string, PointSound>> = data.points as Record<string, PointSound>;
export const CREATURES: Readonly<Record<string, CreatureSound>> = data.creatures as unknown as Record<string, CreatureSound>;
export const STINGS: readonly Sting[] = data.stings as Sting[];
/** a folder of a bed or of music that has no file yet is heard as the next of this chain */
export const FALLBACK: Readonly<Record<string, string>> = data.fallback as Record<string, string>;

/** the first folder of the chain from `folder` that has a file; null when none has */
export function heardFolder(folder: string, filled: (folder: string) => boolean): string | null {
  const seen = new Set<string>();
  let at: string | undefined = folder;
  while (at && !seen.has(at)) {
    if (filled(at)) return at;
    seen.add(at);
    at = FALLBACK[at];
  }
  return null;
}

/** the tune of a reward an event asks for, or null */
export function stingOf(event: { readonly type: string } & Readonly<Record<string, unknown>>): string | null {
  for (const s of STINGS) {
    if (s.on !== event.type) continue;
    if (s.when && !Object.entries(s.when).every(([k, v]) => event[k] === v)) continue;
    return s.folder;
  }
  return null;
}

/** how loud a value of the setting of the music is (0 to 1): nothing at zero, gentle at the low end */
export function musicGain(setting: unknown, master: number = MUSIC.master): number {
  const v = typeof setting === "number" && Number.isFinite(setting) ? Math.max(0, Math.min(1, setting)) : 0;
  return v * v * master;
}

/** every folder a place may sound with: its beds, its accents, its sources (by their folders), its music, each with the chain of what stands in for it */
export function placeFolders(place: string): string[] {
  const p = PLACES[place];
  if (!p) return [];
  const out = new Set<string>();
  const chain = (folder: string) => {
    let at: string | undefined = folder;
    while (at && !out.has(at)) {
      out.add(at);
      at = FALLBACK[at];
    }
  };
  if (p.amb) [p.amb.day, p.amb.night].forEach(chain);
  for (const a of p.accents ?? []) out.add(a.folder);
  for (const id of p.points ?? []) if (POINTS[id]) out.add(POINTS[id].folder);
  return [...out].filter((f) => !f.startsWith("music/"));
}
