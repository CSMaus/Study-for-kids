/**
 * the page of diagnostics is asked for by the address: `?debug=1` (27.12.2026: on the owner's phone the settings did not change, and no emulation showed why). the asking is kept for the
 * visit of the tab, so it stays while the game goes from page to page; `?debug=0` takes it away. this file is all a page that was not asked pays for it.
 */
const KEY = "kids_debug";

export function debugAsked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const asked = new URLSearchParams(window.location.search).get("debug");
    if (asked === "1") window.sessionStorage.setItem(KEY, "1");
    if (asked === "0") window.sessionStorage.removeItem(KEY);
    return asked === "1" || (asked !== "0" && window.sessionStorage.getItem(KEY) === "1");
  } catch {
    // a browser that gives no storage for the visit: the address alone decides
    return /[?&]debug=1(&|$)/.test(window.location.search);
  }
}
