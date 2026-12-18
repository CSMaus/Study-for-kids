import type { TextSets } from "@/lessons/engine/audit";

/**
 * the texts of the trial topic, by language. a real topic keeps these in src/explain/<topic>/<lesson>.<lang>.json;
 * the trial keeps them here so that it lives in tests and ships no text of its own. the shape is the same: the
 * id of a line, its words, and the places of numbers written {{name}}.
 */

const ru: Record<string, string> = {
  "plusone.record": "{{n}} + 1 = ?",
  "plusone.visible.condition": "Блоков в рамке: {{n}}. Кладём ещё один блок.",
  "plusone.visible.question": "Сколько блоков стало в рамке?",
  "plusone.visible.hint": "Посчитай блоки в рамке и прибавь один.",
  "plusone.covered.condition": "Рамка накрыта крышкой. Блоков под крышкой: {{n}}. Кладём ещё один блок.",
  "plusone.covered.question": "Сколько блоков стало под крышкой?",
  "plusone.covered.hint": "Крышка снята. Посчитай блоки и прибавь один.",
  "plusone.numbers.condition": "Все блоки лежат в сундуке. Блоков в сундуке: {{n}}. Кладём ещё один блок.",
  "plusone.numbers.question": "Сколько блоков стало в сундуке?",
  "plusone.numbers.hint": "Блоки выложены. Посчитай их и прибавь один.",
  "plusone.summary": "{{n}} + 1 = {{m}}",
  "join.1.record": "{{a}} + {{b}} = ?",
  "join.1.note": "{{a}} + {{b}} читается: к {{a}} прибавить {{b}}",
  "join.1.condition": "Каменных блоков: {{a}}. Деревянных блоков: {{b}}.",
  "join.1.question": "Сколько блоков всего?",
  "join.1.hint": "Сложи каменные и деревянные блоки.",
  "join.1.summary": "{{a}} + {{b}} = {{sum}}",
  "join.2.record": "{{sum}} − {{a}} = ?",
  "join.2.condition": "Блоков всего: {{sum}}. Каменных блоков: {{a}}.",
  "join.2.question": "Сколько деревянных блоков?",
  "join.2.hint": "Из всех блоков убери каменные.",
  "join.2.summary": "{{sum}} − {{a}} = {{b}}",
};

const en: Record<string, string> = {
  "plusone.record": "{{n}} + 1 = ?",
  "plusone.visible.condition": "Blocks in the frame: {{n}}. One more block goes in.",
  "plusone.visible.question": "How many blocks are in the frame now?",
  "plusone.visible.hint": "Count the blocks in the frame and add one.",
  "plusone.covered.condition": "The frame is under a lid. Blocks under the lid: {{n}}. One more block goes in.",
  "plusone.covered.question": "How many blocks are under the lid now?",
  "plusone.covered.hint": "The lid is off. Count the blocks and add one.",
  "plusone.numbers.condition": "All the blocks are in a chest. Blocks in the chest: {{n}}. One more block goes in.",
  "plusone.numbers.question": "How many blocks are in the chest now?",
  "plusone.numbers.hint": "The blocks are laid out. Count them and add one.",
  "plusone.summary": "{{n}} + 1 = {{m}}",
  "join.1.record": "{{a}} + {{b}} = ?",
  "join.1.note": "{{a}} + {{b}} reads: {{a}} and {{b}} more",
  "join.1.condition": "Stone blocks: {{a}}. Wooden blocks: {{b}}.",
  "join.1.question": "How many blocks are there in all?",
  "join.1.hint": "Add the stone blocks and the wooden blocks.",
  "join.1.summary": "{{a}} + {{b}} = {{sum}}",
  "join.2.record": "{{sum}} − {{a}} = ?",
  "join.2.condition": "Blocks in all: {{sum}}. Stone blocks: {{a}}.",
  "join.2.question": "How many wooden blocks are there?",
  "join.2.hint": "Take the stone blocks away from all the blocks.",
  "join.2.summary": "{{sum}} − {{a}} = {{b}}",
};

const parts = {
  ru: { "part.floor": "пол", "part.wall": "стены", "part.roof": "крыша" },
  en: { "part.floor": "the floor", "part.wall": "the walls", "part.roof": "the roof" },
};

/** the texts of the trial lesson, in the languages the trial has */
export const trialLessonTexts: TextSets = { ru, en };

// a house is all at one level, the visible one, so it has no lines of the others
const atVisible = (lines: Record<string, string>) => Object.fromEntries(Object.entries(lines).filter(([id]) => !/^plusone\.(covered|numbers)\./.test(id)));

/** the texts of the trial house: the lines of the lesson it uses and the names of its parts */
export const trialHouseTexts: TextSets = {
  ru: { ...atVisible(ru), ...parts.ru },
  en: { ...atVisible(en), ...parts.en },
};
