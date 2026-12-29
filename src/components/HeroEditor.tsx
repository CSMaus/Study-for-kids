import { useCallback, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { GameDrop, GameDropOption, GameDrops, GameLookGroup } from "@kit/components/game-look";
import { GameCard, GameCards, GameChoice, GameField, GameItem, GameLook, GameOption, GamePixels, GameRow, GameTitle } from "@kit/components/game-menu";
import { PRINT_INKS, heroColours } from "@/castle/walk/heroBody";
import { lineText } from "@/explain/texts";
import type { Game } from "@/game/game";
import { LOOK_PARTS, NAME_LENGTH, OWN_INK, PRINTS, SEXES, STYLES, colourOf, colourTextId, facialOf, facialRows, hasFacialHair, inkedRows, paletteOf, printMain, styleRows, withLook, type FacialPart, type Look, type LookPart } from "@/game/look";
import { heroLookOf } from "@/lib/heroLook";
import { HeroPreview } from "./HeroPreview";

/**
 * the editor of the hero (docs/KIDS-TRAINING.md, 5.1), a sheet of the menu of the game: the hero standing in a small picture of its own, turned by a drag of a finger or the mouse, and
 * the choices of how it looks: the name, a girl, a boy or another (a name only: everything is for everyone, the owner, 22.12.2026), the colours of the hair, the skin, the top, the trousers
 * and of the picture on the top, the beard, the moustache, their length and colour (each a compact button that opens its list, one list open at a time; the colour of the picture is dim when
 * there is no picture, the length and the colour of the beard when there is no beard and no moustache), the hairstyle and the picture on the top. every choice is seen at once on the hero (and in the walk under the menu) and is kept with the
 * game; "done" closes the sheet. it opens by itself when a new game begins, and from the menu at any time. its words are in the approved file `castle/game`.
 */

const say = (id: string, values?: Record<string, string>): string => lineText("castle/game", id, values);

/** the name of a colour: the shades of the skin are numbered in their order, the own colour of the picture is said so, the other colours named */
const colourName = (part: LookPart, id: string): string => say(colourTextId(part, id), { n: String(paletteOf(part).findIndex(([key]) => key === id) + 1) });

/** what has a list of its own: a colour, the beard, the moustache or their length */
type Opened = LookPart | FacialPart;

export function HeroEditor({ game, look, onDone }: { game: Game; look: Look; onDone: () => void }) {
  useTranslation();
  const base = useId();
  const [open, setOpen] = useState<Opened | null>(null);
  const colours = heroColours(heroLookOf(look));
  const change = (part: keyof Look, value: string) => {
    if (part !== "name") game.bus.emit({ type: "menu.press", id: `look.${part}.${value}` });
    game.setLook(withLook(look, part, value));
  };
  // the list of a part opens and shuts; another part's list that is open is shut by opening this one
  const opener = useCallback((part: Opened) => (on: boolean) => setOpen((now) => (on ? part : now === part ? null : now)), []);
  const name = look.name.trim();

  const printInks = Object.fromEntries(Object.entries(PRINT_INKS).map(([mark, colour]) => [mark, colours[colour]]));
  const styleInks = { H: colours.hair, S: colours.skin, E: colours.eye };
  const beardColour = colourOf(look, "beardColour");
  const beardInks = { ...styleInks, B: beardColour };
  // the colour of the picture: chosen only for a picture there is; its own colour is shown as the colour of the picture's main mark. the colour of the beard only for a beard there is
  const main = printMain(look.print);
  const bearded = hasFacialHair(look);
  // every button keeps its place whatever is chosen, so nothing in the sheet moves: one that has nothing to change now (no picture, no beard) is dim and is not pressed
  const idle = (part: Opened): boolean => (part === "ink" && !main) || ((part === "beardColour" || part === "beardLength") && !bearded);
  const swatchOf = (part: LookPart, id: string, colour: string): string => {
    if (part === "ink" && id === OWN_INK) return printInks[main ?? ""] ?? colour;
    return part === "beardColour" && !colour ? colours.hair : colour;
  };

  const colourDrop = (part: LookPart) => (
    <GameDrop key={part} data-look={part} disabled={idle(part)} label={say(`look.${part}`)} colour={swatchOf(part, look[part], colourOf(look, part))} name={colourName(part, look[part])} open={open === part} onOpen={opener(part)}>
      {paletteOf(part).map(([id, colour]) => (
        <GameDropOption
          key={id}
          data-look={`${part}.${id}`}
          colour={swatchOf(part, id, colour)}
          chosen={look[part] === id}
          onClick={() => {
            change(part, id);
            setOpen(null);
          }}
        >
          {colourName(part, id)}
        </GameDropOption>
      ))}
    </GameDrop>
  );
  // the beard, the moustache and their length: each list shows each shape on the face of the hero, in the colours of the hero
  const facialDrop = (part: FacialPart) => (
    <GameDrop key={part} data-look={part} disabled={idle(part)} label={say(`look.${part}`)} colour={beardColour} face={<GamePixels rows={facialRows(part, look[part])} inks={beardInks} />} name={say(`look.${part}.${look[part]}`)} open={open === part} onOpen={opener(part)}>
      {facialOf(part).map((id) => (
        <GameDropOption
          key={id}
          data-look={`${part}.${id}`}
          colour={beardColour}
          face={<GamePixels rows={facialRows(part, id)} inks={beardInks} />}
          chosen={look[part] === id}
          onClick={() => {
            change(part, id);
            setOpen(null);
          }}
        >
          {say(`look.${part}.${id}`)}
        </GameDropOption>
      ))}
    </GameDrop>
  );
  // after the hair: the beard and the moustache, then their length (their colour is among the colours)
  const facial: FacialPart[] = ["beard", "moustache", "beardLength"];

  return (
    <>
      <GameTitle>{say("look.title")}</GameTitle>
      <GameLook data-game="look" preview={<HeroPreview look={look} label={say("look.preview")} />} hello={name ? say("look.hello", { name }) : null}>
        <GameLookGroup kind="main">
          <GameRow data-row="name" label={say("look.name")} labelId={`${base}-name`} stacked>
            <GameField data-look="name" aria-labelledby={`${base}-name`} value={look.name} maxLength={NAME_LENGTH} placeholder={say("look.name.hint")} autoComplete="off" spellCheck={false} enterKeyHint="done" onChange={(e) => change("name", e.currentTarget.value)} />
          </GameRow>
          <GameRow data-row="sex" label={say("look.sex")} labelId={`${base}-sex`} stacked>
            <GameChoice aria-labelledby={`${base}-sex`}>
              {SEXES.map((sex) => (
                <GameOption key={sex} data-look={`sex.${sex}`} chosen={look.sex === sex} onClick={() => change("sex", sex)}>
                  {say(`look.sex.${sex}`)}
                </GameOption>
              ))}
            </GameChoice>
          </GameRow>
          <GameDrops>{LOOK_PARTS.flatMap((part) => (part === "hair" ? [colourDrop(part), ...facial.map(facialDrop)] : [colourDrop(part)]))}</GameDrops>
        </GameLookGroup>
        <GameLookGroup kind="pictures">
          <GameRow data-row="style" label={say("look.style")} labelId={`${base}-style`} stacked>
            <GameCards small aria-labelledby={`${base}-style`}>
              {STYLES.map((style) => (
                <GameCard key={style} data-look={`style.${style}`} aria-pressed={look.style === style} face={<GamePixels rows={styleRows(style)} inks={styleInks} />} name={say(`look.style.${style}`)} onClick={() => change("style", style)} />
              ))}
            </GameCards>
          </GameRow>
          <GameRow data-row="print" label={say("look.print")} labelId={`${base}-print`} stacked>
            <GameCards small aria-labelledby={`${base}-print`}>
              {PRINTS.map((print) => (
                <GameCard key={print} data-look={`print.${print}`} aria-pressed={look.print === print} face={<GamePixels rows={inkedRows(print, look.ink)} inks={printInks} ground={colours.shirt} />} name={say(`look.print.${print}`)} onClick={() => change("print", print)} />
              ))}
            </GameCards>
          </GameRow>
        </GameLookGroup>
        <GameItem main data-game="look.done" onClick={onDone}>
          {say("look.done")}
        </GameItem>
      </GameLook>
    </>
  );
}
