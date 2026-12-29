import type * as THREE from "three";

/**
 * a chest of the new look: a hollow body of boards with soft edges, a round hollow lid, bands of gold over both, a lock with a keyhole. it stands in the room of the chest of boxes, so
 * its body in the game stays the same. it is two shapes with their colours to a corner: the body where it stands, and the lid told from its hinge (the outer edge of the rim at the back,
 * at the lid's foot), so the lid is turned there
 */
export type ChestForm = {
  /** the middle of its foot, its width, its depth, how high the body is and how high the lid over it */
  at: readonly [number, number, number];
  wide: number;
  deep: number;
  body: number;
  lid: number;
  /** how far the gold stands out of the wood */
  proud: number;
  /** how thick the walls, the floor and the lid are */
  wall: number;
};
export type ChestTone = "wood" | "dark" | "band" | "rim" | "lock" | "hole";

const BOARDS = 3;
const RIM = 0.07;
/** the bands: how far from the middle (a share of half the width) and half as wide as this */
const BAND = { at: 0.72, half: 0.07 } as const;
/** how far an edge is rounded: of the wood, of the thin gold, of the keyhole */
const SOFT = { wood: 0.018, gold: 0.007, hole: 0.003 } as const;
const ROUND = 14;
const LOCK = { half: 0.12, low: 0.28, high: 0.06, out: 0.06 } as const;

type Outline = readonly (readonly [number, number])[];

/** the shapes of the chest; `paint` gives the colour of a tone as the screen of the place takes it */
export function chestGeometry(three: typeof THREE, form: ChestForm, paint: (tone: ChestTone) => THREE.Color): { body: THREE.BufferGeometry; lid: THREE.BufferGeometry } {
  /** pieces gathered into one shape, each moved by `off` */
  const gather = (off: readonly [number, number, number]) => {
    const [position, normal, colour]: number[][] = [[], [], []];
    return {
      /** a piece as a drawing seen from the side (across is z, up is y), drawn out along x from x0 to x1, its edges soft */
      piece(outline: Outline, x0: number, x1: number, tone: ChestTone, light = 1, edge: number = SOFT.wood): void {
        const shape = new three.Shape(outline.map(([z, y]) => new three.Vector2(-z, y)));
        const soft = Math.min(edge, (x1 - x0) / 4);
        const raw = new three.ExtrudeGeometry(shape, { depth: x1 - x0 - soft * 2, bevelEnabled: true, bevelSize: soft, bevelOffset: -soft, bevelThickness: soft, bevelSegments: 2 });
        raw.translate(0, 0, x0 + soft).rotateY(Math.PI / 2);
        const g = raw.index ? raw.toNonIndexed() : raw;
        const c = paint(tone);
        const [p, n] = [g.attributes.position, g.attributes.normal];
        for (let i = 0; i < p.count; i++) {
          position.push(off[0] + p.getX(i), off[1] + p.getY(i), off[2] + p.getZ(i));
          normal.push(n.getX(i), n.getY(i), n.getZ(i));
          colour.push(c.r * light, c.g * light, c.b * light);
        }
        if (g !== raw) g.dispose();
        raw.dispose();
      },
      shape(): THREE.BufferGeometry {
        const out = new three.BufferGeometry();
        out.setAttribute("position", new three.Float32BufferAttribute(position, 3));
        out.setAttribute("normal", new three.Float32BufferAttribute(normal, 3));
        out.setAttribute("color", new three.Float32BufferAttribute(colour, 3));
        return out;
      },
    };
  };
  const [w, d, t] = [form.wide / 2, form.deep / 2, form.wall];
  const slab = (z0: number, z1: number, y0: number, y1: number): Outline => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
  const arch = (half: number, high: number): [number, number][] => Array.from({ length: ROUND + 1 }, (_, k): [number, number] => [half * Math.cos((k / ROUND) * Math.PI), form.body + high * Math.sin((k / ROUND) * Math.PI)]);
  /** a round shell: from one arch in to another */
  const shell = (half: number, high: number, thick: number): Outline => [...arch(half, high), ...arch(half - thick, high - thick).reverse()];
  const bands = [-1, 1].map((side): readonly [number, number] => [side * BAND.at * w - BAND.half, side * BAND.at * w + BAND.half]);
  const front = d + form.proud;

  const body = gather(form.at);
  const rimFoot = form.body - RIM;
  // the boards of the walls, each a little lighter or darker than the next: the long walls from end to end, the short ones between them
  for (let k = 0; k < BOARDS; k++) {
    const [y0, y1, light] = [(rimFoot * k) / BOARDS, (rimFoot * (k + 1)) / BOARDS, k % 2 ? 0.92 : 1.05];
    body.piece(slab(d - t, d, y0, y1), -w, w, "wood", light);
    body.piece(slab(-d, t - d, y0, y1), -w, w, "wood", light);
    body.piece(slab(t - d, d - t, y0, y1), -w, t - w, "wood", light);
    body.piece(slab(t - d, d - t, y0, y1), w - t, w, "wood", light);
  }
  body.piece(slab(t - d, d - t, 0, t), t - w, w - t, "dark");
  body.piece(slab(d - t, front, rimFoot, form.body), -w - form.proud, w + form.proud, "rim");
  body.piece(slab(-front, t - d, rimFoot, form.body), -w - form.proud, w + form.proud, "rim");
  body.piece(slab(t - d, d - t, rimFoot, form.body), -w - form.proud, t - w, "rim");
  body.piece(slab(t - d, d - t, rimFoot, form.body), w - t, w + form.proud, "rim");
  for (const [x0, x1] of bands) {
    body.piece(slab(d, front, 0, rimFoot), x0, x1, "band", 1, SOFT.gold);
    body.piece(slab(-front, -d, 0, rimFoot), x0, x1, "band", 1, SOFT.gold);
  }
  // the lock before the rim, and its keyhole
  body.piece(slab(front, front + LOCK.out, form.body - LOCK.low, form.body), -LOCK.half, LOCK.half, "lock");
  const hole = front + LOCK.out;
  body.piece(slab(hole - 0.01, hole + 0.008, form.body - 0.2, form.body - 0.06), -0.025, 0.025, "hole", 1, SOFT.hole);

  // the lid: a round shell between two round ends, the bands over it, the tongue that closes the lock
  const lid = gather([0, -form.body, front]);
  lid.piece(shell(d, form.lid, t), t - w, w - t, "dark");
  lid.piece(arch(d, form.lid), -w, t - w, "dark", 1.08);
  lid.piece(arch(d, form.lid), w - t, w, "dark", 1.08);
  for (const [x0, x1] of bands) lid.piece(shell(front, form.lid + form.proud, form.proud), x0, x1, "band", 1, SOFT.gold);
  lid.piece(slab(d, front + LOCK.out, form.body, form.body + LOCK.high), -LOCK.half, LOCK.half, "lock");

  return { body: body.shape(), lid: lid.shape() };
}
