// what the scripts that walk a lesson or a house in the browser (story-shots.mjs, frame-probe.mjs, a11y.mjs) share:
// the address of a page, the expressions they evaluate in it, and the way a step is answered.
//
// the panel of a task is data-slot="task" with data-step (the step in hand, "done" at the end) and data-count (the steps);
// its buttons are data-task="submit", "hint" and "next". a step is answered with the right number: in development the panel
// also carries data-examples (the names of the examples of the lesson, `Lesson.ids`) and data-seed, and the page's own
// engine, loaded from the dev server, makes the answers from them (the same engine and the same examples as the page's).
// a page that does not carry them (a built one) is answered by trying the numbers 0 to 60, which is how a child could.

export const PORT = 9391;
export const SITE = "http://localhost:1273";
export const STORY = '[data-slot="task"]';
export const STORE_KEY = "kids_state";
export const STORE_VERSION = 1;
// the name under which the engine's record of lessons and houses lies in the app's one record (src/lib/lessons.ts)
export const PROGRESS_NAME = "lessons";
export const MOST_TRIED = 60;

/** the pages of a topic: `<topic>/lesson`, `<topic>/house-a`, `<topic>/house-b` */
export const ROUTE = /^[\w-]+\/(lesson|house-a|house-b)$/;

/** the topic, the name of the page and its address: `/topics/<topic>/lesson` and `/topics/<topic>/house/<a|b>` */
export function pageOf(route) {
  const [topic, name] = route.split("/");
  const address = name === "lesson" ? `/topics/${topic}/lesson` : `/topics/${topic}/house/${name.slice(-1)}`;
  return { topic, name, address };
}

/**
 * a script for a page that has not loaded yet: it puts the language in the app's one record when `language` is given, and
 * drops the runs that were left open, so that a walk always begins at the first step; what was finished and the account of
 * examples stay
 */
export function startScript(language) {
  return `(() => {
    let record = {};
    try { record = JSON.parse(localStorage.getItem(${JSON.stringify(STORE_KEY)}) || "{}") || {}; } catch (e) { record = {}; }
    if (record.version !== ${STORE_VERSION}) record = { version: ${STORE_VERSION}, settings: { lang: null, reducedMotion: null }, progress: {} };
    const lessons = record.progress && record.progress[${JSON.stringify(PROGRESS_NAME)}];
    if (lessons && typeof lessons === "object") lessons.open = {};
    ${language ? `record.settings = { ...record.settings, lang: ${JSON.stringify(language)} };` : ""}
    localStorage.setItem(${JSON.stringify(STORE_KEY)}, JSON.stringify(record));
  })();`;
}

/** where the walk stands: the step in hand and of how many, whether it is over, and whether the answer is in (`next` is on the panel) */
export const READ_STEP = `(() => {
  const story = document.querySelector(${JSON.stringify(STORY)});
  if (!story) return "null";
  const step = story.dataset.step || "";
  return JSON.stringify({
    done: step === "done",
    at: Number(step) || 0,
    of: Number(story.dataset.count) || 0,
    solved: !!story.querySelector('[data-task="next"]'),
    hint: !!story.querySelector('[data-part="hint"]'),
  });
})()`;

/** the control of the panel named by its own attribute, never by its place among the buttons; "none" when it is not there */
export const press = (task) => `(() => { const b = document.querySelector(${JSON.stringify(`${STORY} [data-task="${task}"]`)}); if (!b) return "none"; b.click(); return "ok"; })()`;

/**
 * types a number into the field of the answer and presses "answer" (the field is the page's own, a controlled one: its value is set the way the browser sets it). in a house
 * the answer is chosen (23.12.2026): the button of that number is pressed, and "missing" says the number is not among those offered
 */
export const answerWith = (value) => `(() => {
  const choices = document.querySelectorAll(${JSON.stringify(`${STORY} [data-choice]`)});
  if (choices.length) {
    const choice = [...choices].find((b) => b.dataset.choice === ${JSON.stringify(String(value))});
    if (!choice) return "missing";
    choice.click();
    return "ok";
  }
  const input = document.querySelector(${JSON.stringify(`${STORY} input`)});
  const submit = document.querySelector(${JSON.stringify(`${STORY} [data-task="submit"]`)});
  if (!input || !submit) return "none";
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, ${JSON.stringify(String(value))});
  input.dispatchEvent(new Event("input", { bubbles: true }));
  submit.click();
  return "ok";
})()`;

/**
 * the answers of the lesson in hand, one for each step, as a JSON list; "null" when the panel does not carry its examples. made
 * in the page by the engine and the registry of topics of the dev server, from the examples on the panel (the lesson as it was
 * made, with the account of the device weighing it), and from the seed alone for a kind of task that has no list of examples
 */
export const answersExpr = (route) => {
  const { topic, name } = pageOf(route);
  const spec = name === "lesson" ? "TOPICS[topic]?.lesson" : `HOUSES[topic]?.${name.slice(-1)}`;
  return `(async () => {
    const story = document.querySelector(${JSON.stringify(STORY)});
    if (!story || !story.dataset.examples) return "null";
    const [{ buildLesson }, { TOPICS, HOUSES }] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts")]);
    const topic = ${JSON.stringify(topic)};
    const spec = ${spec};
    if (!spec) return "null";
    const seed = Number(story.dataset.seed);
    const names = story.dataset.examples.split("|");
    for (const make of [() => buildLesson(spec, seed, names), () => buildLesson(spec, seed)]) {
      try { return JSON.stringify(make().steps.map((step) => step.answer)); } catch (e) { /* the next way */ }
    }
    return "null";
  })()`;
};

/** the answers of the page: a list, or null when it has to be tried */
export async function answersOf(evaluate, route) {
  try {
    const raw = await evaluate(answersExpr(route));
    const list = raw ? JSON.parse(raw) : null;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

/**
 * answers the step in hand, right: from the engine's answer when there is one, else by trying 0 to 60. true when the panel shows the
 * step solved. a number tried and wrong is a wrong answer like a child's: it shows "almost" and goes on
 */
export async function solve({ evaluate, pause }, answers, step) {
  const tries = answers && answers[step - 1] !== undefined ? [answers[step - 1]] : Array.from({ length: MOST_TRIED + 1 }, (_, n) => n);
  for (const value of tries) {
    const done = await evaluate(answerWith(value));
    if (done === "missing") continue;
    if (done !== "ok") return false;
    await pause(80);
    // the page holds an answer for a beat before it applies it (src/lib/answerBeat.ts, up to 900 ms): the buttons are shut meanwhile, and the step is read once they open or "next" comes
    let now = JSON.parse(await evaluate(READ_STEP));
    for (let n = 0; n < 30 && !now?.solved && (await evaluate(`[...document.querySelectorAll(${JSON.stringify(`${STORY} [data-choice]`)})].some((b) => b.disabled)`)); n++) {
      await pause(50);
      now = JSON.parse(await evaluate(READ_STEP));
    }
    if (now?.solved) return true;
  }
  return false;
}
