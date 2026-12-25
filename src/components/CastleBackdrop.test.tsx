import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { TitleViewProps } from "@/castle/plan/TitleView";
import type { Picture } from "@/world/vocabulary";

// what the mocks saw: whether the code of the drawn picture was loaded, whether the browser was asked for WebGL, what was read and kept, and how the drawn picture was told to stand
const seen = vi.hoisted(() => ({
  imported: 0,
  webgl: true,
  asked: 0,
  reading: { image: null as Blob | null, usable: true },
  written: [] as string[],
  props: [] as TitleViewProps[],
  // the drawn picture hands its canvas over at once, as the real one does when it is drawn whole; a case may keep it from doing so, to look at the time before
  hands: true,
}));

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
  sceneVersion: async () => "scene",
  readSnapshot: async () => seen.reading,
  writeSnapshot: async (key: string) => {
    seen.written.push(key);
    return true;
  },
  copyCanvas: async () => new Blob(["copied"], { type: "image/webp" }),
}));

const village: Picture = [];
const kept = () => new Blob(["kept"], { type: "image/webp" });

/** the component afresh: the answer about WebGL is kept for the page, so each case loads it anew */
async function backdrop(reducedMotion = false) {
  vi.resetModules();
  const { CastleBackdrop } = await import("./CastleBackdrop");
  const view = render(<CastleBackdrop picture={village} night={false} reducedMotion={reducedMotion} at="start" />);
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
    Object.assign(seen, { imported: 0, webgl: true, asked: 0, reading: { image: null, usable: true }, written: [], props: [], hands: true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 1280, bottom: 800, width: 1280, height: 800, toJSON: () => ({}) });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:kept", revokeObjectURL: () => {} }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("with less motion shows a kept picture at once and never loads the code of the drawn one nor asks for WebGL", async () => {
    seen.reading = { image: kept(), usable: true };
    const { image, layer, live } = await backdrop(true);
    await waitFor(() => expect(image()).not.toBeNull());
    expect(image()?.getAttribute("src")).toBe("blob:kept");
    expect(layer()?.hasAttribute("data-ready")).toBe(false);
    fireEvent.load(image() as HTMLImageElement);
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    // well past the wait for an idle page
    await wait(500);
    // the first case of the file: the mock of the drawn picture's code would have counted its loading
    expect(seen.imported).toBe(0);
    expect(seen.props).toEqual([]);
    expect(seen.asked).toBe(0);
    expect(live()).toBeNull();
  });

  it("shows a kept picture at once and makes the live one behind it, held at its first moment and paced", async () => {
    seen.reading = { image: kept(), usable: true };
    seen.hands = false;
    const { image, layer, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
    expect(seen.props).toEqual([]);
    await waitFor(() => expect(live()).not.toBeNull());
    const props = seen.props.at(-1) as TitleViewProps;
    expect(props.held).toBe(true);
    expect(typeof props.paced).toBe("function");
    expect(typeof props.onPicture).toBe("function");
    // the image lies over the live canvas, which is made behind it
    expect(image()?.hasAttribute("data-leaving")).toBe(false);
    expect(layer()?.lastElementChild?.previousElementSibling).toBe(image());
  });

  it("lets the live picture go on from its first moment once it is drawn: the image fades out over it and is taken out, and the picture is kept anew", async () => {
    seen.reading = { image: kept(), usable: true };
    const { image, layer, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.load(image() as HTMLImageElement);
    await waitFor(() => expect(image()?.hasAttribute("data-leaving")).toBe(true));
    expect(live()).not.toBeNull();
    expect((seen.props.at(-1) as TitleViewProps).held).toBe(false);
    await waitFor(() => expect(seen.written).toHaveLength(1));
    await waitFor(() => expect(image()).toBeNull());
    expect(layer()?.hasAttribute("data-ready")).toBe(true);
  });

  it("with none kept draws the picture live after the page is idle, says it is there, and keeps it", async () => {
    const { layer, live } = await backdrop();
    expect(live()).toBeNull();
    await waitFor(() => expect(live()).not.toBeNull());
    expect((seen.props.at(-1) as TitleViewProps).held).toBe(false);
    await waitFor(() => expect(layer()?.hasAttribute("data-ready")).toBe(true));
    await waitFor(() => expect(seen.written).toHaveLength(1));
    expect(seen.written[0]).toMatch(/^v\d+-/);
  });

  it("in a browser that keeps nothing draws the picture live as before and copies nothing", async () => {
    seen.reading = { image: null, usable: false };
    const { layer, live } = await backdrop();
    await waitFor(() => expect(live()).not.toBeNull());
    await waitFor(() => expect(layer()?.hasAttribute("data-ready")).toBe(true));
    expect(seen.props.every((p) => p.onPicture === undefined && !p.held)).toBe(true);
    expect(seen.written).toEqual([]);
  });

  it("with none kept and no WebGL leaves the cover as it is", async () => {
    seen.webgl = false;
    const { container, layer } = await backdrop();
    await waitFor(() => expect(seen.asked).toBe(1));
    expect(layer()).toBeNull();
    await wait(500);
    expect(seen.props).toEqual([]);
    expect(container.querySelector("canvas")).toBeNull();
  });

  it("with a kept picture and no WebGL keeps showing the picture", async () => {
    seen.webgl = false;
    seen.reading = { image: kept(), usable: true };
    const { image, live } = await backdrop();
    await waitFor(() => expect(image()).not.toBeNull());
    await wait(500);
    expect(image()).not.toBeNull();
    expect(live()).toBeNull();
    expect(seen.props).toEqual([]);
  });

  it("draws the picture live when the kept image cannot be read", async () => {
    seen.reading = { image: new Blob(["broken"], { type: "image/webp" }), usable: true };
    const { image, live } = await backdrop(true);
    await waitFor(() => expect(image()).not.toBeNull());
    fireEvent.error(image() as HTMLImageElement);
    await waitFor(() => expect(live()).not.toBeNull());
    expect(image()).toBeNull();
  });
});
