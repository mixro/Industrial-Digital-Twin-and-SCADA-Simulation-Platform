import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Materials } from './materials';
import type { SignStyle } from './textures';

export type V3 = [number, number, number];
const v = (p: V3) => new THREE.Vector3(...p);
const UP = new THREE.Vector3(0, 1, 0);

/** Replace a box's 0..1 UVs with metres, so tiled textures keep a real-world scale. */
function metreUvs(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    if (ay >= ax && ay >= az) uv.set([p.getX(i), p.getZ(i)], i * 2);
    else if (ax >= az) uv.set([p.getZ(i), p.getY(i)], i * 2);
    else uv.set([p.getX(i), p.getY(i)], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * Collects simple shapes and bakes them into one mesh per material. The whole static plant
 * is a few dozen draw calls instead of several thousand.
 */
export class Kit {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  readonly mats: Materials;

  constructor(mats: Materials) {
    this.mats = mats;
  }

  /** Current transform: everything added inside `fn` is placed relative to this point. */
  at(p: V3, ry: number, fn: () => void) {
    const prev = this.m;
    this.m = prev.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(...p));
    fn();
    this.m = prev;
  }

  world(p: V3): THREE.Vector3 {
    return v(p).applyMatrix4(this.m);
  }
  get matrix() {
    return this.m.clone();
  }

  geo(mat: THREE.Material, g: THREE.BufferGeometry, local?: THREE.Matrix4) {
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    for (const k of Object.keys(g.attributes))
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.morphAttributes = {};
    if (local) g.applyMatrix4(local);
    g.applyMatrix4(this.m);
    const list = this.parts.get(mat);
    if (list) list.push(g);
    else this.parts.set(mat, [g]);
  }

  /** Box centred on x/z, standing on y. */
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) {
    const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y + h / 2, z);
    this.geo(mat, metreUvs(new THREE.BoxGeometry(w, h, d)), e);
  }

  /** Box with softened edges, for castings and enclosures seen up close. */
  rbox(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.03, ry = 0) {
    const e = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y + h / 2, z);
    this.geo(mat, metreUvs(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1))), e);
  }

  /** Vertical cylinder standing on y. */
  cyl(mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, seg = 24, rTop = r) {
    this.geo(mat, new THREE.CylinderGeometry(rTop, r, h, seg), new THREE.Matrix4().setPosition(x, y + h / 2, z));
  }

  /** Cylinder between two points. */
  rod(mat: THREE.Material, r: number, a: V3, b: V3, seg = 12, r2 = r) {
    const A = v(a);
    const d = v(b).sub(A);
    const len = d.length();
    const m = new THREE.Matrix4().compose(
      A.addScaledVector(d, 0.5),
      new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    this.geo(mat, new THREE.CylinderGeometry(r2, r, len, seg), m);
  }

  /** Dished end cap (flattened hemisphere). dir +1 up, -1 down. */
  dome(mat: THREE.Material, r: number, h: number, x: number, y: number, z: number, dir: 1 | -1 = 1, seg = 32) {
    const g = new THREE.SphereGeometry(r, seg, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, h / r, 1);
    if (dir < 0) g.rotateX(Math.PI);
    this.geo(mat, g, new THREE.Matrix4().setPosition(x, y, z));
  }

  ball(mat: THREE.Material, r: number, x: number, y: number, z: number, seg = 16) {
    this.geo(mat, new THREE.SphereGeometry(r, seg, 12), new THREE.Matrix4().setPosition(x, y, z));
  }

  torus(
    mat: THREE.Material,
    R: number,
    r: number,
    x: number,
    y: number,
    z: number,
    axis: 'x' | 'y' | 'z' = 'y',
    seg = 32,
  ) {
    const g = new THREE.TorusGeometry(R, r, 8, seg);
    if (axis === 'y') g.rotateX(Math.PI / 2);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    this.geo(mat, g, new THREE.Matrix4().setPosition(x, y, z));
  }

  /** Bolted flange pair on a pipe at p with axis d. */
  flange(mat: THREE.Material, r: number, p: V3, d: THREE.Vector3) {
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    const m = new THREE.Matrix4().compose(v(p), q, new THREE.Vector3(1, 1, 1));
    for (const s of [-1, 1])
      this.geo(
        mat,
        new THREE.CylinderGeometry(r * 1.75, r * 1.75, 0.035, 20),
        m.clone().multiply(new THREE.Matrix4().setPosition(0, s * 0.024, 0)),
      );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.geo(
        this.mats.galv,
        new THREE.CylinderGeometry(0.011, 0.011, 0.13, 6),
        m.clone().multiply(new THREE.Matrix4().setPosition(Math.cos(a) * r * 1.42, 0, Math.sin(a) * r * 1.42)),
      );
    }
  }

  /** Pipe run through the points with real elbows, weld seams and flanges at both ends. */
  pipe(mat: THREE.Material, r: number, pts: V3[], opts: { flanges?: boolean; bend?: number } = {}) {
    const P = pts.map(v);
    const bend = opts.bend ?? r * 2.4;
    let from = P[0].clone();
    for (let i = 1; i < P.length; i++) {
      const din = P[i]
        .clone()
        .sub(P[i - 1])
        .normalize();
      const next = P[i + 1];
      let to = P[i].clone();
      if (next) {
        const dout = next.clone().sub(P[i]).normalize();
        const angle = din.angleTo(dout);
        if (angle > 0.01) {
          const t = bend * Math.tan(angle / 2);
          to = P[i].clone().addScaledVector(din, -t);
          const n = dout.clone().addScaledVector(din, -dout.dot(din)).normalize();
          const c = to.clone().addScaledVector(n, bend);
          const X = n.clone().negate();
          const basis = new THREE.Matrix4().makeBasis(X, din, X.clone().cross(din)).setPosition(c);
          this.geo(mat, new THREE.TorusGeometry(bend, r, 14, 10, angle), basis);
          const out = P[i].clone().addScaledVector(dout, t);
          for (const [p, d] of [
            [to, din],
            [out, dout],
          ] as const) {
            const a = p.clone().addScaledVector(d, -0.008).toArray() as V3;
            this.rod(mat, r * 1.05, a, p.clone().addScaledVector(d, 0.008).toArray() as V3, 16);
          }
          this.rod(mat, r, from.toArray() as V3, to.toArray() as V3, 16);
          from = out;
          continue;
        }
      }
      this.rod(mat, r, from.toArray() as V3, to.toArray() as V3, 16);
      from = to;
    }
    if (opts.flanges !== false) {
      this.flange(mat, r, pts[0], P[1].clone().sub(P[0]));
      this.flange(mat, r, pts[pts.length - 1], P[P.length - 1].clone().sub(P[P.length - 2]));
    }
  }

  /** Steel pipe support from the ground up to a pipe. */
  support(x: number, y: number, z: number, r: number) {
    const { steel, galv, concrete } = this.mats;
    this.box(concrete, 0.32, 0.08, 0.32, x, 0, z);
    this.box(galv, 0.2, 0.015, 0.2, x, 0.08, z);
    this.box(steel, 0.07, y - r - 0.1, 0.07, x, 0.09, z);
    this.box(steel, 0.2, 0.03, 0.12, x, y - r - 0.03, z);
    this.torus(galv, r + 0.012, 0.012, x, y, z, 'x', 20);
  }

  /** Rolled steel I-section between two points (vertical or horizontal). */
  beam(mat: THREE.Material, a: V3, b: V3, h = 0.24, w = 0.16) {
    const A = v(a);
    const B = v(b);
    const d = B.clone().sub(A);
    const len = d.length();
    d.normalize();
    const side =
      Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(d, UP).normalize();
    const up = new THREE.Vector3().crossVectors(side, d).normalize();
    const m = new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up)).setPosition(A.add(B).multiplyScalar(0.5));
    const t = 0.02;
    this.geo(mat, metreUvs(new THREE.BoxGeometry(t, h, len)), m);
    for (const s of [-1, 1])
      this.geo(
        mat,
        metreUvs(new THREE.BoxGeometry(w, t, len)),
        m.clone().multiply(new THREE.Matrix4().setPosition(0, (s * h) / 2, 0)),
      );
  }

  /** Handrail with posts, mid rail and toe board along a polyline at floor height y. */
  handrail(pts: V3[]) {
    const { yellow } = this.mats;
    for (let i = 1; i < pts.length; i++) {
      const a = v(pts[i - 1]);
      const b = v(pts[i]);
      const n = Math.max(1, Math.round(a.distanceTo(b) / 1.1));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const p = a.clone().lerp(b, k / n);
        this.rod(yellow, 0.022, [p.x, p.y, p.z], [p.x, p.y + 1.05, p.z], 8);
      }
      for (const h of [0.55, 1.05]) this.rod(yellow, 0.022, [a.x, a.y + h, a.z], [b.x, b.y + h, b.z], 8);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const d = b.clone().sub(a);
      this.box(yellow, d.length(), 0.1, 0.012, mid.x, a.y, mid.z, -Math.atan2(d.z, d.x));
    }
  }

  /** Vertical ladder facing +z. */
  ladder(x: number, z: number, h: number, cage = false) {
    const { galv, yellow } = this.mats;
    for (const s of [-0.22, 0.22]) this.rod(galv, 0.022, [x + s, 0, z], [x + s, h + (cage ? 0.9 : 0), z], 8);
    for (let y = 0.3; y < h; y += 0.3) this.rod(galv, 0.013, [x - 0.22, y, z], [x + 0.22, y, z], 6);
    if (!cage) return;
    for (let y = 2.1; y <= h + 0.9; y += 0.6) {
      const g = new THREE.TorusGeometry(0.36, 0.015, 6, 16, Math.PI);
      g.rotateX(Math.PI / 2);
      this.geo(yellow, g, new THREE.Matrix4().setPosition(x, y, z));
    }
    for (const a of [0.4, 1.2, 1.94, 2.74])
      this.rod(
        yellow,
        0.012,
        [x + 0.36 * Math.cos(a), 2.1, z + 0.36 * Math.sin(a)],
        [x + 0.36 * Math.cos(a), h + 0.9, z + 0.36 * Math.sin(a)],
        6,
      );
  }

  /** Nameplate or safety sign (twice as wide as high), facing +z when ry = 0. */
  sign(title: string, sub: string, w: number, x: number, y: number, z: number, ry = 0, style: SignStyle = 'plate') {
    const [u0, v0, u1, v1] = this.mats.signs.add(title, sub, style);
    const g = new THREE.PlaneGeometry(w, w / 2);
    g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    this.geo(this.mats.sign, g, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
  }

  /** Soft dark patch where something heavy sits on the ground. */
  contact(w: number, d: number, x: number, z: number, y = 0.012) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    this.geo(this.mats.contact, g, new THREE.Matrix4().setPosition(x, y, z));
  }

  /** Merge everything collected so far into one mesh per material. */
  bake(): THREE.Group {
    const group = new THREE.Group();
    for (const [mat, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!merged) throw new Error('3D plant: geometry merge failed');
      const mesh = new THREE.Mesh(merged, mat);
      const flat =
        mat === this.mats.contact ||
        mat === this.mats.glass ||
        mat === this.mats.sign ||
        mat === this.mats.marking ||
        mat === this.mats.markingYellow;
      mesh.castShadow = !flat;
      mesh.receiveShadow = mat !== this.mats.contact;
      if (mat === this.mats.glass) mesh.renderOrder = 3;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
