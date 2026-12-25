// the old passage beside the new: for every recording of scripts/browser/travel-frames.mjs kept under two tags, a frame every 100 ms from the press, the old one on the left and the new on the
// right, with the moment and the phase of each. the page goes to .local/transition/frames.html (beside strips.html).
//   node scripts/browser/frames-compare.mjs before after          (STEP=100: the ms between the frames shown)
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const [was = "before", now = "after"] = process.argv.slice(2);
const ROOT = new URL("../../shots/travel-frames/", import.meta.url).pathname;
const PAGE = new URL("../../.local/transition/frames.html", import.meta.url).pathname;
const STEP = Number(process.env.STEP) || 100;

const read = (tag, name) => {
  const f = `${ROOT}${tag}/${name}/frames.json`;
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
const nearest = (list, ms) => list.reduce((best, f) => (Math.abs(f.ms - ms) < Math.abs(best.ms - ms) ? f : best), list[0]);
const PHASE = { gather: "чтение блоков", cover: "вдох", capA: "вдох", readA: "вдох", fly: "полёт", settle: "последний кадр блоков", fire: "мир", idle: "мир", "?": "до нажатия", none: "нет" };
const TITLE = { "square-sandbox": "Площадь → песочница", "square-camp": "Площадь → лагерь", "camp-sandbox": "Лагерь → песочница" };

const names = existsSync(`${ROOT}${now}`) ? readdirSync(`${ROOT}${now}`).filter((n) => existsSync(`${ROOT}${now}/${n}/frames.json`)).sort() : [];
const sections = names.map((name) => {
  const a = read(was, name);
  const b = read(now, name);
  const last = Math.max(a ? a.frames[a.frames.length - 1].ms : 0, b.frames[b.frames.length - 1].ms);
  const rows = [];
  for (let ms = 0; ms <= last; ms += STEP) {
    const cell = (tag, rec) => {
      if (!rec) return `<td class="none">нет записи</td>`;
      const f = nearest(rec.frames, ms);
      return `<td><img loading="lazy" src="../../shots/travel-frames/${tag}/${name}/${f.file}"><div>${f.ms} мс · ${PHASE[f.ph] ?? f.ph}</div></td>`;
    };
    rows.push(`<tr><th>${ms} мс</th>${cell(was, a)}${cell(now, b)}</tr>`);
  }
  const [id, w, time] = [name.split("-").slice(0, 2).join("-"), name.split("-")[2], name.split("-")[3]];
  const where = (r) => (r?.from ? `старт (${Math.round(r.from.x * 10) / 10}, ${Math.round(r.from.z * 10) / 10}) → (${Math.round(r.to.x * 10) / 10}, ${Math.round(r.to.z * 10) / 10})` : "");
  return `<section><h2>${TITLE[id] ?? id} <small>${w === "1280" ? "1280×800" : "844×390"}, ${time === "night" ? "ночь" : "день"} · ${where(b)}</small></h2><table><tr><th></th><th>было</th><th>стало</th></tr>${rows.join("")}</table></section>`;
});

writeFileSync(
  PAGE,
  `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Переход: было и стало</title>
<style>body{font:15px/1.4 system-ui,sans-serif;background:#1b1830;color:#efe8f5;margin:24px}h2{font-size:17px;margin:28px 0 6px}small{color:#b9b0c9;font-weight:400}table{border-collapse:collapse}th{font-weight:400;color:#b9b0c9;padding:4px 8px;text-align:right;vertical-align:top}td{padding:3px}td img{width:420px;display:block;border-radius:4px}td div{font-size:12px;color:#b9b0c9}.none{color:#b9b0c9}</style></head><body>
<h1>Переход по атласу: старый (слева) и новый (справа), кадр каждые ${STEP} мс от нажатия</h1>
<p>Снято скриптом scripts/browser/travel-frames.mjs, каждый кадр экрана; страница собрана scripts/browser/frames-compare.mjs. <a href="strips.html" style="color:#ffd27a">Все переходы и замеры</a></p>
${sections.join("\n")}
</body></html>`,
);
console.log(`${PAGE}: ${sections.length} recordings`);
