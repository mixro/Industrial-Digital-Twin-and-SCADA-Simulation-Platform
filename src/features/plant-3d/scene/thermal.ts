import * as THREE from 'three';
import type { BuildContext } from './context';
import { cabinet, controlValve, fieldPanel, lampLive, transmitter } from './machines';

export const VESSEL = { x: 14.6, z: 5.4, r: 1.05, y: 1.15, h: 1.95 };

const COLD = new THREE.Color('#2f7fa8');
const WARM = new THREE.Color('#c98a4a');
const HOT = new THREE.Color('#d3401f');

/** Jacketed vessel TK-301 with agitator, immersion heater and temperature control. */
export function buildThermal(c: BuildContext) {
  const { kit: k, mats: m } = c;
  const { x, z, r, y, h } = VESSEL;
  const facing = -0.05;
  const gap = 1.15;

  k.contact(4.6, 4.6, x, z);
  k.box(m.concrete, 3.6, 0.12, 3.6, x, 0, z);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const px = x + sx * r * 0.74,
      pz = z + sz * r * 0.74;
    k.cyl(m.stainless, 0.065, y + 0.35, px, 0.12, pz, 16);
    k.cyl(m.stainless, 0.14, 0.025, px, 0.12, pz, 16);
  }

  // Vessel shell, open at the inspection window; insulated jacket around it
  const shell = (mat: THREE.Material, R: number, hh: number, yy: number, a: number, inside = false) => {
    const g = new THREE.CylinderGeometry(R, R, hh, 64, 1, true, facing + a / 2, Math.PI * 2 - a);
    if (inside) {
      const i = g.index!;
      for (let j = 0; j < i.count; j += 3) {
        const t = i.getX(j);
        i.setX(j, i.getX(j + 1));
        i.setX(j + 1, t);
      }
      const n = g.attributes.normal;
      for (let j = 0; j < n.count; j++) n.setXYZ(j, -n.getX(j), 0, -n.getZ(j));
    }
    k.geo(mat, g, new THREE.Matrix4().setPosition(x, yy + hh / 2, z));
  };
  shell(m.stainless, r, h, y, gap);
  shell(m.stainless, r - 0.03, h, y, gap, true);
  const jr = r + 0.13;
  shell(m.brushed, jr, h * 0.78, y + 0.08, gap + 0.12);
  for (const yy of [y + 0.08, y + 0.08 + h * 0.78]) {
    const ring = new THREE.RingGeometry(r, jr, 64, 1, -Math.PI / 2 + facing + gap / 2 + 0.06, Math.PI * 2 - gap - 0.12);
    ring.rotateX(yy > y + 1 ? -Math.PI / 2 : Math.PI / 2);
    // Ring angles run the other way after the flip; the band is symmetric about the window.
    k.geo(m.brushed, ring, new THREE.Matrix4().setPosition(x, yy, z));
  }
  for (const f of [0.25, 0.5, 0.75]) shell(m.stainless, jr + 0.008, 0.035, y + 0.08 + h * 0.78 * f, gap + 0.12);
  for (const s of [-1, 1]) {
    const a = facing + (s * (gap + 0.12)) / 2;
    const at = (R: number) => [x + Math.sin(a) * R, z + Math.cos(a) * R] as const;
    const [ax, az] = at(r + 0.065);
    k.box(m.stainless, 0.02, h * 0.78, 0.14, ax, y + 0.08, az, a);
  }
  k.geo(
    m.glass,
    new THREE.CylinderGeometry(r - 0.01, r - 0.01, h, 24, 1, true, facing - gap / 2, gap),
    new THREE.Matrix4().setPosition(x, y + h / 2, z),
  );
  for (const s of [-1, 1]) {
    const a = facing + (s * gap) / 2;
    k.rod(
      m.stainless,
      0.03,
      [x + Math.sin(a) * r, y, z + Math.cos(a) * r],
      [x + Math.sin(a) * r, y + h, z + Math.cos(a) * r],
      10,
    );
  }
  k.dome(m.stainless, r, 0.3, x, y, z, -1, 48);
  k.dome(m.stainless, r, 0.3, x, y + h, z, 1, 48);
  k.torus(m.stainless, r + 0.03, 0.035, x, y + h, z, 'y', 64);
  k.torus(m.stainless, r + 0.02, 0.03, x, y, z, 'y', 64);
  k.pipe(m.stainless, 0.06, [
    [x, y - 0.28, z],
    [x, 0.45, z],
    [x, 0.45, z + 1.2],
  ]);
  k.cyl(m.stainless, 0.16, 0.2, x + 0.55, y + h + 0.2, z + 0.35, 24);
  k.cyl(m.stainless, 0.2, 0.03, x + 0.55, y + h + 0.4, z + 0.35, 24);
  k.cyl(m.stainless, 0.05, 0.55, x - 0.6, y + h + 0.15, z - 0.2, 14); // vent
  k.sign(
    'TK-301',
    'Process vessel',
    0.62,
    x + Math.sin(0.95) * (jr + 0.012),
    y + 1,
    z + Math.cos(0.95) * (jr + 0.012),
    0.95,
  );
  k.sign(
    'HOT SURFACE',
    '60 °C',
    0.42,
    x + Math.sin(0.95) * (jr + 0.012),
    y + 0.58,
    z + Math.cos(0.95) * (jr + 0.012),
    0.95,
    'danger',
  );
  c.equip('TK-301', [2.4, 2.9, 2.4], x, 0.6, z, -0.85);

  // Contents: colour follows temperature, vortex follows the agitator
  const fill = 0.8;
  const liquid = new THREE.MeshStandardMaterial({
    color: COLD.clone(),
    roughness: 0.16,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const surface = new THREE.MeshStandardMaterial({
    color: COLD.clone(),
    roughness: 0.08,
    normalMap: m.waterTop.normalMap!.clone(),
    normalScale: new THREE.Vector2(0.6, 0.6),
    transparent: true,
    opacity: 0.9,
  });
  surface.normalMap!.repeat.set(1.6, 1.6);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.04, r - 0.04, h * fill, 48, 1, true), liquid);
  const top = new THREE.Mesh(new THREE.CircleGeometry(r - 0.04, 48).rotateX(-Math.PI / 2), surface);
  body.renderOrder = 2;
  top.renderOrder = 1;
  c.place(body, [x, y + (h * fill) / 2, z]);
  c.place(top, [x, y + h * fill, z]);
  c.frame.push((dt, live) => {
    if (!live.snap) return;
    const t = live.num('TK301_TEMP_TRUE');
    liquid.color.lerpColors(COLD, WARM, THREE.MathUtils.smoothstep(t, 25, 60));
    if (t > 60) liquid.color.lerpColors(WARM, HOT, THREE.MathUtils.smoothstep(t, 62, 82));
    surface.color.copy(liquid.color);
    top.rotation.y += dt * live.anim('AG-301', 'speed') * 2.4;
  });

  // AG-301: motor and gearbox on a bridge, shaft with two impellers inside the vessel
  const deck = y + h + 0.36;
  k.cyl(m.stainless, 0.24, 0.12, x, y + h + 0.25, z, 28);
  k.rbox(m.motorBlue, 0.36, 0.34, 0.36, x, deck, z, 0.05);
  k.cyl(m.motorBlue, 0.2, 0.06, x, deck + 0.34, z, 28);
  k.cyl(m.motorBlue, 0.17, 0.5, x, deck + 0.4, z, 28);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    k.box(m.motorBlue, 0.012, 0.46, 0.04, x + Math.sin(a) * 0.185, deck + 0.42, z + Math.cos(a) * 0.185, a);
  }
  k.cyl(m.motorBlue, 0.185, 0.14, x, deck + 0.9, z, 28);
  k.cyl(m.dark, 0.15, 0.01, x, deck + 1.04, z, 24);
  k.rbox(m.motorBlue, 0.16, 0.16, 0.1, x + 0.2, deck + 0.55, z, 0.015);
  const shaft = c.part([x, 0, z], (p) => {
    p.cyl(m.stainless, 0.035, h + 0.2, 0, y + 0.15, 0, 14);
    p.box(m.yellow, 0.02, 0.1, 0.085, 0, y + h + 0.05, 0);
    for (const yy of [y + 0.32, y + 1.05])
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        p.box(m.stainless, 0.42, 0.13, 0.016, Math.cos(a) * 0.25, yy, -Math.sin(a) * 0.25, a, 0.7);
        p.cyl(m.stainless, 0.07, 0.12, 0, yy, 0, 16);
      }
  });
  c.spin(shaft, 'y', 'AG-301', 0.9);
  k.sign('AG-301', 'Agitator', 0.34, x, deck + 0.17, z + 0.183);
  c.beacon('AG-301', x - 0.55, y + h + 0.24, z + 0.3);
  c.equip('AG-301', [0.7, 1.2, 0.7], x, deck - 0.1, z, 0.25);

  // Service platform behind the vessel
  const py = 2.55;
  const [x0, x1, z0, z1] = [x - 1.75, x + 1.75, z - 2.75, z - 1.3];
  for (const px of [x0 + 0.1, x1 - 0.1])
    for (const pz of [z0 + 0.1, z1 - 0.1]) k.beam(m.steel, [px, 0.12, pz], [px, py - 0.05, pz], 0.12, 0.12);
  for (const pz of [z0 + 0.1, z1 - 0.1]) k.beam(m.steel, [x0, py - 0.1, pz], [x1, py - 0.1, pz], 0.16, 0.1);
  k.box(m.grating, x1 - x0, 0.03, z1 - z0, (x0 + x1) / 2, py, (z0 + z1) / 2);
  k.handrail([
    [x1, py, z1],
    [x1, py, z0],
    [x0, py, z0],
    [x0, py, z1],
  ]);
  k.at([x0 - 0.05, 0, z0 + 0.72], -Math.PI / 2, () => k.ladder(0, 0, py + 0.9));

  // H-301: flanged immersion heater and its thyristor panel
  k.at([x - jr, 1.62, z], 0, () => {
    k.rod(m.stainless, 0.14, [0.1, 0, 0], [-0.12, 0, 0], 24);
    k.flange(m.stainless, 0.13, [-0.12, 0, 0], new THREE.Vector3(1, 0, 0));
    k.rod(m.red, 0.17, [-0.16, 0, 0], [-0.48, 0, 0], 28);
    k.rod(m.dark, 0.175, [-0.48, 0, 0], [-0.5, 0, 0], 28);
    k.sign('H-301', '18 kW heater', 0.26, -0.32, 0.02, 0.172);
    c.equip('H-301', [0.6, 0.45, 0.45], -0.28, -0.22, 0, 0.12);
  });
  // Heating elements glow with output
  const glow = new THREE.MeshStandardMaterial({
    color: '#6b6e70',
    metalness: 0.8,
    roughness: 0.4,
    emissive: '#ff4a12',
    emissiveIntensity: 0,
  });
  for (const [dy, dz] of [
    [-0.05, -0.05],
    [0.05, -0.05],
    [0, 0.06],
  ]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 10).rotateZ(Math.PI / 2), glow);
    c.place(e, [x - r + 0.42, 1.62 + dy, z + dz]);
  }
  c.frame.push((_, live) => {
    glow.emissiveIntensity = live.on('H-301') ? 0.5 + live.anim('H-301', 'level') * 5 : 0;
  });
  k.at([12, 0, z - 1.7], 0, () => {
    k.contact(1.2, 1.4, 0, 0.4);
    cabinet(c, 0, 0.75, 'H-301', 'Thyristor panel', { h: 1.7, vents: true });
    lampLive(
      c,
      [0, 1.15, 0.835],
      (l) =>
        l.state('H-301') === 'HEATING' ? 'amber' : ['FAULTED', 'LOCKED OUT'].includes(l.state('H-301')) ? 'red' : null,
      'amber',
      0.035,
    );
  });
  k.pipe(
    m.cable,
    0.022,
    [
      [12.2, 1.75, z - 1.3],
      [12.2, 1.95, z - 1.3],
      [12.2, 1.95, z],
      [x - jr - 0.35, 1.95, z],
      [x - jr - 0.35, 1.78, z],
    ],
    { flanges: false, bend: 0.1 },
  );

  // TT-301 thermowell
  k.at([x + Math.sin(0.62) * r, 0, z + Math.cos(0.62) * r], 0, () => transmitter(c, 0, y + h + 0.05, 0, 'gauge', 0.02));
  k.sign('TT-301', '', 0.17, x + Math.sin(0.62) * r, y + h + 0.44, z + Math.cos(0.62) * r + 0.085);

  // TCV-301 on the jacket supply (the pipe itself belongs to the cooling loop)
  controlValve(c, 'TCV-301', 0.075, 17.6, 1.35, z);
  k.sign('TCV-301', 'Jacket cooling', 0.36, 17.6, 1, z + 0.13);
  c.equip('TCV-301', [0.9, 1.15, 0.6], 17.6, 1.15, z, 0.2);

  fieldPanel(c, 'TIC-301', 12.2, 7.6, 'Temp control', (l) => [
    [
      'PV',
      `${l.num('TT301_TEMP').toFixed(1)} °C`,
      ['HIGH', 'HIGH-HIGH'].includes(l.state('TK-301')) ? '#ff6b5e' : undefined,
    ],
    ['SP', `${l.num('TIC301_SP').toFixed(1)} °C`, '#8fd0ff'],
    ['OUT', `${l.num('TIC301_OUT').toFixed(0)} %`, '#ffd27a'],
  ]);

  // Vapour from the vent: thin at 60 °C, heavy when overheating
  c.puffs(
    [x - 0.6, y + h + 0.72, z - 0.2],
    {
      count: 40,
      color: '#f4f7f8',
      size: [0.12, 0.9],
      opacity: 0.4,
      life: 2.6,
      velocity: [0.12, 0.75, 0.05],
      spread: 0.1,
    },
    (l) => THREE.MathUtils.smoothstep(l.num('TK301_TEMP_TRUE'), 45, 82),
  );
}
