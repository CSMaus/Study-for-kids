import { FOLDER_KIND, LOUDNESS, MUSIC, BED, SILENCE_DB, UNLOAD_AFTER, musicGain, type LoudKind } from "@/game/soundscape";
import { SOUNDS, effectsGain, type SoundLayer, type SoundMix, type SoundTune } from "@/game/sounds";
import { SOUND_FILES } from "@/lib/soundFiles";

/**
 * the sounds of the game made by the browser (docs/story-pack-k2-cas-fix/23-WORLD-SOUND.md, .local/sound/sound-pack.md). a sound of the table (src/game/sounds.json) plays a recorded file
 * of its folder (src/assets/sounds/<folder>/, found by src/lib/soundFiles.ts) once one is loaded, else its layers: a tone or a noise with a soft beginning and a fading end, so nothing
 * clicks; with neither it is silent. a file is brought to the loudness of its kind when it is loaded (the mean power of its body, without the silence), and the silence it begins with is
 * skipped. besides the sounds of events the engine plays:
 *  - loops by a key (the bed of a place, a source of the world, a purring cat): a file goes round with a cross-fade at its end into itself or into another file of its folder, so no seam is
 *    heard, at a level and a side that are changed smoothly; at a level of nothing it fades and stops;
 *  - single sounds of a folder (the accents of a place), at a level and a side;
 *  - music: streamed (an element of the page through the graph, never decoded whole), one track of a folder after another with a cross-fade, under the setting of the music; a short tune of
 *    a reward over it, the music sinking under it and coming back.
 * the files of the folders that are asked for (`want`) are loaded one at a time, and those not asked for in a minute are let go of. a browser lets a page sound only after a press, so
 * nothing is made until `allow` is called. the sounds of the world are silent while the world stands (`setWorld(false)`: a pause) and all of it is silent in a hidden tab; the loudness
 * of the effects is one setting, of the music another, and at zero nothing of it is played.
 *
 * every asking is counted, heard or not, so a check sees that a sound was called without hearing it: `called` by the name of the sound, `played` when it was really given to the browser,
 * `silent` by the reason when it was not; the loops, the music and the files loaded are counted too.
 */

/** why a sound that was asked for was not played */
export type Silence = "locked" | "volume" | "hidden" | "paused" | "gap" | "none" | "empty" | "late";

export type SoundCounts = {
  called: Record<string, number>;
  played: Record<string, number>;
  silent: Record<string, number>;
  /** the state of the browser's own sound: "none" before the first press, then "running" or "suspended" */
  context: string;
  volume: number;
  world: boolean;
  /** the sounds played from a recorded file, by their name or folder */
  files: Record<string, number>;
  /** the loops that sound now, by their key: the folder, the level asked for and the file */
  loops: Record<string, { folder: string; level: number; file: string | null }>;
  /** the music: the folder, the file and its level (the setting and the sinking under a reward), and the tunes of rewards played */
  music: { folder: string | null; file: string | null; level: number; stings: number };
  /** the folders whose files are loaded, and the files loaded */
  folders: string[];
  loaded: number;
  /** the longest the engine held the page at once, in milliseconds: a tick of its loops and music, a sound played, a file measured */
  work: { tick: number; play: number; measure: number };
};

export type SoundEngine = {
  /** the player has pressed: the browser's sound is made, or woken */
  allow(): void;
  /** the player pressed anything at all: a sound that was let in and has fallen asleep is woken (a browser may wake it only in a press); nothing is made before `allow` */
  rouse(): void;
  /** plays a sound by its name; `gain` makes this one playing louder or softer, `tune` sets its pitch and where it is heard. the answer is whether it was given to the browser */
  play(name: string, mix: SoundMix, gain?: number, tune?: SoundTune): boolean;
  /** a loop by its key, from the files of a folder, at a level (0 fades it out and stops it) and a side; nothing until a file of the folder is loaded */
  loop(key: string, folder: string, level: number, pan?: number, mix?: SoundMix): void;
  /** the keys of the loops that sound */
  loops(): string[];
  /** one sound of a folder (an accent): at a level and a side; false when no file of it is loaded */
  shot(folder: string, level: number, pan: number, mix?: SoundMix): boolean;
  /** the music of a folder, or none: the track that plays goes over into it */
  music(folder: string | null): void;
  /** a short tune of a reward over the music: the music sinks under it and comes back */
  sting(folder: string): boolean;
  /** the folders the sounds of the place need now: their files are loaded, one at a time (those not asked for in a while are let go of) */
  want(folders: readonly string[]): void;
  /** whether a folder has files at all (a place with none takes the next in its chain) */
  filled(folder: string): boolean;
  /** for a check (development): files given to a folder besides those found on the disk, by their addresses */
  addFiles(folder: string, urls: readonly string[]): void;
  /** the loops and the music go on: a cross-fade begins, a track ends, a folder is let go of. called a few times a second */
  tick(): void;
  /** the setting of the loudness of the effects, 0 to 1; it acts at once */
  setVolume(value: number): void;
  /** the setting of the loudness of the music, 0 to 1 */
  setMusicVolume(value: number): void;
  /** whether the world is heard (not under a pause) */
  setWorld(on: boolean): void;
  /** the tab is hidden: everything is silent until it is shown again */
  setHidden(hidden: boolean): void;
  counts(): SoundCounts;
  /** how many sounds were given to the browser since the engine was made */
  total(): number;
  dispose(): void;
};

/** what the engine plays music with: an element of the page that streams a file (the browser's own, or a stand-in in a test) */
export type MusicElement = {
  src: string;
  preload: string;
  loop: boolean;
  currentTime: number;
  readonly duration: number;
  readonly ended: boolean;
  play(): Promise<void> | void;
  pause(): void;
};

export type SoundEngineOptions = {
  volume: number;
  /** the setting of the music; left out, the music is not played */
  music?: number;
  random?: () => number;
  /** the files of the folders; the game's own when left out */
  files?: Readonly<Record<string, readonly string[]>>;
  /** the seconds of a clock that runs (the letting go of what is not wanted counts by it) */
  clock?: () => number;
  /** makes the element a track streams from */
  element?: (url: string) => MusicElement;
};

/** the shortest rise of a layer, so that no layer begins with a click, and the level a layer fades to */
const SOFT_ATTACK = 0.004;
const FLOOR = 0.0001;
/** how soon after it is asked for a sound begins, how fast the loudness follows the setting and the pause, in seconds */
const LEAD = 0.012;
const FOLLOW = 0.03;
/**
 * a sound asked for while the browser's sound sleeps waits for it to wake no longer than this, in milliseconds, and is left out after: the clock of a sleeping sound stands, so a sound laid
 * on it would be heard whenever it wakes, seconds after its step
 */
const LATE_MS = 200;
/**
 * the hum that is never heard (80 dB under the loudest) and always there while the sound is on: with nothing but silence the browser or the headphones put the output to sleep, and it takes
 * them a second or more to begin again, so the first steps after a rest were not heard (Safari, 30.12.2026)
 */
const HUM = 0.0001;
const NOISE_SECONDS = 1;
/** the short room of echo (a layer's `verb`): the noise fading over this long, made once when a sound first asks for it */
const ROOM_SECONDS = 0.9;
const ROOM_FADE = 3;
/** a loop's next file is laid this long before its cross-fade begins, so a tick that comes late does not miss it */
const LOOKAHEAD = 0.8;
/** a loop at a level of nothing is let go of this long after it was asked to fade */
const LOOP_GONE = 4;
/** how far the file is brought to its loudness: never louder than so, never softer than so */
const NORM_MOST = 8;
const NORM_LEAST = 0.05;
/** the loudest a sample may come to after it is brought to its loudness */
const PEAK = 0.95;
/** at most so many samples are read to find the loudness of a file (a long file is read by steps), and the silence it begins with is looked for so far in */
const MEASURE_SAMPLES = 400000;
const SILENCE_SEEK_SECONDS = 3;
/** the silence a file begins with is skipped up to this much before its first sound */
const SILENCE_KEEP = 0.005;
/** the music's own loudness is measured while it plays: so many readings make it known, each softened into the last by this share */
const MUSIC_READINGS = 24;
const MUSIC_SOFTEN = 0.15;
const MUSIC_NORM = [0.25, 4] as const;

type Graph = { ctx: AudioContext; master: GainNode; world: GainNode; menu: GainNode; musicBus: GainNode; duck: GainNode; noise: AudioBuffer; rooms?: Map<AudioNode, ConvolverNode> };

/** a file that is loaded: its samples, what it is multiplied by to come to the loudness of its kind, and where its sound begins */
type Loaded = { buffer: AudioBuffer; norm: number; offset: number };

type Part = { src: AudioBufferSourceNode; gain: GainNode; url: string; end: number; norm: number; cross: number; handed: boolean };
type Voice = { key: string; folder: string; level: number; out: GainNode; panner: StereoPannerNode | null; cur: Part | null; quietAt: number | null; last: string | null };

type Track = { el: MusicElement; node: AudioNode | null; fade: GainNode; norm: GainNode; meter: AnalyserNode | null; folder: string; url: string; going: boolean };

const dbToGain = (db: number): number => Math.pow(10, db / 20);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** the loudness a folder's files are brought to */
export function targetOf(folder: string): number {
  const kind: LoudKind = FOLDER_KIND[folder] ?? "thing";
  return dbToGain(LOUDNESS[kind] ?? LOUDNESS.thing);
}

/** what `measure` reads of a decoded file */
export type Samples = { length: number; sampleRate: number; numberOfChannels: number; getChannelData(c: number): Float32Array };

/**
 * how a file is played: the share it is multiplied by to come to `target` (the mean power of the samples above the silence, read by steps on a long file; never louder than its peak
 * allows), and the second its first sound begins at (the silence before it is skipped)
 */
export function measure(buffer: Samples, target: number): { norm: number; offset: number } {
  const quiet = dbToGain(SILENCE_DB);
  const data = buffer.getChannelData(0);
  const length = Math.min(buffer.length, data.length);
  let first = 0;
  const seek = Math.min(length, Math.floor(buffer.sampleRate * SILENCE_SEEK_SECONDS));
  while (first < seek && Math.abs(data[first]) < quiet) first++;
  if (first >= seek) first = 0;
  const step = Math.max(1, Math.floor(length / MEASURE_SAMPLES));
  let sum = 0;
  let count = 0;
  let peak = 0;
  for (let c = 0; c < Math.max(1, Math.min(2, buffer.numberOfChannels)); c++) {
    const samples = c === 0 ? data : buffer.getChannelData(c);
    for (let i = first; i < length; i += step) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
      if (a < quiet) continue;
      sum += a * a;
      count++;
    }
  }
  const rms = count > 0 ? Math.sqrt(sum / count) : 0;
  const norm = rms > 0 ? Math.min(clamp(target / rms, NORM_LEAST, NORM_MOST), peak > 0 ? PEAK / peak : NORM_MOST) : 1;
  return { norm, offset: Math.max(0, first / buffer.sampleRate - SILENCE_KEEP) };
}

function contextClass(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** the contexts of sound the engines of this page have made, for the page of diagnostics (`soundStates`) */
const contextsMade: AudioContext[] = [];

/** what the sound of the page is in now, for the page of diagnostics: "none" (the browser has no sound), "waits for a press" (no engine has been let in yet), else the state of each context */
export function soundStates(): string {
  if (!contextClass()) return "none";
  // with the state, how late the browser itself says its sound comes out, in milliseconds
  const ms = (seconds: number | undefined): string => (typeof seconds === "number" ? String(Math.round(seconds * 1000)) : "?");
  return contextsMade.length ? contextsMade.map((ctx) => `${ctx.state} (late by ${ms(ctx.baseLatency)} + ${ms(ctx.outputLatency)} ms)`).join(", ") : "waits for a press";
}

/**
 * a context of sound made ahead of the first press (`warmSound`), which the first engine to be let in takes. the browser makes its first context slowly (it opens the sound of the
 * device: 96 ms of a 124 ms press were measured, 27.12.2026), and the first press of a page paid for it before the page could answer. made ahead it stands suspended, as a browser
 * keeps any sound before a press, and the press only wakes it
 */
let spare: AudioContext | null = null;

/** makes the browser's sound ahead of the first press, once for a page, when the page has a free moment; the press then only wakes it. nothing is heard and nothing is loaded by this */
export function warmSound(): void {
  if (spare || contextsMade.length > 0) return;
  const Ctx = contextClass();
  if (!Ctx) return;
  try {
    spare = new Ctx();
    contextsMade.push(spare);
  } catch {
    // no sound ahead: the first press makes it, as before
  }
}

const defaultClock = (): number => (typeof performance !== "undefined" ? performance.now() / 1000 : 0);
/** the milliseconds of the page, for the measure of the engine's own work */
const stamp = (): number => (typeof performance !== "undefined" ? performance.now() : 0);
const defaultElement = (url: string): MusicElement => {
  const el = new Audio();
  el.preload = "auto";
  el.src = url;
  return el;
};

export function createSoundEngine(first: SoundEngineOptions): SoundEngine {
  const random = first.random ?? Math.random;
  const files = first.files ?? SOUND_FILES;
  const clock = first.clock ?? defaultClock;
  const element = first.element ?? defaultElement;
  let volume = first.volume;
  let musicVolume = first.music ?? 0;
  let worldOn = true;
  let hidden = false;
  let graph: Graph | null = null;
  let given = 0;
  const called: Record<string, number> = {};
  const played: Record<string, number> = {};
  const silent: Record<string, number> = {};
  const fromFile: Record<string, number> = {};
  const last = new Map<string, number>();
  /** the files that are loaded, by their address; those that failed; those waiting to be loaded, in turn; the folder of each address; the file each name played last */
  const loaded = new Map<string, Loaded>();
  const failed = new Set<string>();
  const queue: string[] = [];
  const folderOfUrl = new Map<string, string>();
  let loading = false;
  const lastFile = new Map<string, string>();
  /** when each folder was last asked for; the folders of the sounds of events, kept for as long as the engine lives */
  const wanted = new Map<string, number>();
  const kept = new Set<string>();
  const voices = new Map<string, Voice>();
  /** the loops held by their events (the whirl): until when */
  const holds = new Map<string, number>();
  let musicFolder: string | null = null;
  let track: Track | null = null;
  const leaving: Track[] = [];
  const stopAt = new Map<Track, number>();
  let preloaded: { url: string; el: MusicElement } | null = null;
  const musicNorms = new Map<string, { value: number; readings: number }>();
  let stingUntil = 0;
  let stings = 0;
  const work = { tick: 0, play: 0, measure: 0 };
  const timed = <T>(what: keyof typeof work, f: () => T): T => {
    const from = stamp();
    try {
      return f();
    } finally {
      work[what] = Math.max(work[what], stamp() - from);
    }
  };
  const add = (into: Record<string, number>, name: string) => {
    into[name] = (into[name] ?? 0) + 1;
  };
  const extra: Record<string, string[]> = {};
  const filesOf = (folder: string | undefined): readonly string[] => (folder ? (extra[folder] ? [...(files[folder] ?? []), ...extra[folder]] : (files[folder] ?? [])) : []);

  const make = (): Graph | null => {
    const Ctx = contextClass();
    if (!Ctx) return null;
    try {
      // the context made ahead of the press is taken, when there is one that was not shut meanwhile
      const ahead = spare && spare.state !== "closed" ? spare : null;
      spare = null;
      const ctx = ahead ?? new Ctx();
      if (!ahead) contextsMade.push(ctx);
      if (contextsMade.length > 4) contextsMade.shift();
      const master = ctx.createGain();
      master.gain.value = effectsGain(volume);
      master.connect(ctx.destination);
      const world = ctx.createGain();
      world.gain.value = worldOn ? 1 : 0;
      world.connect(master);
      const menu = ctx.createGain();
      menu.connect(master);
      const musicBus = ctx.createGain();
      musicBus.gain.value = musicGain(musicVolume) * MUSIC.gain;
      musicBus.connect(ctx.destination);
      const duck = ctx.createGain();
      duck.gain.value = 1;
      duck.connect(musicBus);
      const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
      return { ctx, master, world, menu, musicBus, duck, noise };
    } catch {
      return null;
    }
  };

  /* ---------- the files: loaded one at a time, brought to their loudness, let go of when no longer asked for ---------- */

  /** the next file in turn is fetched and decoded (the browser decodes off the page's own work) and measured; one that fails is left out quietly */
  const pump = () => {
    const g = graph;
    if (loading || !g || queue.length === 0 || typeof fetch !== "function" || typeof g.ctx.decodeAudioData !== "function") return;
    const url = queue.shift() as string;
    const folder = folderOfUrl.get(url) ?? "";
    loading = true;
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((data) => (data ? g.ctx.decodeAudioData(data) : null))
      .then((buffer) => {
        if (!buffer) {
          failed.add(url);
          return;
        }
        // a folder let go of while its file was on its way is not kept
        if (!kept.has(folder) && !wanted.has(folder)) return;
        const m = typeof buffer.getChannelData === "function" && buffer.length > 0 ? timed("measure", () => measure(buffer, targetOf(folder))) : { norm: 1, offset: 0 };
        loaded.set(url, { buffer, norm: m.norm, offset: m.offset });
      })
      .catch(() => {
        failed.add(url);
      })
      .finally(() => {
        loading = false;
        pump();
      });
  };
  const ask = (folder: string) => {
    for (const url of filesOf(folder)) {
      folderOfUrl.set(url, folder);
      if (!loaded.has(url) && !failed.has(url) && !queue.includes(url)) queue.push(url);
    }
  };
  /** the folders of every sound of the table and of the tunes of rewards: short, and asked for by events at any moment, so they are kept */
  const keepEvents = () => {
    for (const spec of Object.values(SOUNDS)) if (spec.folder) kept.add(spec.folder);
    for (const folder of Object.keys(FOLDER_KIND)) if (folder.startsWith("music/sting-")) kept.add(folder);
    for (const folder of kept) ask(folder);
    pump();
  };
  /** the folders not asked for in a while are let go of (none that is kept, none a loop still sounds with) */
  const forget = () => {
    const now = clock();
    const sounding = new Set([...voices.values()].map((v) => v.folder));
    for (const [folder, at] of wanted) {
      if (now - at < UNLOAD_AFTER || kept.has(folder) || sounding.has(folder)) continue;
      wanted.delete(folder);
      for (const url of filesOf(folder)) loaded.delete(url);
      for (let i = queue.length - 1; i >= 0; i--) if (folderOfUrl.get(queue[i]) === folder) queue.splice(i, 1);
    }
  };

  /** a loaded file of a folder: one at random, not the one played last by `name` when there are more */
  const pick = (name: string, folder: string | undefined, avoid?: string | null): { url: string; file: Loaded } | null => {
    const ready = filesOf(folder).filter((u) => loaded.has(u));
    if (!ready.length) return null;
    const not = avoid !== undefined ? avoid : lastFile.get(name);
    const others = ready.length > 1 ? ready.filter((u) => u !== not) : ready;
    const url = others[Math.min(others.length - 1, Math.floor(random() * others.length))];
    lastFile.set(name, url);
    return { url, file: loaded.get(url) as Loaded };
  };

  /** one recorded file played: from its first sound, at the pitch of this playing, as loud as asked and brought to its loudness, where it is heard */
  const playFile = (g: Graph, file: Loaded, out: AudioNode, t0: number, rate: number, level: number, pan: number) => {
    const source = g.ctx.createBufferSource();
    source.buffer = file.buffer;
    source.playbackRate.value = rate;
    const loud = g.ctx.createGain();
    loud.gain.value = level * file.norm;
    source.connect(loud);
    const extra: AudioNode[] = [];
    const side = clamp(pan, -1, 1);
    if (side !== 0 && typeof g.ctx.createStereoPanner === "function") {
      const panner = g.ctx.createStereoPanner();
      panner.pan.value = side;
      loud.connect(panner);
      panner.connect(out);
      extra.push(panner);
    } else loud.connect(out);
    source.start(t0, file.offset);
    source.onended = () => {
      source.disconnect();
      loud.disconnect();
      for (const node of extra) node.disconnect();
    };
  };

  /** whether the browser's sound sleeps: "suspended", or Safari's own "interrupted" */
  const asleep = (g: Graph): boolean => g.ctx.state !== "running" && g.ctx.state !== "closed";
  const wake = () => {
    if (!graph || hidden || !asleep(graph)) return;
    graph.ctx.resume().catch(() => {});
  };
  /** the hum that keeps the output awake (`HUM`): there while any loudness is set, gone when all of it is at nothing */
  let hum: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  const keepAwake = () => {
    const g = graph;
    const on = g !== null && (volume > 0 || musicVolume > 0);
    if (on && !hum) {
      const source = g.ctx.createBufferSource();
      source.buffer = g.noise;
      source.loop = true;
      const gain = g.ctx.createGain();
      gain.gain.value = HUM;
      source.connect(gain);
      gain.connect(g.ctx.destination);
      source.start();
      hum = { source, gain };
    } else if (!on && hum) {
      hum.source.stop();
      hum.source.disconnect();
      hum.gain.disconnect();
      hum = null;
    }
  };

  /* ---------- the layers made by the browser ---------- */

  /** the short room of echo for an output, made the first time a layer sends into it: the noise of the graph fading out, as the answer of a small hall */
  const roomOf = (g: Graph, out: AudioNode): ConvolverNode => {
    g.rooms ??= new Map();
    const made = g.rooms.get(out);
    if (made) return made;
    const length = Math.floor(g.ctx.sampleRate * ROOM_SECONDS);
    const answer = g.ctx.createBuffer(2, length, g.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const samples = answer.getChannelData(c);
      for (let i = 0; i < length; i++) samples[i] = (random() * 2 - 1) * Math.pow(1 - i / length, ROOM_FADE);
    }
    const room = g.ctx.createConvolver();
    room.buffer = answer;
    room.connect(out);
    g.rooms.set(out, room);
    return room;
  };

  /**
   * one layer of a sound: a tone or the noise, through its filter when it has one, under an envelope that rises softly and fades; heard where its pan says, wobbled by a second tone when it
   * has one, sent into the room of echo by its share, and as many small grains when it is a crackle
   */
  const layer = (g: Graph, l: SoundLayer, out: AudioNode, t0: number, rate: number, level: number, pan = 0) => {
    if (l.grains) {
      const { count, within, spread } = l.grains;
      const one: SoundLayer = { ...l, grains: undefined };
      for (let k = 0; k < count; k++) layer(g, { ...one, at: (l.at ?? 0) + random() * within }, out, t0, rate * (1 + (random() * 2 - 1) * spread), level, pan + (random() * 2 - 1) * spread);
      return;
    }
    const at = t0 + (l.at ?? 0);
    const attack = Math.max(SOFT_ATTACK, l.attack);
    const end = at + attack + l.decay;
    const envelope = g.ctx.createGain();
    envelope.gain.setValueAtTime(FLOOR, at);
    envelope.gain.linearRampToValueAtTime(Math.max(FLOOR, l.gain * level), at + attack);
    envelope.gain.exponentialRampToValueAtTime(FLOOR, end);
    const side = clamp((l.pan ?? 0) + pan, -1, 1);
    const extra: AudioNode[] = [];
    if (side !== 0 && typeof g.ctx.createStereoPanner === "function") {
      const panner = g.ctx.createStereoPanner();
      panner.pan.value = side;
      panner.connect(out);
      envelope.connect(panner);
      extra.push(panner);
    } else envelope.connect(out);
    if (l.verb && l.verb > 0) {
      const send = g.ctx.createGain();
      send.gain.value = l.verb;
      envelope.connect(send);
      send.connect(roomOf(g, out));
      extra.push(send);
    }
    let into: AudioNode = envelope;
    if (l.filter) {
      const filter = g.ctx.createBiquadFilter();
      filter.type = l.filter.type;
      const base = l.filter.freq * (l.wave === "noise" ? rate : 1);
      filter.frequency.value = base;
      // a filter that sweeps (a wind that dies down or rises) goes to its second frequency over the sound
      if (l.filter.to) {
        filter.frequency.setValueAtTime(base, at);
        filter.frequency.exponentialRampToValueAtTime(l.filter.to * (l.wave === "noise" ? rate : 1), end);
      }
      filter.Q.value = l.filter.q ?? 0.7;
      filter.connect(envelope);
      into = filter;
    }
    let source: AudioScheduledSourceNode;
    if (l.wave === "noise") {
      const buffer = g.ctx.createBufferSource();
      buffer.buffer = g.noise;
      buffer.loop = true;
      buffer.connect(into);
      buffer.start(at, random() * (NOISE_SECONDS / 2));
      source = buffer;
    } else {
      const tone = g.ctx.createOscillator();
      tone.type = l.wave;
      const from = (l.freq ?? 440) * rate;
      tone.frequency.setValueAtTime(from, at);
      if (l.to !== undefined) tone.frequency.exponentialRampToValueAtTime(Math.max(1, l.to * rate), end);
      if (l.fm) {
        const wobble = g.ctx.createOscillator();
        wobble.frequency.value = from * l.fm.ratio;
        const depth = g.ctx.createGain();
        depth.gain.value = from * l.fm.depth;
        wobble.connect(depth);
        depth.connect(tone.frequency);
        wobble.start(at);
        wobble.stop(end + 0.05);
        extra.push(wobble, depth);
      }
      tone.connect(into);
      tone.start(at);
      source = tone;
    }
    source.stop(end + 0.05);
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
      for (const node of extra) node.disconnect();
    };
  };

  /* ---------- the loops ---------- */

  const mixOut = (g: Graph, mix: SoundMix): GainNode => (mix === "world" ? g.world : g.menu);

  /** a file of a loop laid at `at`: it rises over `rise` seconds (none: at once) to its loudness */
  const lay = (g: Graph, v: Voice, at: number, rise: number): Part | null => {
    const chosen = pick(`loop:${v.key}`, v.folder, v.last);
    if (!chosen) return null;
    const { url, file } = chosen;
    const src = g.ctx.createBufferSource();
    src.buffer = file.buffer;
    const gain = g.ctx.createGain();
    if (rise > 0) {
      gain.gain.setValueAtTime(FLOOR, at);
      gain.gain.linearRampToValueAtTime(file.norm, at + rise);
    } else gain.gain.value = file.norm;
    src.connect(gain);
    gain.connect(v.out);
    src.start(at);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
    };
    v.last = url;
    add(fromFile, v.folder);
    const duration = file.buffer.duration > 0 ? file.buffer.duration : 1;
    return { src, gain, url, end: at + duration, norm: file.norm, cross: Math.min(BED.crossfade, duration / 3), handed: false };
  };
  const drop = (v: Voice) => {
    try {
      v.cur?.src.stop();
    } catch {
      /* it had not begun */
    }
    v.out.disconnect();
    v.panner?.disconnect();
    voices.delete(v.key);
  };
  /** a loop goes on: its first file is laid when one is loaded, the next is laid before the end of the one that sounds and the two cross over; a loop at nothing is let go of */
  const serve = (g: Graph, v: Voice) => {
    const now = g.ctx.currentTime;
    if (v.level <= 0) {
      v.quietAt ??= clock();
      if (clock() - v.quietAt >= LOOP_GONE) drop(v);
      return;
    }
    v.quietAt = null;
    if (!v.cur) {
      v.cur = lay(g, v, now + LEAD, 0);
      return;
    }
    const cur = v.cur;
    if (!cur.handed && now >= cur.end - cur.cross - LOOKAHEAD) {
      const at = Math.max(now + LEAD, cur.end - cur.cross);
      const next = lay(g, v, at, cur.cross);
      if (!next) return;
      cur.gain.gain.setValueAtTime(cur.norm, at);
      cur.gain.gain.linearRampToValueAtTime(FLOOR, at + cur.cross);
      cur.src.stop(at + cur.cross + 0.05);
      cur.handed = true;
      v.cur = next;
    }
  };

  /* ---------- the music ---------- */

  const musicLevel = () => musicGain(musicVolume) * MUSIC.gain;
  /** a track of a folder is begun: streamed through the graph, rising over `rise` seconds, measured while it plays; the next track of the folder is begun to be brought */
  const begin = (g: Graph, folder: string, avoid: string | null, rise: number): Track | null => {
    const list = filesOf(folder);
    if (!list.length) return null;
    const others = list.length > 1 ? list.filter((u) => u !== avoid) : list;
    const url = others[Math.min(others.length - 1, Math.floor(random() * others.length))];
    const el = preloaded && preloaded.url === url ? preloaded.el : element(url);
    if (preloaded && preloaded.url === url) preloaded = null;
    el.loop = list.length === 1;
    const now = g.ctx.currentTime;
    const fade = g.ctx.createGain();
    fade.gain.setValueAtTime(FLOOR, now);
    fade.gain.linearRampToValueAtTime(1, now + Math.max(0.05, rise));
    const norm = g.ctx.createGain();
    norm.gain.value = musicNorms.get(url)?.value ?? 1;
    fade.connect(norm);
    norm.connect(g.duck);
    let node: AudioNode | null = null;
    let meter: AnalyserNode | null = null;
    try {
      if (typeof g.ctx.createMediaElementSource === "function" && typeof HTMLMediaElement !== "undefined" && el instanceof HTMLMediaElement) {
        node = g.ctx.createMediaElementSource(el);
        node.connect(fade);
        if (typeof g.ctx.createAnalyser === "function") {
          meter = g.ctx.createAnalyser();
          meter.fftSize = 2048;
          node.connect(meter);
        }
      }
    } catch {
      node = null;
    }
    if (!hidden) void Promise.resolve(el.play()).catch(() => {});
    if (list.length > 1) {
      const nextUrl = list.find((u) => u !== url);
      if (nextUrl && preloaded?.url !== nextUrl) preloaded = { url: nextUrl, el: element(nextUrl) };
    }
    add(fromFile, folder);
    return { el, node, fade, norm, meter, folder, url, going: false };
  };
  /** a track goes: it fades over `over` seconds and is stopped */
  const letGo = (g: Graph, t: Track, over: number) => {
    const now = g.ctx.currentTime;
    t.going = true;
    t.fade.gain.cancelScheduledValues(now);
    t.fade.gain.setValueAtTime(1, now);
    t.fade.gain.linearRampToValueAtTime(FLOOR, now + over);
    leaving.push(t);
    stopAt.set(t, clock() + over + 0.1);
  };
  const stopTrack = (t: Track) => {
    t.el.pause();
    t.node?.disconnect();
    t.meter?.disconnect();
    t.fade.disconnect();
    t.norm.disconnect();
  };
  /** the loudness of the music is read while it plays and the track is brought to the music's loudness, slowly, until it is known */
  const hearMusic = (g: Graph, t: Track) => {
    if (!t.meter) return;
    const known = musicNorms.get(t.url) ?? { value: 1, readings: 0 };
    if (known.readings >= MUSIC_READINGS) return;
    const samples = new Float32Array(t.meter.fftSize);
    t.meter.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    const rms = Math.sqrt(sum / samples.length);
    if (rms < dbToGain(SILENCE_DB)) return;
    const want = clamp(targetOf(t.folder) / rms, MUSIC_NORM[0], MUSIC_NORM[1]);
    const value = known.readings === 0 ? want : known.value + (want - known.value) * MUSIC_SOFTEN;
    musicNorms.set(t.url, { value, readings: known.readings + 1 });
    t.norm.gain.setTargetAtTime(value, g.ctx.currentTime, 0.5);
  };
  const serveMusic = (g: Graph) => {
    const now = clock();
    for (let i = leaving.length - 1; i >= 0; i--) {
      const t = leaving[i];
      if ((stopAt.get(t) ?? 0) <= now) {
        stopTrack(t);
        stopAt.delete(t);
        leaving.splice(i, 1);
      }
    }
    const playable = musicFolder && musicLevel() > 0 && filesOf(musicFolder).length > 0 ? musicFolder : null;
    if (!playable) {
      if (track) {
        letGo(g, track, MUSIC.crossfade);
        track = null;
      }
      return;
    }
    if (!track || track.folder !== playable) {
      const was = track;
      if (was) letGo(g, was, MUSIC.crossfade);
      track = begin(g, playable, null, was ? MUSIC.crossfade : 1);
      return;
    }
    hearMusic(g, track);
    // a folder of more tracks: the next one comes in before this one ends (one track goes round by itself)
    const t = track;
    const duration = Number.isFinite(t.el.duration) ? t.el.duration : 0;
    if (!t.el.loop && (t.el.ended || (duration > 0 && t.el.currentTime >= duration - MUSIC.crossfade))) {
      letGo(g, t, t.el.ended ? 0.05 : MUSIC.crossfade);
      track = begin(g, playable, t.url, t.el.ended ? 0.4 : MUSIC.crossfade);
    }
  };

  const countsNow = (): SoundCounts => {
    const loops: SoundCounts["loops"] = {};
    for (const v of voices.values()) loops[v.key] = { folder: v.folder, level: v.level, file: v.cur?.url ?? null };
    const folders = new Set<string>();
    for (const url of loaded.keys()) folders.add(folderOfUrl.get(url) ?? "?");
    const duckNow = clock() < stingUntil ? MUSIC.duck : 1;
    return {
      called: { ...called },
      played: { ...played },
      silent: { ...silent },
      context: graph ? graph.ctx.state : "none",
      volume,
      world: worldOn,
      files: { ...fromFile },
      loops,
      music: { folder: track?.folder ?? null, file: track?.url ?? null, level: track ? musicLevel() * duckNow : 0, stings },
      folders: [...folders].sort(),
      loaded: loaded.size,
      work: { ...work },
    };
  };

  const engine: SoundEngine = {
    allow() {
      const fresh = !graph;
      graph ??= make();
      if (graph && fresh) {
        keepEvents();
        keepAwake();
      }
      wake();
    },
    rouse: () => wake(),
    play(name, mix, gain = 1, tune = {}) {
      const spec = SOUNDS[name];
      if (!spec) return false;
      add(called, name);
      const why: Silence | null = !graph ? (contextClass() ? "locked" : "none") : effectsGain(volume) <= 0 ? "volume" : hidden ? "hidden" : mix === "world" && !worldOn ? "paused" : null;
      if (why || !graph) {
        add(silent, why ?? "none");
        return false;
      }
      const g = graph;
      // the browser's sound sleeps: it is woken, and this sound is played if that is soon enough, never seconds after what it belongs to
      if (asleep(g)) {
        const asked = stamp();
        g.ctx.resume().then(
          () => {
            if (graph === g && !asleep(g) && stamp() - asked <= LATE_MS) {
              called[name]--;
              engine.play(name, mix, gain, tune);
            } else add(silent, "late");
          },
          () => add(silent, "late"),
        );
        return false;
      }
      const now = g.ctx.currentTime;
      // a sound held by its events (the whirl) is a loop while they come: it is not cut by its own gap
      if (spec.hold && spec.folder && filesOf(spec.folder).some((u) => loaded.has(u))) {
        holds.set(name, clock() + spec.hold);
        engine.loop(`hold:${name}`, spec.folder, spec.gain * gain * (spec.fileGain ?? 1), tune.pan ?? 0, mix);
        add(played, name);
        given++;
        return true;
      }
      const before = last.get(name);
      if (before !== undefined && (now - before) * 1000 < spec.gapMs) {
        add(silent, "gap");
        return false;
      }
      last.set(name, now);
      const rate = (1 + (random() * 2 - 1) * spec.spread) * (tune.rate ?? 1);
      const out = mixOut(g, mix);
      try {
        const recorded = pick(name, spec.folder);
        if (recorded) {
          playFile(g, recorded.file, out, now + LEAD, rate, spec.gain * gain * (spec.fileGain ?? 1), tune.pan ?? 0);
          add(fromFile, name);
        } else if (spec.layers.length > 0) for (const l of spec.layers) layer(g, l, out, now + LEAD, rate, spec.gain * gain, tune.pan ?? 0);
        else {
          add(silent, "empty");
          return false;
        }
      } catch {
        add(silent, "none");
        return false;
      }
      add(played, name);
      given++;
      return true;
    },
    loop(key, folder, level, pan = 0, mix = "world") {
      const g = graph;
      if (!g) return;
      let v = voices.get(key);
      if (!v) {
        if (level <= 0 || !filesOf(folder).some((u) => loaded.has(u))) return;
        const out = g.ctx.createGain();
        out.gain.value = 0;
        let panner: StereoPannerNode | null = null;
        if (typeof g.ctx.createStereoPanner === "function") {
          panner = g.ctx.createStereoPanner();
          out.connect(panner);
          panner.connect(mixOut(g, mix));
        } else out.connect(mixOut(g, mix));
        v = { key, folder, level: 0, out, panner, cur: null, quietAt: null, last: null };
        voices.set(key, v);
      }
      const now = g.ctx.currentTime;
      const target = Math.max(0, level);
      if (Math.abs(target - v.level) > 0.001) v.out.gain.setTargetAtTime(target, now, BED.fade / 3);
      v.level = target;
      if (v.panner) v.panner.pan.setTargetAtTime(clamp(pan, -1, 1), now, 0.12);
      serve(g, v);
    },
    loops: () => [...voices.keys()],
    shot(folder, level, pan, mix = "world") {
      const g = graph;
      const name = `shot:${folder}`;
      add(called, name);
      if (!g || effectsGain(volume) <= 0 || hidden || (mix === "world" && !worldOn)) return false;
      const chosen = pick(name, folder);
      if (!chosen) return false;
      playFile(g, chosen.file, mixOut(g, mix), g.ctx.currentTime + LEAD, 1 + (random() * 2 - 1) * 0.04, level, pan);
      add(played, name);
      add(fromFile, folder);
      given++;
      return true;
    },
    music(folder) {
      musicFolder = folder;
      if (graph) serveMusic(graph);
    },
    sting(folder) {
      const g = graph;
      if (!g || hidden || musicLevel() <= 0 || clock() < stingUntil) return false;
      const chosen = pick(`sting:${folder}`, folder);
      if (!chosen) return false;
      const now = g.ctx.currentTime;
      const length = chosen.file.buffer.duration > 0 ? chosen.file.buffer.duration - chosen.file.offset : 1;
      playFile(g, chosen.file, g.musicBus, now + LEAD, 1, 1, 0);
      g.duck.gain.setTargetAtTime(MUSIC.duck, now, 0.12);
      g.duck.gain.setTargetAtTime(1, now + length, MUSIC.duckBack / 3);
      stingUntil = clock() + length;
      stings++;
      add(fromFile, folder);
      return true;
    },
    want(folders) {
      const now = clock();
      for (const f of folders) {
        wanted.set(f, now);
        ask(f);
      }
      pump();
    },
    filled: (folder) => filesOf(folder).length > 0,
    addFiles(folder, urls) {
      (extra[folder] ??= []).push(...urls);
      if (kept.has(folder) || wanted.has(folder)) {
        ask(folder);
        pump();
      }
    },
    tick() {
      const g = graph;
      if (!g) return;
      const now = clock();
      for (const [name, until] of holds) {
        if (now < until) continue;
        holds.delete(name);
        const v = voices.get(`hold:${name}`);
        if (v) engine.loop(v.key, v.folder, 0);
      }
      for (const v of [...voices.values()]) serve(g, v);
      serveMusic(g);
      forget();
      pump();
    },
    setVolume(value) {
      volume = value;
      keepAwake();
      if (graph) graph.master.gain.setTargetAtTime(effectsGain(volume), graph.ctx.currentTime, FOLLOW);
    },
    setMusicVolume(value) {
      musicVolume = value;
      keepAwake();
      if (graph) {
        graph.musicBus.gain.setTargetAtTime(musicLevel(), graph.ctx.currentTime, FOLLOW * 3);
        serveMusic(graph);
      }
    },
    setWorld(on) {
      if (on === worldOn) return;
      worldOn = on;
      if (graph) graph.world.gain.setTargetAtTime(on ? 1 : 0, graph.ctx.currentTime, FOLLOW);
    },
    setHidden(next) {
      if (next === hidden) return;
      hidden = next;
      // the streamed music is an element of the page: it is held still with the rest
      for (const t of [track, ...leaving]) {
        if (!t) continue;
        if (hidden) t.el.pause();
        else if (!t.going) void Promise.resolve(t.el.play()).catch(() => {});
      }
      if (!graph) return;
      if (hidden) graph.ctx.suspend().catch(() => {});
      else wake();
    },
    counts: countsNow,
    total: () => given,
    dispose() {
      const g = graph;
      graph = null;
      keepAwake();
      for (const t of [track, ...leaving]) if (t) stopTrack(t);
      track = null;
      leaving.length = 0;
      preloaded?.el.pause();
      preloaded = null;
      voices.clear();
      queue.length = 0;
      loaded.clear();
      if (g) g.ctx.close().catch(() => {});
    },
  };
  // the work of a sound played and of a tick is measured (counts().work)
  const playNow = engine.play;
  const tickNow = engine.tick;
  engine.play = (name, mix, gain, tune) => timed("play", () => playNow(name, mix, gain, tune));
  engine.tick = () => timed("tick", tickNow);
  return engine;
}
