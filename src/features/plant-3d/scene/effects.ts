import * as THREE from 'three';
import type { Live } from './context';
import { puffTexture } from './textures';

export type FlowKind = 'water' | 'cooling' | 'return' | 'air' | 'power' | 'gen';
const FLOW_COLOR: Record<FlowKind, string> = {
  water: '#4fc3ff',
  cooling: '#5b9dff',
  return: '#ff9a5c',
  air: '#e8f6ff',
  power: '#ffd23f',
  gen: '#ff8f3f',
};

const flowMats = new Map<FlowKind, THREE.MeshBasicMaterial>();
function flowMaterial(kind: FlowKind) {
  let m = flowMats.get(kind);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: FLOW_COLOR[kind], transparent: true, opacity: 0.62, toneMapped: false });
    flowMats.set(kind, m);
  }
  return m;
}

/** Bright sleeves that travel along a pipe or cable at a rate taken from live plant data. */
export class FlowPath {
  readonly mesh: THREE.InstancedMesh;
  private offset = 0;
  private readonly len: number[] = [0];
  private readonly spacing: number;
  private readonly pts: THREE.Vector3[];
  private readonly rate: (live: Live) => number;
  private readonly power: boolean;
  private readonly o = new THREE.Object3D();
  private placed = false;

  constructor(kind: FlowKind, r: number, pts: THREE.Vector3[], rate: (live: Live) => number) {
    this.pts = pts;
    this.rate = rate;
    this.power = kind === 'power' || kind === 'gen';
    for (let i = 1; i < pts.length; i++) this.len.push(this.len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = this.len[this.len.length - 1];
    const n = Math.max(2, Math.round(total / (this.power ? 1.1 : 0.8)));
    this.spacing = total / n;
    // A short tapered sleeve: the wide end leads, so the direction reads even in a still picture.
    const g = new THREE.CylinderGeometry(r * 1.28, r * 1.05, this.power ? 0.2 : 0.24, 14, 1, false);
    g.rotateX(Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, flowMaterial(kind), n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(dt: number, live: Live, shown: boolean) {
    const rate = this.rate(live);
    this.mesh.visible = shown && rate > 0.02;
    if (!this.mesh.visible || (this.placed && dt === 0)) return;
    this.placed = true;
    this.offset = (this.offset + dt * (this.power ? 2.2 : 0.25 + 1.25 * Math.min(1.5, rate))) % this.spacing;
    const { o, pts, len } = this;
    let seg = 1;
    for (let i = 0; i < this.mesh.count; i++) {
      const s = this.offset + i * this.spacing;
      while (seg < pts.length - 1 && s > len[seg]) seg++;
      o.position.lerpVectors(pts[seg - 1], pts[seg], (s - len[seg - 1]) / (len[seg] - len[seg - 1]));
      o.lookAt(pts[seg].x * 2 - pts[seg - 1].x, pts[seg].y * 2 - pts[seg - 1].y, pts[seg].z * 2 - pts[seg - 1].z);
      // Shrink near corners, where a straight sleeve would poke out of the elbow.
      const edge = Math.min(seg > 1 ? s - len[seg - 1] : 1, seg < pts.length - 1 ? len[seg] - s : 1);
      const k = THREE.MathUtils.smoothstep(edge, 0.02, 0.3);
      o.scale.set(0.6 + 0.4 * k, 0.6 + 0.4 * k, 0.4 + 0.6 * k);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export interface PuffOptions {
  count: number;
  color: string;
  size: [number, number];
  opacity: number;
  life: number;
  velocity: [number, number, number];
  spread: number;
  gravity?: number;
}

let puffMap: THREE.Texture | null = null;
/** Shared by every particle system: ambient brightness, so smoke darkens at night. */
export const puffLight = { value: 1 };

/** Lightweight particle system for exhaust smoke, steam, water spray and leaks. */
export class Puffs {
  readonly points: THREE.Points;
  private readonly age: Float32Array;
  private readonly vel: Float32Array;
  private readonly pos: THREE.BufferAttribute;
  private readonly look: THREE.BufferAttribute;
  private readonly opts: PuffOptions;
  private readonly rate: (live: Live) => number;
  private acc = 0;

  constructor(origin: THREE.Vector3, opts: PuffOptions, rate: (live: Live) => number) {
    this.opts = opts;
    this.rate = rate;
    this.age = new Float32Array(opts.count).fill(Infinity);
    this.vel = new Float32Array(opts.count * 3);
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(opts.count * 3), 3);
    this.look = new THREE.BufferAttribute(new Float32Array(opts.count * 2), 2);
    g.setAttribute('position', this.pos);
    g.setAttribute('look', this.look);
    puffMap ??= puffTexture();
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        map: { value: puffMap },
        color: { value: new THREE.Color(opts.color) },
        light: puffLight,
        px: { value: 900 },
      },
      vertexShader: `attribute vec2 look; varying float vA; uniform float px;
        void main(){ vA = look.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = look.x * px * projectionMatrix[1][1] / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 color; uniform float light; varying float vA;
        void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(color * light, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.position.copy(origin);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.onBeforeRender = (r) => {
      mat.uniforms.px.value = r.domElement.height / 2;
    };
  }

  update(dt: number, live: Live) {
    const { opts, age, vel, pos, look } = this;
    if (dt <= 0) return;
    const rate = Math.max(0, Math.min(1, this.rate(live)));
    this.acc = Math.min(12, this.acc + (dt * rate * opts.count) / opts.life);
    let alive = false;
    for (let i = 0; i < opts.count; i++) {
      if (age[i] >= opts.life) {
        if (this.acc < 1) {
          look.setY(i, 0);
          continue;
        }
        this.acc -= 1;
        age[i] = 0;
        const j = () => (Math.random() - 0.5) * 2 * opts.spread;
        pos.setXYZ(i, j() * 0.35, 0, j() * 0.35);
        vel.set(
          [opts.velocity[0] + j(), opts.velocity[1] * (0.75 + Math.random() * 0.5), opts.velocity[2] + j()],
          i * 3,
        );
      }
      alive = true;
      age[i] += dt;
      const t = Math.min(1, age[i] / opts.life);
      vel[i * 3 + 1] -= (opts.gravity ?? 0) * dt;
      pos.setXYZ(
        i,
        pos.getX(i) + vel[i * 3] * dt,
        pos.getY(i) + vel[i * 3 + 1] * dt,
        pos.getZ(i) + vel[i * 3 + 2] * dt,
      );
      look.setXY(
        i,
        opts.size[0] + (opts.size[1] - opts.size[0]) * t,
        opts.opacity * Math.min(1, t * 8) * (1 - t) ** 1.2,
      );
    }
    this.points.visible = alive;
    pos.needsUpdate = look.needsUpdate = true;
  }
}
