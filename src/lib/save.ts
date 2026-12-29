import { Inflate, deflateSync, strFromU8, strToU8 } from "fflate";
import { joinRecords, replaceRecord } from "@/castle/state/join";
import { STAGE_IDS } from "@/castle/ids";
import { castleOf, isEmptyCastle, isNewerRecord, parseCastle } from "@/castle/state/shape";
import type { CastleState } from "@/castle/types";
import { mergeAccount, mergeProgress, parseAccount, parseProgress } from "@/lessons/engine";
import type { Account, Done, Progress as Lessons } from "@/lessons/engine";
import { PLOT_SPECS } from "@/lib/build/ground";
import { BUILD_FIELD, hasBuild, isNewerBuild, joinSaved } from "@/lib/build/record";
import { CASTLE_NAME } from "@/lib/castle";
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

/** the mark that opens every code, so that a code is told from any other text: `KS1` is packed with no dictionary, `KS2` with the dictionary below. `KS3` is what is made now (below), `KS2` when `KS3` cannot be made to read back; all are read */
export const CODE_MARK_PLAIN = "KS1";
export const CODE_MARK = "KS2";
/** `KS3`: the save written in binary by position (not as JSON text), packed again when that is shorter; always of one piece */
export const CODE_MARK_BINARY = "KS3";
const MARKS: readonly string[] = [CODE_MARK_PLAIN, CODE_MARK, CODE_MARK_BINARY];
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

/**
 * the world of the child: the houses built, the settings, the sandbox when the app keeps one, and the castle when anything of it is built. the castle is a field of its own with its own number of
 * version, and the file's version stays 1: a file with no castle is read as before, and an older app that meets one reads the rest and lets it go (the checksum covers the field as it stands).
 */
export type World = { readonly houses: Readonly<Record<string, Done>>; readonly settings: Settings; readonly sandbox?: Readonly<Record<string, unknown>>; readonly castle?: CastleState };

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

/**
 * the castle that a save of this device carries: always, the empty one too (a file of a child who never built says "no castle", and Replace all then takes the castle off the device that
 * loads it). a record of a later version cannot be said in this app's words, so then the file says nothing of the castle, as a file of an older kind does.
 */
const castleOfDevice = (raw: unknown): { castle?: CastleState } => (isNewerRecord(raw) ? {} : { castle: castleOf(raw) });

/** the saves read from a source that has a castle field this app cannot read (another version, or broken): the field is not in the save, and the summary says it was there */
const castleUnreadIn = new WeakSet<Save>();

/** whether the source of the save had a castle that this app cannot read; its castle is then not in the save, and the castle of the device is left as it is */
export const castleUnread = (save: Save): boolean => castleUnreadIn.has(save);

/**
 * the castle that a save carries from a source's field: none when the field is not there (the source says nothing: a file of an older kind), the state when it reads, even the empty one, and none
 * with a mark when the field is there and cannot be read. "no field" only means that the source is silent about the castle
 */
function castleFrom(raw: unknown): { castle?: CastleState; unread?: true } {
  if (raw === undefined) return {};
  const castle = parseCastle(raw);
  return castle ? { castle } : { unread: true };
}

function markUnread(save: Save, from: { unread?: true }): Save {
  if (from.unread) castleUnreadIn.add(save);
  return save;
}

/** what a save says of its castle, for the summary before a load: nothing, a castle that cannot be read, or one with so many stages of all built */
export type CastleSummary = { readonly kind: "none" } | { readonly kind: "unread" } | { readonly kind: "has"; readonly built: number; readonly total: number };

export function castleSummary(save: Save): CastleSummary {
  if (save.world.castle) return { kind: "has", built: save.world.castle.built.length, total: STAGE_IDS.length };
  return castleUnread(save) ? { kind: "unread" } : { kind: "none" };
}

/** whether the castle in a progress is of a later version than this app reads: a load does not touch it, and a save made of it has no castle */
export const castleNewerIn = (progress: Progress): boolean => isNewerRecord(progress[CASTLE_NAME]);

/** the save of what a store holds: only what is finished (a lesson begun and left is not carried), the settings, and the castle */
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
    world: { houses, settings: stored.settings, ...(isRecord(sandbox) ? { sandbox } : {}), ...castleOfDevice(stored.progress[CASTLE_NAME]) },
  };
  return { ...base, sum: checksum(body(base)) };
}

/**
 * the same save without its castle, with the checksum of what is left. the codes (`KS3` and the others that are shown) carry no castle: `KS3` has no place for it and its table of names must not change,
 * so the castle goes by the file alone. a code is made of this and reads back as this, which has no castle, so a load by a code never touches the castle of the device.
 */
export function withoutCastle(save: Save): Save {
  if (!save.world.castle) return save;
  const { houses, settings, sandbox } = save.world;
  const base: Omit<Save, "sum"> = { ...save, world: { houses, settings, ...(sandbox ? { sandbox } : {}) } };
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
export function toCodes(given: Save, read: (text: string) => Read = readSave): string[] {
  // no code carries a castle (`withoutCastle`): a code that said "no castle" would take the castle off the device that reads it
  const text = JSON.stringify(withoutCastle(given));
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
  const bytes = deflateSync(strToU8(JSON.stringify(withoutCastle(save))), { level: 9, ...(dictionary ? { dictionary: DICTIONARY_KS2 } : {}) });
  return toBase64(bytes).length;
}

/** the address of the page of the save with a whole save in it after the `#`, which the browser never sends to a server; `origin` and `base` are the site's own (`location.origin` and the base of the build) */
export const saveLink = (code: string, origin: string, base: string): string => `${origin}${base.endsWith("/") ? base : `${base}/`}save#${code}`;

// ---------------------------------------------------------------------------------------------------- the binary code (KS3)

/**
 * the names that `KS3` writes as a number: the lessons and the houses by their occasion, and the beginnings of the
 * names of examples and of facts of the account (up to and with the first colon). a name that starts with one of them is
 * written as its number and the rest of the name; a name that starts with none is written whole. THE TABLE MUST NEVER BE
 * CHANGED OR REORDERED: a code that was shown is read with these very places, and a number that means another name reads
 * another save (it is caught by the checksum, but the code is lost). a name the app adds later is written whole until a
 * new mark (`KS4`) brings a longer table; `KS3` keeps this one. a test holds that the table covers what the app has now.
 */
export const NAMES_KS3: readonly string[] = [
  "addition/lesson",
  "subtraction/lesson",
  "multiplication/lesson",
  "addition/house/a",
  "addition/house/b",
  "subtraction/house/a",
  "subtraction/house/b",
  "multiplication/house/a",
  "multiplication/house/b",
  "pair:",
  "pairs-to-ten:",
  "add:",
  "addition-across-ten:",
  "sub:",
  "subtraction-ten:",
  "on2:",
  "on3:",
  "on5:",
  "multiplication:",
  "part1:",
  "part2:",
  "part3:",
  "part4:",
  "part5:",
  "part6:",
  "part7:",
  "part8:",
  "back:",
  "front:",
  "roof:",
  "top:",
  "path:",
  "garden:",
  "small:",
  "house-mult-a:",
  "house-mult-b:",
];

const DAY_MS = 86_400_000;
/** the day as the number of days since 1970-01-01 */
const dayNumber = (day: string): number => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayText = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);
/** the most of any list a code may say it holds: a guard against a count that is far more than the bytes can hold */
const MOST_COUNT = 100_000;
const MOST_NUMBER_BYTES = 9;

class Writer {
  readonly bytes: number[] = [];
  byte(n: number): void {
    this.bytes.push(n);
  }
  /** a whole number as groups of seven bits, the low ones first, each byte with the high bit set when more follow */
  varint(n: number): void {
    let rest = n;
    while (rest >= 128) {
      this.bytes.push((rest % 128) | 128);
      rest = Math.floor(rest / 128);
    }
    this.bytes.push(rest);
  }
  str(s: string): void {
    const utf8 = strToU8(s);
    this.varint(utf8.length);
    for (const b of utf8) this.bytes.push(b);
  }
  /** a name: the place of the longest name of the table that it starts with and the rest, or 0 and the whole */
  name(s: string): void {
    let best = -1;
    NAMES_KS3.forEach((known, i) => {
      if (s.startsWith(known) && (best < 0 || known.length > NAMES_KS3[best].length)) best = i;
    });
    this.varint(best + 1);
    this.str(best < 0 ? s : s.slice(NAMES_KS3[best].length));
  }
  /** a hex string of `bytes` bytes as those bytes (after a 1), anything else as a string (after a 0) */
  hex(s: string, bytes: number): void {
    if (new RegExp(`^[0-9a-f]{${bytes * 2}}$`).test(s)) {
      this.varint(1);
      for (let i = 0; i < bytes; i++) this.bytes.push(parseInt(s.slice(i * 2, i * 2 + 2), 16));
    } else {
      this.varint(0);
      this.str(s);
    }
  }
}

class Reader {
  at = 0;
  constructor(private readonly bytes: Uint8Array) {}
  get done(): boolean {
    return this.at === this.bytes.length;
  }
  byte(): number {
    if (this.at >= this.bytes.length) throw new Error("short");
    return this.bytes[this.at++];
  }
  varint(): number {
    let n = 0;
    let scale = 1;
    for (let i = 0; i < MOST_NUMBER_BYTES; i++) {
      const b = this.byte();
      n += (b % 128) * scale;
      if (b < 128) return n;
      scale *= 128;
    }
    throw new Error("long number");
  }
  /** a count of things, each of which takes at least a byte, so it cannot be more than the bytes left */
  count(): number {
    const n = this.varint();
    if (n > MOST_COUNT || n > this.bytes.length - this.at) throw new Error("count");
    return n;
  }
  str(): string {
    const n = this.varint();
    if (n > this.bytes.length - this.at) throw new Error("short");
    const s = strFromU8(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return s;
  }
  name(): string {
    const place = this.varint();
    if (place > NAMES_KS3.length) throw new Error("name");
    return place === 0 ? this.str() : NAMES_KS3[place - 1] + this.str();
  }
  hex(bytes: number): string {
    if (this.varint() !== 1) return this.str();
    let out = "";
    for (let i = 0; i < bytes; i++) out += this.byte().toString(16).padStart(2, "0");
    return out;
  }
}

function putDones(w: Writer, done: Readonly<Record<string, Done>>): void {
  const entries = Object.entries(done);
  w.varint(entries.length);
  for (const [key, value] of entries) {
    w.name(key);
    w.byte((value.form === "house" ? 1 : 0) | (value.day ? 2 : 0) | (value.examples ? 4 : 0));
    w.varint(value.seed);
    if (value.day) w.varint(dayNumber(value.day));
    if (value.examples) {
      w.varint(value.examples.length);
      for (const example of value.examples) w.name(example.key);
      // the marks of the hint, eight to a byte
      for (let i = 0; i < value.examples.length; i += 8) w.byte(value.examples.slice(i, i + 8).reduce((bits, example, j) => bits | (example.hinted ? 1 << j : 0), 0));
    }
  }
}

function getDones(r: Reader): Record<string, Done> {
  const out: Record<string, Done> = {};
  const n = r.count();
  for (let i = 0; i < n; i++) {
    const key = r.name();
    const flags = r.byte();
    const seed = r.varint();
    const day = flags & 2 ? dayText(r.varint()) : undefined;
    let examples: { key: string; hinted: boolean }[] | undefined;
    if (flags & 4) {
      const keys = Array.from({ length: r.count() }, () => r.name());
      const marks = Array.from({ length: Math.ceil(keys.length / 8) }, () => r.byte());
      examples = keys.map((k, j) => ({ key: k, hinted: Boolean(marks[j >> 3] & (1 << (j & 7))) }));
    }
    out[key] = { form: flags & 1 ? "house" : "lesson", seed, ...(day ? { day } : {}), ...(examples ? { examples } : {}) };
  }
  return out;
}

const SPLIT = /^(\d+)=(\d+)\+(\d+)$/;
const plainNumber = (s: string): boolean => String(Number(s)) === s;

function putTallies(w: Writer, tallies: Readonly<Record<string, Account["facts"][string]>>, split: boolean): void {
  const entries = Object.entries(tallies);
  w.varint(entries.length);
  for (const [id, t] of entries) {
    const parts = split ? SPLIT.exec(id) : null;
    if (parts && parts.slice(1).every(plainNumber)) {
      w.byte(1);
      for (const part of parts.slice(1)) w.varint(Number(part));
    } else {
      if (split) w.byte(0);
      if (split) w.str(id);
      else w.name(id);
    }
    w.varint(t.seen);
    w.varint(t.helped);
    w.varint(t.last);
    w.byte(t.recent.length | (t.recent.reduce((bits, on, j) => bits | (on ? 1 << j : 0), 0) << 2));
  }
}

function getTallies(r: Reader, split: boolean): Record<string, Account["facts"][string]> {
  const out: Record<string, Account["facts"][string]> = {};
  const n = r.count();
  for (let i = 0; i < n; i++) {
    let id: string;
    if (split) id = r.byte() === 1 ? `${r.varint()}=${r.varint()}+${r.varint()}` : r.str();
    else id = r.name();
    const seen = r.varint();
    const helped = r.varint();
    const last = r.varint();
    const packed = r.byte();
    const length = packed & 3;
    out[id] = { seen, helped, last, recent: Array.from({ length }, (_, j) => Boolean((packed >> (2 + j)) & 1)) };
  }
  return out;
}

function putSettings(w: Writer, s: Settings): void {
  w.varint(s.lang === null ? 0 : 1);
  if (s.lang !== null) w.str(s.lang);
  w.byte(s.reducedMotion === null ? 0 : s.reducedMotion ? 2 : 1);
  const tool = s.cameraTool;
  w.byte(tool ? 1 | (tool.build ? 2 : 0) | (tool.build === "rotate" ? 4 : 0) | (tool.lesson ? 8 : 0) | (tool.lesson === "rotate" ? 16 : 0) : 0);
}

function getSettings(r: Reader): Settings {
  const lang = r.varint() === 1 ? r.str() : null;
  const motion = r.byte();
  const flags = r.byte();
  const cameraTool: NonNullable<Settings["cameraTool"]> = {};
  if (flags & 2) cameraTool.build = flags & 4 ? "rotate" : "pan";
  if (flags & 8) cameraTool.lesson = flags & 16 ? "rotate" : "pan";
  return { lang, reducedMotion: motion === 0 ? null : motion === 2, ...(flags & 1 ? { cameraTool } : {}) };
}

/** the bytes of a save, by position: the houses, and for a whole save the lessons, the account, the settings, the sandbox and the checksum */
function encodeBinary(save: Save, partial: boolean): Uint8Array {
  const w = new Writer();
  w.str(save.app);
  w.varint(save.exported === null ? 0 : dayNumber(save.exported) + 1);
  w.hex(save.device, 8);
  putDones(w, save.world.houses);
  if (!partial) {
    putDones(w, save.study.done);
    w.varint(save.study.tally.lessons);
    putTallies(w, save.study.tally.facts, false);
    putTallies(w, save.study.tally.splits, true);
    putSettings(w, save.world.settings);
    const sandbox = save.world.sandbox;
    w.varint(sandbox ? 1 : 0);
    if (sandbox) w.str(JSON.stringify(sandbox));
    w.hex(save.sum, 4);
  }
  return Uint8Array.from(w.bytes);
}

/** the save of the houses alone that a code of the houses stands for: nothing of the lessons, the account or the settings, and the checksum of its own */
export const housesOf = (save: Save): Save => housesFrom(save.app, save.exported, save.device, save.world.houses);

function housesFrom(app: string, exported: string | null, device: string, houses: Readonly<Record<string, Done>>): Save {
  const base: Omit<Save, "sum"> = {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    app,
    exported,
    device,
    study: { done: {}, tally: parseAccount(null) },
    world: { houses, settings: { lang: null, reducedMotion: null } },
  };
  return { ...base, sum: checksum(body(base)) };
}

/** the code of one piece of `KS3` for a save (`partial`: only its houses); the packed text is the part after the 4th `~` */
export function binaryCode(save: Save, partial: boolean): string {
  const raw = encodeBinary(withoutCastle(save), partial);
  const squeezed = deflateSync(raw, { level: 9 });
  const use = squeezed.length < raw.length ? squeezed : raw;
  const bytes = new Uint8Array(use.length + 1);
  bytes[0] = (partial ? 1 : 0) | (use === squeezed ? 2 : 0);
  bytes.set(use, 1);
  const packed = toBase64(bytes);
  return [CODE_MARK_BINARY, checksum(packed), 1, 1, packed].join(CODE_JOIN);
}

/** the length of the packed text of a `KS3` code of the save (or of its houses), for a measure */
export const binaryLength = (save: Save, partial = false): number => binaryCode(save, partial).split(CODE_JOIN)[4].length;

/** the save in the bytes of a `KS3` code; a text that does not decode, or whose checksum does not stand, is refused, never taken for data */
function fromBinary(packed: string): Read {
  try {
    const raw = fromBase64(packed);
    if (raw.length < 2 || raw[0] > 3) return REFUSED;
    const partial = Boolean(raw[0] & 1);
    const r = new Reader(raw[0] & 2 ? inflateLimited(raw.subarray(1)) : raw.subarray(1));
    const app = r.str();
    const days = r.varint();
    const exported = days === 0 ? null : dayText(days - 1);
    const device = r.hex(8);
    const houses = getDones(r);
    if (partial) {
      if (!r.done || app.length > 32 || (exported !== null && !isDay(exported)) || device.length > 64) return REFUSED;
      const saved = fromObject(housesFrom(app, exported, device, houses));
      return saved ? { kind: "ok", save: saved, partial: true } : REFUSED;
    }
    const done = getDones(r);
    const lessons = r.varint();
    const facts = getTallies(r, false);
    const splits = getTallies(r, true);
    const settings = getSettings(r);
    const sandbox = r.varint() === 1 ? (JSON.parse(r.str()) as unknown) : undefined;
    const sum = r.hex(4);
    if (!r.done) return REFUSED;
    const save = fromObject({
      format: SAVE_FORMAT,
      version: SAVE_VERSION,
      app,
      exported,
      device,
      study: { done, tally: { version: 1, lessons, facts, splits } },
      world: { houses, settings, ...(sandbox !== undefined ? { sandbox } : {}) },
      sum,
    });
    return save ? { kind: "ok", save } : REFUSED;
  } catch {
    return REFUSED;
  }
}

/** what "Show code" has to show for a save: the whole save in one code, the houses alone in one code, or no code at all */
export type ExportCode = { readonly kind: "full"; readonly code: string } | { readonly kind: "houses"; readonly code: string } | { readonly kind: "none" };

/**
 * the one code that a save can be shown as. the whole save when it fits in one code (`KS3`, or `KS2` when `KS3` does not
 * read back to the very save), else the houses alone (`KS3` only, marked as partial in the code, and none at all when
 * there is no house or it does not read back), else none. every code is read back by `read` before it is given
 */
export function exportCode(given: Save, read: (text: string) => Read = readSave): ExportCode {
  // a code carries no castle (`withoutCastle`): it is made of the save as it is without one, and read back against that
  const save = withoutCastle(given);
  const fits = (code: string) => code.split(CODE_JOIN)[4].length <= SINGLE;
  const same = (code: string, want: Save, partial: boolean): boolean => {
    try {
      const back = read(code);
      return back.kind === "ok" && Boolean(back.partial) === partial && JSON.stringify(back.save) === JSON.stringify(want);
    } catch {
      return false;
    }
  };
  const whole = binaryCode(save, false);
  if (fits(whole) && same(whole, save, false)) return { kind: "full", code: whole };
  const dense = toCodes(save, read);
  if (dense.length === 1 && fits(dense[0])) return { kind: "full", code: dense[0] };
  const houses = housesOf(save);
  if (Object.keys(houses.world.houses).length > 0) {
    const part = binaryCode(houses, true);
    if (fits(part) && same(part, houses, true)) return { kind: "houses", code: part };
  }
  return { kind: "none" };
}

// ---------------------------------------------------------------------------------------------------- reading

/** why a text is not taken: it is no save, or it is a save that is broken or of another app, or one that is from a version this app does not know */
export type Read =
  /** `partial`: a code of the houses only, which a load may only join to what the device has */
  | { readonly kind: "ok"; readonly save: Save; readonly partial?: boolean }
  | { readonly kind: "missing"; readonly have: number; readonly total: number }
  | { readonly kind: "refused" };

const REFUSED: Read = { kind: "refused" };

/** a record of the earlier kind: the raw record the browser keeps (settings and progress), which has no format, no day and no checksum */
function fromBrowserRecord(raw: Record<string, unknown>): Save | null {
  const stored = parseStored(JSON.stringify(raw));
  const { lessons, houses } = splitDone(parseProgress(stored.progress[PROGRESS_NAME]).done);
  const sandbox = stored.progress[SANDBOX_NAME];
  const { unread, ...castle } = castleFrom(stored.progress[CASTLE_NAME]);
  return markUnread(
    {
      format: SAVE_FORMAT,
      version: 0,
      app: "",
      exported: null,
      device: "",
      study: { done: lessons, tally: parseAccount(stored.progress[ACCOUNT_NAME]) },
      world: { houses, settings: stored.settings, ...(isRecord(sandbox) ? { sandbox } : {}), ...castle },
      sum: "",
    },
    { unread },
  );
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
  const { unread, ...castle } = castleFrom(raw.world.castle);
  return markUnread(
    {
      format: SAVE_FORMAT,
      version: raw.version,
      app: raw.app,
      exported: raw.exported,
      device: raw.device,
      study: { done: splitDone(done).lessons, tally: parseAccount(raw.study.tally) },
      world: { houses: splitDone(houses).houses, settings, ...(isRecord(sandbox) ? { sandbox } : {}), ...castle },
      sum: raw.sum,
    },
    { unread },
  );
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
  return strFromU8(inflateLimited(fromBase64(packed), dictionary));
}

/** the bytes a packed stream unpacks to, at most `MOST_UNPACKED` of them; throws when it is not a stream or is longer */
function inflateLimited(packed: Uint8Array, dictionary?: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let total = 0;
  const inflate = new Inflate(dictionary ? { dictionary } : {}, (chunk) => {
    total += chunk.length;
    if (total > MOST_UNPACKED) throw new Error("too long");
    parts.push(chunk);
  });
  inflate.push(packed, true);
  // bytes after the end of the stream are damage, never part of a code: the stream ends inside its last byte at most. a code whose base64 had no padding took them in
  // silently (found on 23.12.2026, when the save of the measure came out a whole number of base64 groups long). `p` is what the stream of fflate has not read
  const left = (inflate as unknown as { p?: Uint8Array }).p;
  if (left !== undefined && left.length > 1) throw new Error("bytes after the end");
  const whole = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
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
  if (first.mark === CODE_MARK_BINARY) return first.m === 1 ? fromBinary(packed) : REFUSED;
  try {
    return withoutCastleRead(fromJson(unpack(packed, first.mark === CODE_MARK ? DICTIONARY_KS2 : undefined)));
  } catch {
    return REFUSED;
  }
}

/** a read that came from a code is silent about the castle, whatever the packed text held: a code never touches the castle of the device that loads it */
const withoutCastleRead = (read: Read): Read => (read.kind === "ok" ? { ...read, save: withoutCastle(read.save) } : read);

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
  const tokens = trimmed.replace(/\S*#(KS[123]~\S+)/g, "$1").split(/\s+/);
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
  // the sandbox: the device's record stands, and the save's is taken when the device has none; what the child built on the plots of the village is joined plot by plot (src/lib/build/record.ts)
  if (save.world.sandbox) progress[SANDBOX_NAME] = joinSaved(stored.progress[SANDBOX_NAME], save.world.sandbox, PLOT_SPECS);
  // what is built, open and found in either castle stays so; a save with no castle (silent, or empty) adds nothing and leaves the device's as it is
  if (save.world.castle && !isEmptyCastle(save.world.castle)) progress[CASTLE_NAME] = joinRecords(stored.progress[CASTLE_NAME], save.world.castle);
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
  // what the child built on the plots of the village: a save that says nothing of it (an old file, a child who never built) is silent, and the device's stays, as the castle's does; so
  // does what a later app wrote on the device
  const mine = stored.progress[SANDBOX_NAME];
  if (hasBuild(mine) && (!hasBuild(save.world.sandbox) || isNewerBuild(mine))) progress[SANDBOX_NAME] = { ...save.world.sandbox, [BUILD_FIELD]: (mine as Record<string, unknown>)[BUILD_FIELD] };
  // a save that has a castle gives it whole (so the castle of the device is the save's, less than it was or not; an empty one takes the castle off the device); a save that has no field, which is every
  // old file and every code, is silent about it, and the device's stays. a castle of a later version on the device is not written over by either
  if (save.world.castle) {
    const record = replaceRecord(stored.progress[CASTLE_NAME], save.world.castle);
    if (isEmptyCastle(save.world.castle) && !isNewerRecord(stored.progress[CASTLE_NAME])) delete progress[CASTLE_NAME];
    else progress[CASTLE_NAME] = record;
  }
  return { progress, settings: save.world.settings };
}
