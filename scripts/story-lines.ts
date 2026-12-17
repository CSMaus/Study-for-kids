/**
 * the lines the page check prints, worked out from the results of its tests. pure, so a test can run it.
 * a camera scene has three checks that gate (`layout`, `edge`, `type`) because a reader sees them as defects; seven numeric
 * checks of the composition, and `tied` (a tie on every formula of a source step, which is left out where it would cross something), are only told, as WARN lines after the red ones, and neither count in `RED <n> lines` nor change
 * the exit code. an older page keeps every check as it was
 */

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

export const MOST_PER_TEST = 4;
// the checks of the composition of a camera scene that are told and do not gate
export const SOFT = ["fit", "centre", "hero", "void", "group", "fill", "shift", "tied"];

export type Result = { title: string; status: string; failureMessages?: string[] };
export type Lines = { green: string[]; red: string[]; warn: string[] };

/** whether a check is only told: a numeric check of a camera scene */
export const isSoft = (label: string, camera: boolean): boolean => camera && SOFT.includes(label);

/** the word a test title starts with: `warn` for a check that is only told, `check` for the others */
export const kindOf = (label: string, camera: boolean): "warn" | "check" => (isSoft(label, camera) ? "warn" : "check");

/** a text without the colour codes of the terminal */
export const plain = (text: string): string => text.replace(ANSI, "");

/** the lines of a failure up to the first line of its stack */
export function linesOf(message: string): string[] {
  const out: string[] = [];
  for (const line of plain(message).split("\n")) {
    if (/^\s+at |^\s*❯/.test(line)) break;
    if (line.trim()) out.push(line.replace(/^(Assertion)?Error: /, "").trim());
  }
  return out;
}

// a check that plays frames is one test for each step: its results are put together under the one label of the check
export const labelOf = (result: Result): string => result.title.replace(/^(check|warn) /, "").split(":")[0];
const toldOf = (result: Result): boolean => result.title.startsWith("warn ");

/** the checks that passed, the red lines and the warn lines, with at most four lines of a check and a line that counts the rest (all of them when listing) */
export function sorted(results: Result[], listing: boolean): Lines {
  const lost = new Set(results.filter((r) => r.status !== "passed").map(labelOf));
  const green = [...new Set(results.filter((r) => r.status === "passed").map(labelOf))].filter((label) => !lost.has(label));
  const out: Lines = { green, red: [], warn: [] };
  const most = listing ? Infinity : MOST_PER_TEST;
  for (const label of lost) {
    const failed = results.filter((r) => r.status !== "passed" && labelOf(r) === label);
    const [word, into] = failed.every(toldOf) ? (["WARN", out.warn] as const) : (["RED", out.red] as const);
    const lines = failed.flatMap((r) => (r.failureMessages ?? []).flatMap(linesOf));
    lines.slice(0, most).forEach((line) => into.push(`${word} ${label}: ${line}`));
    if (lines.length > most) into.push(`${word} ${label}: and ${lines.length - most} more`);
  }
  return out;
}

/** the lines to print: the red ones first, then as many warn lines as the room left allows, the rest told in one line */
export function shownOf(red: string[], warn: string[], room: number, listing: boolean): string[] {
  if (listing) return [...red, ...warn];
  const redShown = red.length > room ? [...red.slice(0, room - 1), `RED ... and ${red.length - room + 1} more`] : red;
  const left = room - redShown.length;
  if (warn.length <= left) return [...redShown, ...warn];
  return left <= 0 ? redShown : [...redShown, ...warn.slice(0, left - 1), `WARN ... and ${warn.length - left + 1} more`];
}
