import data from "./sounds.json";

/**
 * the sounds of the game (docs/story-pack-k2-cas-fix/23-WORLD-SOUND.md) as rules: which sound an event of the bus (bus.ts) asks for, by the table of data (sounds.json), and what a sound
 * is made of: the recorded files of its folder, and until there are any a few layers, each a tone or a noise with a soft beginning and a fading end. nothing here makes a sound or reads the page: the side of the
 * page (src/lib/castleSound.ts) plays what this names, and another engine reads the same table. a new sound is a line of the table and an entry of the sounds.
 */

/** where a sound belongs: the world's are silent under a pause and in a hidden tab, the menu's are heard under a pause */
export type SoundMix = "world" | "menu";

export type SoundRow = {
  /** the type of the event */
  on: string;
  /** the fields of the event that must be as given; none means any event of the type */
  when?: Readonly<Record<string, string | number | boolean>>;
  sound: string;
  mix: SoundMix;
};

/** `to`: the filter sweeps to this frequency over the sound (a wind that dies down or rises) */
export type SoundFilter = { type: "lowpass" | "bandpass" | "highpass"; freq: number; q?: number; to?: number };

export type SoundLayer = {
  /** a tone (sine, triangle, and the brighter square and sawtooth) or the noise */
  wave: "sine" | "triangle" | "square" | "sawtooth" | "noise";
  /** the pitch at the beginning and at the end, in hertz (a noise has none) */
  freq?: number;
  to?: number;
  /** the delay, the rise and the fall, in seconds */
  at?: number;
  attack: number;
  decay: number;
  gain: number;
  filter?: SoundFilter;
  /** where the layer is heard, -1 left to 1 right (the event may move it further) */
  pan?: number;
  /** a tone that a second tone wobbles: its pitch is `ratio` times the tone's, and it moves the tone's pitch by `depth` times the tone's own (a bell, a shimmer) */
  fm?: { ratio: number; depth: number };
  /** the layer played as many small grains: `count` of them within `within` seconds, each at a pitch up to `spread` off (a crackle of many pieces) */
  grains?: { count: number; within: number; spread: number };
  /** how much of the layer goes into a short room of echo made of the noise, 0 to 1 */
  verb?: number;
};

/** a playing of a sound tuned by the one who asks for it: its pitch as a rate (1 as it is) and where it is heard (-1 left to 1 right) */
export type SoundTune = { rate?: number; pan?: number };

export type SoundSpec = {
  gain: number;
  /** the share by which the pitch of one playing differs from another, at random */
  spread: number;
  /** the least time between two playings, in milliseconds */
  gapMs: number;
  /** the layers made by the browser while the folder has no file; none: silence until a file is there */
  layers: readonly SoundLayer[];
  /**
   * the folder of the recorded files of the sound (src/assets/sounds/<folder>/, the list of folders in soundscape.json): when any of its files is loaded, one of them is played (never the
   * same one twice in a row when there are more), brought to the loudness of its kind and at the sound's pitch spread; until then, or with the folder empty, the layers are played
   */
  folder?: string;
  /** a file played as a loop that lasts while the event keeps coming (the whirl of the passage), and fades this many seconds after the last one */
  hold?: number;
  /** how loud the files are played against the sound's `gain`, 1 as they are */
  fileGain?: number;
};

export const SOUND_ROWS: readonly SoundRow[] = data.events as SoundRow[];
export const SOUNDS: Readonly<Record<string, SoundSpec>> = data.sounds as Record<string, SoundSpec>;
/** the share of the loudest a sound of the effects is played at when the setting is full */
export const SOUND_MASTER: number = data.master;
/** what may be underfoot */
export const SURFACES: readonly string[] = data.surfaces;

/** the row of the table an event asks for: the first whose type is the event's and whose fields are as the event has them; null when the event has no sound */
export function soundRowOf(event: { readonly type: string } & Readonly<Record<string, unknown>>, rows: readonly SoundRow[] = SOUND_ROWS): SoundRow | null {
  for (const row of rows) {
    if (row.on !== event.type) continue;
    if (row.when && !Object.entries(row.when).every(([field, value]) => event[field] === value)) continue;
    return row;
  }
  return null;
}

/** the types of events that have a sound */
export function soundEvents(rows: readonly SoundRow[] = SOUND_ROWS): string[] {
  return [...new Set(rows.map((r) => r.on))];
}

/** how long a sound lasts from its beginning to the end of its last layer, in seconds */
export function soundLength(spec: SoundSpec): number {
  return Math.max(0, ...spec.layers.map((l) => (l.at ?? 0) + (l.grains?.within ?? 0) + l.attack + l.decay));
}

/** how loud the effects are for a value of the setting (0 to 1): nothing at zero, and a curve that is gentle at the low end, as the ear hears */
export function effectsGain(setting: unknown, master: number = SOUND_MASTER): number {
  const v = typeof setting === "number" && Number.isFinite(setting) ? Math.max(0, Math.min(1, setting)) : 0;
  return v * v * master;
}
