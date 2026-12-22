import data from "./look.json";

/**
 * how the hero looks (docs/KIDS-TRAINING.md, 5.1): the record the editor of the hero changes and the save keeps, and the rules of a value of it. what can be chosen is data, look.json (the
 * palettes, the pictures on the top, the hairstyles, the beards); the look to begin with is the hero as it always was, so a player who never opened the editor sees nothing change. the
 * choice of a girl, a boy or another (`sex`, the owner, 22.12.2026) is a name and nothing more: the body, the hairstyles, the colours, the pictures and the beards are the same for every
 * choice. a save of the time before kept `body` (a girl or a boy): it is read as that choice. nothing here reads the page or draws: the body is drawn by src/castle/walk/heroBody.ts, which
 * is given the look by the page (src/lib/heroLook.ts).
 */

export type Look = {
  /** the ids of colours of the palettes of look.json */
  hair: string;
  skin: string;
  top: string;
  trousers: string;
  /** the picture on the top, and the hairstyle: keys of `prints` and `styles` */
  print: string;
  style: string;
  /** the colour of the picture on the top: an id of the palette `ink`, or OWN_INK, each picture in its own colour */
  ink: string;
  /** the name the player gave the hero; empty when none */
  name: string;
  /** a girl, a boy or another: one of SEXES. it changes nothing of the body nor of what can be chosen */
  sex: string;
  /** the shape of the beard and of the moustache: keys of `beards` and `moustaches` ("none" is none), chosen apart in any pair */
  beard: string;
  moustache: string;
  /** how long the beard and the moustache are: a key of `lengths`, one for both */
  beardLength: string;
  /** the colour of the beard and the moustache: an id of the palette of the hair, or SAME_AS_HAIR */
  beardColour: string;
};
/** the choices of the face that are chosen from a list of shapes, each with its small picture */
export type FacialPart = "beard" | "moustache" | "beardLength";
export type LookPart = "hair" | "skin" | "top" | "trousers" | "ink" | "beardColour";

type Data = {
  default: Look;
  nameLength: number;
  sexes: string[];
  beards: Record<string, string[]>;
  moustaches: Record<string, string[]>;
  lengths: Record<string, string[]>;
  beardsBefore: Record<string, { beard: string; moustache: string; beardLength: string }>;
  palettes: Record<Exclude<LookPart, "beardColour">, Record<string, string>>;
  prints: Record<string, string[]>;
  printMain: Record<string, string>;
  styles: Record<string, string[]>;
  preview: { drag: number; facing: number; fov: number; distance: number; aim: number; lift: number; ambient: { colour: string; strength: number }; sun: { colour: string; strength: number; at: number[] } };
};
const LOOK = data as unknown as Data;

export const DEFAULT_LOOK: Readonly<Look> = LOOK.default;
/** the longest name, in letters */
export const NAME_LENGTH = LOOK.nameLength;
export const LOOK_PARTS: readonly LookPart[] = ["hair", "beardColour", "skin", "top", "trousers", "ink"];
/** the colour of the picture that is each picture's own (its colour in the palette is empty: the colour of its main mark) */
export const OWN_INK = "own";
/** the colour of the beard that is the colour of the hair, whatever it is (its colour in the palette is empty) */
export const SAME_AS_HAIR = "same";
/** no beard, no moustache */
export const NO_BEARD = "none";
/** the mark of the cells of a picture drawn in the colour chosen for it (its colour is `ink` of the body, src/castle/walk/hero.json) */
export const INK_MARK = "C";
/** the colours of every part: those of the data, and the colours of the beard, which are the colours of the hair after "as the hair" */
const PALETTES: Record<LookPart, Record<string, string>> = { ...LOOK.palettes, beardColour: { [SAME_AS_HAIR]: "", ...LOOK.palettes.hair } };
/** the colours of a part: id and colour, in the order of the data */
export const paletteOf = (part: LookPart): readonly (readonly [string, string])[] => Object.entries(PALETTES[part]);
export const PRINTS: readonly string[] = Object.keys(LOOK.prints);
export const STYLES: readonly string[] = Object.keys(LOOK.styles);
/** a girl, a boy or another: the choice is a name only */
export const SEXES: readonly string[] = LOOK.sexes;
export const BEARDS: readonly string[] = Object.keys(LOOK.beards);
export const MOUSTACHES: readonly string[] = Object.keys(LOOK.moustaches);
export const LENGTHS: readonly string[] = Object.keys(LOOK.lengths);
const FACIAL: Record<FacialPart, Record<string, string[]>> = { beard: LOOK.beards, moustache: LOOK.moustaches, beardLength: LOOK.lengths };
/** the shapes of a choice of the face, in the order of the data */
export const facialOf = (part: FacialPart): readonly string[] => Object.keys(FACIAL[part]);
/** the small picture of a shape in its list, in rows of cells (H the hair, S the skin, E the eyes, B the beard and the moustache) */
export const facialRows = (part: FacialPart, id: string): readonly string[] => FACIAL[part][id] ?? [];
/** there is a beard or a moustache: their length and colour are chosen only then */
export const hasFacialHair = (look: Look): boolean => look.beard !== NO_BEARD || look.moustache !== NO_BEARD;
/** the picture on the top in rows of cells (the colour of each mark is the body's, src/castle/walk/hero.json) */
export const printRows = (print: string): readonly string[] => LOOK.prints[print] ?? [];
/** the main mark of a picture (the body of the kitty, the heart itself): the one the colour of the picture recolours; the small parts (eyes, a nose) keep theirs */
export const printMain = (print: string): string | undefined => LOOK.printMain[print];
/** the picture in rows of cells with its colour: as it is in its own colour, else with its main mark turned into INK_MARK */
export function inkedRows(print: string, ink: string): readonly string[] {
  const rows = printRows(print);
  const main = printMain(print);
  if (ink === OWN_INK || !main) return rows;
  return rows.map((row) => row.split(main).join(INK_MARK));
}
/** the small picture of a hairstyle on its card, in rows of cells */
export const styleRows = (style: string): readonly string[] => LOOK.styles[style] ?? [];
/** how the hero is shown in the editor: how far a drag turns it, how it stands at first, the camera and the lights */
export const PREVIEW = LOOK.preview;

/** the colour a part of the look is drawn in; the beard "as the hair" in the colour of the hair */
export function colourOf(look: Look, part: LookPart): string {
  if (part === "beardColour" && look.beardColour === SAME_AS_HAIR) return colourOf(look, "hair");
  return PALETTES[part][look[part]] ?? PALETTES[part][DEFAULT_LOOK[part]];
}

/** a name as it is kept: no spaces before it, no line breaks or runs of spaces, and no longer than the longest name */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return [...raw.replace(/\s+/g, " ").trimStart()].slice(0, NAME_LENGTH).join("");
}

/** the look from what was kept: every part that is not one the data knows is the part of the hero to begin with; nothing kept is the hero to begin with. never throws */
export function cleanLook(raw: unknown): Look {
  const kept = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const pick = (value: unknown, known: readonly string[], fallback: string): string => (typeof value === "string" && known.includes(value) ? value : fallback);
  const colour = (part: LookPart) => pick(kept[part], Object.keys(PALETTES[part]), DEFAULT_LOOK[part]);
  return {
    hair: colour("hair"),
    skin: colour("skin"),
    top: colour("top"),
    trousers: colour("trousers"),
    print: pick(kept.print, PRINTS, DEFAULT_LOOK.print),
    style: pick(kept.style, STYLES, DEFAULT_LOOK.style),
    // a save of before the colour of the picture has none: each picture in its own colour
    ink: colour("ink"),
    // a space at its end is kept while the name is being typed (a second word comes after it); the name is shown trimmed
    name: cleanName(kept.name),
    // a save of before the choice came back has none; one of the time of `body` (a girl or a boy) is read as that choice
    sex: pick(kept.sex ?? kept.body, SEXES, DEFAULT_LOOK.sex),
    // a save of the time the beard was one choice (a short, a goatee, a full, a long one) is read as its shape, moustache and length
    ...keptFacial(kept),
    beardColour: colour("beardColour"),
  };
}

function keptFacial(kept: Record<string, unknown>): Pick<Look, FacialPart> {
  const pick = (value: unknown, known: readonly string[], fallback: string): string => (typeof value === "string" && known.includes(value) ? value : fallback);
  // a save of then has a beard and no moustache at all (a save of now always has one, "none" when there is none)
  const before = typeof kept.beard === "string" && kept.moustache === undefined ? LOOK.beardsBefore[kept.beard] : undefined;
  if (before) return { ...before };
  return { beard: pick(kept.beard, BEARDS, DEFAULT_LOOK.beard), moustache: pick(kept.moustache, MOUSTACHES, DEFAULT_LOOK.moustache), beardLength: pick(kept.beardLength, LENGTHS, DEFAULT_LOOK.beardLength) };
}

/** the look with one part changed; a value the part cannot hold changes nothing */
export function withLook(look: Look, part: keyof Look, value: string): Look {
  if (part === "name") {
    const name = cleanName(value);
    return name === look.name ? look : { ...look, name };
  }
  const next = cleanLook({ ...look, [part]: value });
  if (next[part] !== value) return look;
  return next[part] === look[part] ? look : next;
}

/** the id of the text that names a colour: the shades of the skin are numbered by one text, the own colour of the picture has a text of its own, the other colours are named */
export function colourTextId(part: LookPart, id: string): string {
  if (part === "skin") return "look.skin.tone";
  if (part === "beardColour" && id === SAME_AS_HAIR) return "look.beardColour.same";
  return part === "ink" && id === OWN_INK ? "look.ink.own" : `look.colour.${id}`;
}

/** every id of a text the editor of the hero says (src/components/HeroEditor.tsx), for the check of the words */
export function lookTextIds(): string[] {
  const colours = LOOK_PARTS.flatMap((part) => Object.keys(PALETTES[part]).map((id) => colourTextId(part, id)));
  return [
    "look.title",
    "look.preview",
    "look.hello",
    "look.done",
    "look.name",
    "look.name.hint",
    "look.style",
    ...STYLES.map((s) => `look.style.${s}`),
    ...LOOK_PARTS.map((part) => `look.${part}`),
    "look.skin.tone",
    "look.print",
    ...PRINTS.map((p) => `look.print.${p}`),
    "look.sex",
    ...SEXES.map((s) => `look.sex.${s}`),
    ...(["beard", "moustache", "beardLength"] as const).flatMap((part) => [`look.${part}`, ...facialOf(part).map((id) => `look.${part}.${id}`)]),
    ...new Set(colours),
  ];
}

export const sameLook =(a: Look, b: Look): boolean => (Object.keys(DEFAULT_LOOK) as (keyof Look)[]).every((k) => a[k] === b[k]);
