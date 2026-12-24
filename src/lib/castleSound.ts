import { SOUNDS, effectsGain, type SoundLayer, type SoundMix, type SoundTune } from "@/game/sounds";

/**
 * the sounds of the game made by the browser (docs/story-pack-k2-cas-fix/23-WORLD-SOUND.md): every sound is put together here from the layers its entry of data names (src/game/sounds.json),
 * a tone or a noise with a soft beginning and a fading end, so nothing clicks. a sound may also name recorded files (`files`, under public/sounds/): they are loaded after the first press,
 * and once one is loaded it is played instead of the layers; a missing file only leaves the layers. which event asks for which sound is the table's (src/game/sounds.ts); this file only
 * plays a sound by its name. a browser lets a page sound only after a press, so nothing is made until `allow` is called (the press "play"). the sounds of the world are silent while the
 * world stands (`setWorld(false)`: a pause) and all of it is silent in a hidden tab; the loudness is the setting's, and at zero nothing is played at all.
 *
 * every asking is counted, heard or not, so a check sees that a sound was called without hearing it: `called` by the name of the sound, `played` when it was really given to the browser,
 * `silent` by the reason when it was not.
 */

/** why a sound that was asked for was not played */
export type Silence = "locked" | "volume" | "hidden" | "paused" | "gap" | "none";

export type SoundCounts = {
  called: Record<string, number>;
  played: Record<string, number>;
  silent: Record<string, number>;
  /** the state of the browser's own sound: "none" before the first press, then "running" or "suspended" */
  context: string;
  volume: number;
  world: boolean;
};

export type SoundEngine = {
  /** the player has pressed: the browser's sound is made, or woken */
  allow(): void;
  /** plays a sound by its name; `gain` makes this one playing louder or softer, `tune` sets its pitch and where it is heard. the answer is whether it was given to the browser */
  play(name: string, mix: SoundMix, gain?: number, tune?: SoundTune): boolean;
  /** the setting of the loudness of the effects, 0 to 1; it acts at once */
  setVolume(value: number): void;
  /** whether the world is heard (not under a pause) */
  setWorld(on: boolean): void;
  /** the tab is hidden: everything is silent until it is shown again */
  setHidden(hidden: boolean): void;
  counts(): SoundCounts;
  /** how many sounds were given to the browser since the engine was made */
  total(): number;
  dispose(): void;
};

/** the shortest rise of a layer, so that no layer begins with a click, and the level a layer fades to */
const SOFT_ATTACK = 0.004;
const FLOOR = 0.0001;
/** how soon after it is asked for a sound begins, how fast the loudness follows the setting and the pause, in seconds */
const LEAD = 0.012;
const FOLLOW = 0.03;
const NOISE_SECONDS = 1;
/** the short room of echo (a layer's `verb`): the noise fading over this long, made once when a sound first asks for it */
const ROOM_SECONDS = 0.9;
const ROOM_FADE = 3;

type Graph = { ctx: AudioContext; master: GainNode; world: GainNode; menu: GainNode; noise: AudioBuffer; rooms?: Map<AudioNode, ConvolverNode> };

/** where the recorded files of the sounds are served from: public/sounds/ of the site */
export function soundFileUrl(file: string): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? "/";
  return `${base.endsWith("/") ? base : `${base}/`}sounds/${file}`;
}

function contextClass(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function createSoundEngine(first: { volume: number; random?: () => number }): SoundEngine {
  const random = first.random ?? Math.random;
  let volume = first.volume;
  let worldOn = true;
  let hidden = false;
  let graph: Graph | null = null;
  let given = 0;
  const called: Record<string, number> = {};
  const played: Record<string, number> = {};
  const silent: Record<string, number> = {};
  const last = new Map<string, number>();
  /** the recorded files that are loaded, by their path, and the file each sound played last */
  const buffers = new Map<string, AudioBuffer>();
  const lastFile = new Map<string, string>();
  let loading = false;
  const add = (into: Record<string, number>, name: string) => {
    into[name] = (into[name] ?? 0) + 1;
  };

  const make = (): Graph | null => {
    const Ctx = contextClass();
    if (!Ctx) return null;
    try {
      const ctx = new Ctx();
      const master = ctx.createGain();
      master.gain.value = effectsGain(volume);
      master.connect(ctx.destination);
      const world = ctx.createGain();
      world.gain.value = worldOn ? 1 : 0;
      world.connect(master);
      const menu = ctx.createGain();
      menu.connect(master);
      const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * NOISE_SECONDS), ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
      return { ctx, master, world, menu, noise };
    } catch {
      return null;
    }
  };

  /** loads every recorded file the table names, once, after the first press (a browser decodes sound only with its sound made); one that fails is left out quietly */
  const loadFiles = (g: Graph) => {
    if (loading || typeof fetch !== "function" || typeof g.ctx.decodeAudioData !== "function") return;
    loading = true;
    const files = new Set<string>();
    for (const spec of Object.values(SOUNDS)) for (const f of spec.files ?? []) files.add(f);
    for (const file of files) {
      fetch(soundFileUrl(file))
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((data) => (data ? g.ctx.decodeAudioData(data) : null))
        .then((buffer) => {
          if (buffer) buffers.set(file, buffer);
        })
        .catch(() => {});
    }
  };

  /** one recorded file played: at the pitch of this playing, as loud as asked, where it is heard */
  const playFile = (g: Graph, buffer: AudioBuffer, out: AudioNode, t0: number, rate: number, level: number, pan: number) => {
    const source = g.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const loud = g.ctx.createGain();
    loud.gain.value = level;
    source.connect(loud);
    const extra: AudioNode[] = [];
    const side = Math.max(-1, Math.min(1, pan));
    if (side !== 0 && typeof g.ctx.createStereoPanner === "function") {
      const panner = g.ctx.createStereoPanner();
      panner.pan.value = side;
      loud.connect(panner);
      panner.connect(out);
      extra.push(panner);
    } else loud.connect(out);
    source.start(t0);
    source.onended = () => {
      source.disconnect();
      loud.disconnect();
      for (const node of extra) node.disconnect();
    };
  };

  /** the loaded file a sound plays now: one at random, not the one it played last when it has more */
  const fileOf = (name: string, files: readonly string[] | undefined): AudioBuffer | null => {
    const ready = (files ?? []).filter((f) => buffers.has(f));
    if (!ready.length) return null;
    const others = ready.length > 1 ? ready.filter((f) => f !== lastFile.get(name)) : ready;
    const file = others[Math.min(others.length - 1, Math.floor(random() * others.length))];
    lastFile.set(name, file);
    return buffers.get(file) ?? null;
  };

  const wake = () => {
    if (!graph || hidden || graph.ctx.state !== "suspended") return;
    graph.ctx.resume().catch(() => {});
  };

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
    const side = Math.max(-1, Math.min(1, (l.pan ?? 0) + pan));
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

  return {
    allow() {
      graph ??= make();
      if (graph) loadFiles(graph);
      wake();
    },
    play(name, mix, gain = 1, tune = {}) {
      const spec = SOUNDS[name];
      if (!spec) return false;
      add(called, name);
      const why: Silence | null = !graph ? (contextClass() ? "locked" : "none") : effectsGain(volume) <= 0 ? "volume" : hidden ? "hidden" : mix === "world" && !worldOn ? "paused" : null;
      if (why || !graph) {
        add(silent, why ?? "none");
        return false;
      }
      const now = graph.ctx.currentTime;
      const before = last.get(name);
      if (before !== undefined && (now - before) * 1000 < spec.gapMs) {
        add(silent, "gap");
        return false;
      }
      last.set(name, now);
      wake();
      const rate = (1 + (random() * 2 - 1) * spec.spread) * (tune.rate ?? 1);
      const out = mix === "world" ? graph.world : graph.menu;
      try {
        const recorded = fileOf(name, spec.files);
        if (recorded) playFile(graph, recorded, out, now + LEAD, rate, spec.gain * gain * (spec.fileGain ?? 1), tune.pan ?? 0);
        else for (const l of spec.layers) layer(graph, l, out, now + LEAD, rate, spec.gain * gain, tune.pan ?? 0);
      } catch {
        add(silent, "none");
        return false;
      }
      add(played, name);
      given++;
      return true;
    },
    setVolume(value) {
      volume = value;
      if (graph) graph.master.gain.setTargetAtTime(effectsGain(volume), graph.ctx.currentTime, FOLLOW);
    },
    setWorld(on) {
      if (on === worldOn) return;
      worldOn = on;
      if (graph) graph.world.gain.setTargetAtTime(on ? 1 : 0, graph.ctx.currentTime, FOLLOW);
    },
    setHidden(next) {
      if (next === hidden) return;
      hidden = next;
      if (!graph) return;
      if (hidden) graph.ctx.suspend().catch(() => {});
      else wake();
    },
    counts: () => ({ called: { ...called }, played: { ...played }, silent: { ...silent }, context: graph ? graph.ctx.state : "none", volume, world: worldOn }),
    total: () => given,
    dispose() {
      const g = graph;
      graph = null;
      if (g) g.ctx.close().catch(() => {});
    },
  };
}
