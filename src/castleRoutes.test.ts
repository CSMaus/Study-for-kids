import { describe, expect, it } from "vitest";

/**
 * the files of the routes of the castle are in the pack of the first page, whatever the page does: the router takes out of a route only its component, and what the rest of the file names
 * (`validateSearch`, `beforeLoad`, the module's own lines) stays in the pack with all it imports. so nothing of the castle (its data, its rooms, its plan, its pieces) may be named by that
 * rest: a route takes its address as it is, and the page, which is loaded on demand, reads it. the rule is held on the text of every route of the castle:
 *
 *  - a value that is imported from the castle (`@/castle/...`, `@/lib/castle...`, `@/components/Castle...`) is named only inside the body of a function of the file, and a type may be imported;
 *  - the rest of the file names no function of the file but the component of the route;
 *  - the address is passed through: `validateSearch: (search: Record<string, unknown>) => search`.
 */

const files = import.meta.glob<string>("./routes/castle*.tsx", { query: "?raw", import: "default", eager: true });

const CASTLE = /^(@\/castle(\/|$)|@\/lib\/castle|@\/components\/Castle)/;

/** the names that an import brings in as values (not types), with where from */
function valueImports(text: string): { name: string; from: string }[] {
  const out: { name: string; from: string }[] = [];
  for (const match of text.matchAll(/import\s+(type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g)) {
    if (match[1]) continue;
    const [, , clause, from] = match;
    const braces = clause.match(/\{([\s\S]*)\}/);
    const rest = clause.replace(/\{[\s\S]*\}/, "");
    for (const part of rest.split(",")) {
      const name = part.replace(/\*\s*as\s+/, "").trim();
      if (name) out.push({ name, from });
    }
    for (const part of braces ? braces[1].split(",") : []) {
      const piece = part.trim();
      if (!piece || piece.startsWith("type ")) continue;
      out.push({ name: piece.split(/\s+as\s+/).pop() as string, from });
    }
  }
  return out;
}

/** the file with its imports and the bodies of its top-level functions taken out, and the names of those functions */
function restOf(text: string): { rest: string; functions: string[] } {
  const functions: string[] = [];
  // the comments name things too, and they are in no pack
  let rest = text
    .replace(/import\s+[\s\S]*?\s+from\s+["'][^"']+["'];?/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  for (;;) {
    const head = /^(?:export\s+)?(?:async\s+)?function\s+(\w+)[^\n]*\{\s*$/m.exec(rest);
    if (!head) break;
    functions.push(head[1]);
    let depth = 1;
    let at = head.index + head[0].length;
    while (at < rest.length && depth > 0) {
      if (rest[at] === "{") depth++;
      else if (rest[at] === "}") depth--;
      at++;
    }
    rest = rest.slice(0, head.index) + rest.slice(at);
  }
  return { rest, functions };
}

/** what a route file does wrong by the rule; nothing when it holds */
function routeProblems(text: string): string[] {
  const problems: string[] = [];
  const { rest, functions } = restOf(text);
  for (const { name, from } of valueImports(text)) {
    if (CASTLE.test(from) && new RegExp(`\\b${name}\\b`).test(rest)) problems.push(`${name} (from ${from}) is named outside the body of a function`);
  }
  const component = /component:\s*(\w+)/.exec(rest)?.[1];
  for (const name of functions) {
    if (name !== component && new RegExp(`\\b${name}\\b`).test(rest)) problems.push(`${name} is a function of the file and is named outside it`);
  }
  if (/validateSearch/.test(text) && !/validateSearch:\s*\(search: Record<string, unknown>\)\s*=>\s*search,/.test(text)) problems.push("validateSearch does something with the address");
  return problems;
}

describe("The routes of the castle", () => {
  it("are all read: the page, the gallery, the unlock sheet, the viewers of the castle and its site, the dragon and the walk", () => {
    expect(Object.keys(files).map((name) => name.replace("./routes/", "")).sort()).toEqual(["castle-dragon.tsx", "castle-gallery.tsx", "castle-outer.tsx", "castle-site.tsx", "castle-unlock.tsx", "castle-walk.tsx", "castle.tsx"]);
  });

  it.each(Object.entries(files))("%s names nothing of the castle outside its component, and passes the address as it is", (_name, text) => {
    expect(routeProblems(text)).toEqual([]);
  });

  it("finds the faults it is for: a value of the castle read by validateSearch, by a helper, or at the top of the file", () => {
    const route = (head: string, search: string) => `import { createFileRoute } from "@tanstack/react-router";\n${head}\nexport const Route = createFileRoute("/x")({\n  validateSearch: ${search},\n  component: Page,\n});\nfunction Page() {\n  return gallerySearch({});\n}\n`;
    const gallery = 'import { gallerySearch } from "@/castle/gallery";';
    expect(routeProblems(route(gallery, "(search: Record<string, unknown>) => search"))).toEqual([]);
    expect(routeProblems(route(gallery, "(search: Record<string, unknown>) => gallerySearch(search)"))).toHaveLength(2);
    expect(routeProblems(route(`${gallery}\nconst first = gallerySearch({});`, "(search: Record<string, unknown>) => search"))).toHaveLength(1);
    expect(routeProblems(route('import type { GallerySearch } from "@/castle/gallery";', "(search: Record<string, unknown>) => search"))).toEqual([]);
    const helped = 'import { builtRooms } from "@/castle/rooms/registry";\nexport const Route = createFileRoute("/x")({\n  validateSearch: (search: Record<string, unknown>) => search,\n  beforeLoad: () => helper(),\n  component: Page,\n});\nfunction helper() {\n  return builtRooms();\n}\nfunction Page() {\n  return null;\n}\n';
    expect(routeProblems(helped)).toEqual(["helper is a function of the file and is named outside it"]);
    expect(routeProblems(route('import { x as gallerySearch } from "@/lib/castleEntry";', "(search: Record<string, unknown>) => search"))).toEqual([]);
    expect(routeProblems(route('import { x as gallerySearch } from "@/lib/castleEntry";\nconst y = gallerySearch;', "(search: Record<string, unknown>) => search"))).toHaveLength(1);
  });
});
