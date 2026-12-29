/**
 * the trees among the blocks of a picture: the village gives its trees as buildings of blocks (src/lib/villageMap.ts, `treeWord`), the same blocks the trees of the world are
 * (src/world/layout.ts, `treeBlocks`): a trunk of logs, a crown of leaves three blocks wide over it. the new look draws a tree as a tree, so the blocks of a tree are found here
 * and taken out of what is laid as blocks.
 */
type Block = { key: string; material: string; at: readonly [number, number, number] };
export type FoundTree = { at: readonly [number, number]; height: number; pink: boolean; foot: number };

const LOG = "log";
const LEAVES: readonly string[] = ["leaves", "blossom"];
const PINK = "blossom";
/** the crown of a tree: three layers of blocks over the trunk, a block to each side of it */
const CROWN_HIGH = 3;
const CROWN_REACH = 1;

/** the trees of these blocks, the keys of the blocks of their crowns, and the keys of the blocks of their trunks */
export function treesOf(blocks: readonly Block[]): { trees: FoundTree[]; crowns: Set<string>; trunks: Set<string> } {
  const cell = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  const byCell = new Map(blocks.map((b) => [cell(...b.at), b]));
  const trees: FoundTree[] = [];
  const crowns = new Set<string>();
  const trunks = new Set<string>();
  for (const b of blocks) {
    // the foot of a trunk: a log with no log under it
    if (b.material !== LOG || byCell.get(cell(b.at[0], b.at[1] - 1, b.at[2]))?.material === LOG) continue;
    const [x, foot, z] = b.at;
    const logs: Block[] = [];
    for (let y = foot; byCell.get(cell(x, y, z))?.material === LOG; y++) logs.push(byCell.get(cell(x, y, z))!);
    const top = foot + logs.length;
    const over = byCell.get(cell(x, top, z));
    if (!over || !LEAVES.includes(over.material)) continue;
    trees.push({ at: [x, z], height: top - 1, pink: over.material === PINK, foot });
    logs.forEach((l) => trunks.add(l.key));
    for (let y = top; y < top + CROWN_HIGH; y++)
      for (let a = -CROWN_REACH; a <= CROWN_REACH; a++)
        for (let c = -CROWN_REACH; c <= CROWN_REACH; c++) {
          const leaf = byCell.get(cell(x + a, y, z + c));
          if (leaf && LEAVES.includes(leaf.material)) crowns.add(leaf.key);
        }
  }
  return { trees, crowns, trunks };
}
