// the one place where a browser is started for the scripts of scripts/browser (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 1: nothing an agent starts may bring a system window that asks
// for a password, the keychain or a permission). the rules, all of them here:
//   - only chrome-headless-shell (a browser with no window at all). a full Chrome, Chrome for Testing or Chromium is never started, and there is no path to fall back on;
//   - the keys --use-mock-keychain --password-store=basic, so the keychain of the system is never asked;
//   - a profile of its own for every start: shots/crawl/profile/run-<time>-<pid>, inside the repository, made here and taken away here when the browser is stopped, when the script ends,
//     falls or is stopped by a signal. nothing is made outside the repository.
// the scripts that do not start a browser but speak to the one on the port call refuseWindowed() first: a browser with a window on that port is refused with a line that says why.
//   node scripts/browser/browser.mjs      starts the headless shell on 9391 by these rules and holds it until Ctrl-C (for the scripts that need a browser that is already there)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = new URL("../../", import.meta.url).pathname;
/** the folder of the profiles of one run each; a folder run-* in it lives as long as its browser */
export const PROFILES = join(ROOT, "shots/crawl/profile");
export const BROWSER_PORT = 9391;
/** the keys every start has; the two last keep the keychain of the system out of it */
export const BROWSER_KEYS = ["--use-angle=metal", "--enable-gpu", "--no-first-run", "--no-default-browser-check", "--mute-audio", "--hide-scrollbars", "--use-mock-keychain", "--password-store=basic"];
const SHELL = "chrome-headless-shell";

/** the headless shell: BROWSER_SHELL or CRAWL_CHROME when it names one, else the newest in the cache of playwright. anything else is an error, never another browser */
export function headlessShellPath() {
  const asked = process.env.BROWSER_SHELL ?? process.env.CRAWL_CHROME;
  if (asked) {
    if (!asked.endsWith(SHELL)) throw new Error(`путь к браузеру должен указывать на ${SHELL}: полный браузер скрипты не запускают`);
    return asked;
  }
  const cache = join(homedir(), "Library/Caches/ms-playwright");
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter((n) => n.startsWith("chromium_headless_shell-")).sort().reverse()) {
      const sub = join(cache, dir);
      for (const inner of readdirSync(sub)) {
        const file = join(sub, inner, SHELL);
        if (existsSync(file)) return file;
      }
    }
  }
  throw new Error(`${SHELL} не найден в ~/Library/Caches/ms-playwright: полный браузер скрипты не запускают`);
}

const version = async (port) => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** is a process with this number running? (a signal of 0 asks and sends nothing) */
const alive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
};
const drop = (dir) => {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 });
  } catch { /* the folder is taken away at the next start */ }
};

/** is the browser on the port one with no window? the headless shell names itself HeadlessChrome; null when nothing answers */
export async function browserOnPort(port = BROWSER_PORT) {
  const v = await version(port);
  if (!v) return null;
  const name = String(v.Browser ?? "");
  return { name, headless: name.startsWith("HeadlessChrome") };
}

/** for a script that speaks to a browser already on the port: a browser with a window is refused, and so is an empty port (the script starts nothing itself) */
export async function refuseWindowed(port = BROWSER_PORT) {
  const b = await browserOnPort(port);
  if (b && b.headless) return;
  if (b) console.error(`ОТКАЗ: на порту ${port} работает браузер с окном (${b.name}). Скрипты проверки работают только с ${SHELL}: полный Chrome может вызвать системный запрос пароля связки ключей (30-GAME-SCREEN.md, раздел 1). Закройте его и запустите: node scripts/browser/browser.mjs`);
  else console.error(`ОТКАЗ: на порту ${port} браузера нет, а этот скрипт сам браузер не запускает. Запустите безголовый браузер по общим правилам: node scripts/browser/browser.mjs (полный Chrome не запускать)`);
  process.exit(2);
}

/**
 * starts the headless shell on the port with a profile of this run. gives { child, file, profile, stop }: stop() ends the browser and takes the profile away.
 * the same is done when the process ends in any way that node can see (the end of the script, an error, a signal, process.exit after a limit of time).
 */
export async function launchBrowser({ port = BROWSER_PORT, wait = 20000 } = {}) {
  if (await version(port)) throw new Error(`на порту ${port} уже есть браузер`);
  const file = headlessShellPath();
  mkdirSync(PROFILES, { recursive: true });
  // the profiles of runs that were killed before they could clean up are taken away; a run whose process is alive (a browser on another port) keeps its own
  for (const name of readdirSync(PROFILES)) if (name.startsWith("run-") && !alive(Number(name.split("-").at(-1)))) drop(join(PROFILES, name));
  const profile = join(PROFILES, `run-${Date.now()}-${process.pid}`);
  mkdirSync(profile, { recursive: true });
  const child = spawn(file, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, ...BROWSER_KEYS, ...(process.env.FREE === "1" ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : [])], { stdio: "ignore" });
  let stopped = false;
  const atExit = () => {
    if (stopped) return;
    stopped = true;
    if (child.exitCode === null) child.kill("SIGKILL");
    drop(profile);
  };
  process.on("exit", atExit);
  const stop = async () => {
    if (stopped) return;
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      for (let n = 0; n < 20 && child.exitCode === null; n++) await sleep(100);
      if (child.exitCode === null) child.kill("SIGKILL");
      for (let n = 0; n < 10 && child.exitCode === null; n++) await sleep(100);
    }
    stopped = true;
    drop(profile);
  };
  for (const t0 = Date.now(); Date.now() - t0 < wait; ) {
    if (await version(port)) return { child, file, profile, stop };
    if (child.exitCode !== null) break;
    await sleep(300);
  }
  await stop();
  throw new Error(`браузер не ответил на ${port} за ${wait / 1000} с`);
}

// run by itself: the browser for the scripts that need one that is already there; it stays until Ctrl-C
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const b = await launchBrowser();
    console.log(`безголовый браузер на ${BROWSER_PORT} (${SHELL}), профиль этого запуска: ${b.profile}. Ctrl-C останавливает его и убирает профиль.`);
    for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => void b.stop().then(() => process.exit(0)));
    b.child.on("exit", () => void b.stop().then(() => process.exit(0)));
    setInterval(() => {}, 60000);
  } catch (err) {
    console.error(String(err?.message ?? err));
    process.exit(1);
  }
}
