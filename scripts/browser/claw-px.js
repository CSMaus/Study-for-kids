// evaluated in the page of a house (dragon-house.mjs eval, EXPR_FILE): starts a lazy poke of the claw and, at the moment the claw is out most, measures it on the screen in css pixels
(async () => {
  window.__dragonHouse.claw("lazy");
  let best = { len: 0 };
  for (let n = 0; n < 30; n++) {
    await new Promise((r) => setTimeout(r, 50));
    const one = JSON.parse(await (0, eval)(window.__projectSrc));
    if (one.talon.len > best.len) best = { ...one.talon, head: one.head.px };
  }
  return JSON.stringify(best);
})()
