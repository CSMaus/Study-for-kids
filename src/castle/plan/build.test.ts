import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { APPROVED_LANGUAGES, approvedTextProblems, type Approved } from "@/test/approved";
import { ANNEX_IDS, STAGE_IDS } from "../ids";
import { ROOM_DATA } from "../rooms/registry";
import type { RoomData, View } from "../types";
import { doorView, lookOf, outerOf, spotView } from "./aim";
import { createFlyDriver, poseOf, SITE_AIM } from "./fly-view";
import { PLAN } from "./plan";
import { REVEALS, emptyState, seriesOf } from "./series";
import { settingOf, withEffect } from "./setting";

/** every line the code of the series asks the approved files for */
const IDS = [
  "castle.next",
  "castle.back",
  "castle.restart",
  "castle.step",
  "castle.reveal",
  "castle.steps",
  "castle.orbit",
  "castle.walk",
  "castle.done",
  "castle.site",
  "castle.plan.broken",
  "castle.plan.problems",
  "castle.task.unread",
  "castle.task.build",
  "castle.task.answer",
  "reveal.door",
  "reveal.chest",
  "reveal.finds",
  ...STAGE_IDS.map((id) => `stage.${id}`),
  ...ANNEX_IDS.map((id) => `annex.${id}`),
];

const files = (): Approved => Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, textsOf("castle/build", code) ?? undefined]));

describe("The words of the building", () => {
  it("are in the four languages, every line the series asks for, with the same places of values", () => {
    expect(approvedTextProblems(files(), IDS)).toEqual([]);
  });

  it("are the words of the task in Russian, set down as they were given", () => {
    const ru = textsOf("castle/build", "ru")?.lines ?? {};
    expect(ru["castle.next"]).toBe("Далее");
    expect(ru["castle.back"]).toBe("Назад");
    expect(ru["castle.restart"]).toBe("Сначала");
    expect(ru["castle.step"]).toBe("Шаг {{n}} из {{count}}. {{name}}");
    expect(ru["castle.reveal"]).toBe("Открытие {{n}} из {{count}}. {{name}}");
    expect(ru["castle.steps"]).toBe("Шагов постройки");
    expect(ru["castle.orbit"]).toBe("Облёт");
    expect(ru["castle.walk"]).toBe("Прогулка");
    expect(ru["castle.done"]).toBe("Замок построен");
    expect(ru["castle.site"]).toBe("Здесь будет замок");
    expect(ru["stage.moat"]).toBe("Ров и терраса");
    expect(ru["stage.tower-music"]).toBe("Башенка музыкальной комнаты");
    expect(ru["annex.gardens"]).toBe("Садики с фонтанами");
    expect(ru["annex.tower"]).toBe("Башня звездочёта");
  });

  it("never name a test or a control series to the child, and set no timer, mark or count of mistakes before it", () => {
    for (const code of APPROVED_LANGUAGES) {
      const text = Object.values(textsOf("castle/build", code)?.lines ?? {}).join(" ").toLowerCase();
      expect(text, code).not.toMatch(/контрольн|тест|test|exam|quiz|테스트|시험|contrôle|épreuve|ошибк|mistake|error|erreur|오류|таймер|timer|score|оценк|grade/);
    }
  });
});

describe("Where the picture is turned", () => {
  const away = (view: View) => Math.hypot(view.position[0] - view.target[0], view.position[1] - view.target[1], view.position[2] - view.target[2]);

  it("is the empty site for no item, and the parts of the stage for a step", () => {
    expect(lookOf(null, true)).toEqual({ kind: "site" });
    expect(lookOf(seriesOf(PLAN, 14)[1], true)).toEqual({ kind: "outer", parts: ["wall-front", "walls"] });
    expect(lookOf(REVEALS[0], true)).toEqual({ kind: "outer", parts: ["gardens"] });
    expect(lookOf(REVEALS[2], false)).toEqual({ kind: "outer", parts: ["tower"] });
  });

  it("is the door in the vestibule for a door of its niches, and the chest or the finds in their room", () => {
    const door = lookOf(REVEALS[3], true);
    expect(door).toMatchObject({ kind: "room", room: "vestibule", effect: { door: "niche-west" }, adds: true });
    expect(lookOf(REVEALS[4], false)).toMatchObject({ kind: "room", room: "vestibule", effect: { door: "niche-east" }, adds: false });
    const chest = REVEALS.find((i) => i.kind === "chest" && i.room === "throne");
    expect(lookOf(chest ?? null, true)).toMatchObject({ kind: "room", room: "throne", effect: { layer: "set" } });
    const finds = REVEALS.find((i) => i.kind === "finds" && i.room === "bedroom");
    expect(lookOf(finds ?? null, true)).toMatchObject({ kind: "room", room: "bedroom", effect: { layer: "finds" } });
  });

  it("puts the camera of a room a few blocks from what is looked at, for every item that is in a room, and the room's numbers are there for every room of the openings", () => {
    let rooms = 0;
    for (const item of REVEALS) {
      const look = lookOf(item, true);
      if (look.kind !== "room") continue;
      rooms++;
      expect(ROOM_DATA[look.room], `${item.kind} ${look.room}`).toBeDefined();
      expect(away(look.view), `${item.kind} ${look.room}`).toBeGreaterThan(5);
      expect(away(look.view), `${item.kind} ${look.room}`).toBeLessThan(20);
    }
    // the two niche doors and the seven chests and seven finds, when every room has its numbers
    expect(rooms).toBeGreaterThanOrEqual(2 + 2 * 5);
  });

  it("puts the camera on the side of the room a door is, and above a chest toward the middle", () => {
    const vestibule = ROOM_DATA.vestibule as RoomData;
    const west = vestibule.doors.find((d) => d.id === "niche-west");
    const east = vestibule.doors.find((d) => d.id === "niche-east");
    expect(west && doorView(west).position[0]).toBeGreaterThan(west?.at[0] ?? 0);
    expect(east && doorView(east).position[0]).toBeLessThan(east?.at[0] ?? 0);
    const view = spotView([6, 0, 0]);
    expect(view.position[0]).toBeLessThan(6);
    expect(view.position[1]).toBeGreaterThan(view.target[1]);
    expect(spotView([0, 0, 0]).position[2]).toBeGreaterThan(0);
  });

  it("falls back to the castle seen from outside for a room that has no numbers yet", () => {
    expect(lookOf(REVEALS[2], true, {})).toEqual({ kind: "outer", parts: ["tower"] });
    expect(lookOf(REVEALS[3], true, {})).toEqual({ kind: "outer", parts: ["vestibule"] });
    expect(outerOf("tower")).toEqual(["tower"]);
    expect(outerOf("kitchen")).toEqual(["kitchen"]);
    expect(outerOf("throne")).toEqual(["hall-roof"]);
  });
});

describe("What a room shows", () => {
  const throne = ROOM_DATA.throne as RoomData;
  const vestibule = ROOM_DATA.vestibule as RoomData;

  it("has the layers the chest and the finds have opened and the doors the seal is still on", () => {
    expect(settingOf(emptyState(), throne).layers).toEqual({ always: true, set: false, finds: false });
    expect(settingOf({ ...emptyState(), chests: ["throne"] }, throne).layers).toEqual({ always: true, set: true, finds: false });
    expect(settingOf(emptyState(), throne).sealed).toEqual({ "hall-west": true, "hall-east": true });
    expect(settingOf({ ...emptyState(), unsealed: ["hall-west"] }, throne).sealed).toEqual({ "hall-west": false, "hall-east": true });
    // the vestibule has no chest: all of it is there at once
    expect(settingOf(emptyState(), vestibule).layers).toEqual({ always: true, set: true, finds: true });
  });

  it("is the setting without the effect before an item is done, and with it before an item is taken back", () => {
    const after = settingOf({ ...emptyState(), chests: ["throne"], unsealed: ["hall-west"] }, throne);
    expect(withEffect(after, { layer: "set" }, false).layers.set).toBe(false);
    expect(withEffect(after, { door: "hall-west" }, false).sealed["hall-west"]).toBe(true);
    expect(withEffect(settingOf(emptyState(), throne), { layer: "finds" }, true).layers.finds).toBe(true);
    expect(withEffect(settingOf(emptyState(), throne), { door: "hall-east" }, true).sealed["hall-east"]).toBe(false);
  });
});

describe("The camera of the building", () => {
  it("stands farther off for a tall screen than for a wide one, and takes the ball in the frame either way", () => {
    const wide = poseOf(SITE_AIM, 1.6);
    const tall = poseOf(SITE_AIM, 0.5);
    const far = (pose: { position: readonly number[]; target: readonly number[] }) => Math.hypot(pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]);
    expect(far(tall)).toBeGreaterThan(far(wide));
    expect(far(wide)).toBeGreaterThan(SITE_AIM.radius);
  });

  it("is where it is told at once the first time, glides when told again, and is there at once when the world stands", () => {
    const fly = createFlyDriver(SITE_AIM);
    const first = fly.frame({ time: 0, dt: 0.016, still: false, night: 0 }, 1.5);
    expect(first.moving).toBe(false);
    const there = { at: [0, 5, 0] as const, radius: 4, dir: [0, 1, 1] as const };
    fly.aim(there);
    const part = fly.frame({ time: 0, dt: 0.1, still: false, night: 0 }, 1.5);
    expect(part.moving).toBe(true);
    const end = poseOf(there, 1.5);
    expect(part.position).not.toEqual(end.position);
    let last = part;
    for (let i = 0; i < 40; i++) last = fly.frame({ time: 0, dt: 0.1, still: false, night: 0 }, 1.5);
    expect(last.moving).toBe(false);
    expect(last.position).toEqual(end.position);
    fly.aim(SITE_AIM);
    const stood = fly.frame({ time: 0, dt: 0, still: true, night: 0 }, 1.5);
    stood.position.forEach((v, i) => expect(v).toBeCloseTo(poseOf(SITE_AIM, 1.5).position[i], 6));
    expect(stood.moving).toBe(false);
    fly.aim(there, true);
    expect(fly.frame({ time: 0, dt: 0, still: false, night: 0 }, 1.5).moving).toBe(false);
  });
});
