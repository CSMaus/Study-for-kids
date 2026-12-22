import type { HeroLook } from "@/castle/walk/heroBody";
import { OWN_INK, colourOf, hasFacialHair, inkedRows, type Look } from "@/game/look";

/**
 * the look the player chose (src/game/look.ts) as the body of the hero takes it (src/castle/walk/heroBody.ts): the colours of its four parts, the hairstyle, the beard and the moustache with their length and colour and
 * the rows of the picture on its top, with the colour chosen for the picture (none when each picture keeps its own). the choice of a girl, a boy or another is not given: it changes nothing
 * of the body. the game knows nothing of the body and the castle nothing of the game, so the page joins them here.
 */
export function heroLookOf(look: Look): HeroLook {
  const colours: NonNullable<HeroLook["colours"]> = { hair: colourOf(look, "hair"), skin: colourOf(look, "skin"), shirt: colourOf(look, "top"), trousers: colourOf(look, "trousers") };
  if (look.ink !== OWN_INK) colours.ink = colourOf(look, "ink");
  if (hasFacialHair(look)) colours.beard = colourOf(look, "beardColour");
  return { colours, style: look.style, beard: look.beard, moustache: look.moustache, beardLength: look.beardLength, print: inkedRows(look.print, look.ink) };
}
