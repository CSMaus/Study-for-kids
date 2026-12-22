import { describe, expect, it } from "vitest";
import classic from "@/castle/walk/hero.classic.json";
import { heroBoxes, heroColours, type HeroBox } from "@/castle/walk/heroBody";
import { BEARDS, DEFAULT_LOOK, LENGTHS, MOUSTACHES, PRINTS, SEXES, STYLES, withLook } from "@/game/look";
import { heroLookOf } from "./heroLook";

const ROUND = 1e4;
const keyOf = (b: HeroBox, colours: Record<string, string>): string => JSON.stringify([b.joint, (colours[b.colour] ?? b.colour).toLowerCase(), ...[...b.at, ...b.size].map((n) => Math.round(n * ROUND) / ROUND)]);
const drawn = (look: typeof DEFAULT_LOOK) => {
  const body = heroLookOf(look);
  return heroBoxes(body).map((b) => keyOf(b, heroColours(body))).sort();
};

describe("The look the player chose, as the body of the hero takes it", () => {
  it("is, to begin with, the very hero of before the editor of the hero", () => {
    expect(drawn(DEFAULT_LOOK)).toEqual((classic.boxes as HeroBox[]).map((b) => keyOf(b, {})).sort());
  });

  it("draws every hairstyle and every picture of the top the editor offers, each differently", () => {
    const seen = new Set<string>();
    for (const style of STYLES) seen.add(JSON.stringify(drawn({ ...DEFAULT_LOOK, style })));
    for (const print of PRINTS) seen.add(JSON.stringify(drawn({ ...DEFAULT_LOOK, print })));
    // the ponytail with the cat is both the first hairstyle's look and the first picture's
    expect(seen.size).toBe(STYLES.length + PRINTS.length - 1);
  });

  it("draws the picture on the top in the colour chosen for it, and in its own colour by default", () => {
    const own = heroLookOf({ ...DEFAULT_LOOK, print: "heart" });
    expect(own.colours?.ink).toBeUndefined();
    const pink = heroLookOf(withLook({ ...DEFAULT_LOOK, print: "heart" }, "ink", "violet"));
    expect(pink.colours?.ink).toBe("#7a5ad0");
    const violet = new Set(heroBoxes(pink).filter((b) => b.colour === "ink").map((b) => heroColours(pink)[b.colour]));
    expect([...violet]).toEqual(["#7a5ad0"]);
    expect(drawn({ ...DEFAULT_LOOK, print: "heart", ink: "violet" })).not.toEqual(drawn({ ...DEFAULT_LOOK, print: "heart" }));
  });

  it("draws the same body for a girl, a boy and another: the choice is a name only", () => {
    for (const sex of SEXES) {
      const look = withLook({ ...DEFAULT_LOOK, beard: "bushy", moustache: "handlebar" }, "sex", sex);
      expect(heroLookOf(look)).toEqual(heroLookOf({ ...DEFAULT_LOOK, beard: "bushy", moustache: "handlebar" }));
    }
  });

  it("draws every beard and every moustache differently, and each of them differently at each length; none to begin with", () => {
    const beards = new Set(BEARDS.map((beard) => JSON.stringify(drawn({ ...DEFAULT_LOOK, beard }))));
    expect(beards.size).toBe(BEARDS.length);
    const moustaches = new Set(MOUSTACHES.map((moustache) => JSON.stringify(drawn({ ...DEFAULT_LOOK, moustache }))));
    expect(moustaches.size).toBe(MOUSTACHES.length);
    for (const [part, shapes] of [["beard", BEARDS], ["moustache", MOUSTACHES]] as const) {
      for (const shape of shapes.filter((s) => s !== "none")) {
        const lengths = new Set(LENGTHS.map((beardLength) => JSON.stringify(drawn({ ...DEFAULT_LOOK, [part]: shape, beardLength }))));
        expect(lengths.size, `${part} ${shape}`).toBe(LENGTHS.length);
      }
    }
    expect(drawn({ ...DEFAULT_LOOK, beard: "none", moustache: "none", beardLength: "long" })).toEqual(drawn(DEFAULT_LOOK));
  });

  it("puts every beard with every moustache at every length on the face as one piece: nothing floats, and no side of it lies in the plane of a side of the face or the hair", () => {
    const EPS = 1e-6;
    const span = (b: HeroBox, k: number): [number, number] => [b.at[k] - b.size[k] / 2, b.at[k] + b.size[k] / 2];
    const meet = (a: HeroBox, b: HeroBox) => [0, 1, 2].every((k) => span(a, k)[0] <= span(b, k)[1] + EPS && span(b, k)[0] <= span(a, k)[1] + EPS);
    // two sides facing one way in one plane and overlapping: the picture flickers between them
    const fight = (a: HeroBox, b: HeroBox) =>
      [0, 1, 2].some((k) =>
        [0, 1].some((end) => {
          if (Math.abs(span(a, k)[end] - span(b, k)[end]) > EPS) return false;
          return [0, 1, 2].filter((o) => o !== k).every((o) => Math.min(span(a, o)[1], span(b, o)[1]) - Math.max(span(a, o)[0], span(b, o)[0]) > EPS);
        }),
      );
    for (const style of STYLES) {
      for (const beard of BEARDS) {
        for (const moustache of MOUSTACHES) {
          for (const beardLength of LENGTHS) {
            const boxes = heroBoxes(heroLookOf({ ...DEFAULT_LOOK, style, beard, moustache, beardLength }));
            const facial = boxes.filter((b) => b.colour === "beard");
            const head = boxes.filter((b) => b.joint === "head" && b.colour !== "beard");
            const name = `${style} ${beard} ${moustache} ${beardLength}`;
            for (const b of facial) {
              expect(b.size.every((s) => s > 0), name).toBe(true);
              for (const other of head) expect(fight(b, other), `${name}: ${JSON.stringify(b)} ${JSON.stringify(other)}`).toBe(false);
            }
            // every box of the beard and the moustache holds to the head, by itself or through the others
            const held = new Set<HeroBox>();
            const face = head.find((b) => b.colour === "skin")!;
            const queue = facial.filter((b) => meet(b, face));
            queue.forEach((b) => held.add(b));
            while (queue.length) {
              const b = queue.pop()!;
              for (const o of facial) {
                if (held.has(o) || !meet(o, b)) continue;
                held.add(o);
                queue.push(o);
              }
            }
            expect(held.size, name).toBe(facial.length);
          }
        }
      }
    }
  });

  it("colours the beard and the moustache as the hair or in their own colour", () => {
    const black = heroLookOf(withLook(withLook(DEFAULT_LOOK, "moustache", "brush"), "hair", "black"));
    expect(black.colours?.beard).toBe(black.colours?.hair);
    const golden = heroLookOf(withLook(withLook(withLook(DEFAULT_LOOK, "beard", "wide"), "moustache", "thin"), "beardColour", "golden"));
    expect(new Set(heroBoxes(golden).filter((b) => b.colour === "beard").map((b) => heroColours(golden)[b.colour]))).toEqual(new Set(["#f2d27a"]));
  });

  it("colours the hair, the skin, the top and the trousers as chosen", () => {
    const look = withLook(withLook(withLook(withLook(DEFAULT_LOOK, "hair", "black"), "top", "mint"), "trousers", "green"), "skin", "tone5");
    expect(heroLookOf(look).colours).toEqual({ hair: "#2e2530", skin: "#6e4a32", shirt: "#8fd6b4", trousers: "#3e7a52" });
  });
});
