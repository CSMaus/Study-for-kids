/**
 * the band of school classes the player plays at (.local/game-design.md, «Класс ученика», «Три уровня сложности»): the younger classes, the middle ones (about the 3rd and 4th) and
 * the older ones (about the 5th to the 7th). an object of the game that is not the same for every band (the pictures on the walls of the village, paintings.ts) keeps a variant for
 * each band it differs in, and this one mechanism picks the variant and tells the views when the band changes, so a view makes again only what depends on it.
 *
 * it lives in the world because every part of the app may import the world (src/test/boundaries.ts), the castle too. there is no screen to choose a band yet, and the band is not saved:
 * the game starts in the younger one.
 */

export const BANDS = ["younger", "middle", "older"] as const;
export type Band = (typeof BANDS)[number];
export const DEFAULT_BAND: Band = "younger";

/** the variants of an object by band: the younger one always, the others only where they differ; a band with none takes the nearest band below it */
export type ByBand<T> = { readonly younger: T } & { readonly [B in Band]?: T };

/** the variant of an object for a band: its own, or the nearest one below it */
export function forBand<T>(variants: ByBand<T>, band: Band): T {
  for (let n = BANDS.indexOf(band); n > 0; n--) {
    const own = variants[BANDS[n]];
    if (own !== undefined) return own;
  }
  return variants.younger;
}

let current: Band = DEFAULT_BAND;
const watchers = new Set<(band: Band) => void>();

/** the band the game is played at now */
export function currentBand(): Band {
  return current;
}

/** sets the band; the views that watch it are told only when it is another one */
export function setBand(band: Band): void {
  if (band === current) return;
  current = band;
  for (const watch of [...watchers]) watch(band);
}

/** a view watches the band: it is told each change, and stops watching by the function given back */
export function onBandChange(watch: (band: Band) => void): () => void {
  watchers.add(watch);
  return () => {
    watchers.delete(watch);
  };
}
