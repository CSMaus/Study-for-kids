// an expression for atlas-probe.mjs (PROBE_FILE): a name of a room on the plan of the castle (the label with data-owner = window.__room, default the hall) is set at the places round
// its room, as one line and as two, and what each one touches (things with data-ob, by their frames on the screen) is listed. run after the castle's spread is shown (KEYS=...)
(() => {
  const id = window.__room || "vestibule";
  const page = document.querySelector('[data-slot=castle-atlas] [data-part=pages] > [data-part=spread]:not([data-asleep]) [data-page=castle]');
  if (!page) return "no castle page shown";
  const svg = page.querySelector("svg");
  const lab = svg.querySelector('[data-part=labels] text[data-owner="' + id + '"]');
  if (!lab) return "no label for " + id;
  const room = page.querySelector('[data-room="' + id + '"]').getBoundingClientRect();
  const m = lab.getScreenCTM().inverse();
  const toMap = (x, y) => new DOMPoint(x, y).matrixTransform(m);
  const a = toMap(room.left, room.top), z = toMap(room.right, room.bottom);
  const b = { x0: a.x, y0: a.y, x1: z.x, y1: z.y };
  const size = parseFloat(lab.getAttribute("font-size"));
  const keep = lab.innerHTML, kx = lab.getAttribute("x"), ky = lab.getAttribute("y"), ka = lab.getAttribute("text-anchor");
  const out = ["label " + lab.textContent + " size " + size.toFixed(2) + " at " + [kx, ky, ka].join(" ") + " room(map) " + [b.x0, b.y0, b.x1, b.y1].map((v) => v.toFixed(1)).join(",")];
  const meet = (p, q, pad) => p.left - pad < q.right && q.left < p.right + pad && p.top - pad < q.bottom && q.top < p.bottom + pad;
  for (const lines of [[lab.textContent], lab.textContent.split(" ").length > 1 ? [lab.textContent.split(" ")[0], lab.textContent.split(" ").slice(1).join(" ")] : null].filter(Boolean)) {
    lab.textContent = "";
    lines.forEach((l, i) => {
      const t = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
      t.textContent = l;
      if (i) { t.setAttribute("dy", String(size * 1.05)); }
      lab.appendChild(t);
    });
    const n = lines.length, lh = size * 1.05, gap = size * 0.4;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, mid = cy + size * 0.32 - ((n - 1) * lh) / 2, below = b.y1 + gap + size * 0.74, above = b.y0 - gap - size * 0.2 - (n - 1) * lh;
    const cands = [["below", cx, below, "middle"], ["above", cx, above, "middle"], ["right", b.x1 + gap, mid, "start"], ["left", b.x0 - gap, mid, "end"], ["below-l", b.x0, below, "start"], ["below-r", b.x1, below, "end"], ["above-l", b.x0, above, "start"], ["above-r", b.x1, above, "end"], ["inside", cx, cy + size * 0.32 - ((n - 1) * lh) / 2, "middle"]];
    for (const [name, x, y, an] of cands) {
      lab.setAttribute("x", x); lab.setAttribute("y", y); lab.setAttribute("text-anchor", an);
      lab.querySelectorAll("tspan").forEach((t) => t.setAttribute("x", x));
      const L = lab.getBoundingClientRect();
      const hits = [...svg.querySelectorAll("[data-ob]")].filter((o) => o !== lab && !o.contains(lab) && !lab.contains(o)).filter((o) => { const q = o.getBoundingClientRect(); return q.width > 0 && meet(L, q, 1); }).map((o) => o.tagName + ":" + o.getAttribute("data-ob") + ":" + (o.getAttribute("data-owner") || o.getAttribute("data-floor") || o.getAttribute("data-k") || (o.textContent || "").trim().slice(0, 10)));
      out.push("  " + n + "L " + name + " " + JSON.stringify([L.left, L.top, L.right, L.bottom].map(Math.round)) + " -> " + hits.join(" ; "));
    }
  }
  lab.innerHTML = keep; lab.setAttribute("x", kx); lab.setAttribute("y", ky); lab.setAttribute("text-anchor", ka);
  return out.join("\n");
})()
