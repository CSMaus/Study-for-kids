import { FOLDER_KIND } from "@/game/soundscape";

/**
 * development only: short sounds made in code, as files of the wave format, for a check of the engine before the owner's files are there (`window.__ambience.probe`). each is a
 * file of the page's own memory (an address of a blob), so it goes the whole way a real file does: fetched, decoded, measured, looped or streamed. a bed and a source are a soft noise,
 * the music a slow chord, a short sound a tone that begins after a little silence (the silence is skipped when it is played).
 */

const RATE = 22050;

/** the samples of a sound for a kind of folder, and how long it is */
function samplesOf(kind: string, variant: number, random: () => number): Float32Array {
  const seconds = kind === "music" ? 14 : kind === "bed" ? 7 : kind === "point" ? 5 : 0.4;
  const out = new Float32Array(Math.floor(RATE * seconds));
  const lead = kind === "music" || kind === "bed" || kind === "point" ? 0 : Math.floor(RATE * 0.06);
  let low = 0;
  for (let i = lead; i < out.length; i++) {
    const t = (i - lead) / RATE;
    if (kind === "music") {
      const f = 220 * (1 + variant * 0.25);
      out[i] = 0.12 * (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.25 * t) + Math.sin(2 * Math.PI * f * 1.5 * t)) / 3;
    } else if (kind === "bed" || kind === "point") {
      low += (random() * 2 - 1 - low) * (kind === "bed" ? 0.05 : 0.3);
      out[i] = low * 0.5;
    } else {
      const f = 520 + variant * 90;
      out[i] = 0.4 * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9);
    }
  }
  return out;
}

/** a file of the wave format: one channel of 16 bits */
function wave(samples: Float32Array): Blob {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(bytes);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([bytes], { type: "audio/wav" });
}

/** files made for these folders, `count` of each, a folder at a time with a free moment of the page between (so the check itself holds the page for no long task): each is given to `take` */
export async function probeFiles(folders: readonly string[], take: (folder: string, urls: string[]) => void, count = 2): Promise<void> {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const folder of folders) {
    const kind = FOLDER_KIND[folder] ?? "thing";
    for (let n = 0; n < count; n++) {
      take(folder, [URL.createObjectURL(wave(samplesOf(kind, n, random)))]);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
}
