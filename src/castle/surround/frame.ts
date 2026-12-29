import type { RoomId } from "../ids";
import type { Wall } from "../types";
import { SPOTS } from "./spots";

/** the frame of one side: where `u` (out from the wall) and `v` (along it) are in the room, and where a point of the castle falls in the room */
export type Frame = { x: (u: number, v: number) => number; z: (u: number, v: number) => number; shiftX: number; shiftZ: number; u: (cx: number, cz: number) => number; v: (cx: number, cz: number) => number };

export function frameOf(dir: Wall, room: RoomId, w: number, h: number, scaled?: number): Frame {
  const s = SPOTS[room];
  const k = scaled ?? s.scale ?? 1;
  // a point of the castle falls in the room at `k` times its place, moved so that the outer face of the room lies at the wall of the grid; `u` and `v` are in the room's blocks
  const [x0, z0] = [-k * s.x, -k * s.z];
  switch (dir) {
    case "s":
      return { x: (_u, v) => v, z: (u) => h / 2 + u, shiftX: x0, shiftZ: h / 2 - k * s.out.s + z0, u: (_x, z) => k * (z - s.z - s.out.s), v: (x) => k * (x - s.x) };
    case "n":
      return { x: (_u, v) => v, z: (u) => -h / 2 - u, shiftX: x0, shiftZ: -h / 2 + k * s.out.n + z0, u: (_x, z) => -k * (z - s.z) - k * s.out.n, v: (x) => k * (x - s.x) };
    case "e":
      return { x: (u) => w / 2 + u, z: (_u, v) => v, shiftX: w / 2 - k * s.out.e + x0, shiftZ: z0, u: (x) => k * (x - s.x - s.out.e), v: (_x, z) => k * (z - s.z) };
    default:
      return { x: (u) => -w / 2 - u, z: (_u, v) => v, shiftX: -w / 2 + k * s.out.w + x0, shiftZ: z0, u: (x) => -k * (x - s.x) - k * s.out.w, v: (_x, z) => k * (z - s.z) };
  }
}
