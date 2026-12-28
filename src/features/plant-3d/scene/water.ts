import * as THREE from 'three';
import type { BuildContext } from './context';
import type { V3 } from './kit';
import { controlValve, fieldPanel, glazedTank, pumpSet, transmitter } from './machines';

/** Water transfer: make-up valve, source tank, pump set, control valve and process tank. */
export function buildWater(c: BuildContext) {
  const { kit: k, mats: m } = c;
  const R = 1.7;
  const H = 3.6;
  const Y = 0.32;
  const A = { x: -9, z: 5.4 };
  const B = { x: 6.5, z: 5.4 };
  const r = 0.085;

  const tank = (id: string, sub: string, x: number, z: number, facing: number) => {
    k.contact(5, 5, x, z);
    k.cyl(m.concrete, R + 0.3, Y, x, 0, z, 48);
    glazedTank(c, { x, z, r: R, h: H, y: Y, mat: m.white, facing, gap: 1.05, level: (l) => l.anim(id, 'level') });
    k.cyl(m.white, R + 0.03, 0.05, x, Y + H, z, 56);
    k.dome(m.white, R, 0.42, x, Y + H + 0.05, z, 1, 56);
    k.cyl(m.white, 0.3, 0.16, x - 0.6, Y + H + 0.32, z + 0.6, 24); // manway
    k.cyl(m.galv, 0.34, 0.03, x - 0.6, Y + H + 0.48, z + 0.6, 24);
    k.pipe(
      m.galv,
      0.05,
      [
        [x + 0.2, Y + H + 0.3, z + 0.9],
        [x + 0.2, Y + H + 0.85, z + 0.9],
        [x + 0.45, Y + H + 0.85, z + 0.9],
        [x + 0.45, Y + H + 0.7, z + 0.9],
      ],
      { flanges: false },
    );
    k.at([x, 0, z], Math.PI * 0.86, () => k.ladder(0, R + 0.22, Y + H, true));
    // Roof edge rail
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        b = ((i + 1) / n) * Math.PI * 2;
      const p = (t: number, y: number): V3 => [x + Math.sin(t) * (R - 0.04), y, z + Math.cos(t) * (R - 0.04)];
      if (i % 2 === 0) k.rod(m.yellow, 0.018, p(a, Y + H), p(a, Y + H + 0.95), 6);
      for (const y of [0.5, 0.95]) k.rod(m.yellow, 0.018, p(a, Y + H + y), p(b, Y + H + y), 6);
    }
    // Level transmitter on the roof
    transmitter(c, x + 0.55, Y + H + 0.25, z + 0.35, 'gauge', 0.02);
    const sa = facing + 1.15;
    k.sign(id, sub, 0.95, x + Math.sin(sa) * (R + 0.025), Y + 2.45, z + Math.cos(sa) * (R + 0.025), sa);
    c.equip(id, [R * 2, H + 0.6, R * 2], x, Y, z, 0.9);
  };
  tank('T-201', 'Source tank', A.x, A.z, 0.28);
  tank('T-202', 'Process tank', B.x, B.z, -0.1);

  // Make-up supply: rises from underground, through XV-200 and over the tank roof
  const y200 = 1.15;
  const makeup: V3[] = [
    [-14.6, -0.1, A.z],
    [-14.6, y200, A.z],
    [-11.6, y200, A.z],
    [-11.6, 5.1, A.z],
    [-10, 5.1, A.z],
    [-10, Y + H + 0.25, A.z],
  ];
  k.pipe(m.waterPipe, r, makeup, { flanges: false });
  k.support(-14, y200, A.z, r);
  k.support(-12.2, y200, A.z, r);
  k.box(m.steel, 0.7, 0.05, 0.05, -11.3, 3.2, A.z);
  controlValve(c, 'XV-200', r, -13.1, y200, A.z, true);
  k.sign('XV-200', 'Make-up valve', 0.36, -13.1, 0.72, A.z + 0.14);
  c.equip('XV-200', [0.95, 1.1, 0.6], -13.1, 0.95, A.z, 0.2);
  c.flow('water', r, makeup, (l) => l.anim('XV-200', 'flow'));
  // Falling water inside the tank
  jet(c, [-10, Y, A.z], H + 0.15, (l) => (l.anim('XV-200', 'flow') > 0 ? 1 : 0), 'T-201', H);

  // P-201 / M-201
  const P = { x: -3.2, z: 6.3 };
  let suct: V3 = [0, 0, 0];
  let disch: V3 = [0, 0, 0];
  k.at([P.x, 0, P.z], 0, () => {
    const p = pumpSet(c, 'M-201', m.pumpBlue, m.motorBlue);
    suct = p.suction;
    disch = p.discharge;
    k.sign('P-201', 'Transfer pump', 0.36, -0.505, 0.085 + 0.09, 0.3, -Math.PI / 2);
    k.sign('M-201', '4 kW 2-pole', 0.36, 0.2, 0.2, 1.53);
    c.equip('P-201', [0.75, 1.1, 0.95], 0, 0.1, 0, 0.1);
    c.equip('M-201', [0.7, 0.9, 1.05], 0, 0.2, 1.08, 0.12);
    c.beacon('M-201', 0.42, 0.2, 1.55);
  });
  const sz = P.z + suct[2];
  const suction: V3[] = [
    [A.x + R - 0.02, suct[1], A.z],
    [-3.9 - 1.1, suct[1], A.z],
    [P.x, suct[1], A.z],
    [P.x, suct[1], sz],
  ];
  k.pipe(m.waterPipe, r * 1.15, suction);
  k.support(-6.2, suct[1], A.z, r * 1.15);
  k.support(-4.2, suct[1], A.z, r * 1.15);
  isolator(c, -5.2, suct[1], A.z, r * 1.15);
  c.flow('water', r * 1.15, suction, (l) => l.anim('P-201', 'flow'));

  const dx = P.x + disch[0];
  const y1 = 1.75;
  const run1: V3[] = [
    [dx, disch[1], P.z],
    [dx, y1, P.z],
    [2.35, y1, P.z],
    [3.9, y1, P.z],
    [3.9, 5.1, P.z],
    [5.6, 5.1, P.z],
    [5.6, Y + H + 0.28, P.z],
  ];
  k.pipe(m.waterPipe, r, run1, { flanges: false });
  for (const x of [-1.7, 0.95, 3]) k.support(x, y1, P.z, r);
  controlValve(c, 'XV-201', r, 0.1, y1, P.z);
  k.sign('XV-201', 'Discharge valve', 0.36, 0.1, 1.38, P.z + 0.14);
  c.equip('XV-201', [0.95, 1.2, 0.6], 0.1, y1 - 0.2, P.z, 0.15);
  transmitter(c, -2.3, y1, P.z, 'gauge', r); // PT-201
  k.sign('PT-201', '', 0.17, -2.3, y1 + 0.49, P.z + 0.06);
  transmitter(c, 1.95, y1, P.z, 'mag', r); // FT-201
  k.sign('FT-201', '', 0.17, 1.95, y1 + 0.51, P.z + 0.06);
  c.flow('water', r, run1.slice(0, 3), (l) => l.anim('P-201', 'flow'));
  c.flow('water', r, run1.slice(2), (l) => l.anim('XV-201', 'flow'));
  jet(c, [5.6, Y, P.z], H + 0.15, (l) => l.anim('XV-201', 'flow'), 'T-202', H);

  // Outlet to the process
  const out: V3[] = [
    [B.x + R - 0.02, 0.75, B.z],
    [9.4, 0.75, B.z],
    [9.4, -0.1, B.z],
  ];
  k.pipe(m.waterPipe, r, out);
  isolator(c, 8.85, 0.75, B.z, r);
  k.box(m.steel, 0.05, 0.95, 0.05, 9.75, 0, B.z);
  k.sign('TO PROCESS', '15 m³/h', 0.46, 9.75, 1.05, B.z + 0.03, 0, 'safety');
  c.flow('water', r, out, (l) => (l.anim('T-202', 'flow') > 0 ? 0.6 : 0));

  fieldPanel(c, 'LIC-202', 3.9, 8, 'Level control', (l) => [
    ['PV', `${l.num('LT202_LEVEL').toFixed(1)} %`, l.state('LIC-202') === 'HOLD' ? '#ffb340' : undefined],
    ['SP', `${l.num('LIC202_SP').toFixed(1)} %`, '#8fd0ff'],
    ['OUT', `${l.num('LIC202_OUT').toFixed(0)} %`, '#ffd27a'],
  ]);

  // PIPE_LEAK on P-201: spray at a flange and a puddle that grows
  c.puffs(
    [2.9, y1, P.z],
    {
      count: 260,
      color: '#e3f3fb',
      size: [0.09, 0.34],
      opacity: 1,
      life: 0.8,
      velocity: [0.3, 1.1, 1.3],
      spread: 0.35,
      gravity: 7,
    },
    (l) => (l.fault('P-201', 'PIPE_LEAK') && l.anim('P-201', 'flow') > 0.02 ? 1 : 0),
  );
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(1.3, 40).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: '#2f3f48',
      roughness: 0.04,
      metalness: 0.2,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );
  c.place(puddle, [2.9, 0.016, P.z + 0.9]);
  let wet = 0;
  c.frame.push((dt, l) => {
    wet = THREE.MathUtils.clamp(wet + dt * (l.fault('P-201', 'PIPE_LEAK') ? 0.12 : -0.05), 0, 1);
    puddle.visible = wet > 0.01;
    puddle.scale.set(0.2 + wet * 0.8, 1, 0.15 + wet * 0.6);
  });
}

/** Manual gate valve with a handwheel. */
export function isolator(c: BuildContext, x: number, y: number, z: number, r: number) {
  const { kit: k, mats: m } = c;
  k.ball(m.steel, r * 1.6, x, y, z, 18);
  for (const s of [-1, 1]) k.flange(m.steel, r, [x + s * r * 1.9, y, z], new THREE.Vector3(1, 0, 0));
  k.cyl(m.steel, r * 0.7, 0.2, x, y + r, z, 14);
  k.cyl(m.stainless, 0.012, 0.24, x, y + r + 0.15, z, 8);
  k.torus(m.red, 0.12, 0.013, x, y + r + 0.34, z, 'y', 24);
  for (const a of [0, 1.05, 2.1])
    k.rod(
      m.red,
      0.008,
      [x - Math.cos(a) * 0.12, y + r + 0.34, z - Math.sin(a) * 0.12],
      [x + Math.cos(a) * 0.12, y + r + 0.34, z + Math.sin(a) * 0.12],
      6,
    );
}

/** Water falling from an inlet to the liquid surface. */
function jet(
  c: BuildContext,
  p: V3,
  top: number,
  rate: Parameters<BuildContext['flow']>[3],
  tankId: string,
  h: number,
) {
  const mat = new THREE.MeshStandardMaterial({
    color: '#a9dcf2',
    roughness: 0.1,
    transparent: true,
    opacity: 0.6,
    normalMap: c.mats.waterTop.normalMap,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1, 14, 1, true).translate(0, -0.5, 0), mat);
  c.place(mesh, [p[0], p[1] + top, p[2]]);
  c.frame.push((_, l) => {
    const f = rate(l);
    mesh.visible = f > 0.02;
    mesh.scale.set(
      0.4 + 0.6 * Math.min(1, f),
      Math.max(0.05, top - l.anim(tankId, 'level') * h),
      0.4 + 0.6 * Math.min(1, f),
    );
  });
}
