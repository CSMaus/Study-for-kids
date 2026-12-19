/**
 * the pairs of things of the greenhouse that are meant to enter one another more than 0.02, as "a|b" in any order. the list is short, and each pair says why:
 *
 *   door-leaves|wall   the two leaves of the open door stand against the wall, their hinge edge 0.05 in the stone beside the doorway
 *   bed|door-leaves    the stone edge of the beds beside the aisle to the door is 0.07 into the foot of the leaves of the open door, as the prototype places them
 *   bed|pool           the pool is round, and the check measures a round body by the square round it: the corners of that square reach 0.25 into the beds of the
 *                      island, the circle of the pool does not
 */
export const ENTERING: readonly string[] = ["door-leaves|wall", "bed|door-leaves", "bed|pool"];
