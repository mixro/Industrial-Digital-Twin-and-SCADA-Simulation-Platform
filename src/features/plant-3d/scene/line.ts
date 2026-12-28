import * as THREE from 'three';
import type { BuildContext } from './context';
import { motor } from './machines';
import { CV101 } from '@sim/plant/config';

const X0 = -1.5; // belt start in the hall
const S = 1.5; // the 6 m belt is drawn 1.5x so products read from the yard
const Z = -8;
const TOP = 0.92;
const BOX = 0.34;

/** Line 1: conveyor, products, photo-eyes, reject diverter and packing. */
export function buildLine(c: BuildContext) {
  const { kit: k, mats: m } = c;
  const L = CV101.length * S;
  const x1 = X0 + L;
  const at = (s: number) => X0 + s * S;

  k.contact(L + 1, 1.9, X0 + L / 2, Z, 0.026);
  // Frame, legs, side guides, rollers
  for (const s of [-1, 1]) {
    const z = Z + s * 0.36;
    k.rbox(m.motorBlue, L, 0.17, 0.05, X0 + L / 2, TOP - 0.19, z, 0.01);
    k.box(m.stainless, L - 0.3, 0.035, 0.012, X0 + L / 2, TOP + 0.14, z - s * 0.02);
    for (let x = X0 + 0.5; x < x1; x += 1) k.box(m.stainless, 0.025, 0.18, 0.012, x, TOP - 0.02, z);
    for (let x = X0 + 0.35; x <= x1 - 0.2; x += 2.1) {
      k.box(m.motorBlue, 0.08, TOP - 0.17, 0.08, x, 0.03, z);
      k.box(m.galv, 0.17, 0.02, 0.17, x, 0.02, z);
    }
  }
  for (let x = X0 + 0.35; x <= x1 - 0.2; x += 2.1) k.box(m.motorBlue, 0.06, 0.06, 0.7, x, 0.3, Z);
  k.box(m.dark, L - 0.2, 0.02, 0.6, X0 + L / 2, TOP - 0.05, Z);
  const drums = [X0 + 0.06, x1 - 0.06].map((x) =>
    c.part([x, TOP - 0.075, Z], (p) => {
      p.rod(m.stainless, 0.066, [0, 0, -0.33], [0, 0, 0.33], 20);
      for (const s of [-1, 1]) p.box(m.yellow, 0.1, 0.018, 0.012, 0, -0.009, s * 0.392);
      for (const s of [-1, 1]) p.rod(m.brushed, 0.045, [0, 0, s * 0.33], [0, 0, s * 0.392], 12);
    }),
  );
  // Belt: top and return strands with a scrolling texture
  const beltTex = m.belt.map!;
  beltTex.repeat.set(1, 1);
  for (const [y, flip] of [
    [TOP, false],
    [TOP - 0.15, true],
  ] as const) {
    const g = new THREE.BoxGeometry(L - 0.1, 0.012, 0.62);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, (flip ? -1 : 1) * p.getX(i), p.getZ(i));
    const belt = new THREE.Mesh(g, m.belt);
    belt.receiveShadow = true;
    c.place(belt, [X0 + L / 2, y - 0.006, Z]);
  }
  k.sign('CV-101', 'Line 1 conveyor', 0.5, at(1), TOP - 0.33, Z + 0.392);
  c.equip('CV-101', [L * 0.3, 0.75, 0.8], at(3.1), 0.55, Z, 0.5);

  // Infeed and packing tunnels
  for (const [x, w, label] of [
    [X0 - 0.75, 1.9, 'INFEED'],
    [x1 + 0.75, 1.9, 'PACKING'],
  ] as const) {
    k.contact(w + 0.6, 2.3, x, Z, 0.026);
    k.rbox(m.panel, w, 0.62, 1.4, x, 0.06, Z, 0.03);
    k.rbox(m.panel, w, 0.75, 1.4, x, TOP + 0.52, Z, 0.04);
    for (const s of [-1, 1]) k.rbox(m.panel, w, 0.9, 0.32, x, 0.65, Z + s * 0.54, 0.02);
    k.box(m.dark, w - 0.12, 0.7, 0.7, x, 0.7, Z);
    k.box(m.window, w * 0.55, 0.42, 0.02, x, TOP + 0.62, Z + 0.71);
    k.box(m.claddingBlue, w + 0.01, 0.1, 1.42, x, TOP + 1.24, Z);
    k.sign(label, 'Line 1', 0.5, x, 0.62, Z + 0.715, 0, 'dark');
    k.rod(m.red, 0.05, [x + 0.62, 1.12, Z + 0.7], [x + 0.62, 1.12, Z + 0.76], 18);
    k.box(m.yellow, 0.16, 0.16, 0.03, x + 0.62, 1.04, Z + 0.71);
  }
  c.beacon('CV-101', X0 - 1.3, TOP + 1.33, Z + 0.4);

  // Finished goods on pallets
  for (const [px, pz, layers] of [
    [10.9, -6.7, 4],
    [12.5, -6.7, 2],
  ] as const) {
    k.contact(1.6, 1.4, px, pz, 0.026);
    for (let i = 0; i < 6; i++) k.box(m.wood, 1.2, 0.022, 0.11, px, 0.142, pz - 0.42 + i * 0.168);
    for (const dx of [-0.52, 0, 0.52]) k.box(m.wood, 0.1, 0.12, 0.95, px + dx, 0.02, pz);
    for (let y = 0; y < layers; y++)
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 2; b++)
          k.geo(
            m.carton,
            new THREE.BoxGeometry(BOX, BOX * 0.8, BOX),
            new THREE.Matrix4().setPosition(
              px - 0.37 + a * 0.37,
              0.165 + BOX * 0.4 + y * BOX * 0.81,
              pz - 0.2 + b * 0.4,
            ),
          );
  }

  // M-101 with a right-angle gearbox on the infeed drum, in front of the line
  k.at([X0 + 0.06, 0.03, Z + 0.98], Math.PI / 2, () => {
    k.box(m.steel, 1, 0.24, 0.6, 0, 0, 0);
    k.at([-0.08, 0.24, 0], 0, () => motor(c, 'M-101', m.motorBlue, 0.95));
    k.rbox(m.motorBlue, 0.22, 0.42, 0.36, 0.52, 0.32, 0, 0.05);
    k.sign('M-101', '11 kW 4-pole', 0.3, -0.05, 0.13, 0.303);
    c.equip('M-101', [1.3, 0.95, 0.75], 0, 0, 0, 0.2);
  });
  c.beacon('M-101', X0 + 0.45, 0.8, Z + 0.5);

  // Photo-eyes with a visible beam
  const eye = (id: 'PE-101' | 'PE-102', s: number) => {
    const x = at(s);
    for (const side of [-1, 1]) {
      k.box(m.galv, 0.03, 0.42, 0.03, x, TOP - 0.12, Z + side * 0.43);
      k.rbox(m.dark, 0.06, 0.1, 0.07, x, TOP + 0.13, Z + side * 0.43, 0.01);
      k.rod(m.redOff, 0.017, [x, TOP + 0.18, Z + side * 0.395], [x, TOP + 0.18, Z + side * 0.385], 12);
    }
    const mat = new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0.65, toneMapped: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.76, 6).rotateX(Math.PI / 2), mat);
    c.place(beam, [x, TOP + 0.18, Z]);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), m.greenOff);
    c.place(led, [x, TOP + 0.245, Z + 0.44]);
    c.frame.push((_, live) => {
      const on = live.state(id) === 'ON';
      led.material = on ? m.greenOn : m.greenOff;
      mat.opacity = on ? 0.2 : 0.65;
    });
    k.sign(id, '', 0.17, x, TOP - 0.17, Z + 0.45);
    c.equip(id, [0.3, 0.6, 1.05], x, TOP - 0.15, Z, 0.3);
  };
  eye('PE-101', CV101.inspectAt);
  eye('PE-102', CV101.countAt);

  // DV-101 pneumatic pusher (behind) and reject bin (in front)
  const dx = at(CV101.divertAt);
  k.box(m.steel, 0.5, 0.05, 0.75, dx, TOP + 0.03, Z - 0.85);
  for (const s of [-1, 1]) k.box(m.steel, 0.06, TOP + 0.03, 0.06, dx + s * 0.2, 0.02, Z - 1.12);
  k.rod(m.brushed, 0.065, [dx, TOP + 0.18, Z - 1.2], [dx, TOP + 0.18, Z - 0.62], 20);
  for (const z of [-1.2, -0.62]) k.rbox(m.dark, 0.16, 0.16, 0.05, dx, TOP + 0.1, Z + z, 0.01);
  k.rbox(m.motorBlue, 0.2, 0.09, 0.14, dx, TOP + 0.27, Z - 0.9, 0.01);
  k.box(m.galv, 0.03, 0.3, 0.03, dx - 0.36, TOP + 0.03, Z - 0.62, 0);
  k.sign('DV-101', 'Reject diverter', 0.34, dx - 0.36, TOP + 0.36, Z - 0.6);
  const pusher = c.part([dx, TOP + 0.18, Z - 0.6], (p) => {
    p.rod(m.stainless, 0.022, [0, 0, -0.55], [0, 0, 0.1], 12);
    p.rbox(m.yellow, 0.42, 0.24, 0.03, 0, -0.12, 0.12, 0.01);
  });
  c.beacon('DV-101', dx + 0.42, TOP + 0.08, Z - 1.05);
  c.equip('DV-101', [0.7, 0.7, 0.85], dx, TOP - 0.05, Z - 0.88, 0.35);
  k.at([dx, 0.02, Z + 1], 0, () => {
    k.contact(1.4, 1.3, 0, 0, 0.008);
    k.box(m.red, 0.9, 0.03, 0.8, 0, 0.1, 0);
    for (const s of [-1, 1]) {
      k.box(m.red, 0.9, s < 0 ? 0.5 : 0.62, 0.03, 0, 0.1, s * 0.4);
      k.box(m.red, 0.03, 0.62, 0.8, s * 0.45, 0.1, 0);
      for (const z of [-0.3, 0.3]) k.rod(m.rubber, 0.05, [s * 0.36 - 0.02, 0.05, z], [s * 0.36 + 0.02, 0.05, z], 14);
    }
    k.sign('REJECTS', '', 0.4, 0, 0.42, 0.418, 0, 'warning');
  });
  k.box(m.stainless, 0.6, 0.02, 0.36, dx, TOP - 0.2, Z + 0.56, 0, 0.42);
  for (const s of [-1, 1]) k.box(m.stainless, 0.015, 0.2, 0.34, dx + s * 0.3, TOP - 0.22, Z + 0.56, 0, 0.42);

  // Products: one instanced set for good cartons, one for rejects
  const geo = new THREE.BoxGeometry(BOX, BOX * 0.8, BOX);
  const good = new THREE.InstancedMesh(geo, m.carton, 40);
  const bad = new THREE.InstancedMesh(geo, m.cartonReject, 40);
  for (const mesh of [good, bad]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    c.root.add(mesh);
  }
  const o = new THREE.Object3D();
  const falling: { t: number; yaw: number }[] = [];
  const binned: { x: number; z: number; yaw: number; y: number }[] = [];
  const lastReject = new Map<number, number>();
  let seq = -1;
  let since = 0;
  let push = 0;
  let scroll = 0;
  let lastRejected = -1;
  c.frame.push((dt, live) => {
    const snap = live.snap;
    if (!snap) return;
    const speed = live.num('CV101_SPEED');
    const jammed = live.state('CV-101') === 'JAMMED';
    const v = jammed ? 0 : speed * snap.speed;
    const moving = dt > 0;
    if (snap.seq !== seq) {
      seq = snap.seq;
      since = 0;
      // A reject that vanished at the diverter was pushed off: replay that in 3D.
      const rejected = live.num('CV101_REJECTED');
      const ids = new Set(snap.products.map((p) => p.id));
      for (const [id, x] of lastReject) {
        if (ids.has(id)) continue;
        lastReject.delete(id);
        if (
          rejected > lastRejected &&
          lastRejected >= 0 &&
          Math.abs(x - CV101.divertAt) < 0.6 * Math.max(1, snap.speed) &&
          falling.length < 3 &&
          live.moving
        ) {
          falling.push({ t: 0, yaw: (id * 1.7) % 1 });
          push = 1;
        }
      }
      if (rejected < lastRejected) binned.length = 0;
      lastRejected = rejected;
      for (const p of snap.products) if (p.reject) lastReject.set(p.id, p.x);
    } else since = Math.min(0.4, since + dt);

    scroll = (scroll + v * S * (moving ? dt : 0)) % 1;
    beltTex.offset.x = -scroll;
    for (const d of drums) d.rotation.z -= ((v * S * dt) / 0.066) % (Math.PI * 2);

    let g = 0;
    let b = 0;
    const put = (mesh: THREE.InstancedMesh, i: number) => {
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    };
    for (const p of snap.products) {
      o.position.set(at(Math.min(CV101.length, p.x + v * since)), TOP + BOX * 0.4, Z + (((p.id * 37) % 7) - 3) * 0.012);
      o.rotation.set(0, (((p.id * 53) % 9) - 4) * 0.02, 0);
      if (p.reject) {
        if (b < 28) put(bad, b++);
      } else if (g < 40) put(good, g++);
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.t += dt;
      const slide = Math.min(1, f.t / 0.35);
      const drop = Math.max(0, f.t - 0.3);
      const y = TOP + BOX * 0.4 - 4.4 * drop * drop;
      const rest = 0.29 + Math.floor(binned.length / 4) * 0.22;
      if (y <= rest) {
        falling.splice(i, 1);
        if (binned.length >= 8) binned.length = 0; // bin emptied
        binned.push({
          x: dx + (binned.length % 2 ? 0.2 : -0.2),
          z: Z + 0.82 + (binned.length % 4 > 1 ? 0.36 : 0),
          yaw: f.yaw * 0.3,
          y: rest,
        });
        continue;
      }
      o.position.set(dx, y, Z + slide * 0.72 + drop * 0.5);
      o.rotation.set(drop * 2.4, f.yaw * 0.2, 0);
      put(bad, b++);
    }
    for (const q of binned) {
      o.position.set(q.x, q.y, q.z);
      o.rotation.set(0, q.yaw, 0);
      put(bad, b++);
    }
    good.count = g;
    bad.count = b;
    good.instanceMatrix.needsUpdate = bad.instanceMatrix.needsUpdate = true;
    push = Math.max(0, push - dt * 1.6);
    pusher.position.z = Math.sin(Math.min(1, push) * Math.PI) * 0.62;
  });
}
