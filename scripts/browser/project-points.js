// evaluated in the page of a house (scripts/browser/dragon-house.mjs, mode eval, EXPR from this file): where on the screen, in css pixels, the dragon's head and the claw are, and the
// top of the fence nearest them, by the camera of the world (canvas.__camera of src/world/view.ts). the fence: its rail at z 6.5 from x -7 (src/lessons/topics/big-house/plan.ts)
(async () => {
  const THREE = await import("/node_modules/three/build/three.module.js");
  const canvas = document.querySelector("canvas");
  const c = canvas.__camera();
  const cam = new THREE.PerspectiveCamera(c.fov, c.aspect, 0.1, 500);
  cam.position.set(...c.position);
  cam.lookAt(new THREE.Vector3(...c.target));
  if (c.view) cam.setViewOffset(c.view[0], c.view[1], 0, 0, c.view[2], c.view[3]);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const box = canvas.getBoundingClientRect();
  const fullW = c.view ? c.view[0] / c.ratio : box.width;
  const fullH = c.view ? c.view[1] / c.ratio : box.height;
  const px = (p) => {
    const v = new THREE.Vector3(...p).project(cam);
    return [Math.round(((v.x + 1) / 2) * (c.view ? (c.view[2] / c.view[0]) * fullW : box.width) * 10) / 10, Math.round(((1 - v.y) / 2) * (c.view ? (c.view[3] / c.view[1]) * fullH : box.height) * 10) / 10];
  };
  const i = window.__dragonHouse.inspect();
  const fenceTop = Number(window.__FENCE_TOP ?? 1.05);
  const fence = [-7, -6.5, -6, -5.5, -5, -4.5, -4, -3.5].map((x) => ({ x, top: px([x, fenceTop, 6.5]) }));
  const r = (a) => a.map((v) => Math.round(v * 100) / 100);
  return JSON.stringify({ camera: { pos: r(c.position), target: r(c.target), view: c.view, ratio: c.ratio, box: [box.width, box.height] }, head: { at: r(i.headAt), px: px(i.headAt) }, talon: { tip: px(i.talonTip), root: px(i.talonRoot), len: Math.hypot(px(i.talonTip)[0] - px(i.talonRoot)[0], px(i.talonTip)[1] - px(i.talonRoot)[1]) }, fence });
})()
