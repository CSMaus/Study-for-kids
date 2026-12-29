import * as THREE from "three";
import { isEye, wear } from "@/look/again";
import { VS } from "./voxel";

/**
 * a skin whose every corner hangs on one joint alone (the dragon of blocks). its bounds are found from its joints as they stand now: a ball round the part on each joint, told once for the
 * shape, carried by the joint. so the dragon is left out of the picture and of the shadow when it is out of sight, wherever its joints have taken it, and no corner is counted one by one
 */
type Ball = { bone: number; at: THREE.Vector3; round: number };
const BALLS = "balls";

/** the balls round the parts of a skin, in the measures of its corners */
export function ballsOf(g: THREE.BufferGeometry): readonly Ball[] {
  const kept = g.userData[BALLS] as readonly Ball[] | undefined;
  if (kept) return kept;
  const position = g.getAttribute("position");
  const which = g.getAttribute("skinIndex");
  const boxes = new Map<number, THREE.Box3>();
  const v = new THREE.Vector3();
  for (let c = 0; c < position.count; c++) {
    const bone = which.getX(c);
    let box = boxes.get(bone);
    if (!box) boxes.set(bone, (box = new THREE.Box3()));
    box.expandByPoint(v.fromBufferAttribute(position, c));
  }
  const balls = [...boxes].map(([bone, box]): Ball => {
    const ball = box.getBoundingSphere(new THREE.Sphere());
    return { bone, at: ball.center, round: ball.radius };
  });
  g.userData[BALLS] = balls;
  return balls;
}

const joint = new THREE.Matrix4();
const back = new THREE.Matrix4();
const ball = new THREE.Sphere();
const box = new THREE.Box3();
const all = new THREE.Box3();
const eye = new THREE.Vector3();
const screen = new THREE.Vector2();

export type Form = { times: number; geometry: THREE.BufferGeometry };
/** the most points of the screen a side of a larger block may take, and how far past it a form is kept, so it does not change to and fro */
const POINTS = 4;
const HOLD = 1.08;

export class JointedSkin extends THREE.SkinnedMesh {
  /** its bounds are found from the joints in no time (world/view.ts need not count them ahead) */
  readonly quickBounds = true;
  /** the same skin in larger blocks, for afar: how many times larger, the largest last (the first is the whole one). none: it is always whole */
  forms: readonly Form[] = [];

  override copy(source: this, recursive?: boolean): this {
    super.copy(source, recursive);
    this.forms = source.forms;
    return this;
  }

  /** takes the largest blocks that are still no more than `POINTS` points of the screen. told while it is drawn, so the next frame has it (one frame late is not seen) */
  override onBeforeRender(renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.forms.length === 0 || !this.boundingSphere || !isEye(camera)) return;
    const scale = this.matrixWorld.getMaxScaleOnAxis();
    ball.copy(this.boundingSphere).applyMatrix4(this.matrixWorld);
    const away = Math.max(1, eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(ball.center) - ball.radius);
    const block = (VS * scale * camera.projectionMatrix.elements[5] * renderer.getSize(screen).y) / 2 / away;
    let n = this.forms.length - 1;
    while (n > 0 && this.forms[n].times * block > POINTS * (this.geometry === this.forms[n].geometry ? HOLD : 1)) n--;
    wear(this, this.forms[n].geometry);
  }

  override updateMatrixWorld(force?: boolean): void {
    super.updateMatrixWorld(force);
    // (asked for again when it is first looked at in this frame, with every joint in its place)
    (this as { boundingSphere: THREE.Sphere | null }).boundingSphere = null;
  }

  override computeBoundingSphere(): void {
    all.makeEmpty();
    for (const { bone, at, round } of ballsOf(this.geometry)) {
      ball.center.copy(at);
      ball.radius = round;
      ball.applyMatrix4(joint.multiplyMatrices(this.skeleton.bones[bone].matrixWorld, this.skeleton.boneInverses[bone]));
      all.union(ball.getBoundingBox(box));
    }
    this.boundingSphere = all.getBoundingSphere(this.boundingSphere ?? new THREE.Sphere()).applyMatrix4(back.copy(this.matrixWorld).invert());
  }
}
