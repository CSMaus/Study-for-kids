import * as THREE from "three";
import { describe, expect, it } from "vitest";
import classic from "./hero.classic.json";
import data from "./hero.json";
import { createHeroBody, heroBoxes, heroColours, type HeroBox } from "./heroBody";

/** a box written so two boxes that are the same read the same: the joint, the colour, the numbers rounded */
const ROUND = 1e4;
const keyOf = (b: HeroBox, colours: Record<string, string>): string => JSON.stringify([b.joint, (colours[b.colour] ?? b.colour).toLowerCase(), ...[...b.at, ...b.size].map((n) => Math.round(n * ROUND) / ROUND)]);
const STYLES = Object.keys(data.hair);

describe("The body of the hero with a look", () => {
  it("is, given no look, the very hero of before the editor of the hero: the same boxes in the same colours", () => {
    const now = heroBoxes().map((b) => keyOf(b, heroColours())).sort();
    const before = (classic.boxes as HeroBox[]).map((b) => keyOf(b, {})).sort();
    expect(now).toEqual(before);
  });

  it("draws every hairstyle with boxes of its own, and no picture on a plain top", () => {
    const seen = new Set(STYLES.map((style) => JSON.stringify(heroBoxes({ style }))));
    expect(STYLES).toEqual(["ponytail", "short", "long", "pigtails"]);
    expect(seen.size).toBe(STYLES.length);
    expect(heroBoxes({ print: [] }).some((b) => b.joint === "torso" && b.size[2] < 0.05)).toBe(false);
    // a row of the picture is drawn as runs of one mark: a heart's widest row is one pink box
    expect(heroBoxes({ print: ["NNNNN"] }).filter((b) => b.colour === "nose")).toHaveLength(1);
  });

  it("takes the colours of the look, and changes its boxes when the look changes", () => {
    const look = { colours: { hair: "#2e2530" }, style: "short" };
    expect(heroColours(look).hair).toBe("#2e2530");
    expect(heroColours(look).skin).toBe(data.colours.skin);
    const body = createHeroBody();
    const meshes = () => {
      const all: THREE.Mesh[] = [];
      body.object.traverse((o) => {
        if (o instanceof THREE.Mesh) all.push(o);
      });
      return all;
    };
    const before = meshes().length;
    body.setLook(look);
    // the ponytail has four boxes more than the short hair
    expect(meshes().length).toBe(before - 4);
    const black = new THREE.Color("#2e2530").getHexString();
    expect(meshes().some((m) => (m.material as THREE.MeshLambertMaterial).color.getHexString() === black)).toBe(true);
    body.dispose();
  });
});
