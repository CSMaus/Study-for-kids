import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createHeroBody, type HeroBody } from "@/castle/walk/heroBody";
import { PREVIEW, type Look } from "@/game/look";
import { heroLookOf } from "@/lib/heroLook";
import { lookMode } from "@/look/mode";
import { webglAvailable } from "@/lib/webgl";

/**
 * the hero in the editor of the hero: the same body as in the walk (src/castle/walk/heroBody.ts), standing alone in a small picture of its own, turned a little to show its face and its
 * side. it does not turn by itself: the child turns it by dragging across the picture with a finger or the mouse (a drag up or down still scrolls the sheet). nothing moves unless the child
 * moves it, so the picture is drawn only when something changed: the look, the turn or the size. a browser with no WebGL shows the empty window and the choices still work.
 */

/** the sharpest the small picture is drawn, in pixels of the screen to one of the page */
const MAX_RATIO = 2;
const NEAR = 0.1;
const FAR = 50;
const ROUND_FARTHER = 1.32;

type Live = { hero: HeroBody; draw: () => void };

export function HeroPreview({ look, label }: { look: Look; label: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const live = useRef<Live | null>(null);
  const first = useRef(look);

  useEffect(() => {
    const now = live.current;
    if (!now) return;
    now.hero.setLook(heroLookOf(look));
    now.draw();
  }, [look]);

  useEffect(() => {
    const box = holder.current;
    if (!box || !webglAvailable()) return;
    // a canvas of its own each time: the context of one that was let go is lost and draws nothing again (a page in development makes and lets go of everything twice)
    const el = document.createElement("canvas");
    box.append(el);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true });
    } catch {
      el.remove();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_RATIO));
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(PREVIEW.ambient.colour, PREVIEW.ambient.strength));
    const sun = new THREE.DirectionalLight(PREVIEW.sun.colour, PREVIEW.sun.strength);
    sun.position.set(PREVIEW.sun.at[0], PREVIEW.sun.at[1], PREVIEW.sun.at[2]);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(PREVIEW.fov, 1, NEAR, FAR);
    // (the hero of the new look has a round head, wider than the one of boxes: it is looked at from a little farther)
    camera.position.set(0, PREVIEW.lift, PREVIEW.distance * (lookMode() === "new" ? ROUND_FARTHER : 1));
    camera.lookAt(0, PREVIEW.aim, 0);
    const hero = createHeroBody(heroLookOf(first.current));
    scene.add(hero.object);

    let facing = PREVIEW.facing;
    let frame = 0;
    const paint = () => {
      frame = 0;
      hero.update({ at: [0, 0, 0], ground: 0, facing, gait: "stand", air: false, sits: false, shown: true }, 0, true);
      renderer.render(scene, camera);
    };
    /** the picture is drawn once at the next frame, however many times it is asked for before it */
    const draw = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    live.current = { hero, draw };
    hero.onReady(draw);
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      draw();
    };

    // a drag across the picture turns the hero: one finger or the mouse, followed by the pointer as long as it is held
    let held: { id: number; x: number } | null = null;
    const down = (e: PointerEvent) => {
      if (held || (e.pointerType === "mouse" && e.button !== 0)) return;
      held = { id: e.pointerId, x: e.clientX };
      box.setPointerCapture?.(e.pointerId);
      box.dataset.turning = "";
    };
    const move = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id) return;
      facing += (e.clientX - held.x) * PREVIEW.drag;
      held.x = e.clientX;
      draw();
    };
    const up = (e: PointerEvent) => {
      if (!held || e.pointerId !== held.id) return;
      held = null;
      delete box.dataset.turning;
    };
    box.addEventListener("pointerdown", down);
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);

    fit();
    const watch = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    watch?.observe(el);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      box.removeEventListener("pointerdown", down);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerup", up);
      box.removeEventListener("pointercancel", up);
      watch?.disconnect();
      live.current = null;
      hero.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    };
  }, []);

  return <div ref={holder} role="img" aria-label={label} data-game="look.preview" data-turn="" />;
}
