import { Library } from "../../kit/library";

/**
 * what the things of the kitchen that the kit's builder has no word for (the cookware, the barrels, the cats, the fire, the pie) draw with. the room's
 * builder gives them no library, so they borrow one: a library of the kitchen's own. it is made when the first of them is drawn and let go when the last
 * of them is released, so their materials are made once for the room and freed when the room is left.
 */

export type Held = {
  lib: Library;
  /** let go; the library is freed when every hold has been given back */
  give(): void;
};

type Open = { lib: Library; uses: number };
let open: Open | null = null;

export function hold(): Held {
  if (!open) open = { lib: new Library(), uses: 0 };
  const s = open;
  s.uses++;
  let given = false;
  return {
    lib: s.lib,
    give() {
      if (given) return;
      given = true;
      s.uses--;
      if (s.uses > 0) return;
      s.lib.dispose();
      if (open === s) open = null;
    },
  };
}
