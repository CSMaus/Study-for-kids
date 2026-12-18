import { describe, expect, it } from "vitest";
import { buildLesson, emptyAccount, keep, learn, occasionKey, parseAccount, parseProgress, start } from "@/lessons/engine";
import type { Account, Progress as Lessons, Run } from "@/lessons/engine";
import { HOUSES, TOPICS, TOPIC_IDS } from "@/lessons/topics";
import { ACCOUNT_NAME, PROGRESS_NAME } from "@/lib/lessons";
import { QUIET, qrMatrix, readQr } from "@/lib/qr";
import { CHUNK, SANDBOX_NAME, SAVE_FORMAT, SAVE_VERSION, buildSave, checksum, countsOfSave, countsOfStore, mergeSave, readSave, replaceSave, saveFileName, saveText, toCodes } from "@/lib/save";
import type { Read, Save } from "@/lib/save";
import { STORE_VERSION, emptyStored } from "@/lib/store";
import type { Stored } from "@/lib/store";

const finished = (lesson: ReturnType<typeof buildLesson>): Run => ({ ...start(lesson), step: lesson.steps.length, phase: "finished" });

/** a store in which every lesson and every house of the app was finished at the given seeds, with the account that goes with it, and a sandbox */
function playedStore(seeds: readonly number[], day = "2026-12-01", withSandbox = false): Stored {
  let lessons: Lessons = { version: 1, open: {}, done: {} };
  let account: Account = emptyAccount();
  for (const seed of seeds) {
    for (const topic of TOPIC_IDS) {
      const lesson = buildLesson(TOPICS[topic].lesson, seed);
      lessons = keep(lessons, occasionKey(`${topic}/lesson`, seed), lesson, finished(lesson), day);
      account = learn(account, lesson, finished(lesson));
    }
    for (const topic of Object.keys(HOUSES)) {
      for (const which of ["a", "b"] as const) {
        const lesson = buildLesson(HOUSES[topic][which], seed);
        lessons = keep(lessons, occasionKey(`${topic}/house/${which}`, seed), lesson, finished(lesson), day);
        account = learn(account, lesson, finished(lesson));
      }
    }
  }
  const progress: Record<string, unknown> = { [PROGRESS_NAME]: lessons, [ACCOUNT_NAME]: account };
  if (withSandbox) {
    const blocks = Array.from({ length: 24 }, (_, i) => ({ cell: [i % 12, 1 + (i % 8), i % 8], material: ["stone", "planks", "earth"][i % 3] }));
    progress[SANDBOX_NAME] = { supply: 24, blocks, flowers: Array.from({ length: 12 }, (_, i) => [i, i % 8]) };
  }
  return { version: STORE_VERSION, settings: { lang: "ru", reducedMotion: null, cameraTool: { build: "rotate" } }, progress };
}

const SIMPLE = ["hello", "1 2 3", "", "[]", "null", "42", '"text"', "{", "{}", '{"format":"other"}', '{"version":1}', "KS1~", "KS1~00000000~1~1~", "\u0000\u0001"];

const okOf = (read: Read): Save => {
  if (read.kind !== "ok") throw new Error(`not read: ${read.kind}`);
  return read.save;
};

/** the pixels of a code as a program that reads a picture sees them: dark and light squares of a fixed side, with the quiet border */
function pixelsOf(text: string, scale = 4): { data: Uint8ClampedArray; side: number } {
  const matrix = qrMatrix(text);
  const side = (matrix.length + 2 * QUIET) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) data.fill(0, (((y + QUIET) * scale + dy) * side + (x + QUIET) * scale + dx) * 4, (((y + QUIET) * scale + dy) * side + (x + QUIET) * scale + dx) * 4 + 3);
    }),
  );
  return { data, side };
}

const lessonsOf = (stored: Stored) => parseProgress(stored.progress[PROGRESS_NAME]);
const accountOf = (stored: Stored) => parseAccount(stored.progress[ACCOUNT_NAME]);

describe("S1: a save taken out by any of the three ways gives the same state when it is loaded", () => {
  const source = playedStore([3, 7], "2026-12-01", true);
  const save = buildSave(source, "0123456789abcdef", "2026-12-17");
  const onNewDevice = (read: Read) => replaceSave(emptyStored(), okOf(read));

  it("the file and the codes read back to the very save that was made", () => {
    expect(okOf(readSave(saveText(save)))).toEqual(save);
    expect(okOf(readSave(toCodes(save).join("\n")))).toEqual(save);
  });

  it("gives the lessons done, the houses, the counters, the hint marks, the sandbox and the settings that were on the device, by the file and by the codes", () => {
    for (const text of [saveText(save), toCodes(save).join(" ")]) {
      const loaded = onNewDevice(readSave(text));
      const { done } = lessonsOf(source);
      expect(parseProgress(loaded.progress[PROGRESS_NAME]).done).toEqual(done);
      expect(parseAccount(loaded.progress[ACCOUNT_NAME])).toEqual(accountOf(source));
      expect(loaded.progress[SANDBOX_NAME]).toEqual(source.progress[SANDBOX_NAME]);
      expect(loaded.settings).toEqual(source.settings);
    }
  });

  it("carries the hint marks of the examples", () => {
    const marked: Stored = { ...source, progress: { ...source.progress, [PROGRESS_NAME]: { version: 1, open: {}, done: { "addition/lesson": { form: "lesson", seed: 1, day: "2026-12-02", examples: [{ key: "pairs:3+4", hinted: true }, { key: "pairs:2+5", hinted: false }] } } } } };
    const loaded = onNewDevice(readSave(toCodes(buildSave(marked, "0123456789abcdef", "2026-12-17")).join("\n")));
    expect(parseProgress(loaded.progress[PROGRESS_NAME]).done["addition/lesson"].examples).toEqual([{ key: "pairs:3+4", hinted: true }, { key: "pairs:2+5", hinted: false }]);
  });

  it("is a code that a program reading a picture of the screen reads back: every code, as the text it carries", () => {
    const codes = toCodes(save);
    expect(codes.length).toBeGreaterThan(1);
    for (const code of codes) {
      const { data, side } = pixelsOf(code);
      expect(readQr(data, side, side)).toBe(code);
    }
    // the pictures put together give the save
    const seen = codes.map((code) => {
      const { data, side } = pixelsOf(code);
      return readQr(data, side, side)!;
    });
    expect(okOf(readSave(seen.join("\n")))).toEqual(save);
  });

  it("names the file with the day of the save", () => {
    expect(saveFileName(save)).toBe("kids-save-2026-12-17.json");
  });

  it("counts the lessons and the houses of a save and of a store alike", () => {
    expect(countsOfSave(save)).toEqual(countsOfStore(source));
    expect(countsOfSave(save).lessons).toBeGreaterThan(0);
    expect(countsOfSave(save).houses).toBeGreaterThan(0);
  });
});

describe("S2: a merge loses nothing from either save", () => {
  const a = playedStore([1, 2, 3], "2026-12-01");
  const b = playedStore([3, 4, 5], "2026-12-10");
  const tweak = (store: Stored): Stored => {
    const account = accountOf(store);
    const [id] = Object.keys(account.facts);
    return { ...store, progress: { ...store.progress, [ACCOUNT_NAME]: { ...account, facts: { ...account.facts, [id]: { ...account.facts[id], seen: account.facts[id].seen + 5 } } } } };
  };

  it("keeps every lesson and house finished in either, and the later day where both have one", () => {
    const merged = mergeSave(a, buildSave(b, "ffffffffffffffff", "2026-12-17"));
    const done = parseProgress(merged.progress[PROGRESS_NAME]).done;
    for (const key of [...Object.keys(lessonsOf(a).done), ...Object.keys(lessonsOf(b).done)]) expect(done[key], key).toBeDefined();
    expect(done[occasionKey("addition/lesson", 3)].day).toBe("2026-12-10");
    expect(Object.keys(done)).toHaveLength(new Set([...Object.keys(lessonsOf(a).done), ...Object.keys(lessonsOf(b).done)]).size);
  });

  it("adds up the houses and takes the greater counter of the two", () => {
    const heavy = tweak(a);
    const merged = mergeSave(b, buildSave(heavy, "ffffffffffffffff", "2026-12-17"));
    const [id] = Object.keys(accountOf(a).facts);
    const account = accountOf({ ...emptyStored(), progress: merged.progress });
    expect(account.facts[id].seen).toBe(Math.max(accountOf(heavy).facts[id].seen, accountOf(b).facts[id]?.seen ?? 0));
    for (const [key, tally] of Object.entries(accountOf(heavy).facts)) expect(account.facts[key].seen, key).toBeGreaterThanOrEqual(tally.seen);
    for (const [key, tally] of Object.entries(accountOf(b).facts)) expect(account.facts[key].seen, key).toBeGreaterThanOrEqual(tally.seen);
    expect(account.lessons).toBeGreaterThanOrEqual(Math.max(accountOf(heavy).lessons, accountOf(b).lessons));
    const houses = Object.keys(parseProgress(merged.progress[PROGRESS_NAME]).done).filter((key) => key.includes("/house/"));
    expect(houses.length).toBe(new Set([...Object.keys(lessonsOf(heavy).done), ...Object.keys(lessonsOf(b).done)].filter((key) => key.includes("/house/"))).size);
  });

  it("gives the same lessons and counters whichever of the two is on the device", () => {
    const one = mergeSave(a, buildSave(b, "ffffffffffffffff", "2026-12-17"));
    const other = mergeSave(b, buildSave(a, "ffffffffffffffff", "2026-12-17"));
    expect(Object.keys(parseProgress(one.progress[PROGRESS_NAME]).done).sort()).toEqual(Object.keys(parseProgress(other.progress[PROGRESS_NAME]).done).sort());
    expect(parseAccount(one.progress[ACCOUNT_NAME]).facts).toEqual(parseAccount(other.progress[ACCOUNT_NAME]).facts);
  });

  it("keeps a lesson begun and left on the device, and the homework, which no save carries", () => {
    const run = start(buildLesson(TOPICS.addition.lesson, 99));
    const device: Stored = { ...a, progress: { ...a.progress, homework: { marker: 1 }, [PROGRESS_NAME]: { ...lessonsOf(a), open: { "addition/lesson": run } } } };
    const merged = mergeSave(device, buildSave(b, "ffffffffffffffff", "2026-12-17"));
    expect(merged.progress.homework).toEqual({ marker: 1 });
    expect(parseProgress(merged.progress[PROGRESS_NAME]).open["addition/lesson"]).toBeDefined();
  });

  it("keeps the settings of the device where it has them and fills the rest from the save", () => {
    const device: Stored = { ...emptyStored(), settings: { lang: "fr", reducedMotion: null } };
    const merged = mergeSave(device, buildSave(a, "ffffffffffffffff", "2026-12-17"));
    expect(merged.settings.lang).toBe("fr");
    expect(merged.settings.cameraTool).toEqual({ build: "rotate" });
  });

  it("merges a save with itself into the same state", () => {
    const merged = mergeSave(a, buildSave(a, "ffffffffffffffff", "2026-12-17"));
    expect(parseProgress(merged.progress[PROGRESS_NAME]).done).toEqual(lessonsOf(a).done);
    expect(parseAccount(merged.progress[ACCOUNT_NAME])).toEqual(accountOf(a));
  });

  it("replaces whole when asked: what the device had is gone, the homework stays", () => {
    const device: Stored = { ...a, progress: { ...a.progress, homework: { marker: 1 } } };
    const replaced = replaceSave(device, buildSave(b, "ffffffffffffffff", "2026-12-17"));
    expect(parseProgress(replaced.progress[PROGRESS_NAME]).done).toEqual(lessonsOf(b).done);
    expect(parseAccount(replaced.progress[ACCOUNT_NAME])).toEqual(accountOf(b));
    expect(replaced.progress.homework).toEqual({ marker: 1 });
  });
});

describe("S3: a text that is no save is refused and nothing throws", () => {
  const save = buildSave(playedStore([1]), "0123456789abcdef", "2026-12-17");
  const text = saveText(save);
  const codes = toCodes(save);

  it("refuses text that is not a save at all", () => {
    for (const item of SIMPLE) expect(readSave(item), JSON.stringify(item)).toEqual({ kind: "refused" });
  });

  it("refuses a broken file: cut, with a letter changed, or with a field changed under the checksum", () => {
    expect(readSave(text.slice(0, text.length / 2)).kind).toBe("refused");
    expect(readSave(text.replace("2026-12-17", "2026-12-18")).kind).toBe("refused");
    expect(readSave(text.replace('"seed": 1', '"seed": 2')).kind).toBe("refused");
    expect(readSave(text.replace(/"sum": "[0-9a-f]+"/, '"sum": "00000000"')).kind).toBe("refused");
    expect(readSave(text.replace(/"sum": "[0-9a-f]+",?/, "")).kind).toBe("refused");
  });

  it("refuses a file of another app, and a save of a version that this app does not know", () => {
    expect(readSave(JSON.stringify({ format: "other-app", version: 1, a: 1 })).kind).toBe("refused");
    const future = { ...JSON.parse(text), version: SAVE_VERSION + 1 };
    expect(readSave(JSON.stringify(future)).kind).toBe("refused");
    expect(readSave(JSON.stringify({ ...JSON.parse(text), version: 0 })).kind).toBe("refused");
    expect(readSave(JSON.stringify({ ...JSON.parse(text), version: "1" })).kind).toBe("refused");
  });

  it("refuses a file whose parts are of the wrong kind", () => {
    for (const patch of [{ study: [] }, { study: null }, { world: "x" }, { exported: 5 }, { exported: "yesterday" }, { device: 1 }, { app: {} }]) {
      expect(readSave(JSON.stringify({ ...JSON.parse(text), ...patch })).kind, JSON.stringify(patch)).toBe("refused");
    }
  });

  it("refuses codes with a wrong checksum, from two saves, malformed, or with a code changed", () => {
    expect(readSave(codes.map((c, i) => (i === 0 ? c.slice(0, -2) + (c.endsWith("AA") ? "BB" : "AA") : c)).join("\n")).kind).toBe("refused");
    const other = toCodes(buildSave(playedStore([2]), "0123456789abcdef", "2026-12-17"));
    expect(readSave([codes[0], other[1]].join("\n")).kind).toBe("refused");
    expect(readSave("KS1~zzzzzzzz~1~1~AAAA").kind).toBe("refused");
    expect(readSave("KS1~00000000~2~1~AAAA").kind).toBe("refused");
    expect(readSave(`${codes[0]}\nnot a code`).kind).toBe("refused");
    expect(readSave("KS1~00000000~1~1~!!!").kind).toBe("refused");
    // a packed text that is valid base64 under its own checksum but is not packed data
    const junk = "AAAAAAAA";
    expect(readSave(`KS1~${checksum(junk)}~1~1~${junk}`).kind).toBe("refused");
  });

  it("tells how many codes there are of how many when some are missing, and takes the rest in any order", () => {
    expect(codes.length).toBeGreaterThan(2);
    expect(readSave(codes[0])).toEqual({ kind: "missing", have: 1, total: codes.length });
    expect(readSave([codes[2], codes[0]].join("\n"))).toEqual({ kind: "missing", have: 2, total: codes.length });
    expect(readSave([...codes].reverse().join("\n"))).toEqual({ kind: "ok", save });
    expect(readSave([...codes, ...codes].join("\n"))).toEqual({ kind: "ok", save });
  });

  it("reads a record of an older kind: the raw record the browser keeps, which has no format, no day and no checksum", () => {
    const source = playedStore([1, 2]);
    const read = readSave(JSON.stringify({ version: STORE_VERSION, settings: source.settings, progress: source.progress }));
    const old = okOf(read);
    expect(old.exported).toBeNull();
    expect(old.version).toBe(0);
    expect(old.study.done).toEqual(buildSave(source).study.done);
    expect(old.study.tally).toEqual(accountOf(source));
    expect(countsOfSave(old)).toEqual(countsOfStore(source));
    // and a record of the browser that is of another version of the store is not read
    expect(readSave(JSON.stringify({ version: 99, settings: {}, progress: {} })).kind).toBe("refused");
  });

  it("drops what is wrong inside a save whose checksum stands, and keeps the rest", () => {
    const raw = JSON.parse(text);
    raw.study.done["junk/lesson"] = { form: "wall", seed: -1 };
    raw.study.tally = { version: 9 };
    raw.world.settings = { lang: 5, reducedMotion: "yes" };
    raw.world.sandbox = [1];
    const { sum: _gone, ...rest } = raw;
    void _gone;
    const body = JSON.stringify({ format: rest.format, version: rest.version, app: rest.app, exported: rest.exported, device: rest.device, study: rest.study, world: rest.world });
    const read = okOf(readSave(JSON.stringify({ ...rest, sum: checksum(body) })));
    expect(read.study.done["junk/lesson"]).toBeUndefined();
    expect(Object.keys(read.study.done).length).toBe(Object.keys(save.study.done).length);
    expect(read.study.tally).toEqual(emptyAccount());
    expect(read.world.settings.lang).toBeNull();
    expect(read.world.sandbox).toBeUndefined();
  });

  it("does not take a text that is far too long, or a packed text that unpacks to far too much", () => {
    expect(readSave(`{"a":"${"x".repeat(1_100_000)}"}`).kind).toBe("refused");
    expect(readSave(`KS1~00000000~1~1~${"A".repeat(1_100_000)}`).kind).toBe("refused");
  });
});

describe("S4: a big save is divided into codes and put back together in any order", () => {
  const big = playedStore(Array.from({ length: 40 }, (_, i) => i + 1), "2026-12-05", true);
  const save = buildSave(big, "0123456789abcdef", "2026-12-17");
  const codes = toCodes(save);

  it("has many codes, each of a size a phone reads, each saying which of how many it is", () => {
    expect(codes.length).toBeGreaterThan(5);
    codes.forEach((code, i) => {
      const [mark, id, n, m, payload] = code.split("~");
      expect(mark).toBe("KS1");
      expect(id).toMatch(/^[0-9a-f]{8}$/);
      expect([Number(n), Number(m)]).toEqual([i + 1, codes.length]);
      expect(payload.length).toBeLessThanOrEqual(CHUNK);
      expect(code.length).toBeLessThan(CHUNK + 30);
    });
  });

  it("comes back whole from the codes in the order they were made, reversed, and shuffled", () => {
    const shuffled = [...codes].sort((x, y) => checksum(x).localeCompare(checksum(y)));
    expect(shuffled).not.toEqual(codes);
    for (const order of [codes, [...codes].reverse(), shuffled]) {
      const loaded = replaceSave(emptyStored(), okOf(readSave(order.join("\n"))));
      expect(parseProgress(loaded.progress[PROGRESS_NAME]).done).toEqual(lessonsOf(big).done);
      expect(parseAccount(loaded.progress[ACCOUNT_NAME])).toEqual(accountOf(big));
      expect(loaded.progress[SANDBOX_NAME]).toEqual(big.progress[SANDBOX_NAME]);
    }
  });

  it("reads each code of the big save from a picture of it", () => {
    for (const code of codes) {
      const { data, side } = pixelsOf(code, 3);
      expect(readQr(data, side, side)).toBe(code);
    }
  });

  it("fits in codes a screen can show: no more than the number a grown-up can scan in a few minutes", () => {
    // reported for the owner: the number of codes of the biggest save the app can make
    expect(codes.length).toBeLessThan(80);
  });
});

describe("S6: the file has no name, mail or other particulars of the child", () => {
  const save = buildSave(playedStore([1, 2], "2026-12-01", true), "0123456789abcdef", "2026-12-17");
  const walk = (value: unknown, found: string[] = []): string[] => {
    if (Array.isArray(value)) value.forEach((v) => walk(v, found));
    else if (typeof value === "object" && value !== null) {
      for (const [key, v] of Object.entries(value)) {
        found.push(key);
        walk(v, found);
      }
    }
    return found;
  };

  it("has these fields and no others at the top, in the study and in the world", () => {
    const raw = JSON.parse(saveText(save));
    expect(Object.keys(raw)).toEqual(["format", "version", "app", "exported", "device", "study", "world", "sum"]);
    expect(Object.keys(raw.study)).toEqual(["done", "tally"]);
    expect(Object.keys(raw.world)).toEqual(["houses", "settings", "sandbox"]);
    expect(raw.format).toBe(SAVE_FORMAT);
    expect(raw.device).toMatch(/^[0-9a-f]{16}$/);
    expect(raw.exported).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("has no field named like a name, a mail, a phone, a birthday, an address or a login, and no mail address or phone number in any text", () => {
    const keys = walk(JSON.parse(saveText(save)));
    expect(keys.length).toBeGreaterThan(10);
    // the keys of occasions and examples are the occasion and example ids; the rest are the format's own fields
    const own = keys.filter((key) => /^[a-z][A-Za-z]*$/.test(key));
    for (const key of own) expect(key, key).not.toMatch(/name|mail|phone|tel|birth|age|surname|address|login|user|child|kid|player|city|school|photo|avatar/i);
    // the number of the device and the checksum are hex by design; the days are dates
    const text = saveText(save).replace(/"(device|sum|exported|day)": "[^"]*"/g, "");
    expect(text).not.toMatch(/@/);
    expect(text).not.toMatch(/\+?\d(?:[ ()-]?\d){9,}/);
  });

  it("builds the same field set for an empty device", () => {
    const raw = JSON.parse(saveText(buildSave(emptyStored(), "0123456789abcdef", "2026-12-17")));
    expect(Object.keys(raw)).toEqual(["format", "version", "app", "exported", "device", "study", "world", "sum"]);
    expect(Object.keys(raw.world)).toEqual(["houses", "settings"]);
  });
});
