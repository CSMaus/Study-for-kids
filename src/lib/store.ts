import { create } from "zustand";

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
  return {
    version: STORE_VERSION,
    settings: {
      lang: typeof settings.lang === "string" && settings.lang ? settings.lang : null,
      reducedMotion: typeof settings.reducedMotion === "boolean" ? settings.reducedMotion : null,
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

type State = Stored & {
  setLang: (lang: string | null) => void;
  setReducedMotion: (value: boolean | null) => void;
  /** keeps the record of one lesson or house under its name */
  setProgress: (name: string, value: unknown) => void;
  /** drops all progress and keeps the settings */
  resetProgress: () => void;
};

const keep = (state: Stored) => {
  saveStored({ version: STORE_VERSION, settings: state.settings, progress: state.progress });
};

export const useStore = create<State>()((set, get) => ({
  ...loadStored(),
  setLang: (lang) => {
    set({ settings: { ...get().settings, lang } });
    keep(get());
  },
  setReducedMotion: (reducedMotion) => {
    set({ settings: { ...get().settings, reducedMotion } });
    keep(get());
  },
  setProgress: (name, value) => {
    set({ progress: { ...get().progress, [name]: value } });
    keep(get());
  },
  resetProgress: () => {
    set({ progress: {} });
    keep(get());
  },
}));
