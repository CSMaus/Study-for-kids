import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Cells, StageLabel } from "@kit/index";
import { stageCss, TOUCH_SIZE } from "../ui-kit/config/pixel_art_cute/stage.ts";

/**
 * the elements the kit gives a page with a world on it: a label at a point of the world's place, and cells that are only
 * read. the page gives the point and the cells; the kit writes where the label stands and how both look.
 */

describe("The label at a point of the world's place", () => {
  it("is a plain label that writes its point into the variables of its own style, and a button when it is given something to do", () => {
    const label = renderToStaticMarkup(createElement(StageLabel, { x: 120, y: 48 }, "Дом"));
    expect(label).toContain('data-slot="stage-label"');
    expect(label).toContain("--label-x:120px");
    expect(label).toContain("--label-y:48px");
    expect(label.startsWith("<div")).toBe(true);
    const button = renderToStaticMarkup(createElement(StageLabel, { x: 3, y: 4, onClick: () => undefined }, "Дальше"));
    expect(button.startsWith("<button")).toBe(true);
    expect(button).toContain('type="button"');
  });

  it("rounds a point that falls between pixels, and takes any number a world reports, on 1000 points", () => {
    for (let i = 0; i < 1000; i++) {
      const x = (i * 7919) % 1600 + 0.37;
      const y = (i * 104729) % 900 + 0.61;
      const markup = renderToStaticMarkup(createElement(StageLabel, { x, y }, "·"));
      expect(markup).toContain(`--label-x:${Math.round(x)}px`);
      expect(markup).toContain(`--label-y:${Math.round(y)}px`);
    }
  });

  it("is a board with a two-pixel frame and a shadow shifted aside, in the plain face, and never smaller than a finger", () => {
    const rule = stageCss.split('[data-slot="stage-label"] {')[1].split("}")[0];
    expect(rule).toContain("var(--panel-border) solid var(--c-border)");
    expect(rule).toMatch(/box-shadow: \d+px \d+px 0 var\(--c-border\)/);
    expect(rule).toContain("font-family: var(--font-body)");
    expect(rule).toContain("left: var(--label-x)");
    expect(rule).toContain("top: var(--label-y)");
    expect(rule).toContain(`min-width: ${TOUCH_SIZE}px`);
    expect(rule).toContain(`min-height: ${TOUCH_SIZE}px`);
    expect(TOUCH_SIZE).toBeGreaterThanOrEqual(44);
  });
});

describe("The cells that are only read", () => {
  it("hold what the page puts in them, close together, wrapping onto the next row", () => {
    const markup = renderToStaticMarkup(createElement(Cells, null, createElement("span", null, "7 + 5"), createElement("span", null, "9 + 4")));
    expect(markup).toContain('data-slot="cells"');
    expect(markup).toContain("7 + 5");
    const rule = stageCss.split('[data-slot="cells"] {')[1].split("}")[0];
    expect(rule).toContain("flex-wrap: wrap");
    expect(rule).toMatch(/gap: [1-9]px/);
  });
});

describe("A condition of several lines", () => {
  it("is kept as paragraphs by the sheet, with a small gap, and the sheet no longer holds the line break of the text", () => {
    expect(stageCss).not.toContain("pre-line");
    expect(stageCss).toMatch(/\[data-part="condition"\] \{ display: flex; flex-direction: column; gap: \d+px; \}/);
  });
});
