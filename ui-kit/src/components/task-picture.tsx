import * as React from "react";
import "./task-picture.css";

/**
 * the picture of a hint: a task of two numbers drawn as squares, so the numbers can be counted on it.
 *   add  a squares of one colour and b of another, laid in tens (a row of ten, with a gap after five): what fills the first ten is seen
 *   sub  a squares, the last b of them crossed out: what is left is counted
 *   mul  a rows of b squares: one row is one group
 *   div  a squares, and under them b empty boxes to share them into
 * it says nothing itself (the words of the hint say it), so it is hidden from a reader of the screen
 */
export type TaskPictureMethod = "add" | "sub" | "mul" | "div";

const CELL = 14;
const GAP = 3;
const FIVE_GAP = 7;
const ROW_GAP = 4;
const GROUP_GAP = 8;
const TEN = 10;
const FIVE = 5;
const BOX_W = 46;
const BOX_H = 30;
const BOX_TOP = 14;

type Cell = { x: number; y: number; kind: "first" | "second" | "gone" };

/** where the squares of a row of ten stand: a gap after the fifth, as in a frame of ten */
const tenX = (column: number): number => column * (CELL + GAP) + (column >= FIVE ? FIVE_GAP - GAP : 0);
const TEN_WIDTH = tenX(TEN - 1) + CELL;

function cellsOf(method: TaskPictureMethod, a: number, b: number): { cells: Cell[]; width: number; height: number } {
  if (method === "mul") {
    const cells: Cell[] = [];
    for (let row = 0; row < a; row++) for (let column = 0; column < b; column++) cells.push({ x: column * (CELL + GAP), y: row * (CELL + GROUP_GAP), kind: row % 2 === 0 ? "first" : "second" });
    return { cells, width: b * (CELL + GAP) - GAP, height: a * (CELL + GROUP_GAP) - GROUP_GAP };
  }
  const count = method === "add" ? a + b : a;
  const cells: Cell[] = [];
  for (let i = 0; i < count; i++) {
    const kind = method === "add" ? (i < a ? "first" : "second") : method === "sub" && i >= a - b ? "gone" : "first";
    cells.push({ x: tenX(i % TEN), y: Math.floor(i / TEN) * (CELL + ROW_GAP), kind });
  }
  const rows = Math.ceil(count / TEN);
  return { cells, width: TEN_WIDTH, height: rows * (CELL + ROW_GAP) - ROW_GAP };
}

export function TaskPicture({ method, a, b, className, ...props }: Omit<React.ComponentProps<"svg">, "children"> & { method: TaskPictureMethod; a: number; b: number }) {
  const { cells, width, height } = cellsOf(method, a, b);
  const boxes = method === "div" ? b : 0;
  const boxesWidth = boxes * (BOX_W + GAP * 2) - GAP * 2;
  const fullWidth = Math.max(width, boxesWidth);
  const fullHeight = height + (boxes > 0 ? BOX_TOP + BOX_H : 0);
  return (
    <svg data-slot="task-picture" data-method={method} aria-hidden="true" viewBox={`-2 -2 ${fullWidth + 4} ${fullHeight + 4}`} className={className} {...props}>
      {cells.map((cell, i) => (
        <g key={i} data-kind={cell.kind}>
          <rect x={cell.x} y={cell.y} width={CELL} height={CELL} rx={3} />
          {cell.kind === "gone" ? <path d={`M${cell.x + 2} ${cell.y + 2}L${cell.x + CELL - 2} ${cell.y + CELL - 2}M${cell.x + CELL - 2} ${cell.y + 2}L${cell.x + 2} ${cell.y + CELL - 2}`} /> : null}
        </g>
      ))}
      {Array.from({ length: boxes }, (_, i) => (
        <rect key={`box${i}`} data-kind="box" x={i * (BOX_W + GAP * 2)} y={height + BOX_TOP} width={BOX_W} height={BOX_H} rx={6} />
      ))}
    </svg>
  );
}
