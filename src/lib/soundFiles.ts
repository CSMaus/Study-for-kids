/**
 * the recorded files of the sounds, found by themselves (.local/sound/sound-pack.md): every file under src/assets/sounds/<folder>/ is a variant of that folder's sound, whatever its name.
 * the build lists them (a file put in a folder is heard after the page is loaded again) and gives each its address; nothing is read here until a sound asks for its folder.
 */

const FOUND = import.meta.glob<string>("/src/assets/sounds/**/*.{mp3,wav,ogg,m4a,flac,MP3,WAV,OGG,M4A,FLAC}", { query: "?url", import: "default", eager: true });

const ROOT = "/src/assets/sounds/";

/** the table "folder → the addresses of its files", from paths as the build lists them */
export function folderTable(found: Readonly<Record<string, string>>): Record<string, string[]> {
  const table: Record<string, string[]> = {};
  for (const [path, url] of Object.entries(found).sort(([a], [b]) => a.localeCompare(b))) {
    if (!path.startsWith(ROOT)) continue;
    const rest = path.slice(ROOT.length);
    const cut = rest.lastIndexOf("/");
    if (cut <= 0) continue;
    const folder = rest.slice(0, cut);
    (table[folder] ??= []).push(url);
  }
  return table;
}

/** the files of the game's own folders */
export const SOUND_FILES: Readonly<Record<string, readonly string[]>> = folderTable(FOUND);
