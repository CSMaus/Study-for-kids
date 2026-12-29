import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { TitleViewProps } from "@/castle/plan/TitleView";
import { snapshotKey, type Look } from "@/lib/titleSnapshot";
import { currentBand } from "@/world/band";
import type { Picture } from "@/world/vocabulary";

// what the mocks saw: whether the code of the drawn picture was loaded, whether the browser was asked for WebGL, what was read and kept, and how the drawn picture was told to stand
const seen = vi.hoisted(() => ({
  imported: 0,
  webgl: true,
  asked: 0,
  // the nearest kept picture the base gives, and the key it was kept under
  reading: { image: null as Blob | null, usable: true, key: null as string | null },
  looks: [] as Look[],
  written: [] as { key: string; look: Look | undefined }[],
  props: [] as TitleViewProps[],
  // the drawn picture hands its canvas over at once, as the real one does when it is drawn whole; a case may keep it from doing so, to look at the time before
  hands: true,
  silent: false,
  // the look the game is drawn in
  mode: "classic" as "classic" | "new",
}));

vi.mock("@/look/mode", async (original) => ({ ...(await original<typeof import("@/look/mode")>()), lookMode: () => seen.mode }));

vi.mock("@/castle/plan/TitleView", () => {
  seen.imported++;
  return {
    TitleView: (props: TitleViewProps) => {
      seen.props.push(props);
      const { onReady, onPicture } = props;
      useEffect(() => {
        onReady?.();
        if (seen.hands) onPicture?.(document.createElement("canvas"));
      }, [onReady, onPicture]);
      return <canvas data-testid="live" />;
    },
  };
});

vi.mock("@/lib/webgl", () => ({
  webglAvailable: () => {
    seen.asked++;
    return seen.webgl;
  },
}));

vi.mock("@/lib/titleSnapshot", async (original) => ({
  ...(await original<typeof import("@/lib/titleSnapshot")>()),
  openEarly: () => {},
  sceneVersion: async () => "scene",
  readNearest: (look: Look) => {
    seen.looks.push(look);
    // a base that never answers (WebKit, while a deletion of it waits)
    return seen.silent ? new Promise(() => {}) : Promise.resolve(seen.reading);
  },
  writeSnapshot: async (key: string, _image: Blob, look?: Look) => {
    seen.written.push({ key, look });
    return true;
  },
  copyCanvas: async () => new Blob(["copied"], { type: "image/webp" }),
}));

const village: Picture = [];
const kept = () => new Blob(["kept"], { type: "image/webp" });
/** the key of the picture the component asks for in these cases (a window of 1280 by 800, by day) */
const exactKey = () => snapshotKey({ scene: "scene", mode: "classic", picture: village, night: false, width: 1280, height: 800, ratio: window.devicePixelRatio || 1, band: currentBand() });

/** the component afresh: the answer about WebGL is kept for the page, so each case loads it anew */
async function backdrop(reducedMotion = false, night = false) {
  vi.resetModules();
  const { CastleBackdrop } = await import("./CastleBackdrop");
  const view = render(<CastleBackdrop picture={village} night={night} reducedMotion={reducedMotion} at="start" />);
  return {
    ...view,
    layer: () => view.container.querySelector('[data-slot="game-backdrop"]'),
    image: () => view.container.querySelector('img[data-part="picture"]') as HTMLImageElement | null,
    live: () => view.container.querySelector('[data-testid="live"]'),
  };
}

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

describe("The picture behind the start screen", () => {
  beforeEach(() => {
    Object.assign(seen, { imported: 0, webgl: true, asked: 0, reading: { image: null, usable: true, key: null }, looks: [], written: [], props: [], hands: true, silent: false, mode: "classic" });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 1280, bottom: 800, width: 1280, height: 800, toJSON: () => ({}) });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:kept", revokeObjectURL: () => {} }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("with less motion shows a kept picture of this very key at once and never loads the code of the drawn one nor asks for WebGL", async () => {
    seen.reading = { image: kept(), usable: true, key: exactKey() };
    const { image, layer, live } = await backdrop(true);
    await waitFor(() => expect(image()).not.toBeNull());
    expect(image()?.getAttribute("src")).toBe("blob:kept");
    expect(layer()?.hasAttribute("data-ready")).toBe(false);
    fireEvent.load(image() as HTMLImageElement);
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    // well past the wait for an idle page and the version of the code
    await waitFor(() => expect(image()?.getAttribute("data-kept")).toBe("kept"), { timeout: 2000 });
    await wait(300);
    // the first case of the file: the mock of the drawn picture's code would have counted its loading
    expect(seen.imported).toBe(0);
    expect(seen.props).toEqual([]);
    expect(seen.asked).toBe(0);
    expect(live()).toBeNull();
  });

  it("asks for the nearest picture by the night, the window and the village, without waiting for the version of the code", async () => {
    seen.reading = { image: kept(), usable: true, key: "an older code" };
    const { image } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    expect(seen.looks[0]).toMatchObject({ night: false, width: 1280, height: 800 });
    expect(typeof seen.looks[0].village).toBe("string");
    expect(image()?.getAttribute("data-kept")).toBe("near");
  });

  it("with less motion shows a picture of another key at once, then makes the live one behind it and lets it take over", async () => {
    seen.reading = { image: kept(), usable: true, key: "an older code" };
    seen.hands = false;
    const { image, live } = await backdrop(true);
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    await waitFor(() => expect(live()).not.toBeNull());
    const props = seen.props.at(-1) as TitleViewProps;
    expect(props.held).toBe(true);
    expect(props.reducedMotion).toBe(true);
    expect(image()?.hasAttribute("data-near")).toBe(true);
  });

  it("shows a kept picture at once and makes the live one behind it once the image is on the screen, held at its first moment and paced", async () => {
    seen.reading = { image: kept(), usable: true, key: exactKey() };
    seen.hands = false;
    const { image, layer, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    await wait(100);
    // the code of the live picture is not asked for while the image is on its way
    expect(seen.props).toEqual([]);
    fireEvent.load(image() as HTMLImageElement);
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    await waitFor(() => expect(live()).not.toBeNull());
    const props = seen.props.at(-1) as TitleViewProps;
    expect(props.held).toBe(true);
    expect(typeof props.paced).toBe("function");
    expect(typeof props.onPicture).toBe("function");
    // the image lies over the live canvas, which is made behind it
    expect(image()?.hasAttribute("data-leaving")).toBe(false);
    expect(layer()?.lastElementChild?.previousElementSibling).toBe(image());
  });

  it("lets the live picture go on from its first moment once it is drawn: the image fades out over it and is taken out, and the picture is kept anew with what it shows", async () => {
    seen.reading = { image: kept(), usable: true, key: exactKey() };
    const { image, layer, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    await waitFor(() => expect(image()?.hasAttribute("data-leaving")).toBe(true));
    expect(live()).not.toBeNull();
    expect((seen.props.at(-1) as TitleViewProps).held).toBe(false);
    await waitFor(() => expect(seen.written).toHaveLength(1));
    expect(seen.written[0].key).toBe(exactKey());
    expect(seen.written[0].look).toMatchObject({ night: false, width: 1280, height: 800 });
    await waitFor(() => expect(image()).toBeNull(), { timeout: 2000 });
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
  });

  it("with none kept shows the picture built into the game at once, then the live one behind it, and keeps that", async () => {
    const { image, layer, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    expect(image()?.getAttribute("data-kept")).toBe("base");
    expect(image()?.getAttribute("src")).toMatch(/day-1280x800.*\.webp/);
    expect(image()?.hasAttribute("data-near")).toBe(true);
    fireEvent.load(image() as HTMLImageElement);
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    await waitFor(() => expect(live()).not.toBeNull());
    await waitFor(() => expect(seen.written).toHaveLength(1));
    expect(seen.written[0].key).toMatch(/^v\d+-/);
  });

  it("in the new look never shows the built-in picture of the old castle, however long the live one takes, and keeps the live one as the new look's", async () => {
    seen.mode = "new";
    seen.silent = true;
    const { image, live } = await backdrop();
    // past the wait for the kept pictures: a picture of the new look, or none
    await wait(300);
    const src = image()?.getAttribute("src");
    if (src) {
      expect(src).toMatch(/new-day-/);
      fireEvent.load(image() as HTMLImageElement);
    }
    await waitFor(() => expect(live()).not.toBeNull(), { timeout: 2000 });
    expect(seen.looks[0].mode).toBe("new");
    await waitFor(() => expect(seen.written[0]?.look?.mode).toBe("new"));
  });

  it("when the base of kept pictures never answers shows the built-in picture all the same, soon, and makes the live one behind it", async () => {
    seen.silent = true;
    seen.hands = false;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 844, bottom: 390, width: 844, height: 390, toJSON: () => ({}) });
    const { image, layer, live } = await backdrop(false, true);
    await waitFor(() => expect(image()).not.toBeNull(), { timeout: 400 });
    expect(image()?.getAttribute("data-kept")).toBe("base");
    expect(image()?.getAttribute("src")).toMatch(/night-844x390.*\.webp/);
    fireEvent.load(image() as HTMLImageElement);
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    await waitFor(() => expect(live()).not.toBeNull());
    // the drawn picture has not handed over yet: the built-in one stays on the screen
    expect(image()).not.toBeNull();
  });

  it("by night shows the night's built-in picture, and of the window's shape", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 844, bottom: 390, width: 844, height: 390, toJSON: () => ({}) });
    const { image } = await backdrop(false, true);
    await waitFor(() => expect(image()).not.toBeNull());
    expect(image()?.getAttribute("src")).toMatch(/night-844x390.*\.webp/);
  });

  it("in a browser that keeps nothing shows the built-in picture, draws the live one and copies nothing", async () => {
    seen.reading = { image: null, usable: false, key: null };
    const { image, layer, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    await waitFor(() => expect(live()).not.toBeNull());
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    await wait(200);
    expect(seen.written).toEqual([]);
  });

  it("with none kept and no WebGL keeps showing the built-in picture", async () => {
    seen.webgl = false;
    const { container, image } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    await waitFor(() => expect(seen.asked).toBe(1));
    await wait(300);
    expect(image()).not.toBeNull();
    expect(seen.props).toEqual([]);
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("with a kept picture and no WebGL keeps showing the picture", async () => {
    seen.webgl = false;
    seen.reading = { image: kept(), usable: true, key: exactKey() };
    const { image, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    await wait(300);
    expect(image()).not.toBeNull();
    expect(live()).toBeNull();
    expect(seen.props).toEqual([]);
  });

  it("shows the built-in picture when the kept image cannot be read, and draws the live one when neither can", async () => {
    seen.reading = { image: new Blob(["broken"], { type: "image/webp" }), usable: true, key: exactKey() };
    const { image, live } = await backdrop(true);
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.error(image() as HTMLImageElement);
    await waitFor(() => expect(image()?.getAttribute("data-kept")).toBe("base"));
    fireEvent.error(image() as HTMLImageElement);
    await waitFor(() => expect(live()).not.toBeNull());
    expect(image()).toBeNull();
  });
});
