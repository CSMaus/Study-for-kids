// whether every word of an open dialogue of the game can be read: each text of a [role=dialog] must stand inside the window, and inside every box round it that cuts what overflows
// (a box that scrolls up and down lets its text stand below or above it, as far as it scrolls, but not to its sides); nothing in the dialogue may be wider than its box.
// used by sign-shots.mjs and camp-training.mjs: const bad = await dialogFit(tab); bad is a list of short lines, empty when all is readable.
export const dialogFit = (tab) =>
  tab.evaluate(`(() => {
    const bad = [];
    const W = innerWidth, H = innerHeight;
    const short = (s) => s.replace(/\\s+/g, " ").trim().slice(0, 40);
    for (const dialog of document.querySelectorAll('[data-slot="game-menu"][data-part="dialog"][role="dialog"]')) {
      const d = dialog.getBoundingClientRect();
      if (d.width === 0 || d.height === 0) continue;
      if (d.left < -1 || d.top < -1 || d.right > W + 1 || d.bottom > H + 1) bad.push("окно за краем экрана: " + [d.left, d.top, d.right, d.bottom].map(Math.round).join(","));
      // nothing in the dialogue is wider than the box it stands in, where that box cuts or scrolls sideways
      for (const el of dialog.querySelectorAll("*")) {
        const s = getComputedStyle(el);
        if (s.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 1) bad.push("шире своего окна: " + (el.dataset.part || el.dataset.slot || el.tagName) + " " + el.scrollWidth + ">" + el.clientWidth);
      }
      const walker = document.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (!rects.length) continue;
        const r = { left: Math.min(...rects.map((x) => x.left)), right: Math.max(...rects.map((x) => x.right)), top: Math.min(...rects.map((x) => x.top)), bottom: Math.max(...rects.map((x) => x.bottom)) };
        const say = short(node.textContent);
        if (r.left < -1 || r.right > W + 1) { bad.push("текст за краем экрана сбоку: «" + say + "»"); continue; }
        // every box between the text and the dialogue (and the dialogue itself) that cuts what overflows
        for (let el = node.parentElement; el; el = el.parentElement) {
          const s = getComputedStyle(el);
          if (s.overflowX !== "visible" || s.overflowY !== "visible") {
            const b = el.getBoundingClientRect();
            if (r.left < b.left - 1 || r.right > b.right + 1) { bad.push("текст обрезан сбоку (" + (el.dataset.part || el.tagName) + "): «" + say + "»"); break; }
            const scrolls = s.overflowY === "auto" || s.overflowY === "scroll";
            const top = scrolls ? b.top - el.scrollTop : b.top;
            const bottom = scrolls ? b.top - el.scrollTop + el.scrollHeight : b.bottom;
            if (r.top < top - 1 || r.bottom > bottom + 1) { bad.push("текст обрезан снизу или сверху (" + (el.dataset.part || el.tagName) + "): «" + say + "»"); break; }
            // the text is reached by scrolling this box: further out, it is where this box is that must be seen
            if (scrolls) { r.top = Math.max(b.top, Math.min(r.top, b.bottom - 1)); r.bottom = Math.min(b.bottom, Math.max(r.bottom, b.top + 1)); }
          }
          if (el === dialog) break;
        }
      }
      // the box that scrolls must itself be seen: at least two lines of it stand in the window
      const body = dialog.querySelector('[data-part="dialog-body"]');
      if (body) {
        const b = body.getBoundingClientRect();
        if (Math.min(b.bottom, H) - Math.max(b.top, 0) < 40) bad.push("тело окна почти не видно: " + Math.round(b.height) + "px");
        // a task is seen whole at once, with no scrolling: from its first line (the step, the story or the condition) to the field of the answer and its buttons
        const first = body.querySelector('[data-part="progress"], [data-part="story"], [data-part="condition"]');
        const last = [...body.querySelectorAll('input, [data-task="submit"], [data-task="hint"], [data-task="next"], [data-castle="next"]')];
        if (first && last.length) {
          const need = Math.max(...last.map((el) => el.getBoundingClientRect().bottom)) - first.getBoundingClientRect().top;
          if (need > body.clientHeight + 1) bad.push("задача не видна целиком без прокрутки: нужно " + Math.round(need) + "px, в окне " + body.clientHeight + "px");
        }
      }
    }
    return JSON.stringify(bad);
  })()`).then((v) => [...new Set(JSON.parse(v ?? "[]"))]);

// the size of the dialogue and of its body, for the log: "dialog 336x380 body 336x300 scroll 520"
export const dialogSize = (tab) =>
  tab.evaluate(`(() => { const d = document.querySelector('[data-slot="game-menu"][data-part="dialog"][role="dialog"]'); if (!d) return "нет окна"; const b = d.querySelector('[data-part="dialog-body"]'); const r = d.getBoundingClientRect(); return "окно " + Math.round(r.width) + "x" + Math.round(r.height) + " сверху " + Math.round(r.top) + (b ? " тело " + b.clientHeight + " из " + b.scrollHeight : ""); })()`);
