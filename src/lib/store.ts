import { create } from "zustand";
import { isCameraTool, type CameraTool, type ToolScreen } from "@/world/cameraMove";

/**
 * what the app keeps of the reader, in the reader's browser and nowhere else: the settings and the progress,
 * under one key and one number of version. a record of another version, a broken one, or a browser that gives
 * no storage read as an empty record, so a page never fails on what it finds there.
 */

export const STORE_KEY = "kids_state";
export const STORE_VERSION = 1;

export type Settings = {
  /** the language the reader chose; null until one is chosen, then the browser's language decides */
  lang: string | null;
  /** less motion, asked for in the settings; null follows the system's own setting */
  reducedMotion: boolean | null;
  /** the tool of the camera the child chose, for the screens that are built on (the sandbox and the village) and for those that hold a lesson (the lesson and the house); a screen the child has not chosen on is not here, and its own default stands */
  cameraTool?: Partial<Record<ToolScreen, CameraTool>>;
};

/** what the lessons and houses keep, by the name each gives its own record; the engine decides the shape inside */
export type Progress = Record<string, unknown>;

export type Stored = { version: typeof STORE_VERSION; settings: Settings; progress: Progress };

export const EMPTY_SETTINGS: Settings = { lang: null, reducedMotion: null };

export function emptyStored(): Stored {
  return { version: STORE_VERSION, settings: { ...EMPTY_SETTINGS }, progress: {} };
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** the record a text holds, with every field that is not as expected put back to its empty value; never throws */
export function parseStored(raw: string | null): Stored {
  if (!raw) return emptyStored();
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return emptyStored();
  }
  if (!isRecord(data) || data.version !== STORE_VERSION) return emptyStored();
  const settings = isRecord(data.settings) ? data.settings : {};
  const chosen = isRecord(settings.cameraTool) ? settings.cameraTool : {};
  const cameraTool: NonNullable<Settings["cameraTool"]> = {};
  if (isCameraTool(chosen.build)) cameraTool.build = chosen.build;
  if (isCameraTool(chosen.lesson)) cameraTool.lesson = chosen.lesson;
  return {
    version: STORE_VERSION,
    settings: {
      lang: typeof settings.lang === "string" && settings.lang ? settings.lang : null,
      reducedMotion: typeof settings.reducedMotion === "boolean" ? settings.reducedMotion : null,
      ...(Object.keys(cameraTool).length > 0 ? { cameraTool } : {}),
    },
    progress: isRecord(data.progress) ? { ...data.progress } : {},
  };
}

/** the record in the browser; empty when there is none, or the browser refuses storage */
export function loadStored(): Stored {
  try {
    return parseStored(window.localStorage.getItem(STORE_KEY));
  } catch {
    return emptyStored();
  }
}

/** writes the record; false when the browser refuses, and the visit goes on with what is in memory */
export function saveStored(stored: Stored): boolean {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

/**
 * how a record kept under one name joins another of the same name: the record already in the browser (`stored`) and
 * the one in this tab (`mine`). what the progress keeps only grows, so a join keeps everything of both; the engine
 * says how for each of its records (lib/lessons.ts), and a name with no join is taken from `mine`.
 */
export type Join = (stored: unknown, mine: unknown) => unknown;

const joins = new Map<string, Join>();

/** says how the record kept under `name` joins another; a later call for the same name replaces the first */
export function registerJoin(name: string, join: Join): void {
  joins.set(name, join);
}

/** the progress in the browser and the progress of this tab as one: every name of either, joined where both have it */
export function joinProgress(stored: Progress, mine: Progress): Progress {
  const out: Progress = { ...stored };
  for (const [name, value] of Object.entries(mine)) {
    const join = joins.get(name);
    out[name] = join && name in stored ? join(stored[name], value) : value;
  }
  return out;
}

/**
 * writes the record. two tabs on one device share the browser's record and each holds its own copy in memory, so
 * a write first reads the record that is in the browser now and joins the progress of this tab to it: a tab that has
 * been open for long never writes over what the other one kept. `replace` is the one write that is not a growth, the
 * reset of all progress, which takes the progress as it is.
 */
const keep = (state: Stored, replace = false): Progress => {
  const progress = replace ? state.progress : joinProgress(loadStored().progress, state.progress);
  saveStored({ version: STORE_VERSION, settings: state.settings, progress });
  return progress;
};

type State = Stored & {
  setLang: (lang: string | null) => void;
  setReducedMotion: (value: boolean | null) => void;
  /** keeps the tool of the camera the child chose for a kind of screen */
  setCameraTool: (screen: ToolScreen, tool: CameraTool) => void;
  /** keeps the record of one lesson or house under its name, joined to what the browser holds under it */
  setProgress: (name: string, value: unknown) => void;
  /** drops all progress and keeps the settings */
  resetProgress: () => void;
  /** takes the whole record as it is given, progress and settings, and keeps it: a save loaded on this device (lib/save.ts has joined it already, or means it to replace); false when the browser refuses to keep it */
  restore: (progress: Progress, settings: Settings) => boolean;
};

export const useStore = create<State>()((set, get) => ({
  ...loadStored(),
  setLang: (lang) => {
    set({ settings: { ...get().settings, lang } });
    set({ progress: keep(get()) });
  },
  setReducedMotion: (reducedMotion) => {
    set({ settings: { ...get().settings, reducedMotion } });
    set({ progress: keep(get()) });
  },
  setCameraTool: (screen, tool) => {
    const settings = get().settings;
    set({ settings: { ...settings, cameraTool: { ...settings.cameraTool, [screen]: tool } } });
    set({ progress: keep(get()) });
  },
  setProgress: (name, value) => {
    set({ progress: { ...get().progress, [name]: value } });
    set({ progress: keep(get()) });
  },
  resetProgress: () => {
    set({ progress: {} });
    keep(get(), true);
  },
  restore: (progress, settings) => {
    set({ progress, settings });
    return saveStored({ version: STORE_VERSION, settings, progress });
  },
}));

/**
 * what another tab wrote: the settings as it has them, and the progress joined to this tab's own (the other tab's
 * record wins where the two cannot both stand). an empty progress is a reset in the other tab, or a browser cleared,
 * and is taken as it is.
 */
export function takeStored(incoming: Stored): void {
  const { progress } = useStore.getState();
  const reset = Object.keys(incoming.progress).length === 0;
  useStore.setState({ settings: incoming.settings, progress: reset ? {} : joinProgress(progress, incoming.progress) });
}

// the other tab's write arrives here: the record is taken up at once, so what this tab writes next is written over it, never instead of it
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== null && event.key !== STORE_KEY) return;
    takeStored(parseStored(event.key === null ? null : event.newValue));
  });
}
