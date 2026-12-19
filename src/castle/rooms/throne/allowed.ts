/**
 * the pairs of things of the throne room that are meant to enter one another more than 0.02, as "a|b" in any order. each says why:
 *
 *   bench.N|wall                     the gold caps of the posts of a bench stand 0.05 into the wall behind it (six benches, N from 0 to 5)
 *   door-leaves|wall                 the two leaves of the open portal stand against the wall, their hinge edge 0.04 in the stone beside the doorway
 *   seal.hall-west|wall              the gold frame of a sealed door is 0.02 into the wall behind it
 *   seal.hall-east|wall              the same on the east door
 *   open.hall-west|seal.hall-west    never shown together: the sealed door is gone when the open one is there
 *   open.hall-east|seal.hall-east    the same on the east door
 *   tapestry.N|wall                  the rod of a tapestry on the south wall is hung into the wall, as the prototype hangs it (two tapestries)
 *   throne|wall                      the back of the throne stands 0.14 into the north wall, so no seam shows behind it
 *   wall|window.back-east            the knob of the rod of the banner by the throne is 0.04 into the frame of the window beside it
 *   wall|window.back-west            the same on the west side
 *   column.0|dais, column.1|dais     the stone foot (0.3 high) of each of the two columns nearest the dais is inside its lowest step, as the prototype places them
 *                                    (the steps were no solids before they were steps of the kit, so this was not seen)
 *   dais|window.back-east            the back corner of the top step is 0.04 into the frame of the window beside it, as the prototype places it
 *   dais|window.back-west            the same on the west side
 */
export const ENTERING: readonly string[] = [
  "bench.0|wall",
  "bench.1|wall",
  "bench.2|wall",
  "bench.3|wall",
  "bench.4|wall",
  "bench.5|wall",
  "column.0|dais",
  "column.1|dais",
  "dais|window.back-east",
  "dais|window.back-west",
  "door-leaves|wall",
  "seal.hall-west|wall",
  "seal.hall-east|wall",
  "open.hall-west|seal.hall-west",
  "open.hall-east|seal.hall-east",
  "tapestry.0|wall",
  "tapestry.1|wall",
  "throne|wall",
  "wall|window.back-east",
  "wall|window.back-west",
];
