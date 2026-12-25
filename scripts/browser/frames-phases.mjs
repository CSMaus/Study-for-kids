// the moments a passage changes its phase, in a folder of frames made by travel-frames.mjs: node scripts/browser/frames-phases.mjs shots/travel-frames/<tag>/<case>
import { readFileSync } from "node:fs";

for (const dir of process.argv.slice(2)) {
  const j = JSON.parse(readFileSync(`${dir}/frames.json`, "utf8"));
  let last = "";
  const out = [];
  for (const f of j.frames) {
    if (f.ph !== last) out.push(`${f.file.slice(0, 3)}@${f.ms}ms:${f.ph}`);
    last = f.ph;
  }
  console.log(`${dir}: ${j.frames.length} frames; ${out.join("  ")}`);
}
