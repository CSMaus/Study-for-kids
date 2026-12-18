/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KIT_CASE, KIT_SHIPPED, kitTheme } from "@kit/index";

// the sheets are read as files from the project folder, where the tests run: the test run does not process css
const index = readFileSync("ui-kit/src/index.css", "utf8");
const styles = readFileSync("src/styles.css", "utf8");

describe("The kit copied into ui-kit", () => {
  it("carries the one case pixel_art_cute, and no switch between cases", () => {
    expect(KIT_CASE).toBe("pixel_art_cute");
    expect(KIT_SHIPPED).toEqual(["pixel_art_cute"]);
  });

  it("opens light", () => {
    expect(kitTheme.colours.default).toBe("light");
  });

  it("brings no stylesheet from another address", () => {
    expect(kitTheme.type.imports ?? []).toEqual([]);
    for (const sheet of [index, styles]) expect(/@import\s+(url\()?["']?https?:/.test(sheet)).toBe(false);
  });

  it("has its fonts as packages: every face of the stacks is imported by the kit's sheet", () => {
    for (const face of ["@fontsource-variable/nunito", "@fontsource/dotgothic16", "@fontsource-variable/geist"]) {
      expect(index, face).toContain(face);
    }
    // a face that no stack names is not imported (the owner, 2026-12-18)
    expect(index).not.toContain("pixelify");
    const stacks = Object.values(kitTheme.type.fonts).join(" ");
    expect(stacks).toContain("Nunito Variable");
    // the pixel face for Cyrillic is out of every stack: it could hardly be read (the owner, 2026-12-17)
    expect(stacks).not.toContain("Pixelify");
    expect(stacks).toContain("DotGothic16");
  });

  it("has a palette with no pure white and no pure black", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const value of Object.values(kitTheme.colours[mode])) {
        if (typeof value === "string") expect(["#fff", "#ffffff", "#000", "#000000"]).not.toContain(value.toLowerCase());
      }
    }
  });
});

/** the relative luminance of a #rrggbb colour and the contrast of two (WCAG 2) */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

describe("The child look of the case", () => {
  const light = kitTheme.colours.light;
  const t = kitTheme;

  it("has square corners, a two-pixel border on panels, buttons and fields, and no glow", () => {
    expect(t.buttons.shape).toBe("square");
    expect(t.panels.style).toBe("bordered");
    expect(t.panels.corner).toBe(0);
    expect(t.panels.border).toBe(2);
    expect(t.inputs.border).toBe(2);
    for (const look of [t.buttons.plain.rest, t.buttons.plain.hover, t.buttons.plain.pressed, t.buttons.primary.rest, t.buttons.primary.hover, t.buttons.primary.pressed]) expect(look.border).toBe(2);
    expect(t.buttons.glow.on).toBe(false);
    expect(t.buttons.glass.on).toBe(false);
  });

  it("has a hard shadow under panels and buttons, shifted and with no blur, which a press takes away", () => {
    expect(t.panels.extraCss).toMatch(/\[data-slot="panel"\][^{]*\{[^}]*box-shadow: \d+px \d+px 0 var\(--c-border\)/);
    expect(t.buttons.extraCss).toMatch(/box-shadow: \d+px \d+px 0 var\(--c-foreground\)/);
    expect(t.buttons.extraCss).toMatch(/:active[^{]*\{[^}]*transform: translate\(\d+px, \d+px\); box-shadow: none/);
    for (const css of [t.panels.extraCss, t.buttons.extraCss]) expect(/box-shadow:[^;]*\d+px \d+px [1-9]\d*px/.test(css)).toBe(false);
  });

  it("makes everything a finger presses at least 44 by 44 pixels", () => {
    expect(t.inputs.height).toBeGreaterThanOrEqual(44);
    expect(t.buttons.extraCss).toMatch(/min-height: 44px/);
    expect(t.buttons.extraCss).toMatch(/min-width: 44px/);
    expect(t.panels.extraCss).toMatch(/select \{[^}]*min-height: 44px/);
    expect(t.topbar.height).toBeGreaterThanOrEqual(44);
  });

  it("puts the task panel under the world on a narrow screen and beside it on a wide one", () => {
    const css = t.panels.extraCss;
    expect(css).toMatch(/\[data-slot="stage"\] \{[^}]*flex-direction: row/);
    expect(css).toMatch(/@media \(max-width: \d+px\) \{\s*\[data-slot="stage"\] \{ flex-direction: column; \}/);
    expect(css).toMatch(/\[data-slot="stage-world"\] > canvas \{[^}]*touch-action: none/);
  });

  it("holds all motion still for less motion, by the setting and by the system", () => {
    const css = t.panels.extraCss;
    expect(css).toContain('html[data-motion="reduced"]');
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("animation: none !important");
  });

  it("reads on the light ground: the text 4.5 to 1, the borders and the ring 3 to 1", () => {
    for (const ground of [light.background, light.card]) {
      for (const ink of [light.foreground, light["muted-foreground"], light.selected, light.link, light.value, light.destructive]) {
        expect(contrast(ink as string, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
      for (const line of [light.border, light.ring]) expect(contrast(line as string, ground), `${line} on ${ground}`).toBeGreaterThanOrEqual(3);
    }
    // the ink of a filled primary button, and of the pressed one
    expect(contrast(light.foreground, light.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(light.primary, light.foreground)).toBeGreaterThanOrEqual(4.5);
  });

  it("has its fonts in the three faces of the case, with Korean left to the system's own face at the end of each stack", () => {
    for (const stack of Object.values(t.type.fonts)) expect(stack.trim().endsWith("sans-serif") || stack.trim().endsWith("monospace")).toBe(true);
  });
});
