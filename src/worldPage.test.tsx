import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createAppRouter } from "@/router";
import { CAMERA_NAMES } from "@/world/cameras";
import { GALLERY, VIEW_IDS } from "@/world/gallery";

async function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});

afterEach(() => cleanup());

describe("The gallery page of the world", () => {
  it("opens in development, has one heading, the place of the world and a panel with a way to every view, camera and light", async () => {
    const router = await open("/world");
    expect(router.state.location.pathname).toBe("/world");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(GALLERY.title);
    expect(document.querySelector('[data-slot="stage"] [data-slot="stage-world"]')).not.toBeNull();
    const links = Array.from(document.querySelectorAll('[data-slot="side"] a')).map((a) => a.textContent);
    for (const id of VIEW_IDS) expect(links, id).toContain(id);
    for (const name of CAMERA_NAMES) expect(links, name).toContain(name);
    for (const light of [GALLERY.auto, GALLERY.day, GALLERY.night, GALLERY.still]) expect(links, light).toContain(light);
  });

  it("says, where the world would be, that the browser cannot draw it, and keeps the rest of the page", async () => {
    await open("/world?view=rows&cam=village");
    const world = document.querySelector('[data-slot="stage-world"]');
    expect(world?.querySelector('[data-slot="notice"]')).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
  });

  it("reads its view, camera and light from the address", async () => {
    const router = await open("/world?view=rows&cam=village&light=night&still=true");
    expect(router.state.matches[router.state.matches.length - 1].search).toEqual({ view: "rows", cam: "village", light: "night", still: true });
  });
});
