import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createAppRouter } from "@/router";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { GrownupSave } from "@/components/GrownupSave";
import { buildLesson, emptyAccount, keep, learn, occasionKey, parseAccount, parseProgress, start } from "@/lessons/engine";
import type { Run } from "@/lessons/engine";
import { TOPICS } from "@/lessons/topics";
import { ACCOUNT_NAME, PROGRESS_NAME, today } from "@/lib/lessons";
import { qrMatrix, qrPath, readQr } from "@/lib/qr";
import { buildSave, checksum, exportCode, readSave, saveLink, saveText, toCodes } from "@/lib/save";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import saveSource from "@/components/GrownupSave.tsx?raw";
import libSource from "@/lib/save.ts?raw";
import qrSource from "@/lib/qr.ts?raw";

const text = ru.grownup.save;
const fill = (template: string, values: Record<string, string | number>) => Object.entries(values).reduce((out, [key, value]) => out.replaceAll(`{{${key}}}`, String(value)), template);

vi.mock("@/lib/qr", async (original) => {
  const real = await original<typeof import("@/lib/qr")>();
  return { ...real, readQr: vi.fn(real.readQr), scanImage: vi.fn(async (file: Blob) => (file as File).name.startsWith("code-") ? (file as File).name.slice(5) : null) };
});

const finished = (lesson: ReturnType<typeof buildLesson>): Run => ({ ...start(lesson), step: lesson.steps.length, phase: "finished" });

/** a device on which the lessons of the given seeds of each topic were finished */
function played(seeds: readonly number[], day = "2026-12-01") {
  let lessons = { version: 1 as const, open: {}, done: {} } as ReturnType<typeof parseProgress>;
  let account = emptyAccount();
  for (const seed of seeds) {
    const lesson = buildLesson(TOPICS.addition.lesson, seed);
    lessons = keep(lessons, occasionKey("addition/lesson", seed), lesson, finished(lesson), day);
    account = learn(account, lesson, finished(lesson));
  }
  return { lessons, account };
}

function setDevice(device: ReturnType<typeof played> | null) {
  useStore.setState({
    ...emptyStored(),
    progress: device ? { [PROGRESS_NAME]: device.lessons, [ACCOUNT_NAME]: device.account } : {},
  });
}

const doneKeys = () => Object.keys(parseProgress(useStore.getState().progress[PROGRESS_NAME]).done).sort();
const press = (name: string) => screen.getByRole("button", { name });
const say = (part: string) => document.querySelector(`[data-part="${part}"]`)?.textContent ?? "";

/** the three requests a page could make, as spies that fail the test when they are called */
function watchNetwork() {
  const fetchSpy = vi.fn(() => Promise.reject(new Error("network")));
  const open = vi.fn();
  class Request {
    open = open;
    send = open;
    setRequestHeader = open;
  }
  const socket = vi.fn();
  const beacon = vi.fn(() => false);
  vi.stubGlobal("fetch", fetchSpy);
  vi.stubGlobal("XMLHttpRequest", Request);
  vi.stubGlobal("WebSocket", socket);
  Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
  return () => {
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(socket).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
  };
}

let url: { createObjectURL?: unknown; revokeObjectURL?: unknown };

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  setDevice(null);
  url = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
  URL.createObjectURL = vi.fn(() => "blob:stub");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  URL.createObjectURL = url.createObjectURL as typeof URL.createObjectURL;
  URL.revokeObjectURL = url.revokeObjectURL as typeof URL.revokeObjectURL;
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
  Reflect.deleteProperty(navigator, "sendBeacon");
  Reflect.deleteProperty(navigator, "mediaDevices");
  Reflect.deleteProperty(HTMLVideoElement.prototype, "videoWidth");
  Reflect.deleteProperty(HTMLVideoElement.prototype, "videoHeight");
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

async function openPage(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

/** the save of a small device as the one code it fits in, and the link to the page of the save that a camera opens from it */
function smallSave() {
  const save = buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: {} }, "0123456789abcdef", "2026-12-17");
  const made = exportCode(save);
  const code = made.kind === "full" ? made.code : "";
  return { save, code, link: saveLink(code, window.location.origin, import.meta.env.BASE_URL) };
}

describe("A save in the address of the page of the save", () => {
  it("shows the summary and the question at once, with the words that all on the device is replaced; yes replaces, says it is loaded, and takes the save out of the address", async () => {
    setDevice(played([9], "2026-12-02"));
    const { code } = smallSave();
    const router = await openPage(`/save#${code}`);
    expect(say("incoming")).toContain(fill(text.summary, { a: 0, b: 0, date: "2026-12-17", c: 1, d: 0 }));
    expect(say("incoming")).toContain(text.incomingQuestion);
    expect(say("incoming")).toContain(text.replaceConfirm);
    expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
    await act(async () => {
      fireEvent.click(press(text.yes));
    });
    expect(doneKeys()).toEqual([]);
    expect(say("incoming-say")).toBe(text.done);
    expect(router.state.location.hash).toBe("");
    expect(screen.queryByRole("button", { name: text.yes })).toBeNull();
  });

  it("changes nothing on no, and takes the save out of the address", async () => {
    setDevice(played([9], "2026-12-02"));
    const { code } = smallSave();
    const router = await openPage(`/save#${code}`);
    await act(async () => {
      fireEvent.click(press(text.no));
    });
    expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
    expect(router.state.location.hash).toBe("");
    expect(document.querySelector('[data-part="incoming-ask"]')).toBeNull();
    expect(say("incoming-say")).toBe("");
  });

  it("refuses a broken save, a save of another app and a part of a save in the address with the usual words, clears the address, and the page stands", async () => {
    setDevice(played([9]));
    const { code } = smallSave();
    for (const hash of [code.slice(0, -6) + "AAAAAA", "KS1~00000000~1~1~AAAA", "hello", "%7B%7D"]) {
      const router = await openPage(`/save#${hash}`);
      expect(say("incoming-say"), hash).toBe(text.refused);
      expect(router.state.location.hash, hash).toBe("");
      expect(screen.getByRole("heading", { name: text.uploadTitle })).toBeTruthy();
      expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
      cleanup();
    }
  });

  it("makes no request while it asks and answers", async () => {
    const check = watchNetwork();
    const { code } = smallSave();
    await openPage(`/save#${code}`);
    await act(async () => {
      fireEvent.click(press(text.yes));
    });
    check();
  });

  it("does not ask when the page is opened with nothing in the address", async () => {
    await openPage("/save");
    expect(document.querySelector('[data-part="incoming"]')).toBeNull();
  });
});

/** a code of the houses alone: made from a save that is too big for one code, with 4 houses of its own */
function partialCode() {
  const base = played(Array.from({ length: 30 }, (_, i) => i + 1));
  const done: Record<string, unknown> = { ...base.lessons.done };
  for (let i = 0; i < 4; i++) done[`addition/house/a?${900000 + i * 7919}`] = { form: "house", seed: 900000 + i * 7919, day: "2026-12-03", examples: [{ key: `add:${i + 2}+${i + 5}`, hinted: false }] };
  const save = buildSave({ version: 1, settings: { lang: "fr", reducedMotion: null }, progress: { [PROGRESS_NAME]: { version: 1, open: {}, done }, [ACCOUNT_NAME]: base.account } }, "0123456789abcdef", "2026-12-17");
  const made = exportCode(save);
  if (made.kind !== "houses") throw new Error(`not a code of the houses: ${made.kind}`);
  return { code: made.code, link: saveLink(made.code, window.location.origin, import.meta.env.BASE_URL) };
}

const HOUSE_KEYS = [0, 1, 2, 3].map((i) => `addition/house/a?${900000 + i * 7919}`);

describe("A code of the houses alone is only joined, never replaces, whichever way it comes in", () => {
  const device = () => played([9, 10], "2026-12-02");
  const unchanged = () => {
    const progress = parseProgress(useStore.getState().progress[PROGRESS_NAME]);
    expect(Object.keys(progress.done).filter((key) => !key.includes("/house/")).sort()).toEqual([9, 10].map((s) => occasionKey("addition/lesson", s)).sort());
    expect(parseAccount(useStore.getState().progress[ACCOUNT_NAME])).toEqual(device().account);
    expect(useStore.getState().settings.lang).toBeNull();
  };
  const noReplace = () => {
    expect(screen.queryByRole("button", { name: text.replace })).toBeNull();
    expect(screen.queryByRole("button", { name: text.replaceYes })).toBeNull();
    expect(document.body.textContent).not.toContain(text.replaceConfirm);
    expect(document.querySelector('[data-part="summary"]')?.textContent).toContain(text.partialNote);
  };
  const joined = () => expect(Object.keys(parseProgress(useStore.getState().progress[PROGRESS_NAME]).done)).toEqual(expect.arrayContaining(HOUSE_KEYS));

  it("by the pasted text: the summary says so, the one button joins, and nothing of the device is wiped", async () => {
    setDevice(device());
    const { code } = partialCode();
    render(<GrownupSave />);
    fireEvent.click(press(text.pasteText));
    fireEvent.change(screen.getByRole("textbox", { name: text.pasteLabel }), { target: { value: code } });
    await act(async () => {
      fireEvent.click(press(text.pasteRead));
    });
    noReplace();
    expect(say("summary")).toContain(fill(text.summary, { a: 0, b: 4, date: "2026-12-17", c: 2, d: 0 }));
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    unchanged();
    joined();
  });

  it("by a link pasted, and by the picture of a code that holds a link", async () => {
    setDevice(device());
    const { link } = partialCode();
    render(<GrownupSave />);
    const input = document.querySelector('input[data-part="pick-image"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["x"], "code-" + link, { type: "image/png" })] } });
    });
    await waitFor(() => expect(document.querySelector('[data-part="summary"]')).not.toBeNull());
    noReplace();
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    unchanged();
    joined();
  });

  it("by the camera", async () => {
    setDevice(device());
    const camera = fakeCamera();
    camera.queue.push(partialCode().code);
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(document.querySelector('[data-part="summary"]')).not.toBeNull(), SOON);
    noReplace();
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    unchanged();
    joined();
  });

  it("by the address of the page: the question has the line of the houses in place of the line of the replacement, and yes joins", async () => {
    setDevice(device());
    const { code } = partialCode();
    const router = await openPage(`/save#${code}`);
    expect(say("incoming")).toContain(text.incomingQuestion);
    expect(say("incoming")).toContain(text.partialNote);
    expect(say("incoming")).not.toContain(text.replaceConfirm);
    await act(async () => {
      fireEvent.click(press(text.yes));
    });
    expect(say("incoming-say")).toBe(text.done);
    unchanged();
    joined();
    expect(router.state.location.hash).toBe("");
  });

  it("by the address of the page: no leaves the device as it was", async () => {
    setDevice(device());
    const { code } = partialCode();
    await openPage(`/save#${code}`);
    await act(async () => {
      fireEvent.click(press(text.no));
    });
    unchanged();
    expect(Object.keys(parseProgress(useStore.getState().progress[PROGRESS_NAME]).done).some((key) => key.includes("/house/"))).toBe(false);
  });

  it("is a code of a whole save that still replaces, by the address: yes wipes what the device had", async () => {
    setDevice(device());
    const { code } = smallSave();
    await openPage(`/save#${code}`);
    expect(say("incoming")).toContain(text.replaceConfirm);
    await act(async () => {
      fireEvent.click(press(text.yes));
    });
    expect(Object.keys(parseProgress(useStore.getState().progress[PROGRESS_NAME]).done)).toEqual([]);
  });
});

describe("The code of one piece is a link to the page of the save", () => {
  it("draws the link when the save fits in one code, with the code under it as the text to paste", () => {
    const { code, link } = smallSave();
    expect(code.length).toBeLessThan(600 + 20);
    expect(link).toBe(`${window.location.origin}${import.meta.env.BASE_URL}save#${code}`);
    expect(link.startsWith("http")).toBe(true);
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    // the device number is made at random, so the code shown is read from the page and its link made the same way
    const shown = screen.getByRole("textbox", { name: text.codeText }).textContent!;
    expect(shown.startsWith("KS3~")).toBe(true);
    expect(readSave(shown).kind).toBe("ok");
    expect(document.querySelector('[data-part="code-image"] path')?.getAttribute("d")).toBe(qrPath(qrMatrix(saveLink(shown, window.location.origin, import.meta.env.BASE_URL))));
    expect(say("code-caption")).toBe(text.codeCaption);
    // no line of warning when the whole save is in the code
    expect(say("code-note")).toBe("");
  });

  it("is read from a pasted link and from the picture of a code that holds a link: the save is taken out of the address", async () => {
    const { link, save } = smallSave();
    render(<GrownupSave />);
    fireEvent.click(press(text.pasteText));
    fireEvent.change(screen.getByRole("textbox", { name: text.pasteLabel }), { target: { value: link } });
    await act(async () => {
      fireEvent.click(press(text.pasteRead));
    });
    expect(say("summary")).toContain(fill(text.summary, { a: 0, b: 0, date: save.exported!, c: 0, d: 0 }));
    cleanup();
    render(<GrownupSave />);
    const input = document.querySelector('input[data-part="pick-image"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(["x"], "code-" + link, { type: "image/png" })] } });
    });
    await waitFor(() => expect(say("summary")).toContain(fill(text.summary, { a: 0, b: 0, date: save.exported!, c: 0, d: 0 })));
    // the usual load: joins by default
    expect(press(text.merge)).toBeTruthy();
  });
});

describe("The page of the save, opened from the menu", () => {
  it("is at /save with the title and the whole section, and no question at the door", async () => {
    await openPage("/save");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(text.title);
    expect(document.querySelector('[data-part="save"]')).not.toBeNull();
    expect(document.querySelector('[data-part="gate-question"]')).toBeNull();
    for (const name of [text.file, text.show, text.pickFile, text.pasteText, text.pickImage]) expect(press(name)).toBeTruthy();
    // the code is one press away, with nothing before it
    fireEvent.click(press(text.show));
    expect(document.querySelector('[data-part="codes"]')).not.toBeNull();
  });

  it("has its item in the menu of the app, beside the one for grown-ups", async () => {
    await openPage("/");
    const link = screen.getByRole("link", { name: ru.nav.save });
    expect(link.getAttribute("href")).toBe("/save");
    expect(link.parentElement).toBe(screen.getByRole("link", { name: ru.nav.grownup }).parentElement);
  });

  it("is not on the page of the grown-up any more, before the question at the door or after it", async () => {
    await openPage("/grownup");
    expect(document.querySelector('[data-part="save"]')).toBeNull();
    const [, a, b] = /(\d+) × (\d+)/.exec(document.querySelector('[data-part="gate-question"]')!.textContent!)!;
    fireEvent.change(screen.getByRole("textbox", { name: ru.grownup.gate.answer }), { target: { value: String(Number(a) * Number(b)) } });
    await act(async () => {
      fireEvent.click(press(ru.grownup.gate.open));
    });
    expect(document.querySelector('[data-part="homework"]')).not.toBeNull();
    expect(document.querySelector('[data-part="save"]')).toBeNull();
    expect(screen.queryByRole("button", { name: text.show })).toBeNull();
  });
});

describe("The section of the save", () => {
  it("has the title and the line that say that all is on this device, and the three ways to take the save out, with the share button only where the browser can share a file", () => {
    render(<GrownupSave />);
    expect(screen.getByRole("heading", { name: text.exportTitle })).toBeTruthy();
    expect(document.querySelector('[data-part="save"]')?.textContent).toContain(text.lede);
    expect(press(text.file)).toBeTruthy();
    expect(press(text.show)).toBeTruthy();
    expect(screen.queryByRole("button", { name: text.share })).toBeNull();
    cleanup();
    Object.defineProperty(navigator, "share", { value: vi.fn(), configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    render(<GrownupSave />);
    expect(press(text.share)).toBeTruthy();
  });

  it("has the three ways in, under the title of the load", () => {
    render(<GrownupSave />);
    expect(screen.getByRole("heading", { name: text.uploadTitle })).toBeTruthy();
    for (const name of [text.pickFile, text.pasteText, text.pickImage]) expect(press(name)).toBeTruthy();
  });
});

describe("Taking the save out", () => {
  it("hands a file to the browser, named with the day, and the file holds the save of the device", async () => {
    setDevice(played([1, 2]));
    let made: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => ((made = blob), "blob:stub"));
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<GrownupSave />);
    fireEvent.click(press(text.file));
    expect(names).toEqual([`kids-save-${today()}.json`]);
    const read = readSave(await (made as unknown as Blob).text());
    expect(read.kind).toBe("ok");
    expect(say("export-say")).toContain(text.given);
  });

  it("says that the file did not save, and points to the code, when the browser cannot make the file", () => {
    URL.createObjectURL = vi.fn(() => {
      throw new Error("shut");
    });
    render(<GrownupSave />);
    fireEvent.click(press(text.file));
    expect(say("export-say")).toBe(text.fileFailed);
  });

  it("opens the share sheet with the file; a sheet closed by the person says nothing, any other failure says so and points to the code", async () => {
    setDevice(played([1]));
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    render(<GrownupSave />);
    await act(async () => {
      fireEvent.click(press(text.share));
    });
    const given = (share.mock.calls[0] as unknown as [{ files: File[] }])[0].files[0];
    expect(given.name).toBe(`kids-save-${today()}.json`);
    expect(readSave(await given.text()).kind).toBe("ok");
    expect(say("export-say")).toBe("");

    share.mockRejectedValueOnce(new DOMException("closed", "AbortError"));
    await act(async () => {
      fireEvent.click(press(text.share));
    });
    expect(say("export-say")).toBe("");

    share.mockRejectedValueOnce(new Error("refused"));
    await act(async () => {
      fireEvent.click(press(text.share));
    });
    expect(say("export-say")).toBe(text.shareFailed);
  });

  it("shows the one code on the screen as a picture and as a text that can be selected, with no count and no way to go to another, and hides it", () => {
    setDevice(played([1, 2]));
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    expect(say("code-caption")).toBe(text.codeCaption);
    expect(screen.queryByRole("button", { name: "Дальше" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Назад" })).toBeNull();
    const first = screen.getByRole("textbox", { name: text.codeText });
    expect(first.getAttribute("aria-readonly")).toBe("true");
    // the text is a block, not a field with a scroll of its own, so the whole code shows at any width
    expect(first.tagName).toBe("P");
    expect(first.className).toContain("break-all");
    expect(first.tabIndex).toBe(0);
    // no empty message takes room before there is one
    expect(document.querySelector('[data-part="export-say"]')?.children.length).toBe(0);
    expect(first.textContent!.startsWith("KS3~")).toBe(true);
    expect(screen.getByRole("img", { name: text.codeImage })).toBeTruthy();
    // the code read is the save of the device
    expect(readSave(first.textContent!).kind).toBe("ok");
    fireEvent.click(press(text.hide));
    expect(document.querySelector('[data-part="codes"]')).toBeNull();
  });

  /** a device whose houses are many (each with its examples and a seed of its own), so that they do not fit in a code */
  const houses = (count: number) => {
    const done: Record<string, unknown> = {};
    for (let i = 0; i < count; i++) done[`addition/house/${i % 2 ? "a" : "b"}?${100000 + i * 7919}`] = { form: "house", seed: 100000 + i * 7919, day: "2026-12-0" + (1 + (i % 9)), examples: [{ key: `add:${(i % 9) + 2}+${(i % 7) + 3}`, hinted: i % 3 === 0 }] };
    return done;
  };
  const deviceWith = (lessonsSeeds: readonly number[], houseCount: number) => {
    const base = played(lessonsSeeds);
    useStore.setState({ ...emptyStored(), progress: { [PROGRESS_NAME]: { version: 1, open: {}, done: { ...base.lessons.done, ...houses(houseCount) } }, [ACCOUNT_NAME]: base.account } });
  };

  it("when the whole save does not fit: a line above the code says that only the houses are in it, in the text of the page and read out, and the code is of the houses and marked as partial", () => {
    deviceWith(Array.from({ length: 30 }, (_, i) => i + 1), 6);
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    const note = document.querySelector('[data-part="code-note"]') as HTMLElement;
    expect(note.textContent).toBe(text.codeTooBig);
    expect(note.getAttribute("aria-live")).toBe("polite");
    // not a window and not a dialog
    expect(document.querySelector('[role="dialog"], [role="alertdialog"], dialog')).toBeNull();
    const shown = screen.getByRole("textbox", { name: text.codeText }).textContent!;
    const read = readSave(shown);
    expect(read.kind).toBe("ok");
    expect(read.kind === "ok" && read.partial).toBe(true);
    expect(read.kind === "ok" && Object.keys(read.save.world.houses)).toHaveLength(6);
    expect(read.kind === "ok" && Object.keys(read.save.study.done)).toHaveLength(0);
    expect(read.kind === "ok" && read.save.study.tally.lessons).toBe(0);
    // the note comes before the code
    expect(note.compareDocumentPosition(document.querySelector('[data-part="codes"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("has no failure of access with the line about the houses, and with the line that there is no code", async () => {
    for (const [seeds, count] of [[Array.from({ length: 30 }, (_, i) => i + 1), 6] as const, [[1], 400] as const]) {
      deviceWith(seeds, count);
      render(<GrownupSave />);
      fireEvent.click(press(text.show));
      const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
      expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
      cleanup();
    }
  });

  it("when the houses do not fit either: a line in the same place says to save the file, and there is no code", () => {
    deviceWith([1], 400);
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    const note = document.querySelector('[data-part="code-note"]') as HTMLElement;
    expect(note.textContent).toBe(text.codeNone);
    expect(note.getAttribute("aria-live")).toBe("polite");
    expect(document.querySelector('[data-part="codes"]')).toBeNull();
    expect(screen.queryByRole("textbox", { name: text.codeText })).toBeNull();
  });

  it("when the whole save fits: no line at all", () => {
    deviceWith([1], 0);
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    expect(document.querySelector('[data-part="code-note"]')?.textContent).toBe("");
    expect(document.querySelector('[data-part="codes"]')).not.toBeNull();
  });
});

describe("Putting a save in", () => {
  const source = played([1, 2, 3], "2026-12-05");
  const fileText = () => saveText(buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { [PROGRESS_NAME]: source.lessons, [ACCOUNT_NAME]: source.account } }, "0123456789abcdef", "2026-12-17"));
  /** the same three lessons with a sandbox that is full of blocks, so that the save is too long for one code and goes in several */
  const manyCodes = () => {
    const blocks = Array.from({ length: 220 }, (_, i) => ({ cell: [(i * 7) % 25, 1 + ((i * 3) % 8), (i * 5) % 17], material: ["stone", "planks", "earth"][(i * 11) % 3] }));
    return toCodes(buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { [PROGRESS_NAME]: source.lessons, [ACCOUNT_NAME]: source.account, sandbox: { supply: 24, blocks, flowers: [] } } }, "0123456789abcdef", "2026-12-17"));
  };
  const paste = async (value: string) => {
    if (!screen.queryByRole("textbox", { name: text.pasteLabel })) fireEvent.click(press(text.pasteText));
    fireEvent.change(screen.getByRole("textbox", { name: text.pasteLabel }), { target: { value } });
    await act(async () => {
      fireEvent.click(press(text.pasteRead));
    });
  };

  it("shows what the save holds and what the device holds, and changes nothing until a button is pressed", async () => {
    setDevice(played([9], "2026-12-02"));
    render(<GrownupSave />);
    await paste(fileText());
    expect(say("summary")).toContain(fill(text.summary, { a: 3, b: 0, date: "2026-12-17", c: 1, d: 0 }));
    expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
  });

  it("says in the summary whether the save has a castle and how much is built in it; for a save without one, or one that cannot be read, that the castle of the device stays; and that a castle of a later app on the device is left", async () => {
    const castleText = () => document.querySelector('[data-part="castle-line"]')?.textContent ?? "";
    setDevice(played([9], "2026-12-02"));
    render(<GrownupSave />);
    // a file of a child who never built: the castle is there and nothing is built, so Replace all takes the castle off
    await paste(fileText());
    expect(castleText()).toBe(fill(text.castleHas, { n: 0, m: 20 }));
    // a file of the kind before the castle: silent, and the castle of the device stays
    const signed = (file: Record<string, unknown>): string => {
      const rest = { ...file };
      delete rest.sum;
      return JSON.stringify({ ...rest, sum: checksum(JSON.stringify(rest)) });
    };
    const old = JSON.parse(fileText());
    delete old.world.castle;
    await paste(signed(old));
    expect(castleText()).toBe(text.castleNone);
    // a castle of a later version in the file: it cannot be read, and the castle of the device stays
    old.world.castle = { version: 2, built: ["moat"] };
    await paste(signed(old));
    expect(castleText()).toBe(text.castleUnread);
    // and the device holds a castle of a later app
    act(() => useStore.setState({ progress: { ...useStore.getState().progress, castle: { version: 2, built: ["moat"] } } }));
    expect(castleText()).toBe(`${text.castleUnread} ${text.castleDeviceNewer}`);
  });

  it("joins by default: the finished stays finished, the counters take the greater, nothing of the device is lost", async () => {
    const device = played([9], "2026-12-02");
    setDevice(device);
    render(<GrownupSave />);
    await paste(fileText());
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    expect(doneKeys()).toEqual([1, 2, 3, 9].map((seed) => occasionKey("addition/lesson", seed)).sort());
    const account = parseAccount(useStore.getState().progress[ACCOUNT_NAME]);
    for (const [id, tally] of [...Object.entries(device.account.facts), ...Object.entries(source.account.facts)]) expect(account.facts[id].seen, id).toBeGreaterThanOrEqual(tally.seen);
    expect(say("import-say")).toBe(text.done);
    expect(document.querySelector('[data-part="summary"]')).toBeNull();
    // and it is kept in the browser
    expect(JSON.parse(window.localStorage.getItem("kids_state")!).progress[PROGRESS_NAME].done[occasionKey("addition/lesson", 1)]).toBeDefined();
  });

  it("replaces whole only by its own button and after a question; the question can be answered no", async () => {
    setDevice(played([9], "2026-12-02"));
    render(<GrownupSave />);
    await paste(fileText());
    fireEvent.click(press(text.replace));
    expect(screen.getByRole("alert").textContent).toBe(text.replaceConfirm);
    expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
    fireEvent.click(press(text.cancel));
    expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
    expect(press(text.merge)).toBeTruthy();
    fireEvent.click(press(text.replace));
    await act(async () => {
      fireEvent.click(press(text.replaceYes));
    });
    expect(doneKeys()).toEqual([1, 2, 3].map((seed) => occasionKey("addition/lesson", seed)).sort());
    expect(say("import-say")).toBe(text.done);
  });

  it("refuses a text that is not a save, a damaged file and a file with a wrong checksum, with the same words, and the page stands", async () => {
    setDevice(played([9]));
    render(<GrownupSave />);
    for (const value of ["hello", fileText().slice(0, 300), fileText().replace("2026-12-17", "2026-12-18"), "KS1~00000000~1~1~AAAA"]) {
      await paste(value);
      expect(say("import-say")).toBe(text.refused);
      expect(document.querySelector('[data-part="summary"]')).toBeNull();
    }
    expect(doneKeys()).toEqual([occasionKey("addition/lesson", 9)]);
    expect(screen.getByRole("heading", { name: text.uploadTitle })).toBeTruthy();
  });

  it("takes the codes pasted a few at a time, in any order, and says how many are loaded of how many until all are", async () => {
    render(<GrownupSave />);
    const codes = manyCodes();
    expect(codes.length).toBeGreaterThan(2);
    await paste(codes[2]);
    expect(say("import-say")).toBe(fill(text.missing, { n: 1, m: codes.length }));
    await paste(codes[0]);
    expect(say("import-say")).toBe(fill(text.missing, { n: 2, m: codes.length }));
    for (const [i, code] of codes.entries()) {
      if (i === 0 || i === 2) continue;
      await paste(code);
    }
    expect(say("summary")).toContain(fill(text.summary, { a: 3, b: 0, date: "2026-12-17", c: 0, d: 0 }));
    expect(say("import-say")).toBe("");
  });

  it("takes a file chosen on the device", async () => {
    render(<GrownupSave />);
    const input = document.querySelector('input[data-part="pick-file"]') as HTMLInputElement;
    const file = new File([fileText()], "kids-save-2026-12-17.json", { type: "application/json" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    await waitFor(() => expect(say("summary")).toContain(fill(text.summary, { a: 3, b: 0, date: "2026-12-17", c: 0, d: 0 })));
  });

  it("takes one picture or several pictures of the codes, and refuses a picture with no code in it", async () => {
    render(<GrownupSave />);
    const codes = manyCodes();
    const input = document.querySelector('input[data-part="pick-image"]') as HTMLInputElement;
    const picture = (name: string) => new File(["x"], name, { type: "image/png" });
    await act(async () => {
      fireEvent.change(input, { target: { files: [picture("code-" + codes[1])] } });
    });
    await waitFor(() => expect(say("import-say")).toBe(fill(text.missing, { n: 1, m: codes.length })));
    await act(async () => {
      fireEvent.change(input, { target: { files: [picture("snapshot.png")] } });
    });
    // a picture that cannot be read is told of by itself; the codes already collected and their count stay
    await waitFor(() => expect(say("import-say")).toContain(text.imageRefused));
    expect(say("import-say")).toContain(fill(text.missing, { n: 1, m: codes.length }));
    expect(say("import-say")).not.toContain(text.refused);
    // and in one choice of pictures, the readable ones are taken
    await act(async () => {
      fireEvent.change(input, { target: { files: [picture("code-" + codes[0]), picture("snapshot.png")] } });
    });
    await waitFor(() => expect(say("import-say")).toContain(fill(text.missing, { n: 2, m: codes.length })));
    expect(say("import-say")).toContain(text.imageRefused);
    await act(async () => {
      fireEvent.change(input, { target: { files: codes.map((code) => picture("code-" + code)) } });
    });
    await waitFor(() => expect(say("summary")).toContain(fill(text.summary, { a: 3, b: 0, date: "2026-12-17", c: 0, d: 0 })));
  });

  it("says so when the browser will not keep what was loaded", async () => {
    render(<GrownupSave />);
    await paste(fileText());
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    expect(say("import-say")).toBe(text.notKept);
  });
});

/** a camera that gives a stream of one track, and frames that the reader of codes is told to see: the codes in the queue, one for each look, then nothing */
function fakeCamera() {
  const track = { stop: vi.fn() };
  const getUserMedia = vi.fn(async (...asked: [MediaStreamConstraints]) => (void asked, { getTracks: () => [track] }) as unknown as MediaStream);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  Object.defineProperty(HTMLVideoElement.prototype, "videoWidth", { get: () => 640, configurable: true });
  Object.defineProperty(HTMLVideoElement.prototype, "videoHeight", { get: () => 480, configurable: true });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(async () => undefined);
  const queue: string[] = [];
  vi.mocked(readQr).mockImplementation(() => queue.shift() ?? null);
  return { track, getUserMedia, queue };
}

const smallCodes = () => toCodes(buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: {} }, "0123456789abcdef", "2026-12-17"));
const bigCodes = () => toCodes(buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { [PROGRESS_NAME]: played([1, 2, 3, 4, 5, 6]).lessons, [ACCOUNT_NAME]: played([1, 2, 3, 4, 5, 6]).account } }, "0123456789abcdef", "2026-12-17"));
const openCamera = async () => {
  await act(async () => {
    fireEvent.click(press(text.pickCamera));
  });
};
const SOON = { timeout: 3000 };

describe("The camera that reads the codes", () => {
  it("opens the rear camera with no sound, and reads one code, bare or with its link, to the summary; the camera goes off", async () => {
    for (const make of [(code: string) => code, (code: string) => saveLink(code, window.location.origin, import.meta.env.BASE_URL)]) {
      const camera = fakeCamera();
      camera.queue.push(make(smallCodes()[0]));
      render(<GrownupSave />);
      await openCamera();
      expect(screen.getByText(text.cameraAim)).toBeTruthy();
      expect(screen.getByLabelText(text.cameraLabel).tagName).toBe("VIDEO");
      await waitFor(() => expect(say("summary")).toContain(fill(text.summary, { a: 0, b: 0, date: "2026-12-17", c: 0, d: 0 })), SOON);
      expect(camera.getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: "environment" } }, audio: false });
      await waitFor(() => expect(camera.track.stop).toHaveBeenCalled(), SOON);
      expect(document.querySelector('[data-part="camera"]')).toBeNull();
      // the usual summary: joins by default, replaces on its own button with its own question
      expect(press(text.merge)).toBeTruthy();
      fireEvent.click(press(text.replace));
      expect(screen.getByRole("alert").textContent).toBe(text.replaceConfirm);
      cleanup();
    }
  });

  it("reads several codes in any order, counts a repeat once, says how many are in, and goes off when all are", async () => {
    const camera = fakeCamera();
    setDevice(played([9], "2026-12-02"));
    const codes = bigCodes();
    expect(codes.length).toBeGreaterThan(2);
    camera.queue.push(codes[2], codes[2], codes[0]);
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(say("import-say")).toContain(fill(text.missing, { n: 2, m: codes.length })), SOON);
    // the repeat did not count
    expect(say("import-say")).not.toContain(fill(text.missing, { n: 3, m: codes.length }));
    expect(camera.track.stop).not.toHaveBeenCalled();
    camera.queue.push(...codes.filter((_, i) => i !== 0 && i !== 2).reverse());
    await waitFor(() => expect(say("summary")).toContain("2026-12-17"), SOON);
    await waitFor(() => expect(camera.track.stop).toHaveBeenCalled(), SOON);
    expect(document.querySelector('[data-part="camera"]')).toBeNull();
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    expect(doneKeys()).toContain(occasionKey("addition/lesson", 9));
    expect(doneKeys()).toContain(occasionKey("addition/lesson", 1));
  });

  it("passes over a code that is not a save of this app, and keeps looking", async () => {
    const camera = fakeCamera();
    camera.queue.push("a code of some shop", smallCodes()[0]);
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(say("summary")).not.toBe(""), SOON);
    expect(say("import-say")).not.toContain(text.refused);
  });

  it("says the camera did not open, and the page stands, when the leave is refused, there is no camera, or the camera is shut", async () => {
    for (const how of ["denied", "none", "throws"]) {
      const camera = fakeCamera();
      if (how === "denied") camera.getUserMedia.mockRejectedValueOnce(new DOMException("no", "NotAllowedError"));
      if (how === "throws") camera.getUserMedia.mockImplementationOnce(() => {
        throw new Error("shut");
      });
      if (how === "none") Reflect.deleteProperty(navigator, "mediaDevices");
      render(<GrownupSave />);
      await openCamera();
      await waitFor(() => expect(say("import-say")).toContain(text.cameraFailed), SOON);
      expect(document.querySelector('[data-part="camera"]')).toBeNull();
      // the other ways in are there
      expect(press(text.pickImage)).toBeTruthy();
      expect(press(text.pickCamera)).toBeTruthy();
      cleanup();
    }
  });

  it("stops the tracks when the camera is closed, when the page is left, and when the tab is hidden", async () => {
    let camera = fakeCamera();
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(document.querySelector('[data-part="camera"]')).not.toBeNull());
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalled());
    await act(async () => {
      fireEvent.click(press(text.cameraClose));
    });
    expect(camera.track.stop).toHaveBeenCalled();
    expect(document.querySelector('[data-part="camera"]')).toBeNull();
    cleanup();

    camera = fakeCamera();
    const view = render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalled());
    view.unmount();
    await waitFor(() => expect(camera.track.stop).toHaveBeenCalled());

    camera = fakeCamera();
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalled());
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(camera.track.stop).toHaveBeenCalled());
    expect(document.querySelector('[data-part="camera"]')).toBeNull();
  });

  it("looks at a frame only a few times in a second, and only while the camera is open", async () => {
    const camera = fakeCamera();
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(camera.getUserMedia).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const looked = vi.mocked(readQr).mock.calls.length;
    expect(looked).toBeGreaterThan(0);
    expect(looked).toBeLessThanOrEqual(5);
    await act(async () => {
      fireEvent.click(press(text.cameraClose));
    });
    const after = vi.mocked(readQr).mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(vi.mocked(readQr).mock.calls.length).toBe(after);
  });

  it("makes no request, and keeps no frame, while it reads", async () => {
    const check = watchNetwork();
    const camera = fakeCamera();
    camera.queue.push(smallCodes()[0]);
    render(<GrownupSave />);
    await openCamera();
    await waitFor(() => expect(say("summary")).not.toBe(""), SOON);
    check();
    expect(window.localStorage.getItem("kids_state") ?? "").not.toContain("data:");
  });

  it("works from the keyboard and has no failure of access with the camera open", async () => {
    fakeCamera();
    render(<GrownupSave />);
    const button = press(text.pickCamera);
    act(() => button.focus());
    expect(document.activeElement).toBe(button);
    expect(button.tagName).toBe("BUTTON");
    await openCamera();
    await waitFor(() => expect(document.querySelector('[data-part="camera"]')).not.toBeNull());
    const close = press(text.cameraClose);
    act(() => close.focus());
    expect(document.activeElement).toBe(close);
    const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
  });
});

describe("Nothing leaves the device", () => {
  it("makes no request while the save is taken out by the three ways and put in by the text, the file and the pictures", async () => {
    const check = watchNetwork();
    setDevice(played([1, 2]));
    Object.defineProperty(navigator, "share", { value: vi.fn(async () => undefined), configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<GrownupSave />);
    fireEvent.click(press(text.file));
    await act(async () => {
      fireEvent.click(press(text.share));
    });
    fireEvent.click(press(text.show));
    const body = saveText(buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: useStore.getState().progress }, "0123456789abcdef", "2026-12-17"));
    fireEvent.click(press(text.pasteText));
    fireEvent.change(screen.getByRole("textbox", { name: text.pasteLabel }), { target: { value: body } });
    await act(async () => {
      fireEvent.click(press(text.pasteRead));
    });
    await act(async () => {
      fireEvent.click(press(text.merge));
    });
    await act(async () => {
      fireEvent.change(document.querySelector('input[data-part="pick-file"]')!, { target: { files: [new File([body], "a.json")] } });
    });
    await act(async () => {
      fireEvent.change(document.querySelector('input[data-part="pick-image"]')!, { target: { files: [new File(["x"], "a.png")] } });
    });
    check();
  });

  it("has no call that sends anything in the files of the save: no fetch, request object, socket, beacon or image address", () => {
    for (const source of [saveSource, libSource, qrSource]) {
      expect(source).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|new Image\b|\.src\s*=|http:\/\/|https:\/\//);
    }
  });
});

describe("The section works from the keyboard and has no failure of access", () => {
  it("has every control as a real button, field or file input with a name, none taken out of the order of the focus, and a focus that stays on the button that was pressed", async () => {
    setDevice(played([1, 2, 3, 4, 5, 6]));
    Object.defineProperty(navigator, "share", { value: vi.fn(), configurable: true });
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    fireEvent.click(press(text.pasteText));
    const region = document.querySelector('[data-part="save"]') as HTMLElement;
    const controls = Array.from(region.querySelectorAll<HTMLElement>("button, textarea, input, a, [tabindex]")).filter((el) => !el.hidden);
    expect(controls.length).toBeGreaterThan(8);
    for (const control of controls) {
      expect(control.getAttribute("tabindex"), control.outerHTML).not.toBe("-1");
      expect(control.getAttribute("aria-label") || control.textContent || region.querySelector(`label[for="${control.id}"]`)?.textContent, control.outerHTML).toBeTruthy();
    }
    for (const button of within(region).getAllByRole("button")) {
      if ((button as HTMLButtonElement).disabled) continue;
      act(() => button.focus());
      expect(document.activeElement).toBe(button);
    }
    // a press of the keyboard on a button is a click on it: a native button does it, which the tag tells
    expect(within(region).getAllByRole("button").every((button) => button.tagName === "BUTTON")).toBe(true);
  });

  it("passes the check of access with the codes shown, a text being pasted and a save waiting for its answer", async () => {
    setDevice(played([1, 2]));
    render(<GrownupSave />);
    fireEvent.click(press(text.show));
    fireEvent.click(press(text.pasteText));
    fireEvent.change(screen.getByRole("textbox", { name: text.pasteLabel }), { target: { value: saveText(buildSave({ version: 1, settings: { lang: null, reducedMotion: null }, progress: useStore.getState().progress }, "0123456789abcdef", "2026-12-17")) } });
    await act(async () => {
      fireEvent.click(press(text.pasteRead));
    });
    fireEvent.click(press(text.replace));
    const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
  });
});
