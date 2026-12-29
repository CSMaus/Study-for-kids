/**
 * the borders between the four parts of the app (docs/KIDS-MAP.md, section 3):
 *
 *   world    src/world/                      depends on nothing else of the app
 *   engine   src/lessons/engine/             depends on neither the world nor React
 *   topics   src/lessons/topics/<topic>/     depends on the engine, the world's words, the texts
 *   castle   src/castle/                     depends on the world (its guest and stage types, its colours and random numbers), the texts, the story clock;
 *                                            it has no page, no store and no lesson: the shell gives it what it shows (docs/KIDS-CASTLE-MAP.md)
 *   shell    everything else of src/         depends on all of the above
 *
 * a part may import itself, the packages it needs, the kit (not the engine) and the shared helpers of tests; what
 * else it may import of the app is listed here. the check reads import lines, so a relative path that climbs out of
 * the part counts the same as an alias.
 */

export type Part = "look" | "world" | "engine" | "topics" | "castle" | "shell";

/**
 * the parts that have borders and the folders they live in, from src/.
 * `look` (28.12.2026) is the set of pictures and models of a look of the game (the old one of pixels or the new painted one, src/look/): it lies under the world and the castle,
 * which may ask it for a picture or a model, and it depends on nothing of the app but its own files in src/assets/look/
 */
export const PART_FOLDERS: Record<Exclude<Part, "shell">, string> = {
  look: "look/",
  world: "world/",
  engine: "lessons/engine/",
  topics: "lessons/topics/",
  castle: "castle/",
};

/** what each part may import of the app, as paths from src/ (a folder ends in a slash) */
export const ALLOWED: Record<Exclude<Part, "shell">, string[]> = {
  look: ["look/", "assets/look/", "test/"],
  world: ["world/", "look/", "test/", "lib/storyClock"],
  engine: ["lessons/engine/", "test/"],
  topics: ["lessons/engine/", "lessons/topics/", "world/", "explain/", "test/", "lib/storyClock"],
  castle: ["castle/", "world/", "look/", "explain/", "test/", "lib/storyClock"],
};

/** the packages a part may not import */
export const FORBIDDEN_PACKAGES: Partial<Record<Part, string[]>> = {
  engine: ["react", "react-dom", "react-i18next", "i18next", "zustand", "three", "@tanstack/react-router", "@kit"],
  castle: ["react-i18next", "i18next", "zustand", "@tanstack/react-router", "@kit"],
};

/** the part a file belongs to; the path is from src/, with slashes */
export function partOf(path: string): Part {
  for (const [part, folder] of Object.entries(PART_FOLDERS)) if (path.startsWith(folder)) return part as Part;
  return "shell";
}

const IMPORT = /\b(?:import|export)\s[^"'`;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)|\bimport\.meta\.glob\(\s*\[?\s*["']([^"']+)["']/g;

/** every module a source names: imports, re-exports, dynamic imports, and the first pattern of a glob */
export function importsOf(source: string): string[] {
  return [...source.matchAll(IMPORT)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);
}

/** the path from src/ that a specifier of a file means, or the name of the package when it is not the app's own */
export function resolveImport(from: string, specifier: string): { app: true; path: string } | { app: false; name: string } {
  if (specifier.startsWith("@/")) return { app: true, path: normalise(specifier.slice(2)) };
  if (specifier.startsWith(".")) {
    const folder = from.split("/").slice(0, -1).join("/");
    return { app: true, path: normalise(`${folder}/${specifier}`) };
  }
  if (specifier === "@kit" || specifier.startsWith("@kit/")) return { app: false, name: "@kit" };
  return { app: false, name: specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0] };
}

function normalise(path: string): string {
  const out: string[] = [];
  for (const piece of path.split("/")) {
    if (piece === "" || piece === ".") continue;
    if (piece === "..") out.pop();
    else out.push(piece);
  }
  return out.join("/");
}

/** every import of a file that crosses a border it may not; the path is from src/ */
export function boundaryProblems(path: string, source: string): string[] {
  const part = partOf(path);
  if (part === "shell") return [];
  const problems: string[] = [];
  for (const specifier of importsOf(source)) {
    const target = resolveImport(path, specifier);
    if (target.app) {
      if (!ALLOWED[part].some((allowed) => target.path === allowed.replace(/\/$/, "") || target.path.startsWith(allowed))) {
        problems.push(`${path}: the ${part} imports ${specifier}, which is ${target.path} of the app`);
      }
    } else if ((FORBIDDEN_PACKAGES[part] ?? []).includes(target.name)) {
      problems.push(`${path}: the ${part} imports the package ${target.name}`);
    }
  }
  return problems;
}
