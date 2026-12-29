import type { LookMode } from "@/look/mode";
import type { Band } from "@/world/band";
import type { Picture } from "@/world/vocabulary";

/**
 * the picture behind the start screen at its first moment, kept as an image (CastleBackdrop). making the world for it (the village, the castle, the dragon) takes the most of the start
 * page's time, and the picture changes only with what changes it: the code that draws it, the child's village, the night, the size of the window, the density of its pixels and the band
 * of classes (the pictures on the walls). so once it is drawn it is copied from the canvas and kept in the browser's IndexedDB under a key made of all of these; the next visit shows the
 * copy at once, while the live picture is made behind it. what each picture shows is kept beside it (`Look`), so that when none matches the key of now (the code or the village changed,
 * another window) the nearest of the same night is shown at once all the same (`readNearest`, 26.12.2026). everything here breaks quietly: a browser with no IndexedDB, a private
 * window that refuses it, a canvas that gives no image, all give `null` and the page shows the picture built into the game and draws the live one.
 */

/**
 * the version of the way the picture is kept: it is in every key, so a new number throws every kept picture away. the code that draws the picture needs no number raised by hand: it is in
 * the key as well (`sceneVersion`)
 */
export const TITLE_SNAPSHOT_VERSION = 4;

/**
 * the code the picture is drawn by, in development: the text of its files, read when the version is first asked for. the server of development gives each file as it is now, so a change
 * to any of them makes another version without a new start of the server. a built page has none of this (the branch is dropped from the build)
 */
const SCENE_SOURCES: Record<string, () => Promise<unknown>> = import.meta.env.DEV
  ? import.meta.glob(
      [
        "/src/castle/plan/title.ts",
        "/src/castle/plan/TitleView.tsx",
        "/src/castle/outer/**/*.ts",
        "/src/castle/dragon/**/*.ts",
        "/src/castle/kit/**/*.ts",
        "/src/castle/palette.ts",
        "/src/look/**/*.ts",
        "/src/world/*.ts",
        "/src/world/World.tsx",
        "!**/*.test.ts",
      ],
      { query: "?raw", import: "default" },
    )
  : {};

let version: Promise<string> | null = null;

/**
 * the version of the code that draws the picture. in a built page it is the address of the file the caller is built into (`builtAs`, its `import.meta.url`): the build names a file by
 * its content, and the caller's content holds the names of the files it loads on demand, the drawn picture's among them, so a build that changes the picture changes it. in development
 * it is a hash of the text of the files that draw it
 */
export function sceneVersion(builtAs: string): Promise<string> {
  version ??= (async () => {
    if (!import.meta.env.DEV) return hash(builtAs);
    const names = Object.keys(SCENE_SOURCES).sort();
    const texts = await Promise.all(names.map((name) => SCENE_SOURCES[name]()));
    return hash(texts.map(String).join("\n"));
  })().catch(() => "unknown");
  return version;
}
/** the window is measured in steps of this many points: a window a little larger or smaller shows the same kept picture, laid over it to cover it */
export const SIZE_STEP = 32;
/** how many pictures are kept: the newest ones, the older go. enough for a day and a night picture of each of a few windows, so that one near is there for every visit */
export const KEEP = 8;
/** the kind and the quality of the image kept; a browser that cannot write WebP writes PNG, which is kept as well */
const KIND = "image/webp";
const QUALITY = 0.9;

const BASE = "title-picture";
const STORE = "pictures";

/** what the picture is made of: `scene` is the version of the code that draws it (`sceneVersion`), `mode` the look the game is drawn in (src/look/mode.ts) */
export type SnapshotInputs = { scene: string; mode: LookMode; picture: Picture; night: boolean; width: number; height: number; ratio: number; band: Band };

/**
 * what a kept picture shows, kept beside it, so that a picture of another key can be chosen as the nearest to show at once (`readNearest`): the look of the game, the night, the window it
 * was drawn for and its village (a hash of the village and the band). the version of the code is not in it: a picture of an older code is still the nearest there is. a picture kept
 * before the look was told (until 29.12.2026) has no `mode`: nobody knows which castle it shows, so it stands for none
 */
export type Look = { mode?: LookMode; night: boolean; width: number; height: number; ratio: number; village: string };

/** the village of a look: the child's village and the band, as a short hash */
export const villageOf = (picture: Picture, band: Band): string => hash(JSON.stringify([picture, band]));

/** a 53-bit hash of a text (cyrb53), written in base 36 */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** the step of the size a length of the window falls in */
export const sizeStep = (points: number): number => Math.round(points / SIZE_STEP);

/** the key of the picture: the same inputs give the same key, and any input that changes the picture gives another */
export function snapshotKey(i: SnapshotInputs): string {
  const text = JSON.stringify([TITLE_SNAPSHOT_VERSION, i.scene, i.mode, i.picture, i.night, sizeStep(i.width), sizeStep(i.height), Math.round(i.ratio * 100), i.band]);
  return `v${TITLE_SNAPSHOT_VERSION}-${hash(text)}`;
}

/**
 * a kept picture: its bytes and their kind (an ArrayBuffer, not a Blob: WebKit keeps no Blob in IndexedDB in a private window nor in a page with no profile of its own, 26.12.2026; a
 * picture kept by an older page as a Blob is read as well), the order it was kept in, and what it shows
 */
type Kept = { key: string; data?: ArrayBuffer; type?: string; image?: Blob; at: number; look?: Look };

/** the image of a kept picture, or null when it has none */
function imageOf(kept: Kept | undefined): Blob | null {
  if (!kept) return null;
  if (kept.data instanceof ArrayBuffer && kept.data.byteLength > 0) return new Blob([kept.data], { type: kept.type ?? KIND });
  if (typeof Blob !== "undefined" && kept.image instanceof Blob && kept.image.size > 0) return kept.image;
  return null;
}

/** the base opened once for the page; null when the browser has none or refuses it */
let opening: Promise<IDBDatabase | null> | null = null;

function openBase(): Promise<IDBDatabase | null> {
  opening ??= new Promise<IDBDatabase | null>((done) => {
    try {
      if (typeof indexedDB === "undefined") return done(null);
      const asked = indexedDB.open(BASE, 1);
      asked.onupgradeneeded = () => {
        if (!asked.result.objectStoreNames.contains(STORE)) asked.result.createObjectStore(STORE, { keyPath: "key" });
      };
      asked.onsuccess = () => done(asked.result);
      asked.onerror = () => done(null);
      asked.onblocked = () => done(null);
    } catch {
      done(null);
    }
  });
  return opening;
}

/** the base is opened as soon as the page loads this file, before the start screen is drawn, so that the picture is there to ask for the moment the window is measured */
export function openEarly(): void {
  void openBase();
}

/** what a reading found: the kept image, or none; `usable` says whether the browser keeps pictures at all (a page that cannot keep one does not copy it) */
export type Reading = { image: Blob | null; usable: boolean };

/** the picture kept under a key */
export async function readSnapshot(key: string): Promise<Reading> {
  const base = await openBase();
  if (!base) return { image: null, usable: false };
  return new Promise<Reading>((done) => {
    try {
      const asked = base.transaction(STORE, "readonly").objectStore(STORE).get(key);
      asked.onsuccess = () => done({ image: imageOf(asked.result as Kept | undefined), usable: true });
      asked.onerror = () => done({ image: null, usable: false });
    } catch {
      done({ image: null, usable: false });
    }
  });
}

/** what the nearest reading found: as a reading, with the key the image was kept under (null with none) */
export type NearReading = Reading & { key: string | null };

/**
 * how far a kept look is from the one wanted; null when it cannot stand for it at all (another night: a day picture is never shown for a night; another look: the old castle is never shown for the new one). the shape of the window weighs most,
 * then its size, then the village; of two as near the newer is taken (by the caller)
 */
export function lookDistance(kept: Look, wanted: Look): number | null {
  if (kept.night !== wanted.night || kept.mode === undefined || kept.mode !== wanted.mode) return null;
  const shape = Math.abs(Math.log(kept.width / kept.height / (wanted.width / wanted.height)));
  const size = Math.abs(Math.log((kept.width * kept.height) / (wanted.width * wanted.height)));
  const sharp = Math.abs(Math.log(kept.ratio / wanted.ratio));
  return shape * 8 + size + sharp * 0.25 + (kept.village === wanted.village ? 0 : 0.5);
}

/**
 * the kept picture to show at once for a look: the one under `exact` when it is there, else the nearest of the same night (`lookDistance`), whatever the version of the code it was
 * drawn by. a picture kept with no look (an older page) is taken only under its exact key
 */
export async function readNearest(wanted: Look, exact: string | null = null): Promise<NearReading> {
  const base = await openBase();
  if (!base) return { image: null, usable: false, key: null };
  return new Promise<NearReading>((done) => {
    try {
      const all = base.transaction(STORE, "readonly").objectStore(STORE).getAll();
      all.onsuccess = () => {
        let best: { kept: Kept; far: number } | null = null;
        for (const kept of all.result as Kept[]) {
          if (imageOf(kept) === null) continue;
          const far = kept.key === exact ? -1 : kept.look ? lookDistance(kept.look, wanted) : null;
          if (far === null) continue;
          if (!best || far < best.far - 1e-9 || (Math.abs(far - best.far) <= 1e-9 && kept.at > best.kept.at)) best = { kept, far };
        }
        done(best ? { image: imageOf(best.kept), usable: true, key: best.kept.key } : { image: null, usable: true, key: null });
      };
      all.onerror = () => done({ image: null, usable: false, key: null });
    } catch {
      done({ image: null, usable: false, key: null });
    }
  });
}

/** keeps a picture under its key, as the newest, with what it shows; only the newest KEEP stay. true when it was kept */
export async function writeSnapshot(key: string, image: Blob, look?: Look): Promise<boolean> {
  const base = await openBase();
  if (!base) return false;
  let data: ArrayBuffer;
  try {
    data = await image.arrayBuffer();
  } catch {
    return false;
  }
  return new Promise<boolean>((done) => {
    try {
      const deal = base.transaction(STORE, "readwrite");
      const store = deal.objectStore(STORE);
      const all = store.getAll();
      all.onsuccess = () => {
        const kept = (all.result as Kept[]).filter((k) => k.key !== key).sort((x, y) => y.at - x.at);
        const at = kept.reduce((most, k) => Math.max(most, k.at), 0) + 1;
        store.put({ key, data, type: image.type || KIND, at, look } satisfies Kept);
        for (const old of kept.slice(KEEP - 1)) store.delete(old.key);
      };
      deal.oncomplete = () => done(true);
      deal.onerror = () => done(false);
      deal.onabort = () => done(false);
    } catch {
      done(false);
    }
  });
}

/**
 * the picture on a canvas as an image. it is copied at once, so it is called while the canvas holds its picture (right after its drawing, TitleView's `onPicture`); the image is
 * written after. null when nothing could be copied
 */
export function copyCanvas(canvas: HTMLCanvasElement): Promise<Blob | null> {
  try {
    if (canvas.width === 0 || canvas.height === 0) return Promise.resolve(null);
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const pen = copy.getContext("2d");
    if (!pen) return Promise.resolve(null);
    pen.drawImage(canvas, 0, 0);
    return new Promise<Blob | null>((done) => copy.toBlob((image) => done(image && image.size > 0 ? image : null), KIND, QUALITY));
  } catch {
    return Promise.resolve(null);
  }
}

/** the base is opened afresh at the next asking (a test that changes the browser's IndexedDB) */
export function forgetBase(): void {
  opening = null;
}
