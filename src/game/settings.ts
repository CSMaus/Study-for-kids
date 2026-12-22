import data from "./settings.json";

/**
 * the settings of the game (docs/story-pack-k2-cas-fix/20-MENU.md): what they are, their values to begin with, and the rules of a value. the list is data, settings.json; the menu draws what
 * the list says and nothing of its own, so a task switches a setting on by one word of the data (`enabled`) and by reading the value where it acts. a setting that changes nothing is never
 * shown. nothing here reads the page or keeps anything: the values are held by the game (game.ts) and kept by the save (save.ts).
 */

export type SettingValue = string | number | boolean;
export type SettingValues = Record<string, SettingValue>;

type Common = {
  id: string;
  /** the setting changes something in the game now: only then is it shown */
  enabled: boolean;
  /** the value is kept across a reload */
  stored: boolean;
  /** phone: a touched screen whose short side is a phone's (not a tablet, not a computer) */
  devices: "all" | "mouse" | "touch" | "phone";
  /** what the device must be able to do for the setting to be shown */
  needs?: "fullscreen";
  /** a "?" with the text `settings.<id>.help` stands beside it */
  help?: boolean;
  /** the ids of the name of the setting when a mouse and a finger call it differently; else the name is `settings.<id>` */
  titles?: { mouse: string; touch: string };
};
export type ChoiceSetting = Common & { kind: "choice"; options: string[]; default: string };
export type ToggleSetting = Common & { kind: "toggle"; default: boolean };
export type SliderSetting = Common & { kind: "slider"; min: number; max: number; step: number; default: number };
export type SettingDef = ChoiceSetting | ToggleSetting | SliderSetting;

export const SETTINGS: readonly SettingDef[] = (data as { settings: SettingDef[] }).settings;

/** what the device is, as far as the settings care */
export type Device = { touch: boolean; fullscreen: boolean; /** the device is a phone (src/lib/castleGame.ts, isPhone) */ phone?: boolean };

/** the short side of the screen of a phone at most, in the points of a page: a tablet's is larger */
export const PHONE_SIDE = 500;

/** whether a device is a phone: it is touched (a coarse pointer) and the short side of its screen is no longer than a phone's */
export const isPhoneScreen = (coarse: boolean, width: number, height: number): boolean => coarse && Math.min(width, height) > 0 && Math.min(width, height) <= PHONE_SIDE;

export function defaultValues(list: readonly SettingDef[] = SETTINGS): SettingValues {
  return Object.fromEntries(list.map((s) => [s.id, s.default]));
}

/** a value as the setting can hold it: a slider's is held to its ends and its step, a choice's is one of its options; anything else is the value to begin with */
export function cleanValue(def: SettingDef, value: unknown): SettingValue {
  if (def.kind === "toggle") return typeof value === "boolean" ? value : def.default;
  if (def.kind === "choice") return typeof value === "string" && def.options.includes(value) ? value : def.default;
  if (typeof value !== "number" || !Number.isFinite(value)) return def.default;
  const held = Math.max(def.min, Math.min(def.max, value));
  const steps = Math.round((held - def.min) / def.step);
  // the sum of steps is rounded to the digits of the step, so 0.3 + 7 * 0.1 is 1 and not 0.9999999999999999
  const digits = Math.max(0, -Math.floor(Math.log10(def.step)));
  return Number((def.min + steps * def.step).toFixed(digits));
}

/** the values of every setting from what was kept: a setting that was not kept, or kept wrong, has its value to begin with; a name the list does not know is dropped */
export function cleanValues(raw: unknown, list: readonly SettingDef[] = SETTINGS): SettingValues {
  const kept = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(list.map((s) => [s.id, s.id in kept ? cleanValue(s, kept[s.id]) : s.default]));
}

/** the values with one changed; an unknown name changes nothing */
export function withValue(values: SettingValues, id: string, value: unknown, list: readonly SettingDef[] = SETTINGS): SettingValues {
  const def = list.find((s) => s.id === id);
  if (!def) return values;
  const next = cleanValue(def, value);
  return values[id] === next ? values : { ...values, [id]: next };
}

/** the values that are kept across a reload */
export function storedValues(values: SettingValues, list: readonly SettingDef[] = SETTINGS): SettingValues {
  return Object.fromEntries(list.filter((s) => s.stored).map((s) => [s.id, values[s.id] ?? s.default]));
}

/** the id of the text that names a setting on a device, and of the text that names one of its options */
export const titleOf = (def: SettingDef, touch: boolean): string => (def.titles ? (touch ? def.titles.touch : def.titles.mouse) : `settings.${def.id}`);
export const optionTitle = (def: SettingDef, option: string): string => `settings.${def.id}.${option}`;

/** every id of a text the settings and their options are named by, whether they are shown yet or not */
export function settingTextIds(list: readonly SettingDef[] = SETTINGS): string[] {
  return list.flatMap((s) => [
    ...(s.titles ? [s.titles.mouse, s.titles.touch] : [`settings.${s.id}`]),
    ...(s.kind === "choice" ? s.options.map((o) => optionTitle(s, o)) : []),
    ...(s.help ? [`settings.${s.id}.help`] : []),
  ]);
}

/** the settings the menu shows on a device: those that act in the game, are for the device and that the device is able to do */
export function shownSettings(device: Device, list: readonly SettingDef[] = SETTINGS): SettingDef[] {
  const fits = (s: SettingDef): boolean => (s.devices === "all" ? true : s.devices === "phone" ? device.phone === true : (s.devices === "touch") === device.touch);
  return list.filter((s) => s.enabled && fits(s) && (s.needs !== "fullscreen" || device.fullscreen));
}
