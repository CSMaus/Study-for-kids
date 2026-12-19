import * as THREE from "three";
import { ch, type Rgb } from "../kit/color";

/**
 * what is seen out of a window is made of flat shields and low blocks at their real depths, all in one geometry with a colour for each corner by day and another by night, so the whole view
 * is one thing to draw and the night comes by mixing the two (`tint`). nothing here is lit: the faces are shaded as the numbers say, the top lightest, so a block reads as a block.
 */

const BYTE = 255;
/** how much of its colour each face of a block keeps: the top, the long sides, the short sides, the bottom */
const SHADE = { top: 1, long: 0.82, short: 0.7, bottom: 0.55 } as const;

export type Tinted = { geometry: THREE.BufferGeometry; day: Float32Array; night: Float32Array };

export class Mesher {
  private readonly at: number[] = [];
  private readonly by: number[] = [];
  private readonly nt: number[] = [];
  private readonly index: number[] = [];

  /** a quad from four corners, with a colour by day and by night at each corner */
  quad(corners: readonly (readonly [number, number, number])[], day: readonly Rgb[], night: readonly Rgb[]): void {
    const n = this.at.length / 3;
    corners.forEach((c, i) => {
      this.at.push(c[0], c[1], c[2]);
      this.by.push(day[i][0] / BYTE, day[i][1] / BYTE, day[i][2] / BYTE);
      this.nt.push(night[i][0] / BYTE, night[i][1] / BYTE, night[i][2] / BYTE);
    });
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  /** a flat shield of one colour by day and by night, standing across the view (a face of a layer): the corners go round, a quad is seen from both sides */
  shield(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, day: number, night: number): void {
    const corners = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]] as const;
    this.quad(corners, Array(4).fill(ch(day)), Array(4).fill(ch(night)));
  }

  /** a shield whose colour goes from one end to the other, as the sky does from the horizon to its top (bottom to top) */
  band(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, lowDay: number, highDay: number, lowNight: number, highNight: number): void {
    const corners = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]] as const;
    this.quad(corners, [ch(lowDay), ch(lowDay), ch(highDay), ch(highDay)], [ch(lowNight), ch(lowNight), ch(highNight), ch(highNight)]);
  }

  /** a block, by the middle of its foot and its size, one colour by day and by night */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, day: number, night: number): void {
    const [x0, x1, y0, y1, z0, z1] = [x - sx / 2, x + sx / 2, y, y + sy, z - sz / 2, z + sz / 2];
    const face = (corners: readonly (readonly [number, number, number])[], shade: number) => this.quad(corners, Array(4).fill(scaled(ch(day), shade)), Array(4).fill(scaled(ch(night), shade)));
    face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], SHADE.top);
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], SHADE.long);
    face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], SHADE.long);
    face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], SHADE.short);
    face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], SHADE.short);
    face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], SHADE.bottom);
  }

  get count(): number {
    return this.index.length / 6;
  }

  /** the geometry, coloured by day; `day` and `night` are the two colourings to mix */
  build(): Tinted {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3));
    const day = new Float32Array(this.by);
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(day), 3));
    geometry.setIndex(this.index);
    return { geometry, day, night: new Float32Array(this.nt) };
  }
}

const scaled = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** the colouring of the geometry at a depth of the night: each corner a part of the way from its day colour to its night one */
export function tint(t: Tinted, night: number): void {
  const out = t.geometry.getAttribute("color") as THREE.BufferAttribute;
  const a = out.array as Float32Array;
  for (let i = 0; i < a.length; i++) a[i] = t.day[i] + (t.night[i] - t.day[i]) * night;
  out.needsUpdate = true;
}
