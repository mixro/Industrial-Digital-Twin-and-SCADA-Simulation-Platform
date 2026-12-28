import * as THREE from 'three';
import type { BuildContext, Live } from './context';
import type { V3 } from './kit';
import { cabinet, lampLive, rows, screen } from './machines';
import { rng } from './textures';

const live = (id: string) => (l: Live) => (l.on(id) ? 1 : 0);

function insulator(c: BuildContext, x: number, y: number, z: number, h: number) {
  const { kit: k, mats: m } = c;
  k.cyl(m.porcelain, 0.035, h, x, y, z, 14);
  const n = Math.round(h / 0.07);
  for (let i = 0; i < n; i++) k.cyl(m.porcelain, 0.08, 0.02, x, y + 0.02 + (i * h) / n, z, 18, 0.055);
}

/** Hanging conductor between two points. */
function wire(c: BuildContext, a: V3, b: V3, sag: number, r = 0.012) {
  const pts = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as V3;
  });
  for (let i = 1; i < pts.length; i++) c.kit.rod(c.mats.cable, r, pts[i - 1], pts[i], 5);
  return pts;
}

function pylon(c: BuildContext, x: number, z: number, h: number) {
  const { kit: k, mats: m } = c;
  const w = (y: number) => 1.6 * (1 - y / h) + 0.28;
  const step = h / 9;
  for (let i = 0; i < 9; i++) {
    const a = i * step,
      b = a + step,
      wa = w(a),
      wb = w(b);
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      k.rod(m.galv, 0.05, [x + sx * wa, a, z + sz * wa], [x + sx * wb, b, z + sz * wb], 5);
      const [tx, tz] = [-sz, sx];
      k.rod(m.galv, 0.028, [x + sx * wa, a, z + sz * wa], [x + tx * wb, b, z + tz * wb], 4);
      k.rod(m.galv, 0.028, [x + tx * wa, a, z + tz * wa], [x + sx * wb, b, z + sz * wb], 4);
    }
  }
  for (const y of [h - 0.6, h - 2.6]) {
    k.rod(m.galv, 0.05, [x, y, z - 3], [x, y, z + 3], 5);
    for (const s of [-1, 1]) k.rod(m.galv, 0.03, [x, y + 0.9, z], [x, y, z + s * 3], 4);
  }
}

/** Utility incomer, transformer compound and the switchroom line-up. */
export function buildElectrical(c: BuildContext) {
  const { kit: k, mats: m } = c;

  // ------------------------------------------------------------ outdoor substation
  k.box(m.gravel, 11.4, 0.14, 8.6, -22.4, -0.1, -11.6);
  k.box(m.concrete, 11.7, 0.16, 0.16, -22.4, -0.06, -7.25);
  k.box(m.concrete, 0.16, 0.16, 8.7, -16.6, -0.06, -11.6);

  pylon(c, -62, -34, 19);
  pylon(c, -108, -58, 19);
  for (const z of [-3, 0, 3]) wire(c, [-108, 16.2, -58 + z], [-62, 16.2, -34 + z], 2.4, 0.03);

  // GRID-01: incoming gantry with surge arresters and an isolator
  const gx = -26.2;
  for (const z of [-13.4, -9.8]) {
    k.box(m.concrete, 0.6, 0.14, 0.6, gx, 0, z);
    k.beam(m.galv, [gx, 0.1, z], [gx, 5.6, z], 0.24, 0.2);
  }
  k.beam(m.galv, [gx, 5.5, -13.8], [gx, 5.5, -9.4], 0.26, 0.2);
  k.beam(m.galv, [gx, 3.3, -13.6], [gx, 3.3, -9.6], 0.2, 0.16);
  const phases = [-12.7, -11.6, -10.5];
  const tx = -21.6;
  phases.forEach((z, i) => {
    insulator(c, gx, 5.6, z, 0.5);
    insulator(c, gx, 3.4, z, 0.45);
    k.rod(m.copper, 0.014, [gx, 6.1, z], [gx + 0.32, 5.2, z], 6);
    k.rod(m.copper, 0.014, [gx + 0.32, 5.2, z], [gx, 3.88, z], 6);
    wire(c, [-62, 16.2, -34 + (i - 1) * 3], [gx, 6.12, z], 1.6, 0.02);
    wire(c, [gx, 3.88, z], [tx - 0.55, 3.02, -11.6 + (i - 1) * 0.55], 0.12);
  });
  k.box(m.panelDark, 0.4, 0.55, 0.25, gx + 0.3, 1.1, -9.8);
  k.sign('GRID-01', '11 kV incomer', 0.62, gx + 0.02, 2.2, -9.62);
  k.sign('DANGER', '11 000 VOLTS', 0.8, -24, 1.35, -7.13, 0, 'danger');
  c.equip('GRID-01', [1.4, 6.1, 5], gx, 0, -11.6);
  lampLive(c, [gx + 0.3, 1.45, -9.66], (l) => (l.state('GRID-01') === 'AVAILABLE' ? 'green' : 'red'), 'red', 0.05);

  // TX-01: oil-filled distribution transformer in a bund
  k.at([tx, 0, -11.6], 0, () => {
    k.contact(3.9, 3.7, 0, 0, 0.05);
    k.box(m.concrete, 3.3, 0.22, 3, 0, 0, 0);
    for (const s of [-1, 1]) {
      k.box(m.concrete, 3.3, 0.4, 0.14, 0, 0.1, s * 1.45);
      k.box(m.concrete, 0.14, 0.4, 3, s * 1.6, 0.1, 0);
      k.box(m.steel, 0.12, 0.12, 1.5, s * 0.55, 0.22, 0);
    }
    k.rbox(m.green, 1.7, 1.35, 0.95, 0, 0.36, 0, 0.04);
    k.box(m.green, 1.84, 0.05, 1.08, 0, 1.7, 0);
    for (let i = 0; i < 18; i++)
      k.rod(m.galv, 0.014, [-0.86 + i * 0.101, 1.67, 0.51], [-0.86 + i * 0.101, 1.8, 0.51], 6);
    // Radiator banks
    for (const s of [-1, 1])
      for (let i = 0; i < 11; i++) {
        k.rbox(m.green, 0.035, 1.02, 0.34, -0.68 + i * 0.136, 0.5, s * 0.7, 0.012);
      }
    for (const s of [-1, 1])
      for (const y of [0.6, 1.42]) k.rod(m.green, 0.04, [-0.74, y, s * 0.56], [0.74, y, s * 0.56], 10);
    // Conservator, bushings, cable box, gauges
    k.rod(m.green, 0.19, [-0.5, 2.25, -0.38], [0.62, 2.25, -0.38], 28);
    for (const x of [-0.35, 0.45]) k.box(m.green, 0.06, 0.36, 0.06, x, 1.74, -0.38);
    k.rod(m.green, 0.03, [0.2, 1.72, -0.2], [0.2, 2.15, -0.35], 8);
    for (let i = -1; i <= 1; i++) {
      insulator(c, -0.55, 1.74, i * 0.55 * 0.55, 0.55);
      k.rod(m.copper, 0.018, [-0.55, 2.28, i * 0.3], [-0.55, 3.02, i * 0.55], 8);
    }
    k.rbox(m.green, 0.5, 0.8, 0.62, 1.05, 0.85, 0, 0.02);
    k.rod(m.panel, 0.075, [0.35, 1.45, 0.48], [0.35, 1.45, 0.53], 20);
    k.sign('TX-01', '250 kVA 11/0.4 kV', 0.56, -0.3, 1.35, 0.483);
    k.sign('DANGER', 'High voltage', 0.4, -0.3, 0.95, 0.483, 0, 'danger');
    c.equip('TX-01', [2.7, 2.5, 2.3], 0.05, 0.2, 0);
  });

  // Cable duct from the transformer into the switchroom
  const duct: V3[] = [
    [-20.55, 0.9, -11.6],
    [-19, 0.9, -11.6],
    [-19, 2.95, -11.6],
    [-12.9, 2.95, -11.6],
    [-12.9, 2.95, -13.7],
    [-12.9, 2.2, -13.7],
  ];
  k.pipe(m.panelDark, 0.1, duct, { flanges: false });
  k.beam(m.galv, [-16.8, 0, -11.6], [-16.8, 2.82, -11.6], 0.12, 0.12);
  c.flow('power', 0.1, duct, (l) =>
    l.on('GRID-01') && l.state('CB-01') === 'CLOSED' && l.state('ATS-01') !== 'GENERATOR' ? 1 : 0,
  );
  phases.forEach((z, i) =>
    c.flow(
      'power',
      0.018,
      [
        [gx, 3.88, z],
        [tx - 0.55, 3.02, -11.6 + (i - 1) * 0.55],
      ],
      live('GRID-01'),
    ),
  );

  // Substation fence
  k.at([0, 0, 0], 0, () => {
    const f = (a: [number, number], b: [number, number]) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const g = new THREE.PlaneGeometry(L, 1.7);
      for (let i = 0; i < 4; i++) g.attributes.uv.setXY(i, g.attributes.uv.getX(i) * L, g.attributes.uv.getY(i) * 1.7);
      k.geo(
        m.fence,
        g,
        new THREE.Matrix4()
          .makeRotationY(-Math.atan2(b[1] - a[1], b[0] - a[0]))
          .setPosition((a[0] + b[0]) / 2, 0.95, (a[1] + b[1]) / 2),
      );
      const n = Math.round(L / 2.2);
      for (let i = 0; i <= n; i++)
        k.cyl(m.galv, 0.03, 1.9, a[0] + ((b[0] - a[0]) * i) / n, 0, a[1] + ((b[1] - a[1]) * i) / n, 8);
      k.rod(m.galv, 0.018, [a[0], 1.82, a[1]], [b[0], 1.82, b[1]], 6);
    };
    f([-28.1, -7.2], [-16.6, -7.2]);
    f([-16.6, -7.2], [-16.6, -15.9]);
    f([-28.1, -15.9], [-16.6, -15.9]);
    f([-28.1, -15.9], [-28.1, -7.2]);
  });

  // ------------------------------------------------------------ switchroom line-up (faces +z)
  k.at([0, 0.02, -14.6], 0, () => {
    k.contact(9, 1.9, -9.6, 0.5, 0.006);
    k.box(m.rubber, 8.4, 0.012, 1, -9.6, 0, 1.5);

    // CB-01: withdrawable air circuit breaker
    cabinet(c, -12.95, 0.9, 'CB-01', 'Main incomer');
    k.rbox(m.dark, 0.52, 0.5, 0.05, -12.95, 1, 0.82, 0.02);
    k.rbox(m.panelDark, 0.42, 0.3, 0.04, -12.95, 1.1, 0.85, 0.02);
    lampLive(c, [-13.07, 1.62, 0.835], (l) => (l.state('CB-01') === 'CLOSED' ? 'red' : null), 'red', 0.03);
    lampLive(c, [-12.95, 1.62, 0.835], (l) => (l.state('CB-01') === 'OPEN' ? 'green' : null), 'green', 0.03);
    lampLive(c, [-12.83, 1.62, 0.835], (l) => (l.state('CB-01') === 'TRIPPED' ? 'amber' : null), 'amber', 0.03);
    const handle = c.part([-12.95, 1.25, 0.88], (p) => {
      p.rod(m.stainless, 0.04, [0, 0, 0], [0, 0, 0.05], 18);
      p.box(m.red, 0.035, 0.18, 0.03, 0, -0.02, 0.05);
    });
    c.frame.push((dt, l) => {
      const s = l.state('CB-01');
      const to = s === 'CLOSED' ? 0 : s === 'TRIPPED' ? -Math.PI / 4 : -Math.PI / 2;
      handle.rotation.z += (to - handle.rotation.z) * Math.min(1, dt * 10);
    });
    c.equip('CB-01', [0.88, 2.2, 0.95], -12.95, 0, 0.42, 0.45);

    // BUS-01: copper bars behind a polycarbonate window
    k.box(m.dark, 1.1, 0.1, 0.78, -11.93, 0, 0.4);
    k.box(m.panel, 1.09, 2.1, 0.08, -11.93, 0.1, 0.04);
    for (const s of [-1, 1]) k.box(m.panel, 0.05, 2.1, 0.8, -11.93 + s * 0.52, 0.1, 0.4);
    for (const [y, h] of [
      [0.1, 0.35],
      [1.85, 0.35],
    ])
      k.box(m.panel, 1.09, h, 0.8, -11.93, y, 0.4);
    k.box(m.glass, 1, 1.4, 0.015, -11.93, 0.45, 0.79);
    ([m.red, m.yellow, m.motorBlue] as const).forEach((mat, i) => {
      const y = 0.72 + i * 0.36;
      k.box(m.copper, 1, 0.11, 0.028, -11.93, y, 0.42);
      k.box(m.copper, 1, 0.11, 0.028, -11.93, y, 0.48);
      k.box(mat, 0.09, 0.118, 0.1, -12.3, y - 0.004, 0.45);
      for (const x of [-12.12, -11.6]) k.rod(m.porcelain, 0.035, [x, y + 0.055, 0.1], [x, y + 0.055, 0.42], 12);
      k.box(m.copper, 0.05, 1.2, 0.02, -11.7 + i * 0.13, 0.5, 0.36);
    });
    k.sign('BUS-01', '400 V 3-phase', 0.42, -11.93, 2.03, 0.805);
    c.flow(
      'power',
      0.04,
      [
        [-12.42, 0.775, 0.45],
        [-11.44, 0.775, 0.45],
      ],
      live('BUS-01'),
    );
    c.flow(
      'power',
      0.04,
      [
        [-12.42, 1.495, 0.45],
        [-11.44, 1.495, 0.45],
      ],
      live('BUS-01'),
    );
    c.equip('BUS-01', [1.05, 2.2, 0.95], -11.93, 0, 0.42, 0.2);

    // ATS-01
    cabinet(c, -10.95, 0.84, 'ATS-01', 'Transfer switch');
    lampLive(c, [-11.1, 1.62, 0.835], (l) => (l.state('ATS-01') === 'UTILITY' ? 'green' : null));
    lampLive(c, [-10.8, 1.62, 0.835], (l) => (l.state('ATS-01') === 'GENERATOR' ? 'amber' : null), 'amber');
    screen(c, 0.42, 0.24, [-10.95, 1.36, 0.833], 0, (g, W, H, l) =>
      rows(g, W, H, 'Source', [
        [
          l.snap?.equipment['ATS-01']?.mode ?? '',
          l.state('ATS-01'),
          l.state('ATS-01') === 'UTILITY' ? '#5ef08a' : '#ffb340',
        ],
      ]),
    );
    c.equip('ATS-01', [0.82, 2.2, 0.95], -10.95, 0, 0.42, 0.45);

    // MCC-01: withdrawable starter drawers
    k.box(m.dark, 2.2, 0.1, 0.78, -9.42, 0, 0.4);
    k.rbox(m.panel, 2.19, 2.1, 0.8, -9.42, 0.1, 0.4, 0.012);
    for (let col = 0; col < 3; col++)
      for (let row = 0; row < 6; row++) {
        const x = -10.15 + col * 0.73,
          y = 0.18 + row * 0.29;
        k.rbox(m.panel, 0.68, 0.265, 0.03, x, y, 0.81, 0.01);
        k.box(m.dark, 0.09, 0.022, 0.03, x - 0.22, y + 0.12, 0.835);
        k.rod(m.red, 0.03, [x - 0.02, y + 0.13, 0.82], [x - 0.02, y + 0.13, 0.85], 14);
        k.box(m.white, 0.1, 0.05, 0.004, x + 0.12, y + 0.17, 0.828);
        k.box(m.greenOff, 0.02, 0.02, 0.01, x + 0.26, y + 0.16, 0.828);
        k.box(m.redOff, 0.02, 0.02, 0.01, x + 0.26, y + 0.1, 0.828);
      }
    k.sign('MCC-01', 'Motor control centre', 0.46, -9.42, 2.07, 0.83);
    for (const [i, id] of ['M-201', 'AG-301', 'P-401'].entries())
      lampLive(
        c,
        [-9.89 + i * 0.73, 1.52, 0.84],
        (l) =>
          !l.on('MCC-01')
            ? null
            : l.state(id) === 'RUNNING'
              ? 'green'
              : ['TRIPPED', 'FAULTED'].includes(l.state(id))
                ? 'red'
                : null,
        'green',
        0.02,
      );
    c.equip('MCC-01', [2.15, 2.2, 0.95], -9.42, 0, 0.42, 0.2);

    // VFD-101
    cabinet(c, -7.87, 0.84, 'VFD-101', 'Conveyor drive', { vents: true });
    screen(c, 0.34, 0.24, [-7.87, 1.5, 0.832], 0, (g, W, H, l) => {
      const st = l.state('VFD-101');
      rows(g, W, H, st, [
        ['Out', `${l.num('VFD101_FOUT').toFixed(1)} Hz`, st === 'FAULTED' ? '#ff6b5e' : undefined],
        ['Ref', `${l.num('VFD101_FREF').toFixed(1)} Hz`, '#8fd0ff'],
      ]);
    });
    lampLive(c, [-7.65, 1.2, 0.835], (l) =>
      l.state('VFD-101') === 'RUNNING' ? 'green' : l.state('VFD-101') === 'FAULTED' ? 'red' : null,
    );
    c.equip('VFD-101', [0.82, 2.2, 0.95], -7.87, 0, 0.42, 0.45);

    // AUX-01: lighting and small power distribution board
    cabinet(c, -7.06, 0.72, 'AUX-01', 'Lighting, HVAC, IT');
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 9; i++)
        k.box(i % 4 ? m.dark : m.white, 0.032, 0.09, 0.02, -7.24 + i * 0.045, 0.9 + r * 0.17, 0.832);
    lampLive(c, [-7.06, 1.55, 0.835], (l) => (l.on('AUX-01') ? 'green' : null));
    c.equip('AUX-01', [0.7, 2.2, 0.95], -7.06, 0, 0.42, 0.2);

    // PLC-01: controller rack behind glass with running I/O lamps
    k.box(m.dark, 0.96, 0.1, 0.78, -6.16, 0, 0.4);
    k.box(m.panelDark, 0.95, 2.1, 0.5, -6.16, 0.1, 0.25);
    for (const s of [-1, 1]) k.box(m.panelDark, 0.06, 2.1, 0.8, -6.16 + s * 0.445, 0.1, 0.4);
    for (const y of [0.1, 2.08]) k.box(m.panelDark, 0.95, 0.12, 0.8, -6.16, y, 0.4);
    k.box(m.glass, 0.84, 1.86, 0.012, -6.16, 0.22, 0.79);
    for (const y of [0.55, 1, 1.45]) {
      k.box(m.galv, 0.8, 0.03, 0.03, -6.16, y - 0.06, 0.52);
      for (let i = 0; i < 9; i++)
        k.rbox(i ? m.panel : m.motorBlue, 0.076, 0.24, 0.14, -6.5 + i * 0.085, y, 0.57, 0.006);
      k.box(m.dark, 0.8, 0.07, 0.1, -6.16, y + 0.29, 0.55);
    }
    const n = 27 * 6;
    const leds = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.011, 0.011, 0.006),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
      n,
    );
    const o = new THREE.Object3D();
    const r = rng(5);
    const blink = Array.from({ length: n }, () => 0.6 + r() * 5);
    for (let i = 0; i < n; i++) {
      const slot = i % 9,
        rack = Math.floor(i / 9) % 3,
        led = Math.floor(i / 27);
      o.position.set(
        -6.52 + slot * 0.085 + (led % 2) * 0.028,
        [0.55, 1, 1.45][rack] + 0.2 - Math.floor(led / 2) * 0.026,
        0.643,
      );
      o.updateMatrix();
      leds.setMatrixAt(i, o.matrix);
      leds.setColorAt(i, new THREE.Color('#0a2a14'));
    }
    c.place(leds, [0, 0, 0]);
    const on = new THREE.Color('#39ff7a'),
      off = new THREE.Color('#0a2a14'),
      bad = new THREE.Color('#ff3b30');
    let next = 0;
    c.frame.push((_, l, t) => {
      if (t < next) return;
      next = t + 0.12;
      const run = l.state('PLC-01') === 'RUN';
      for (let i = 0; i < n; i++)
        leds.setColorAt(i, run ? (Math.sin(t * blink[i] + i) > 0 || !l.moving ? on : off) : i % 9 === 0 ? bad : off);
      leds.instanceColor!.needsUpdate = true;
    });
    k.sign('PLC-01', 'Virtual PLC', 0.42, -6.16, 2.13, 0.81);
    c.equip('PLC-01', [0.93, 2.2, 0.95], -6.16, 0, 0.42, 0.45);

    // Busbar trunking over the line-up
    k.box(m.galv, 7.9, 0.2, 0.34, -9.5, 2.28, 0.35);
    k.box(m.dark, 7.7, 0.02, 0.36, -9.5, 2.37, 0.35);
    c.flow(
      'power',
      0.05,
      [
        [-12.9, 2.5, 0.35],
        [-6.4, 2.5, 0.35],
      ],
      live('BUS-01'),
    );
  });

  // Operator desk with the SCADA screens
  k.at([-9.4, 0.02, -9.1], Math.PI, () => {
    k.contact(3, 1.6, 0, 0.1, 0.006);
    k.rbox(m.wood, 2.4, 0.04, 0.85, 0, 0.72, 0, 0.015);
    for (const x of [-1.1, 1.1]) k.box(m.panelDark, 0.05, 0.72, 0.75, x, 0, 0);
    k.box(m.panelDark, 2.2, 0.4, 0.02, 0, 0.3, -0.36);
    const shows: [string, (l: Live) => [string, string, string?][]][] = [
      [
        'Plant',
        (l) => [
          ['Demand', `${(l.snap?.kpis.demandKw ?? 0).toFixed(0)} kW`],
          ['Rate', `${(l.snap?.kpis.productionRate ?? 0).toFixed(0)} u/h`],
          ['Alarms', String(l.snap?.alarms.filter((a) => a.state.startsWith('ACTIVE')).length ?? 0), '#ffb340'],
        ],
      ],
      [
        'Process',
        (l) => [
          ['T-202', `${l.num('LT202_LEVEL').toFixed(0)} %`],
          ['TK-301', `${l.num('TT301_TEMP').toFixed(1)} °C`],
          ['Air', `${l.num('PT401_PRESS').toFixed(1)} bar`],
        ],
      ],
    ];
    shows.forEach(([title, list], i) => {
      const x = i ? 0.42 : -0.42;
      k.rbox(m.dark, 0.78, 0.47, 0.035, x, 0.9, -0.16, 0.012);
      k.cyl(m.dark, 0.022, 0.2, x, 0.74, -0.2, 10);
      k.cyl(m.dark, 0.12, 0.015, x, 0.76, -0.16, 20);
      screen(c, 0.74, 0.43, [x, 1.135, -0.14], 0, (g, W, H, l) => rows(g, W, H, title, list(l)));
    });
    k.rbox(m.dark, 0.44, 0.02, 0.15, 0, 0.76, 0.18, 0.006);
    // Chair
    k.cyl(m.dark, 0.03, 0.4, 0, 0.08, 0.9, 10);
    k.rbox(m.dark, 0.5, 0.08, 0.48, 0, 0.46, 0.9, 0.03);
    k.rbox(m.dark, 0.46, 0.6, 0.07, 0, 0.62, 1.14, 0.03);
    for (let i = 0; i < 5; i++)
      k.rod(m.dark, 0.02, [0, 0.08, 0.9], [Math.cos(i * 1.257) * 0.3, 0.05, 0.9 + Math.sin(i * 1.257) * 0.3], 6);
  });

  // Cable ladder from the MCC to the line, and the yard trench to the pumps, vessel and cooling plant
  const tray = (pts: V3[]) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
      const L = alongX ? Math.abs(b[0] - a[0]) : Math.abs(b[2] - a[2]);
      const mx = (a[0] + b[0]) / 2,
        mz = (a[2] + b[2]) / 2;
      for (const s of [-0.17, 0.17])
        k.box(m.galv, alongX ? L : 0.02, 0.08, alongX ? 0.02 : L, mx + (alongX ? 0 : s), a[1], mz + (alongX ? s : 0));
      for (let d = 0.15; d < L; d += 0.3)
        k.box(
          m.galv,
          alongX ? 0.03 : 0.34,
          0.015,
          alongX ? 0.34 : 0.03,
          alongX ? Math.min(a[0], b[0]) + d : mx,
          a[1],
          alongX ? mz : Math.min(a[2], b[2]) + d,
        );
      for (let j = 0; j < 5; j++)
        k.box(
          m.cable,
          alongX ? L : 0.035,
          0.035,
          alongX ? 0.035 : L,
          mx + (alongX ? 0 : -0.1 + j * 0.05),
          a[1] + 0.015,
          mz + (alongX ? -0.1 + j * 0.05 : 0),
        );
    }
  };
  tray([
    [-7.87, 3.25, -14],
    [-7.87, 3.25, -7.1],
  ]);
  tray([
    [-8, 3.25, -7.1],
    [-1.35, 3.25, -7.1],
  ]);
  k.box(m.galv, 0.28, 0.9, 0.12, -7.87, 2.4, -14.1);
  const drive: V3[] = [
    [-7.87, 2.3, -14],
    [-7.87, 3.34, -14],
    [-7.87, 3.34, -7.1],
    [-1.35, 3.34, -7.1],
    [-1.35, 0.95, -7.1],
  ];
  k.rod(m.cable, 0.028, [-1.35, 0.75, -7.1], [-1.35, 3.27, -7.1], 10);
  c.flow('power', 0.04, drive, (l) =>
    l.anim('VFD-101', 'speed') > 0.02 && l.on('VFD-101') ? l.anim('VFD-101', 'speed') : 0,
  );

  const trench = (pts: [number, number][]) => {
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
      const L = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      const n = Math.round(L / 0.9);
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        const s = L / n - 0.02;
        k.box(
          m.panelDark,
          alongX ? s : 0.44,
          0.025,
          alongX ? 0.44 : s,
          a[0] + (b[0] - a[0]) * t,
          0.004,
          a[1] + (b[1] - a[1]) * t,
        );
      }
    }
  };
  trench([
    [-9.4, -13.5],
    [-9.4, 0.8],
    [17, 0.8],
  ]);
  trench([
    [-3, 0.8],
    [-3, 7.4],
  ]);
  trench([
    [12, 0.8],
    [12, 3.6],
  ]);
  trench([
    [17, 0.8],
    [17, -4.7],
    [20.2, -4.7],
  ]);
  const y = 0.03;
  c.flow(
    'power',
    0.035,
    [
      [-9.4, y, -13],
      [-9.4, y, 0.8],
      [-3, y, 0.8],
      [-3, y, 7.4],
    ],
    live('M-201'),
  );
  c.flow(
    'power',
    0.035,
    [
      [-3, y, 0.8],
      [12, y, 0.8],
      [12, y, 3.6],
    ],
    (l) => (l.on('H-301') || l.on('AG-301') ? 1 : 0),
  );
  c.flow(
    'power',
    0.035,
    [
      [12, y, 0.8],
      [17, y, 0.8],
      [17, y, -4.7],
      [20.2, y, -4.7],
    ],
    (l) => (l.on('P-401') || l.on('CT-401') ? 1 : 0),
  );

  // Standby cable from the generator house to ATS-01
  trench([
    [-18.9, 3.4],
    [-15.2, 3.4],
    [-15.2, -10.2],
    [-10.95, -10.2],
    [-10.95, -13.4],
  ]);
  c.flow(
    'gen',
    0.035,
    [
      [-18.9, y, 3.4],
      [-15.2, y, 3.4],
      [-15.2, y, -10.2],
      [-10.95, y, -10.2],
      [-10.95, y, -13.4],
    ],
    (l) => (l.state('ATS-01') === 'GENERATOR' && l.on('G-01') ? 1 : 0),
  );
}
