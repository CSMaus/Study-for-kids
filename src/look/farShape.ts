import * as THREE from "three";

/**
 * how a plant of the new look is drawn from afar, made from its own shape, with no file of its own. the plants are laid of small loose pieces: of the leaves of a crown only one in some is
 * left, and larger, so the crown stays as full as it was; a petal, a berry or a small block, which has many triangles for its round edges, is a plain figure of the same size, place and
 * colour. what is large (the heart of a crown, the soil of a bed) stays as it is
 */

/** a piece of no more triangles than this is a leaf: one in so many is left, this much larger */
const LEAF = { most: 6, each: 3, larger: 1.65 } as const;
/** a piece with at least so many triangles that is no wider than this (in blocks of its model) is drawn as a plain figure: a block with cut edges (44) as a box, a round thing as a crystal of eight sides */
const SMALL = { least: 20, wide: 0.5, block: 44 } as const;
/** a far shape that saves less than this share is not worth a shape of its own */
const WORTH = 0.35;
/** points nearer than this are one */
const WELD = 1e4;

type Out = { position: number[]; normal: number[]; colour: number[] };

/** the triangles of a shape by the loose pieces they belong to */
function piecesOfShape(g: THREE.BufferGeometry): number[][] {
  const { position } = g.attributes;
  const corners = g.index?.count ?? position.count;
  const ids = new Map<string, number>();
  const parent: number[] = [];
  const idOf = Array.from({ length: position.count }, (_, i) => {
    const key = `${Math.round(position.getX(i) * WELD)},${Math.round(position.getY(i) * WELD)},${Math.round(position.getZ(i) * WELD)}`;
    const known = ids.get(key);
    if (known !== undefined) return known;
    ids.set(key, parent.length);
    parent.push(parent.length);
    return parent.length - 1;
  });
  const rootOf = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const point = (i: number): number => (g.index ? g.index.getX(i) : i);
  for (let i = 0; i < corners; i += 3) for (const k of [1, 2]) parent[rootOf(idOf[point(i + k)])] = rootOf(idOf[point(i)]);
  const out = new Map<number, number[]>();
  for (let i = 0; i < corners; i += 3) {
    const root = rootOf(idOf[point(i)]);
    const list = out.get(root);
    const three = [point(i), point(i + 1), point(i + 2)];
    if (list) list.push(...three);
    else out.set(root, three);
  }
  return [...out.values()];
}

const CRYSTAL = new THREE.OctahedronGeometry(1 / 2);
const BOX = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();

/** the shape from afar, or null when it would save too little or the shape wears a picture (its pieces cannot be changed for plain ones) */
export function farShape(g: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const { position, normal, color, uv } = g.attributes;
  if (uv || !normal) return null;
  const out: Out = { position: [], normal: [], colour: [] };
  const wide = color?.itemSize ?? 0;
  const paint = (p: number): void => {
    for (let k = 0; k < wide; k++) out.colour.push(color.getComponent(p, k));
  };
  const [at, middle, size, box] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Box3()];
  let leaves = 0;
  for (const piece of piecesOfShape(g)) {
    const count = piece.length / 3;
    box.makeEmpty();
    for (const p of piece) box.expandByPoint(at.fromBufferAttribute(position, p));
    box.getCenter(middle);
    box.getSize(size);
    if (count <= LEAF.most && leaves++ % LEAF.each !== 0) continue;
    const grown = count <= LEAF.most ? LEAF.larger : 1;
    if (count >= SMALL.least && Math.max(size.x, size.y, size.z) <= SMALL.wide) {
      const figure = count === SMALL.block ? BOX : CRYSTAL;
      const { position: fp, normal: fn } = figure.attributes;
      for (let i = 0; i < fp.count; i++) {
        out.position.push(middle.x + fp.getX(i) * size.x, middle.y + fp.getY(i) * size.y, middle.z + fp.getZ(i) * size.z);
        out.normal.push(fn.getX(i), fn.getY(i), fn.getZ(i));
        // (the colours of the piece go round the figure, so it is as light and as dark as the piece was)
        paint(piece[Math.floor((i / fp.count) * piece.length)]);
      }
      continue;
    }
    for (const p of piece) {
      at.fromBufferAttribute(position, p).sub(middle).multiplyScalar(grown).add(middle);
      out.position.push(at.x, at.y, at.z);
      out.normal.push(normal.getX(p), normal.getY(p), normal.getZ(p));
      paint(p);
    }
  }
  const corners = g.index?.count ?? position.count;
  if (out.position.length / 3 > corners * (1 - WORTH)) return null;
  const far = new THREE.BufferGeometry();
  far.setAttribute("position", new THREE.Float32BufferAttribute(out.position, 3));
  far.setAttribute("normal", new THREE.Float32BufferAttribute(out.normal, 3));
  if (wide > 0) far.setAttribute("color", new THREE.Float32BufferAttribute(out.colour, wide));
  far.computeBoundingBox();
  far.computeBoundingSphere();
  return far;
}
