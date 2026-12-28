import * as THREE from 'three';
import type { BuildContext } from './context';
import { leafTexture, rng } from './textures';

/** Hall outline in metres. The front (z = -3) is open so the line and switchroom can be seen. */
export const HALL = { x0: -14, x1: 14, z0: -15, z1: -3, eave: 5.4, ridge: 7 };

/** Ground, roads, building, fence, lighting columns and the landscape around the plant. Returns the removable roof. */
export function buildSite(c: BuildContext): { roof: THREE.Object3D } {
  const { kit: k, mats: m } = c;
  const { x0, x1, z0, z1, eave, ridge } = HALL;
  const r = rng(42);

  // Ground
  k.box(m.grass, 700, 0.2, 700, 0, -0.32, 0);
  k.box(m.concrete, 62, 0.2, 36, 0, -0.2, -2);
  k.box(m.asphalt, 700, 0.1, 8, 0, -0.17, 21.5);
  k.box(m.asphalt, 7, 0.1, 2, 22, -0.14, 16.8);
  for (let x = -96; x < 97; x += 6) k.box(m.marking, 3, 0.004, 0.14, x, -0.07, 21.5);
  for (const z of [17.8, 25.2]) k.box(m.marking, 200, 0.004, 0.12, 0, -0.07, z);
  for (const z of [17.4, 25.6]) k.box(m.concrete, 200, 0.16, 0.2, 0, -0.16, z);
  k.box(m.floor, x1 - x0 + 0.5, 0.12, z1 - z0 + 0.8, 0, -0.1, (z0 + z1) / 2);

  // Walkways and safety markings
  for (const z of [-4.15, -5.35]) k.box(m.markingYellow, 26.6, 0.004, 0.09, 0, 0.022, z);
  for (const x of [-12, -6, 0, 6, 12])
    for (let i = 0; i < 4; i++) k.box(m.marking, 0.32, 0.004, 0.9, x + i * 0.55 - 0.8, 0.02, -4.75);
  for (const [x, z, w, d] of [
    [-9, 5.4, 4.6, 4.8],
    [6.5, 5.4, 4.6, 4.8],
    [-3.1, 6.5, 2.2, 4.2],
    [14.6, 5.4, 5, 5],
  ] as const) {
    k.box(m.markingYellow, w, 0.004, 0.08, x, 0.002, z - d / 2);
    k.box(m.markingYellow, w, 0.004, 0.08, x, 0.002, z + d / 2);
    k.box(m.markingYellow, 0.08, 0.004, d, x - w / 2, 0.002, z);
    k.box(m.markingYellow, 0.08, 0.004, d, x + w / 2, 0.002, z);
  }

  // Portal frames
  const bays = [x0, -7, 0, 7, x1];
  for (const x of bays) {
    for (const z of [z0 + 0.15, z1]) {
      k.box(m.concrete, 0.55, 0.12, 0.55, x, 0, z);
      k.beam(m.steel, [x, 0.1, z], [x, eave, z], 0.32, 0.24);
      k.box(m.hazard, 0.36, 0.9, 0.36, x, 0.12, z);
    }
    const mid = (z0 + z1) / 2;
    k.beam(m.steel, [x, eave, z0 + 0.1], [x, ridge, mid], 0.34, 0.2);
    k.beam(m.steel, [x, ridge, mid], [x, eave, z1], 0.34, 0.2);
  }
  for (const z of [z0 + 0.15, z1]) k.beam(m.steel, [x0, eave, z], [x1, eave, z], 0.3, 0.18);
  for (let i = 1; i < 8; i++) {
    if (i === 4) continue;
    const z = z0 + ((z1 - z0) * i) / 8;
    const y = eave + (ridge - eave) * (1 - Math.abs(i / 4 - 1)) + 0.2;
    k.beam(m.galv, [x0, y, z], [x1, y, z], 0.14, 0.07);
  }
  k.beam(m.steel, [x0, ridge + 0.1, (z0 + z1) / 2], [x1, ridge + 0.1, (z0 + z1) / 2], 0.22, 0.14);
  for (const [a, b] of [
    [x0, -7],
    [7, x1],
  ]) {
    k.rod(m.galv, 0.02, [a, 0.4, z0 + 0.3], [b, eave, z0 + 0.3], 8);
    k.rod(m.galv, 0.02, [b, 0.4, z0 + 0.3], [a, eave, z0 + 0.3], 8);
  }

  // Cladding: rear wall with a window band, side walls (left one low so the switchroom stays visible)
  k.box(m.concrete, 28.3, 0.9, 0.25, 0, 0, z0 - 0.05);
  k.box(m.cladding, 28.3, 2.3, 0.1, 0, 0.9, z0);
  k.box(m.window, 28, 0.9, 0.06, 0, 3.2, z0);
  for (let x = -14; x <= 14; x += 1.4) k.box(m.panelDark, 0.07, 0.9, 0.12, x, 3.2, z0);
  k.box(m.claddingBlue, 28.3, 1.4, 0.1, 0, 4.1, z0);
  k.box(m.concrete, 0.25, 0.9, 12.1, x1 + 0.05, 0, (z0 + z1) / 2);
  k.box(m.cladding, 0.1, 3.2, 12.1, x1 + 0.02, 0.9, (z0 + z1) / 2);
  k.box(m.claddingBlue, 0.1, 1.4, 12.1, x1 + 0.02, 4.1, (z0 + z1) / 2);
  k.box(m.concrete, 0.25, 0.9, 12.1, x0 - 0.05, 0, (z0 + z1) / 2);
  k.box(m.cladding, 0.1, 0.9, 12.1, x0 - 0.02, 0.9, (z0 + z1) / 2);

  // Switchroom partition with glazing
  k.box(m.panel, 0.12, 1, 6.6, -5.1, 0, -11.6);
  k.box(m.glass, 0.03, 1.5, 6.6, -5.1, 1, -11.6);
  for (let z = -14.9; z <= -8.2; z += 1.65) k.box(m.panelDark, 0.12, 1.5, 0.07, -5.1, 1, z);
  k.box(m.panelDark, 0.14, 0.1, 6.7, -5.1, 2.5, -11.6);
  k.sign('SWITCHROOM', 'Authorised personnel only', 1.1, -5.03, 1.75, -9.1, Math.PI / 2, 'danger');

  // Fascia and company sign
  k.box(m.claddingBlue, 28.4, 0.75, 0.1, 0, eave - 0.25, z1 + 0.22);
  k.sign('NORTHFIELD', 'SMART PLANT', 1.36, 0, eave + 0.13, z1 + 0.28, 0, 'dark');

  // Removable roof sheets
  const mid = (z0 + z1) / 2;
  const slope = Math.atan2(ridge - eave, z1 - mid);
  const len = Math.hypot(ridge - eave, z1 - mid) + 0.5;
  const roof = c.part([0, 0, 0], (p) => {
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(28.8, 0.06, len);
      const n = g.attributes.normal,
        q = g.attributes.position,
        uv = g.attributes.uv;
      for (let i = 0; i < q.count; i++) if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, q.getX(i), q.getZ(i));
      p.geo(
        m.cladding,
        g,
        new THREE.Matrix4()
          .makeRotationX(s * slope)
          .setPosition(0, (eave + ridge) / 2 + 0.33, mid + (s * (z1 - mid)) / 2),
      );
    }
    p.box(m.claddingBlue, 28.9, 0.08, 0.7, 0, ridge + 0.37, mid);
    for (const x of [-9, 0, 9]) {
      p.cyl(m.galv, 0.35, 0.5, x, ridge + 0.4, mid, 24);
      p.dome(m.galv, 0.48, 0.25, x, ridge + 0.95, mid);
    }
  });

  // Fire point, bollards, drums and pallets for scale
  k.box(m.red, 0.5, 0.7, 0.12, 6.5, 0.9, z1 + 0.25);
  k.sign('FIRE POINT', '', 0.5, 6.5, 1.85, z1 + 0.25, 0, 'warning');
  for (const x of [6.35, 6.65]) {
    k.cyl(m.red, 0.085, 0.5, x, 0, z1 + 0.5, 16);
    k.dome(m.red, 0.085, 0.06, x, 0.5, z1 + 0.5);
    k.cyl(m.dark, 0.025, 0.1, x, 0.55, z1 + 0.5, 8);
  }
  for (const [x, z] of [
    [-14.8, -1.6],
    [-11, -1.6],
    [11, -1.6],
    [14.8, -1.6],
    [18, 9.4],
    [11, 9.4],
    [-13, 9.4],
    [9.6, 9.4],
  ]) {
    k.cyl(m.yellow, 0.09, 1, x, 0, z, 16);
    k.dome(m.yellow, 0.09, 0.06, x, 1, z);
    for (const y of [0.55, 0.78]) k.cyl(m.dark, 0.093, 0.1, x, y, z, 16);
  }
  const drum = (x: number, z: number, mat: THREE.Material) => {
    k.cyl(mat, 0.29, 0.88, x, 0.15, z, 28);
    for (const y of [0.16, 0.44, 0.72, 1.01]) k.torus(mat, 0.292, 0.014, x, y, z, 'y', 28);
    k.cyl(m.dark, 0.03, 0.02, x + 0.17, 1.03, z, 10);
  };
  const pallet = (x: number, z: number) => {
    for (let i = 0; i < 6; i++) k.box(m.wood, 1.2, 0.022, 0.11, x, 0.122, z - 0.42 + i * 0.168);
    for (const dx of [-0.52, 0, 0.52]) k.box(m.wood, 0.1, 0.12, 0.95, x + dx, 0, z);
  };
  k.contact(1.8, 1.6, -17.2, -1.2);
  pallet(-17.2, -1.2);
  drum(-17.5, -1.45, m.motorBlue);
  drum(-16.88, -1.45, m.motorBlue);
  drum(-17.2, -0.92, m.red);
  for (let i = 0; i < 5; i++) k.at([0, i * 0.144, 0], 0, () => pallet(-13 + r() * 0.05, 12 + r() * 0.05));
  buildForklift(c);

  // Perimeter fence with a front gate opening
  const fence = (a: [number, number], b: [number, number]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.round(L / 3);
    for (let i = 0; i <= n; i++)
      k.cyl(m.galv, 0.035, 2.3, a[0] + ((b[0] - a[0]) * i) / n, -0.05, a[1] + ((b[1] - a[1]) * i) / n, 10);
    const ry = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const mx = (a[0] + b[0]) / 2,
      mz = (a[1] + b[1]) / 2;
    const g = new THREE.PlaneGeometry(L, 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * L, uv.getY(i) * 2);
    k.geo(m.fence, g, new THREE.Matrix4().makeRotationY(ry).setPosition(mx, 1.1, mz));
    for (const y of [0.1, 2.12]) k.rod(m.galv, 0.02, [a[0], y, a[1]], [b[0], y, b[1]], 8);
  };
  fence([-30.4, -19.5], [30.4, -19.5]);
  fence([-30.4, -19.5], [-30.4, 15.6]);
  fence([30.4, -19.5], [30.4, 15.6]);
  fence([-30.4, 15.6], [18.4, 15.6]);
  fence([25.6, 15.6], [30.4, 15.6]);
  k.sign('SITE ENTRANCE', 'Report to control room', 1.3, 17.2, 1.45, 15.66, 0, 'safety');
  k.sign('HARD HATS', 'and safety boots', 0.9, 15.7, 1.45, 15.66, 0, 'danger');

  // Distant buildings, tree line
  for (const [x, z, w, h, d, blue] of [
    [-52, -58, 34, 9, 18, 0],
    [-8, -70, 44, 11, 22, 1],
    [46, -62, 30, 8, 20, 0],
    [74, -30, 22, 10, 26, 1],
    [-78, -22, 24, 8, 30, 1],
    [-60, 62, 40, 9, 20, 0],
    [30, 66, 46, 10, 20, 1],
  ] as const) {
    k.box(blue ? m.claddingBlue : m.cladding, w, h, d, x, -0.1, z);
    k.box(m.panelDark, w + 0.4, 0.4, d + 0.4, x, h - 0.1, z);
    k.box(m.window, w * 0.8, 1, d + 0.1, x, h * 0.6, z);
    for (let i = 0; i < 3; i++) k.box(m.panelDark, 3.4, 4, d + 0.12, x - w * 0.3 + i * w * 0.3, -0.1, z);
  }
  for (let i = 0; i < 2; i++) {
    k.cyl(m.white, 1.5, 30, -34 + i * 7, -0.1, -84, 24, 1);
    for (const y of [22, 26]) k.cyl(m.red, 1.16, 1.4, -34 + i * 7, y, -84, 24, 1.12);
  }
  buildTrees(c);
  return { roof };
}

function buildTrees(c: BuildContext) {
  const { mats: m } = c;
  const r = rng(7);
  const spots: [number, number, number][] = [];
  while (spots.length < 210) {
    const a = r() * Math.PI * 2;
    const d = 36 + r() * 90;
    const x = Math.cos(a) * d * 1.15,
      z = Math.sin(a) * d;
    if (z > 15 && z < 29) continue;
    if (Math.abs(x) < 33 && z > -22 && z < 40) continue;
    spots.push([x, z, 0.7 + r() * 0.9]);
  }
  // One crown: leaf-cluster cards spread through a few lobes, shaded as one rounded volume.
  const pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    shade: number[] = [];
  const lobes = Array.from(
    { length: 7 },
    (_, i) =>
      new THREE.Vector3(
        Math.cos(i * 2.4) * 0.42 * (i ? 1 : 0),
        (i / 6 - 0.45) * 1.1,
        Math.sin(i * 2.4) * 0.42 * (i ? 1 : 0),
      ),
  );
  const q = new THREE.Quaternion();
  const n = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < 95; i++) {
    n.set(r() - 0.5, r() - 0.42, r() - 0.5).normalize();
    const at = lobes[i % 7].clone().addScaledVector(n, 0.42 + r() * 0.2);
    q.setFromEuler(new THREE.Euler(r() * 6.3, r() * 6.3, r() * 6.3));
    const half = 0.27 + r() * 0.14;
    const out = at.clone().normalize();
    const dark = 0.5 + 0.5 * THREE.MathUtils.clamp(at.length() * 0.8 + at.y * 0.35, 0, 1);
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      v.set(x * half, y * half, 0)
        .applyQuaternion(q)
        .add(at);
      pos.push(v.x, v.y, v.z);
      nor.push(out.x, out.y * 0.8 + 0.35, out.z);
      uv.push((x + 1) / 2, (y + 1) / 2);
      shade.push(dark, dark, dark);
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  crown.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  crown.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  crown.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  const leaf = new THREE.MeshStandardMaterial({
    roughness: 0.95,
    map: leafTexture(),
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    vertexColors: true,
    envMapIntensity: 0.6,
  });
  // Keep the outward normal on both faces, so cards seen from behind are not dark.
  leaf.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
    );
  };
  const crowns = new THREE.InstancedMesh(crown, leaf, spots.length);
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.1, 0.17, 1, 7).translate(0, 0.5, 0),
    m.bark,
    spots.length,
  );
  const o = new THREE.Object3D();
  const col = new THREE.Color();
  spots.forEach(([x, z, s], i) => {
    o.position.set(x, -0.15, z);
    o.rotation.set(0, r() * 6.3, 0);
    o.scale.set(s * 1.3, s * 2.4, s * 1.3);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    o.position.y = s * 3.7;
    o.scale.set(s * 2, s * (2.1 + r() * 0.8), s * 2);
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
    crowns.setColorAt(i, col.setHSL(0.2 + r() * 0.08, 0.25 + r() * 0.2, 0.42 + r() * 0.2));
  });
  c.root.add(crowns, trunks);
}

/** Parked counterbalance forklift. */
function buildForklift(c: BuildContext) {
  const { kit: k, mats: m } = c;
  k.at([10.6, 0, 12.2], -0.5, () => {
    k.contact(2.1, 3.8, 0, 0.1);
    k.rbox(m.yellow, 1.05, 0.55, 1.9, 0, 0.32, 0, 0.08);
    k.rbox(m.dark, 1.08, 0.72, 0.5, 0, 0.3, -1, 0.14);
    k.rbox(m.dark, 0.5, 0.14, 0.5, 0, 0.88, -0.3, 0.05);
    k.rbox(m.dark, 0.5, 0.5, 0.12, 0, 0.95, -0.58, 0.05);
    k.rod(m.dark, 0.022, [0, 0.85, 0.5], [0, 1.2, 0.28], 8);
    k.torus(m.rubber, 0.15, 0.018, 0, 1.2, 0.28, 'y', 20);
    for (const x of [-0.46, 0.46]) {
      k.rod(m.dark, 0.032, [x, 0.8, 0.75], [x, 2.05, 0.35], 8);
      k.rod(m.dark, 0.032, [x, 0.9, -0.9], [x, 2.05, -0.65], 8);
      k.rod(m.rubber, 0.31, [x * 1.22 - 0.1, 0.31, 0.68], [x * 1.22 + 0.1, 0.31, 0.68], 28);
      k.rod(m.white, 0.15, [x * 1.22 - 0.105, 0.31, 0.68], [x * 1.22 + 0.105, 0.31, 0.68], 20);
      k.rod(m.rubber, 0.25, [x * 1.1 - 0.08, 0.25, -0.82], [x * 1.1 + 0.08, 0.25, -0.82], 24);
      k.box(m.steel, 0.08, 2.1, 0.12, x * 0.7, 0.08, 1.1);
      k.box(m.steel, 0.11, 0.035, 1.05, x * 0.55, 0.06, 1.72);
      k.box(m.steel, 0.11, 0.5, 0.035, x * 0.55, 0.06, 1.2);
    }
    for (let i = 0; i < 6; i++) k.box(m.dark, 0.95, 0.025, 0.04, 0, 2.04, -0.6 + i * 0.19);
    for (const y of [0.4, 0.7, 2.1]) k.box(m.steel, 0.72, 0.07, 0.05, 0, y, 1.12);
    k.cyl(m.amberOff, 0.05, 0.1, 0.3, 2.07, -0.55, 12);
  });
}
