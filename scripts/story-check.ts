/**
 * checks one lesson or house of a topic and prints at most 30 lines: one line for each thing wrong, the step named.
 * the page is `<topic>/lesson`, `<topic>/house-a` or `<topic>/house-b`.
 *
 *   npm run story:check -- addition/lesson
 *   npm run story:check -- addition/lesson --browser
 *   npm run story:check -- addition/lesson --list     every line of every check, none cut off
 *   npm run story:check -- addition/lesson -s visible,covered   only these steps
 *
 * without the browser: the tests of the topic and of its page, all computed without a canvas: for a lesson the tests
 * of src/lessons/topics/<topic>/ and the pages of lessons (src/lessonPage.test.tsx, src/<topic>Page.test.tsx), for a house
 * the tests of the topic's houses and src/housePage.test.tsx. the test files that are not there are left out, and none at all
 * is a red line.
 * the checks named in `SOFT` (story-lines.ts) print WARN lines after the red ones and neither count in the RED line
 * nor change the exit code
 *
 * with --browser, a chrome listening on 9391 and the dev server on 1273: every step is photographed before the answer, with
 * the hint and after the right answer, and the page of the end, at the widths 1200 and 390, light, jpg, in
 * shots/story/<topic>-<page>/w<width>/; the pictures are put in sheets of six by the program `montage`
 * (shots/story/<topic>-<page>/sheet-w<width>-<n>.jpg); and the accessibility scan runs at every one of those states, in
 * both modes (scripts/browser/story-shots.mjs, a11y.mjs, walk.mjs)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { plain, shownOf, sorted } from "./story-lines.ts";
import type { Result } from "./story-lines.ts";

const MOST_LINES = 30;
const WIDTHS = [1200, 390];
const COLUMNS: Record<number, number> = { 1200: 3, 390: 6 };
const SHEET_QUALITY = "75";
const PER_SHEET = 6;
const SITE = "http://localhost:1273";
const DEVTOOLS = "http://127.0.0.1:9391/json/list";
// three pictures to a step, the camera settling for a few seconds at each step; a scan at every state of the walk
const SHOTS_LIMIT = 420000;
const SCAN_LIMIT = 300000;
const MONTAGE_LIMIT = 60000;

const [route, ...flags] = process.argv.slice(2);
if (!route || !/^[\w-]+\/(lesson|house-a|house-b)$/.test(route)) {
  console.error("usage: npm run story:check -- <topic>/<lesson|house-a|house-b> [--browser] [--list] [-s step,step]");
  process.exit(2);
}
const [topic, name] = route.split("/");
// the address of the page: a topic has one lesson and two houses
const address = name === "lesson" ? `/topics/${topic}/lesson` : `/topics/${topic}/house/${name.slice(-1)}`;
// --list prints every line of every check, not at most 30: the list of what a page coder has to fix, step by step
const listing = flags.includes("--list");
// -s step,step limits the run and what it prints to the named steps and their settled pictures: no transition is played
const cut = flags.indexOf("-s");
const only = cut >= 0 ? (flags[cut + 1] ?? "") : "";
if (cut >= 0 && (!only || only.startsWith("-"))) {
  console.error("usage: -s needs the step ids, separated by commas: -s derivative,limit");
  process.exit(2);
}
const root = path.resolve(import.meta.dirname, "..");
// the houses of a topic are those of its plot (src/lessons/topics/index.ts: HOUSES): addition and subtraction share one pair, multiplication has its own
const plot = topic === "multiplication" ? "house-mult" : "house-addsub";
const candidates =
  name === "lesson"
    ? [`src/lessons/topics/${topic}/${topic}.test.ts`, `src/${topic}Page.test.tsx`, "src/lessonPage.test.tsx"]
    : [`src/lessons/topics/${plot}/${plot}.test.ts`, "src/housePage.test.tsx"];
const files = candidates.filter((file) => existsSync(path.join(root, file)));

type Report = { testResults?: { assertionResults?: Result[] }[] };

// the report has the name of the page and of this process, so two runs at once never write the same file
const reportPath = `.vitest/json/story-check-${topic}-${name}-${process.pid}.json`;
const run = files.length
  ? spawnSync(path.join(root, "node_modules/.bin/vitest"), ["run", ...files, "--reporter=json", `--outputFile.json=${reportPath}`], {
      cwd: root,
      env: { ...process.env, STORY_PAGE: route, STORY_STEPS: only },
      encoding: "utf8",
      maxBuffer: 1 << 26,
    })
  : { stderr: `no test file of ${route} (looked for ${candidates.join(", ")})` };
const report = ((): Report => {
  try {
    return JSON.parse(readFileSync(path.join(root, reportPath), "utf8"));
  } catch {
    return {};
  }
})();
const results = (report.testResults ?? []).flatMap((file) => file.assertionResults ?? []);

// the red lines gate; the WARN lines of a camera scene's composition checks come after them and are not counted
const { green, red, warn } = sorted(results as Result[], listing);
if (!results.length) red.push(`RED vitest gave no result: ${plain(run.stderr ?? "").split("\n").find((l) => l.trim()) ?? "no output"}`);

const tail: string[] = [];
if (flags.includes("--browser")) tail.push(...browser());

const room = MOST_LINES - 3 - tail.length;
const shown = shownOf(red, warn, room, listing);
const bad = red.length + tail.filter((l) => l.startsWith("RED")).length;
console.log([`story:check ${route}`, `ok: ${green.join(", ") || "nothing"}`, ...shown, ...tail, bad ? `RED ${bad} lines` : "GREEN"].join("\n"));
process.exit(bad ? 1 : 0);

/** the sheets and the accessibility scans; every failure is a RED line, and a browser that is not there is one line */
function browser(): string[] {
  const out: string[] = [];
  const probe = spawnSync("curl", ["-s", "-m", "3", DEVTOOLS], { encoding: "utf8", timeout: 10000 });
  if (probe.status !== 0 || !probe.stdout) return ["RED browser: no chrome on port 9391"];
  const site = spawnSync("curl", ["-s", "-m", "5", "-o", "/dev/null", "-w", "%{http_code}", SITE], { encoding: "utf8", timeout: 10000 });
  if (site.stdout !== "200") return [`RED browser: dev server on 1273 answered ${site.stdout || "nothing"}`];
  const here = path.join(root, "shots/story", `${topic}-${name}`);
  for (const width of WIDTHS) {
    const began = Date.now();
    console.error(`story:check: photographing w${width}`);
    // the child prints its own progress on stderr, which is passed through
    const shots = spawnSync("node", [path.join(root, "scripts/browser/story-shots.mjs"), route, String(width)], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: SHOTS_LIMIT, env: { ...process.env, MODE: "light" } });
    const dir = path.join(here, `w${width}`);
    console.error(`story:check: w${width} done in ${Math.round((Date.now() - began) / 1000)} s`);
    if (shots.error || shots.status !== 0) {
      out.push(`RED sheet w${width}: ${shots.error ? `gave up after ${SHOTS_LIMIT / 1000} s, the step is named above` : (shots.stdout ?? "").trim().split("\n").pop() || "the shots failed, the reason is named above"}`);
      continue;
    }
    // an error of the console on any step and any width is a red line of its own
    for (const line of (shots.stdout ?? "").split("\n").filter((l) => l.startsWith("console "))) out.push(`RED console w${width}: ${line.slice("console ".length).trim()}`);
    // the pictures of this run only: the folder may hold one of a step that has since been renamed
    const pics = (shots.stdout ?? "").split("\n").filter((l) => l.startsWith("shot ")).map((l) => l.slice(5).trim()).filter((f) => existsSync(path.join(dir, f)));
    // six pictures to a sheet (two steps: before the answer, with the hint, after it); the sheets have fixed names, so each run overwrites the last and nothing is removed
    for (let first = 0; first < pics.length; first += PER_SHEET) {
      const sheet = path.join(here, `sheet-w${width}-${first / PER_SHEET + 1}.jpg`);
      const made = spawnSync("montage", [...pics.slice(first, first + PER_SHEET).map((f) => path.join(dir, f)), "-tile", `${COLUMNS[width]}x`, "-geometry", "+6+6", "-background", "white", "-quality", SHEET_QUALITY, sheet], { encoding: "utf8", timeout: MONTAGE_LIMIT });
      if (made.error || made.status !== 0) out.push(`RED sheet w${width}: montage failed`);
      else out.push(`sheet w${width}: ${path.relative(root, sheet)}`);
    }
  }
  for (const mode of ["light", "dark"]) {
    console.error(`story:check: accessibility scan, ${mode}`);
    const scan = spawnSync("node", [path.join(root, "scripts/browser/a11y.mjs"), `${SITE}${address}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: SCAN_LIMIT, env: { ...process.env, MODE: mode, STEPS: "1" } });
    const count = /violations: (\d+)/.exec(scan.stdout ?? "")?.[1];
    if (scan.error) out.push(`RED a11y ${mode}: gave up after ${SCAN_LIMIT / 1000} s`);
    else out.push(count === "0" ? `a11y ${mode}: none` : `RED a11y ${mode}: ${count ?? "no result"} violations`);
  }
  return out;
}
