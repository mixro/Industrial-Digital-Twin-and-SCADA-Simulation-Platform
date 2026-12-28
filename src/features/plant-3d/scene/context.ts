import * as THREE from 'three';
import type { PlantSnapshot } from '@/types/contracts';
import { Kit, type V3 } from './kit';
import type { Materials } from './materials';
import { FlowPath, Puffs, type FlowKind, type PuffOptions } from './effects';

/** Read-only view of the latest engine snapshot. The scene never computes plant behaviour. */
export class Live {
  snap: PlantSnapshot | null = null;
  /** False while the simulation is paused or the user prefers reduced motion. */
  moving = true;

  state(id: string): string {
    return this.snap?.equipment[id]?.state ?? '';
  }
  on(id: string): boolean {
    return this.snap?.equipment[id]?.energized ?? false;
  }
  anim(id: string, k: 'speed' | 'level' | 'position' | 'flow'): number {
    return this.snap?.equipment[id]?.anim?.[k] ?? 0;
  }
  fault(id: string, f: string): boolean {
    return (this.snap?.equipment[id]?.activeFaults as string[] | undefined)?.includes(f) ?? false;
  }
  num(tag: string): number {
    const n = Number(this.snap?.values[tag]?.value);
    return Number.isFinite(n) ? n : 0;
  }
}

export interface Pickable {
  id: string;
  box: THREE.Box3;
  label: THREE.Vector3;
}

type FrameFn = (dt: number, live: Live, t: number) => void;

/** What the area builders share: static kit, moving parts, live data and equipment registration. */
export class BuildContext {
  readonly kit: Kit;
  readonly mats: Materials;
  readonly root: THREE.Group;
  readonly pickables: Pickable[] = [];
  readonly frame: FrameFn[] = [];
  readonly flows: FlowPath[] = [];
  readonly beacons: { id: string; lens: THREE.Mesh[] }[] = [];

  constructor(mats: Materials, root: THREE.Group) {
    this.mats = mats;
    this.root = root;
    this.kit = new Kit(mats);
  }

  /** Make an equipment item selectable: a box centred on x/z and standing on y. */
  equip(id: string, size: V3, x: number, y: number, z: number, labelLift = 0.35) {
    const box = new THREE.Box3();
    for (const sx of [-0.5, 0.5])
      for (const sy of [0, 1])
        for (const sz of [-0.5, 0.5])
          box.expandByPoint(this.kit.world([x + sx * size[0], y + sy * size[1], z + sz * size[2]]));
    const label = box.getCenter(new THREE.Vector3());
    label.y = box.max.y + labelLift;
    this.pickables.push({ id, box, label });
  }

  /** Build a moving part around its own origin and place it at p in the current frame. */
  part(p: V3, fn: (k: Kit) => void, ry = 0): THREE.Group {
    const k = new Kit(this.mats);
    fn(k);
    const inner = k.bake();
    const holder = new THREE.Group();
    holder.applyMatrix4(this.kit.matrix.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(...p)));
    holder.add(inner);
    this.root.add(holder);
    return inner;
  }

  /** Place an object in the current frame. */
  place<T extends THREE.Object3D>(o: T, p: V3, ry = 0): T {
    const holder = new THREE.Group();
    holder.applyMatrix4(this.kit.matrix.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(...p)));
    holder.add(o);
    this.root.add(holder);
    return o;
  }

  /** Spin a part around a local axis at `revs` rev/s for speed 1. */
  spin(o: THREE.Object3D, axis: 'x' | 'y' | 'z', id: string, revs: number) {
    this.frame.push((dt, live) => {
      o.rotation[axis] = (o.rotation[axis] + live.anim(id, 'speed') * revs * Math.PI * 2 * dt) % (Math.PI * 2);
    });
  }

  /** Signal tower: green running, amber transition or warning, red fault. */
  beacon(id: string, x: number, y: number, z: number) {
    const { kit, mats } = this;
    kit.cyl(mats.galv, 0.016, 0.3, x, y, z, 8);
    kit.cyl(mats.dark, 0.045, 0.04, x, y + 0.3, z, 16);
    const lens = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.085, 16), mats.greenOff);
      this.place(m, [x, y + 0.385 + i * 0.092, z]);
      return m;
    });
    kit.cyl(mats.dark, 0.045, 0.02, x, y + 0.616, z, 16);
    this.beacons.push({ id, lens });
  }

  /** Moving markers that show what travels through a pipe or cable, and how fast. */
  flow(kind: FlowKind, r: number, pts: V3[], rate: (live: Live) => number) {
    const f = new FlowPath(
      kind,
      r,
      pts.map((p) => this.kit.world(p)),
      rate,
    );
    this.flows.push(f);
    this.root.add(f.mesh);
  }

  puffs(p: V3, opts: PuffOptions, rate: (live: Live) => number): Puffs {
    const s = new Puffs(this.kit.world(p), opts, rate);
    this.root.add(s.points);
    this.frame.push((dt, live) => s.update(dt, live));
    return s;
  }
}
