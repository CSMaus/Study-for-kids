import { describe, expect, it } from "vitest";
import { boundaryProblems, importsOf, partOf, resolveImport } from "@/test/boundaries";

/** the source of every file of each part that has borders, by path from src/ (the folders may be empty for now) */
const sources = {
  ...import.meta.glob<string>(["./look/**/*.{ts,tsx}", "./world/**/*.{ts,tsx}", "./lessons/**/*.{ts,tsx}", "./castle/**/*.{ts,tsx}"], { query: "?raw", import: "default", eager: true }),
};

describe("The parts of the app", () => {
  it("are told apart by their folders", () => {
    expect(partOf("world/blocks.ts")).toBe("world");
    expect(partOf("lessons/engine/hints.ts")).toBe("engine");
    expect(partOf("lessons/topics/addition/lesson.ts")).toBe("topics");
    expect(partOf("routes/index.tsx")).toBe("shell");
    expect(partOf("components/AppBar.tsx")).toBe("shell");
    expect(partOf("lessons/other.ts")).toBe("shell");
  });

  it("read every way a module is named: import, re-export, dynamic import, glob", () => {
    const text = [
      'import a from "x";',
      'import { b } from "y/z";',
      'import type { C } from "@/lessons/engine/c";',
      'export { d } from "../world/d";',
      'import "side";',
      'const e = await import("lazy");',
      'const f = import.meta.glob("./*/*.json", { eager: true });',
    ].join("\n");
    expect(importsOf(text)).toEqual(["x", "y/z", "@/lessons/engine/c", "../world/d", "side", "lazy", "./*/*.json"]);
  });

  it("resolve a relative path against the file that has it, and an alias against src", () => {
    expect(resolveImport("world/a/b.ts", "../../routes/x")).toEqual({ app: true, path: "routes/x" });
    expect(resolveImport("world/a/b.ts", "./c")).toEqual({ app: true, path: "world/a/c" });
    expect(resolveImport("world/a.ts", "@/lessons/engine/x")).toEqual({ app: true, path: "lessons/engine/x" });
    expect(resolveImport("world/a.ts", "three/examples/jsm/x")).toEqual({ app: false, name: "three" });
    expect(resolveImport("world/a.ts", "@tanstack/react-router")).toEqual({ app: false, name: "@tanstack/react-router" });
    expect(resolveImport("world/a.ts", "@kit/index")).toEqual({ app: false, name: "@kit" });
  });
});

describe("The borders between the parts", () => {
  it("keep the world free of the rest of the app", () => {
    expect(boundaryProblems("world/a.ts", 'import { x } from "./b"; import * as THREE from "three"; import { t } from "@/lib/storyClock";')).toEqual([]);
    expect(boundaryProblems("world/a.ts", 'import { x } from "@/lessons/engine/hints";')).toHaveLength(1);
    expect(boundaryProblems("world/a.ts", 'import { x } from "@/routes/index";')).toHaveLength(1);
    expect(boundaryProblems("world/a.ts", 'import { x } from "@/components/AppBar";')).toHaveLength(1);
    expect(boundaryProblems("world/a/b.ts", 'import { x } from "../../lessons/topics/t/x";')).toHaveLength(1);
    expect(boundaryProblems("world/a.ts", 'export { x } from "@/lib/store";')).toHaveLength(1);
  });

  it("keep the engine free of the world and of React", () => {
    expect(boundaryProblems("lessons/engine/a.ts", 'import { x } from "./b"; import { y } from "@/lessons/engine/c";')).toEqual([]);
    expect(boundaryProblems("lessons/engine/a.ts", 'import { x } from "@/world/blocks";')).toHaveLength(1);
    expect(boundaryProblems("lessons/engine/a.ts", 'import { x } from "../../world/blocks";')).toHaveLength(1);
    expect(boundaryProblems("lessons/engine/a.ts", 'import { useState } from "react";')).toHaveLength(1);
    expect(boundaryProblems("lessons/engine/a.ts", 'import { Button } from "@kit/index";')).toHaveLength(1);
    expect(boundaryProblems("lessons/engine/a.ts", 'import { create } from "zustand";')).toHaveLength(1);
    expect(boundaryProblems("lessons/engine/a.ts", 'import { x } from "@/routes/index";')).toHaveLength(1);
    expect(boundaryProblems("lessons/engine/a.ts", 'const m = await import("@/world/blocks");')).toHaveLength(1);
  });

  it("let a topic use the engine, the words of the world and the texts, and nothing of the shell", () => {
    const source = 'import { a } from "@/lessons/engine/a"; import { b } from "@/world/words"; import { lineText } from "@/explain/texts"; import { c } from "./c";';
    expect(boundaryProblems("lessons/topics/addition/lesson.ts", source)).toEqual([]);
    expect(boundaryProblems("lessons/topics/addition/lesson.ts", 'import { x } from "@/components/WorldFrame";')).toHaveLength(1);
    expect(boundaryProblems("lessons/topics/addition/lesson.ts", 'import { x } from "@/routes/index";')).toHaveLength(1);
  });

  it("let the castle use the world, the texts and the story clock, and nothing of the pages, the store or the lessons", () => {
    expect(partOf("castle/kit/builder.ts")).toBe("castle");
    const source = 'import { a } from "@/world/guest"; import { b } from "@/world/palette"; import { lineText } from "@/explain/texts"; import { c } from "./c"; import * as THREE from "three";';
    expect(boundaryProblems("castle/a.ts", source)).toEqual([]);
    expect(boundaryProblems("castle/a.ts", 'import { x } from "@/routes/castle";')).toHaveLength(1);
    expect(boundaryProblems("castle/a.ts", 'import { x } from "@/components/AppBar";')).toHaveLength(1);
    expect(boundaryProblems("castle/a.ts", 'import { x } from "@/lib/store";')).toHaveLength(1);
    expect(boundaryProblems("castle/a.ts", 'import { x } from "@/lessons/engine/hints";')).toHaveLength(1);
    expect(boundaryProblems("castle/a.ts", 'import { useNavigate } from "@tanstack/react-router";')).toHaveLength(1);
    expect(boundaryProblems("castle/rooms/r/a.ts", 'import { x } from "../../../routes/x";')).toHaveLength(1);
    expect(boundaryProblems("world/a.ts", 'import { x } from "@/castle/outer/place";')).toHaveLength(1);
  });

  it("leave the shell free to import every part", () => {
    expect(boundaryProblems("routes/index.tsx", 'import { a } from "@/world/a"; import { b } from "@/lessons/engine/b"; import { c } from "@/lessons/topics/t/c";')).toEqual([]);
  });

  it("hold in every file of the world, the engine and the topics that the app has", () => {
    for (const [name, text] of Object.entries(sources)) {
      expect(boundaryProblems(name.replace(/^\.\//, ""), text), name).toEqual([]);
    }
  });
});
