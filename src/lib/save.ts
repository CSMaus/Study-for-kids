import { Inflate, deflateSync, strFromU8, strToU8 } from "fflate";
import { mergeAccount, mergeProgress, parseAccount, parseProgress } from "@/lessons/engine";
import type { Account, Done, Progress as Lessons } from "@/lessons/engine";
import { ACCOUNT_NAME, PROGRESS_NAME, today } from "@/lib/lessons";
import { STORE_VERSION, parseStored } from "@/lib/store";
import type { Progress, Settings, Stored } from "@/lib/store";
import pkg from "../../package.json";

/**
 * the save: what the app keeps of a child, put in one piece that a grown-up takes from one device to another (the
 * format is told in docs/KIDS-SAVE.md). everything here runs on the device: a save is built from the store, read back
 * from a text, and joined to the store, and nothing is sent anywhere. a text that is not a save of this app is
 * refused with a reason, never half-read, and never throws.
 */

export const SAVE_FORMAT = "kids-save";
export const SAVE_VERSION = 1;

/** the key under which the device keeps its random number, apart from the progress so that a reset of the progress keeps it */
export const DEVICE_KEY = "kids_device";

/** the name under which the sandbox of the child is kept in the progress, when the app keeps it; a save carries it as it finds it */
export const SANDBOX_NAME = "sandbox";

/** the longest text of a save or of a code that is read, and the most that a code may unpack to: a guard against a text that is not a save */
const MOST_TEXT = 1_000_000;
const MOST_UNPACKED = 5_000_000;

/** how many characters of the packed save one code carries: small enough for a code that a phone camera reads from a screen */
export const CHUNK = 300;

/** the mark that opens every code, so that a code is told from any other text: `KS1` is packed with no dictionary, `KS2` with the dictionary below. `KS2` is what is made now; both are read */
export const CODE_MARK_PLAIN = "KS1";
export const CODE_MARK = "KS2";
const MARKS: readonly string[] = [CODE_MARK_PLAIN, CODE_MARK];
const CODE_JOIN = "~";

/**
 * the dictionary of the packing of `KS2`: the field names and the common strings of the text of a save, which the packer
 * and the unpacker both start from, so that a name that stands in the dictionary costs a few bits and not a few bytes.
 * IT MUST NEVER BE CHANGED: a code made with it is unpacked with exactly these bytes, and one letter of difference
 * makes every code ever shown unreadable. a better dictionary is a new mark (`KS3`) with its own constant, and `KS2` keeps this one.
 * the commonest strings are at the end, nearest to the text, which the packer reaches with the shortest distance.
 */
const DICTIONARY_KS2 = strToU8(
  [
    '"splits":{"5=2+3":{"seen":1,"helped":0,"last":1,"recent":[false]},"7=3+4":{"seen":2,"helped":1,"last":2,"recent":[false,true]},"10=4+6":{"seen":3,"helped":0,"last":3,"recent":[false,false,true]}}',
    '"houses":{"addition/house/a?1":{"form":"house","seed":1,"day":"2026-12-01","examples":[]},"addition/house/b?1":{"form":"house","seed":1,"day":"2026-12-01","examples":[]},"multiplication/house/a?1":{"form":"house","seed":1,"day":"2026-12-01"},"multiplication/house/b?1":{"form":"house","seed":1,"day":"2026-12-01"},"subtraction/house/a?1":{"form":"house","seed":1}}',
    '"settings":{"lang":"ru","reducedMotion":null,"cameraTool":{"build":"pan","lesson":"rotate"}},"sandbox":{"supply":16,"blocks":[{"cell":[0,1,0],"material":"stone"},{"cell":[1,1,0],"material":"planks"},{"cell":[2,1,0],"material":"earth"}],"flowers":[[3,1]]}',
    '"facts":{"pairs-to-ten:7":{"seen":1,"helped":0,"last":1,"recent":[false]},"addition-across-ten:8+8":{"seen":3,"helped":0,"last":7,"recent":[false,false,false]},"subtraction-ten:14-8":{"seen":2,"helped":1,"last":6,"recent":[false,true]},"multiplication:2x9":{"seen":1,"helped":0,"last":3,"recent":[false]},"house-mult-a:p1:2x5":{"seen":1,"helped":0,"last":8,"recent":[false]},"house-mult-b:p1:3x4:g0":{"seen":1,"helped":0,"last":9,"recent":[false]},"house-add-a:p1:":{"seen":1,"helped":0,"last":1,"recent":[false]},"house-sub-b:p1:":{"seen":1,"helped":0,"last":1,"recent":[false]}',
    '"examples":[{"key":"pair:7","hinted":false},{"key":"add:8+8","hinted":false},{"key":"sub:14-8","hinted":true},{"key":"on2:2x9","hinted":false},{"key":"on3:3x5","hinted":false},{"key":"on5:4x5","hinted":false}]',
    '"done":{"addition/lesson?1":{"form":"lesson","seed":1,"day":"2026-12-01","examples":[]},"subtraction/lesson?1":{"form":"lesson","seed":1,"day":"2026-12-01","examples":[]},"multiplication/lesson?1":{"form":"lesson","seed":1,"day":"2026-12-01","examples":[]}}',
    '"tally":{"version":1,"lessons":9,"facts":{},"splits":{}}',
    '{"format":"kids-save","version":1,"app":"0.1.0","exported":"2026-12-17","device":"0123456789abcdef","study":{',
    '"world":{"houses":{},"settings":{"lang":null,"reducedMotion":null}},"sum":"',
  ].join(""),
);

/** the study of the child: the lessons finished, with the examples and the marks of the hint, and the account of examples */
export type Study = { readonly done: Readonly<Record<string, Done>>; readonly tally: Account };

/** the world of the child: the houses built, the settings, and the sandbox when the app keeps one */
export type World = { readonly houses: Readonly<Record<string, Done>>; readonly settings: Settings; readonly sandbox?: Readonly<Record<string, unknown>> };

export type Save = {
  readonly format: typeof SAVE_FORMAT;
  readonly version: number;
  /** the version of the app that made it */
  readonly app: string;
  /** the day it was made, year-month-day; null for a record of an older kind that has no day */
  readonly exported: string | null;
  /** a random number of the device that made it: no name, no mail, nothing of the child */
  readonly device: string;
  readonly study: Study;
  readonly world: World;
  /** the checksum of the rest, as eight hex digits */
  readonly sum: string;
};

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

// ---------------------------------------------------------------------------------------------------- the checksum

const TABLE = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table.push(c >>> 0);
  }
  return table;
})();

/** the CRC-32 of a text as eight hex digits: it catches a text that was cut, mistyped or mixed, and is no protection against a hand that means to change it */
export function checksum(text: string): string {
  let c = 0xffffffff;
  for (const byte of strToU8(text)) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}

/** the part of a save that the checksum covers, in the one order of its fields */
const body = (save: Omit<Save, "sum">): string =>
  JSON.stringify({ format: save.format, version: save.version, app: save.app, exported: save.exported, device: save.device, study: save.study, world: save.world });

// ---------------------------------------------------------------------------------------------------- what the device holds

/** the number of the device: made once from the browser's own source and kept; a browser that keeps nothing gives a new one every time */
export function deviceId(): string {
  try {
    const kept = window.localStorage.getItem(DEVICE_KEY);
    if (kept && /^[0-9a-f]{16}$/.test(kept)) return kept;
  } catch {
    // no storage: a number for this save alone
  }
  const bytes = window.crypto.getRandomValues(new Uint8Array(8));
  const id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  try {
    window.localStorage.setItem(DEVICE_KEY, id);
  } catch {
    // no storage: the number is not kept
  }
  return id;
}

/** the finished lessons and the finished houses of a record of lessons, told apart */
function splitDone(done: Readonly<Record<string, Done>>): { lessons: Record<string, Done>; houses: Record<string, Done> } {
  const lessons: Record<string, Done> = {};
  const houses: Record<string, Done> = {};
  for (const [key, value] of Object.entries(done)) (value.form === "house" ? houses : lessons)[key] = value;
  return { lessons, houses };
}

/** the save of what a store holds: only what is finished (a lesson begun and left is not carried), and the settings */
export function buildSave(stored: Stored, device: string = deviceId(), day: string = today()): Save {
  const { lessons, houses } = splitDone(parseProgress(stored.progress[PROGRESS_NAME]).done);
  const sandbox = stored.progress[SANDBOX_NAME];
  const base: Omit<Save, "sum"> = {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    app: pkg.version,
    exported: day,
    device,
    study: { done: lessons, tally: parseAccount(stored.progress[ACCOUNT_NAME]) },
    world: { houses, settings: stored.settings, ...(isRecord(sandbox) ? { sandbox } : {}) },
  };
  return { ...base, sum: checksum(body(base)) };
}

/** how many lessons and houses a save holds, or a store holds */
export type Counts = { readonly lessons: number; readonly houses: number };

export const countsOfSave = (save: Save): Counts => ({ lessons: Object.keys(save.study.done).length, houses: Object.keys(save.world.houses).length });

export function countsOfStore(stored: Stored): Counts {
  const { lessons, houses } = splitDone(parseProgress(stored.progress[PROGRESS_NAME]).done);
  return { lessons: Object.keys(lessons).length, houses: Object.keys(houses).length };
}

// ---------------------------------------------------------------------------------------------------- the file and the codes

/** the text of the file of a save */
export const saveText = (save: Save): string => JSON.stringify(save, null, 2);

/** the name of the file: it has the day of the save in it */
export const saveFileName = (save: Save): string => `kids-save-${save.exported ?? today()}.json`;

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

/**
 * how many characters of the packed save a single code may carry: a save that fits is one code, which can then be a
 * link to the app (the link adds about eighty characters, and the code stays one a phone reads from a screen). a
 * longer save is cut into pieces of `CHUNK`
 */
export const SINGLE = 600;

/** the codes of a save, in order: each says which of how many it is and which save it belongs to, so that they are put together in any order */
function codesOf(mark: string, packed: string): string[] {
  const id = checksum(packed);
  if (packed.length <= SINGLE) return [[mark, id, 1, 1, packed].join(CODE_JOIN)];
  const count = Math.ceil(packed.length / CHUNK);
  return Array.from({ length: count }, (_, i) => [mark, id, i + 1, count, packed.slice(i * CHUNK, (i + 1) * CHUNK)].join(CODE_JOIN));
}

/**
 * the codes of a save, in order: each says which of how many it is and which save it belongs to, so that they are put
 * together in any order. they are packed with the dictionary (`KS2`), and the codes are read back at once, by `read`: if
 * what comes back is not the very text of the save, or the reading refuses, the codes are made the plain way (`KS1`),
 * which needs no dictionary, so that a code that is shown is always one that reads
 */
export function toCodes(save: Save, read: (text: string) => Read = readSave): string[] {
  const text = JSON.stringify(save);
  const dense = codesOf(CODE_MARK, toBase64(deflateSync(strToU8(text), { level: 9, dictionary: DICTIONARY_KS2 })));
  try {
    const back = read(dense.join("\n"));
    if (back.kind === "ok" && JSON.stringify(back.save) === text) return dense;
  } catch {
    // the plain way below
  }
  return codesOf(CODE_MARK_PLAIN, toBase64(deflateSync(strToU8(text), { level: 9 })));
}

/** the length of the packed text of a save, as a code of one piece or all the pieces would carry it: for a measure of the packing (`dictionary`: `KS2`, otherwise `KS1`) */
export function packedLength(save: Save, dictionary: boolean): number {
  const bytes = deflateSync(strToU8(JSON.stringify(save)), { level: 9, ...(dictionary ? { dictionary: DICTIONARY_KS2 } : {}) });
  return toBase64(bytes).length;
}

/** the address of the page of the save with a whole save in it after the `#`, which the browser never sends to a server; `origin` and `base` are the site's own (`location.origin` and the base of the build) */
export const saveLink = (code: string, origin: string, base: string): string => `${origin}${base.endsWith("/") ? base : `${base}/`}save#${code}`;

// ---------------------------------------------------------------------------------------------------- reading

/** why a text is not taken: it is no save, or it is a save that is broken or of another app, or one that is from a version this app does not know */
export type Read =
  | { readonly kind: "ok"; readonly save: Save }
  | { readonly kind: "missing"; readonly have: number; readonly total: number }
  | { readonly kind: "refused" };

const REFUSED: Read = { kind: "refused" };

/** a record of the earlier kind: the raw record the browser keeps (settings and progress), which has no format, no day and no checksum */
function fromBrowserRecord(raw: Record<string, unknown>): Save | null {
  const stored = parseStored(JSON.stringify(raw));
  const { lessons, houses } = splitDone(parseProgress(stored.progress[PROGRESS_NAME]).done);
  const sandbox = stored.progress[SANDBOX_NAME];
  return {
    format: SAVE_FORMAT,
    version: 0,
    app: "",
    exported: null,
    device: "",
    study: { done: lessons, tally: parseAccount(stored.progress[ACCOUNT_NAME]) },
    world: { houses, settings: stored.settings, ...(isRecord(sandbox) ? { sandbox } : {}) },
    sum: "",
  };
}

/** a save of this format from a parsed value, checked by its checksum and put right field by field; null when it is not one */
function fromObject(raw: unknown): Save | null {
  if (!isRecord(raw)) return null;
  // the record the browser keeps has a version but no format: it is read as the oldest kind
  if (raw.format === undefined) return raw.version === STORE_VERSION && isRecord(raw.progress) ? fromBrowserRecord(raw) : null;
  if (raw.format !== SAVE_FORMAT || typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1 || raw.version > SAVE_VERSION) return null;
  if (typeof raw.app !== "string" || raw.app.length > 32 || typeof raw.device !== "string" || raw.device.length > 64) return null;
  if (raw.exported !== null && !isDay(raw.exported)) return null;
  if (!isRecord(raw.study) || !isRecord(raw.world) || typeof raw.sum !== "string") return null;
  const claimed = { format: raw.format, version: raw.version, app: raw.app, exported: raw.exported, device: raw.device, study: raw.study, world: raw.world };
  if (checksum(JSON.stringify(claimed)) !== raw.sum) return null;
  const done = parseProgress({ version: 1, open: {}, done: raw.study.done }).done;
  const houses = parseProgress({ version: 1, open: {}, done: raw.world.houses }).done;
  const settings = parseStored(JSON.stringify({ version: STORE_VERSION, settings: raw.world.settings, progress: {} })).settings;
  const sandbox = raw.world.sandbox;
  return {
    format: SAVE_FORMAT,
    version: raw.version,
    app: raw.app,
    exported: raw.exported,
    device: raw.device,
    study: { done: splitDone(done).lessons, tally: parseAccount(raw.study.tally) },
    world: { houses: splitDone(houses).houses, settings, ...(isRecord(sandbox) ? { sandbox } : {}) },
    sum: raw.sum,
  };
}

function fromJson(text: string): Read {
  try {
    const save = fromObject(JSON.parse(text));
    return save ? { kind: "ok", save } : REFUSED;
  } catch {
    return REFUSED;
  }
}

/** the text a packed save unpacks to; throws when it is not packed or unpacks to more than is allowed */
function unpack(packed: string, dictionary?: Uint8Array): string {
  const parts: Uint8Array[] = [];
  let total = 0;
  const inflate = new Inflate(dictionary ? { dictionary } : {}, (chunk) => {
    total += chunk.length;
    if (total > MOST_UNPACKED) throw new Error("too long");
    parts.push(chunk);
  });
  inflate.push(fromBase64(packed), true);
  const whole = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return strFromU8(whole);
}

type Piece = { readonly mark: string; readonly id: string; readonly n: number; readonly m: number; readonly payload: string };

function pieceOf(token: string): Piece | null {
  const [mark, id, n, m, payload, ...rest] = token.split(CODE_JOIN);
  if (!MARKS.includes(mark) || rest.length > 0 || payload === undefined || !/^[0-9a-f]{8}$/.test(id) || !/^\d{1,3}$/.test(n) || !/^\d{1,3}$/.test(m)) return null;
  if (!/^[A-Za-z0-9+/=]*$/.test(payload) || Number(n) < 1 || Number(n) > Number(m)) return null;
  return { mark, id, n: Number(n), m: Number(m), payload };
}

/** the save in the codes of a text, put together in any order; fewer than all gives how many there are of how many */
function fromCodes(tokens: readonly string[]): Read {
  const pieces: Piece[] = [];
  for (const token of tokens) {
    const piece = pieceOf(token);
    if (!piece) return REFUSED;
    pieces.push(piece);
  }
  const first = pieces[0];
  // the pieces of one save are all of one mark: a mix of `KS1` and `KS2` is not one save
  if (pieces.some((p) => p.id !== first.id || p.m !== first.m || p.mark !== first.mark)) return REFUSED;
  const byNumber = new Map<number, string>();
  for (const piece of pieces) {
    if (byNumber.has(piece.n) && byNumber.get(piece.n) !== piece.payload) return REFUSED;
    byNumber.set(piece.n, piece.payload);
  }
  if (byNumber.size < first.m) return { kind: "missing", have: byNumber.size, total: first.m };
  const packed = Array.from({ length: first.m }, (_, i) => byNumber.get(i + 1) ?? "").join("");
  if (checksum(packed) !== first.id) return REFUSED;
  try {
    return fromJson(unpack(packed, first.mark === CODE_MARK ? DICTIONARY_KS2 : undefined));
  } catch {
    return REFUSED;
  }
}

/**
 * a save from a text: the text of a file (one JSON document), or one or more codes in any order, separated by blanks.
 * a text that is neither, a file that was changed, cut, or made by another app, and a save of a version this app does not
 * know are refused; a part of the codes is told as missing
 */
export function readSave(text: string): Read {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (trimmed.length === 0 || trimmed.length > MOST_TEXT) return REFUSED;
  if (trimmed.startsWith("{")) return fromJson(trimmed);
  // a code that is a link (what a code of one piece shows on the screen) gives the code after its `#`
  const tokens = trimmed.replace(/\S*#(KS[12]~\S+)/g, "$1").split(/\s+/);
  return tokens.every((t) => MARKS.some((mark) => t.startsWith(mark + CODE_JOIN))) ? fromCodes(tokens) : REFUSED;
}

// ---------------------------------------------------------------------------------------------------- putting a save on the device

/** what a write to the store takes: all the progress and the settings, as they are to be */
export type Result = { readonly progress: Progress; readonly settings: Settings };

const lessonsOf = (save: Save): Lessons => ({ version: 1, open: {}, done: { ...save.study.done, ...save.world.houses } });

/** a save put with what the device has, nothing lost from either: what is finished stays finished (the later day stands), a counter takes the greater value, the houses add up, and the settings of the device stand where it has them */
export function mergeSave(stored: Stored, save: Save): Result {
  const progress: Progress = {
    ...stored.progress,
    [PROGRESS_NAME]: mergeProgress(parseProgress(stored.progress[PROGRESS_NAME]), lessonsOf(save)),
    [ACCOUNT_NAME]: mergeAccount(parseAccount(stored.progress[ACCOUNT_NAME]), save.study.tally),
  };
  if (save.world.sandbox && !isRecord(stored.progress[SANDBOX_NAME])) progress[SANDBOX_NAME] = save.world.sandbox;
  const mine = stored.settings;
  const theirs = save.world.settings;
  const cameraTool = { ...theirs.cameraTool, ...mine.cameraTool };
  return {
    progress,
    settings: { lang: mine.lang ?? theirs.lang, reducedMotion: mine.reducedMotion ?? theirs.reducedMotion, ...(Object.keys(cameraTool).length > 0 ? { cameraTool } : {}) },
  };
}

/** the device given the save whole: the lessons, the houses, the account, the sandbox and the settings are the save's; what the save does not carry (the homework handed out) stays */
export function replaceSave(stored: Stored, save: Save): Result {
  const progress: Progress = { ...stored.progress, [PROGRESS_NAME]: lessonsOf(save), [ACCOUNT_NAME]: save.study.tally };
  delete progress[SANDBOX_NAME];
  if (save.world.sandbox) progress[SANDBOX_NAME] = save.world.sandbox;
  return { progress, settings: save.world.settings };
}
