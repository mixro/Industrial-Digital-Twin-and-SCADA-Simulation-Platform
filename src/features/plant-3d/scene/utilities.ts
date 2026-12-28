import * as THREE from 'three';
import type { BuildContext, Live } from './context';
import type { V3 } from './kit';
import { VESSEL } from './thermal';
import { lampLive, pumpSet, rows, screen, transmitter } from './machines';

/** Standby generator, compressed air and the cooling water loop. */
export function buildUtilities(c: BuildContext) {
  buildGenerator(c);
  buildAir(c);
  buildCooling(c);
}

const genRuns = (l: Live) =>
  ['RUNNING', 'COOLDOWN', 'RAMPING'].includes(l.state('G-01'))
    ? 0.55 + 0.45 * Math.min(1, l.num('G01_LOAD') / 60)
    : l.state('G-01') === 'CRANKING'
      ? 0.3
      : 0;

function buildGenerator(c: BuildContext) {
  const { kit: k, mats: m } = c;
  k.at([-22.4, 0, 3.4], 0, () => {
    k.contact(8.2, 4.4, 0, 0);
    k.box(m.concrete, 6.8, 0.22, 3.2, 0, 0, 0);
    k.box(m.dark, 5.9, 0.3, 2.1, 0, 0.22, 0); // base fuel tank
    // Acoustic canopy, open on the front so the engine is visible
    k.box(m.genGreen, 5.8, 2.1, 0.06, 0, 0.52, -1.05);
    k.box(m.genGreen, 5.9, 0.08, 2.25, 0, 2.6, 0);
    k.box(m.genGreen, 1.5, 2.1, 0.06, -2.15, 0.52, 1.05);
    k.box(m.genGreen, 1.1, 2.1, 0.06, 2.35, 0.52, 1.05);
    for (const x of [-2.9, -1.4, 1.8, 2.9])
      for (const z of [-1.05, 1.05]) k.box(m.genGreen, 0.09, 2.1, 0.09, x, 0.52, z);
    k.box(m.genGreen, 3.2, 0.25, 0.06, 0.2, 2.37, 1.05);
    // Doors folded open
    for (const [x, s] of [
      [-1.4, 1],
      [1.8, -1],
    ] as const)
      k.box(m.genGreen, 0.05, 1.8, 0.95, x + s * 0.03, 0.55, 1.55);
    // Intake louvres and radiator discharge
    for (let i = 0; i < 14; i++) k.box(m.dark, 0.06, 0.05, 1.8, -2.92, 0.65 + i * 0.135, 0, 0, 0, 0.6);
    k.box(m.dark, 0.05, 1.9, 1.9, 2.72, 0.6, 0);
    for (let i = 0; i < 16; i++) k.box(m.galv, 0.02, 1.85, 0.025, 2.94, 0.62, -0.92 + i * 0.122);
    // Engine block, rocker covers, turbo, filters
    k.box(m.steel, 4.4, 0.16, 0.8, 0, 0.52, 0);
    k.rbox(m.yellow, 1.55, 0.72, 0.62, 0.55, 0.72, 0, 0.05);
    k.rbox(m.yellow, 1.35, 0.18, 0.4, 0.55, 1.44, 0, 0.04);
    for (let i = 0; i < 6; i++) {
      k.rbox(m.dark, 0.16, 0.09, 0.3, 0 + i * 0.22, 1.62, 0, 0.02);
      k.rod(m.stainless, 0.045, [i * 0.22, 1.38, 0.28], [i * 0.22, 1.38, 0.42], 12);
    }
    k.rod(m.steel, 0.075, [-0.05, 1.38, 0.44], [1.2, 1.38, 0.44], 16);
    k.torus(m.steel, 0.12, 0.07, 0.55, 1.62, 0.46, 'x', 24);
    k.rod(m.panel, 0.17, [-0.2, 1.9, 0.25], [0.45, 1.9, 0.25], 28); // air filter
    for (const x of [0.2, 0.42]) k.cyl(m.white, 0.06, 0.24, x, 0.88, 0.38, 16);
    k.rod(m.copper, 0.014, [0.42, 1.12, 0.38], [0.9, 1.3, 0.38], 6);
    // Alternator
    k.rod(m.genGreen, 0.37, [-1.55, 1.05, 0], [-0.4, 1.05, 0], 36);
    k.rod(m.genGreen, 0.41, [-0.42, 1.05, 0], [-0.25, 1.05, 0], 36);
    k.rbox(m.panel, 0.7, 0.32, 0.5, -1, 1.42, 0, 0.03);
    for (let i = 0; i < 9; i++) k.box(m.dark, 0.03, 0.22, 0.01, -1.35 + i * 0.09, 0.98, 0.372);
    // Radiator and fan
    k.box(m.dark, 0.14, 1.5, 1.5, 2.3, 0.7, 0);
    const fan = c.part([1.72, 1.42, 0], (p) => {
      p.rod(m.dark, 0.09, [-0.06, 0, 0], [0.06, 0, 0], 18);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        p.geo(
          i ? m.red : m.yellow,
          new THREE.BoxGeometry(0.02, 0.5, 0.17),
          new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().makeRotationY(0.6).setPosition(0, 0.33, 0)),
        );
      }
    });
    c.spin(fan, 'x', 'G-01', 2.6);
    // Exhaust with silencer on the roof
    k.pipe(
      m.steel,
      0.075,
      [
        [0.55, 1.7, 0.46],
        [0.55, 2.95, 0.46],
        [-0.3, 2.95, 0.46],
      ],
      { flanges: false },
    );
    k.rod(m.steel, 0.2, [-0.3, 2.95, 0.46], [-1.6, 2.95, 0.46], 28);
    for (const x of [-0.6, -1.3]) k.box(m.steel, 0.05, 0.12, 0.35, x, 2.66, 0.46);
    k.pipe(
      m.steel,
      0.085,
      [
        [-1.6, 2.95, 0.46],
        [-1.95, 2.95, 0.46],
        [-1.95, 4.1, 0.46],
      ],
      { flanges: false },
    );
    k.box(m.steel, 0.2, 0.012, 0.2, -1.92, 4.16, 0.46, 0, 0, 0.5);
    c.puffs(
      [-1.95, 4.15, 0.46],
      {
        count: 90,
        color: '#4b4a48',
        size: [0.16, 1.7],
        opacity: 0.55,
        life: 3.4,
        velocity: [0.45, 1.5, 0.05],
        spread: 0.16,
      },
      genRuns,
    );
    // Local controller
    k.rbox(m.panel, 0.55, 0.75, 0.22, -2.15, 1.3, 1.12, 0.02);
    screen(c, 0.42, 0.28, [-2.15, 1.78, 1.236], 0, (g, W, H, l) =>
      rows(g, W, H, l.state('G-01'), [
        ['Load', `${l.num('G01_KW').toFixed(0)} kW`],
        ['Fuel', `${l.num('G01_FUEL').toFixed(0)} %`, '#ffd27a'],
      ]),
    );
    lampLive(c, [-2.28, 1.46, 1.235], (l) =>
      ['RUNNING', 'COOLDOWN'].includes(l.state('G-01'))
        ? 'green'
        : ['FAILED', 'FAULTED', 'TRIPPED'].includes(l.state('G-01'))
          ? 'red'
          : null,
    );
    k.rod(m.red, 0.04, [-2.05, 1.44, 1.23], [-2.05, 1.44, 1.27], 16);
    k.sign('G-01', '150 kVA standby', 0.75, 2.35, 1.85, 1.085);
    k.sign('CAUTION', 'Starts automatically', 0.6, 2.35, 1.3, 1.085, 0, 'danger');
    c.beacon('G-01', 2.5, 2.68, 0.8);
    c.equip('G-01', [5.9, 2.7, 2.4], 0, 0.2, 0, 0.3);
    // The running engine shakes slightly and warms the air above the radiator
    c.puffs(
      [3.4, 1.6, 0],
      { count: 14, color: '#e9ecec', size: [0.5, 1.6], opacity: 0.05, life: 1.6, velocity: [1.1, 0.4, 0], spread: 0.3 },
      genRuns,
    );
  });
}

function buildAir(c: BuildContext) {
  const { kit: k, mats: m } = c;
  // C-401 screw compressor package
  k.at([11.9, 0.02, -13.1], 0, () => {
    k.contact(2.9, 2.3, 0, 0, 0.008);
    k.box(m.dark, 2, 0.12, 1.2, 0, 0, 0);
    k.rbox(m.white, 2, 1.5, 1.2, 0, 0.12, 0, 0.04);
    k.box(m.pumpBlue, 2.01, 0.22, 1.21, 0, 1.18, 0);
    for (const x of [-0.5, 0.17]) k.rbox(m.white, 0.62, 0.98, 0.02, x, 0.18, 0.605, 0.008);
    k.rbox(m.dark, 0.5, 0.75, 0.02, 0.72, 0.3, 0.605, 0.008);
    for (let i = 0; i < 9; i++) k.box(m.galv, 0.44, 0.02, 0.02, 0.72, 0.36 + i * 0.075, 0.618);
    screen(c, 0.36, 0.17, [-0.5, 1.29, 0.612], 0, (g, W, H, l) =>
      rows(
        g,
        W,
        H,
        l.state('C-401') === 'RUNNING' ? (l.anim('C-401', 'speed') === 1 ? 'LOADED' : 'UNLOADED') : l.state('C-401'),
        [['Air', `${l.num('PT401_PRESS').toFixed(2)} bar`]],
      ),
    );
    k.sign('C-401', 'Air compressor', 0.4, 0.17, 1.02, 0.62);
    // Cooler fan in the roof
    k.cyl(m.dark, 0.36, 0.03, 0.4, 1.61, 0, 32);
    k.torus(m.galv, 0.37, 0.025, 0.4, 1.65, 0, 'y', 32);
    const fan = c.part([0.4, 1.66, 0], (p) => {
      p.cyl(m.panelDark, 0.07, 0.05, 0, 0, 0, 16);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        p.box(m.galv, 0.27, 0.012, 0.1, Math.cos(a) * 0.19, 0.02, -Math.sin(a) * 0.19, a, 0.45);
      }
    });
    c.spin(fan, 'y', 'C-401', 2);
    for (const R of [0.12, 0.24]) k.torus(m.galv, R, 0.006, 0.4, 1.74, 0, 'y', 28);
    c.beacon('C-401', -0.85, 1.62, 0.4);
    c.equip('C-401', [2.05, 1.75, 1.25], 0, 0, 0, 0.3);
  });

  // R-401 vertical receiver
  const rx = 9.5,
    rz = -13.2;
  k.contact(1.9, 1.9, rx, rz, 0.026);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    k.box(m.pumpBlue, 0.1, 0.55, 0.05, rx + Math.sin(a) * 0.42, 0.02, rz + Math.cos(a) * 0.42, a);
  }
  k.cyl(m.pumpBlue, 0.5, 1.75, rx, 0.5, rz, 48);
  k.dome(m.pumpBlue, 0.5, 0.22, rx, 0.5, rz, -1, 48);
  k.dome(m.pumpBlue, 0.5, 0.22, rx, 2.25, rz, 1, 48);
  for (const y of [0.51, 2.24]) k.torus(m.pumpBlue, 0.502, 0.012, rx, y, rz, 'y', 48);
  k.sign('R-401', '1 m³ 10 bar g', 0.44, rx, 1.05, rz + 0.507);
  // Pressure gauge with a live needle
  k.rod(m.stainless, 0.17, [rx, 1.6, rz + 0.48], [rx, 1.6, rz + 0.56], 32);
  k.rod(m.white, 0.15, [rx, 1.6, rz + 0.56], [rx, 1.6, rz + 0.564], 32);
  for (let i = 0; i <= 10; i++) {
    const a = 2.356 - (i / 10) * 4.712 + Math.PI / 2;
    k.box(
      i > 8 ? m.red : m.dark,
      0.012,
      0.026,
      0.003,
      rx + Math.cos(a) * 0.125,
      1.587 + Math.sin(a) * 0.125,
      rz + 0.566,
      0,
      0,
      a - Math.PI / 2,
    );
  }
  const needle = c.part([rx, 1.6, rz + 0.572], (p) => p.box(m.red, 0.011, 0.12, 0.004, 0, -0.015, 0));
  c.frame.push((_, l) => {
    needle.rotation.z = 2.356 - l.anim('R-401', 'level') * 4.712;
  });
  k.cyl(m.copper, 0.03, 0.14, rx + 0.2, 2.42, rz, 12); // relief valve
  c.equip('R-401', [1.05, 2.5, 1.05], rx, 0, rz, 0.3);

  const charge: V3[] = [
    [10.9, 1.15, -13.5],
    [10.45, 1.15, -13.5],
    [10, 1.15, -13.5],
  ];
  k.pipe(m.airPipe, 0.04, charge);
  c.flow('air', 0.04, charge, (l) => (l.state('C-401') === 'RUNNING' && l.anim('C-401', 'speed') === 1 ? 1 : 0));
  // Instrument air to the diverter
  const air: V3[] = [
    [rx, 2.46, rz],
    [rx, 3.7, rz],
    [rx, 3.7, -9.1],
    [4.5, 3.7, -9.1],
    [4.5, 1.33, -9.1],
  ];
  k.pipe(m.airPipe, 0.032, air, { flanges: false, bend: 0.1 });
  for (const x of [5.5, 7.5]) k.rod(m.galv, 0.01, [x, 3.7, -9.1], [x, 6.6, -9.1], 6);
  c.flow('air', 0.032, air, (l) => (l.num('PT401_PRESS') > 0.5 ? 0.4 : 0));
  // Air leak fault: a hissing jet at the overhead line
  c.puffs(
    [7.2, 3.66, -9.1],
    {
      count: 40,
      color: '#ffffff',
      size: [0.05, 0.5],
      opacity: 0.5,
      life: 0.5,
      velocity: [0.3, -1.6, 0.8],
      spread: 0.25,
    },
    (l) => (l.fault('R-401', 'AIR_LEAK') || l.fault('C-401', 'AIR_LEAK') ? 1 : 0),
  );
}

function buildCooling(c: BuildContext) {
  const { kit: k, mats: m } = c;
  const T = { x: 21, z: -10 };
  const W = 3.4;
  // CT-401 induced-draught tower
  k.at([T.x, 0, T.z], 0, () => {
    k.contact(5.4, 5.4, 0, 0);
    k.box(m.concrete, W + 0.5, 0.2, W + 0.5, 0, 0, 0);
    for (const s of [-1, 1]) {
      k.box(m.concrete, W + 0.2, 0.75, 0.16, 0, 0.2, s * (W / 2));
      k.box(m.concrete, 0.16, 0.75, W + 0.2, s * (W / 2), 0.2, 0);
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) k.box(m.galv, 0.13, 4, 0.13, sx * (W / 2 - 0.08), 0.6, sz * (W / 2 - 0.08));
    // Air inlet louvres
    for (let i = 0; i < 9; i++) {
      const y = 1.08 + i * 0.16;
      for (const s of [-1, 1]) {
        k.box(m.galv, W - 0.25, 0.02, 0.2, 0, y, s * (W / 2 - 0.04), 0, s * 0.7);
        k.box(m.galv, 0.2, 0.02, W - 0.25, s * (W / 2 - 0.04), y, 0, 0, 0, -s * 0.7);
      }
    }
    for (let i = 0; i < 12; i++) k.box(m.dark, 0.05, 1.3, W - 0.5, -W / 2 + 0.35 + i * 0.245, 1.1, 0); // fill
    for (const s of [-1, 1]) {
      k.box(m.cladding, W, 1.9, 0.06, 0, 2.65, s * (W / 2));
      k.box(m.cladding, 0.06, 1.9, W, s * (W / 2), 2.65, 0);
    }
    k.box(m.galv, W + 0.1, 0.08, W + 0.1, 0, 4.55, 0);
    // Fan stack and fan
    k.geo(
      m.panelDark,
      new THREE.CylinderGeometry(1.22, 1.32, 0.75, 48, 1, true),
      new THREE.Matrix4().setPosition(0, 5, 0),
    );
    const inside = new THREE.CylinderGeometry(1.2, 1.3, 0.75, 48, 1, true);
    inside.scale(-1, 1, 1);
    k.geo(m.panelDark, inside, new THREE.Matrix4().setPosition(0, 5, 0));
    k.torus(m.galv, 1.22, 0.03, 0, 5.38, 0, 'y', 48);
    k.cyl(m.dark, 1.2, 0.02, 0, 4.64, 0, 40);
    for (const R of [0.4, 0.8]) k.torus(m.galv, R, 0.01, 0, 5.36, 0, 'y', 40);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      k.rod(
        m.galv,
        0.01,
        [Math.cos(a) * 1.22, 5.36, Math.sin(a) * 1.22],
        [-Math.cos(a) * 1.22, 5.36, -Math.sin(a) * 1.22],
        6,
      );
    }
    const fan = c.part([0, 5.05, 0], (p) => {
      p.cyl(m.dark, 0.17, 0.16, 0, -0.08, 0, 24);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        p.box(i ? m.white : m.yellow, 0.98, 0.025, 0.24, Math.cos(a) * 0.62, 0, -Math.sin(a) * 0.62, a, 0.35);
      }
    });
    c.spin(fan, 'y', 'CT-401', 1.3);
    k.at([W / 2 + 0.25, 0, 0.6], Math.PI / 2, () => k.ladder(0, 0, 4.6, true));
    k.handrail([
      [-W / 2, 4.62, W / 2],
      [W / 2, 4.62, W / 2],
      [W / 2, 4.62, -W / 2],
      [-W / 2, 4.62, -W / 2],
      [-W / 2, 4.62, W / 2],
    ]);
    k.sign('CT-401', 'Cooling tower', 1.3, 0, 3.7, W / 2 + 0.05);
    c.beacon('CT-401', -W / 2 + 0.15, 4.62, W / 2 - 0.25);
    c.equip('CT-401', [W, 5.4, W], 0, 0.1, 0, 0.4);
    // Vapour plume and falling water behind the louvres
    c.puffs(
      [0, 5.5, 0],
      {
        count: 110,
        color: '#f5f8f9',
        size: [1.1, 3.6],
        opacity: 0.3,
        life: 5.5,
        velocity: [0.55, 1.35, 0.12],
        spread: 0.55,
      },
      (l) => l.anim('P-401', 'flow') * (0.18 + 0.82 * l.anim('CT-401', 'speed')),
    );
    for (const s of [-1, 1])
      c.puffs(
        [s * 0.8, 1.1, W / 2 - 0.15],
        {
          count: 50,
          color: '#cfe6f2',
          size: [0.04, 0.09],
          opacity: 0.6,
          life: 0.45,
          velocity: [0, -0.6, 0],
          spread: 0.9,
          gravity: 6,
        },
        (l) => l.anim('P-401', 'flow'),
      );
  });

  // P-401 pump set, suction from the basin
  const P = { x: 21, z: -5.6 };
  let disch: V3 = [0, 0, 0];
  let suct: V3 = [0, 0, 0];
  k.at([P.x, 0, P.z], 0, () => {
    const p = pumpSet(c, 'P-401', m.green, m.green);
    suct = p.suction;
    disch = p.discharge;
    k.sign('P-401', 'Cooling water pump', 0.42, 0, 0.12, 1.656);
    c.beacon('P-401', 0.42, 0.2, 1.55);
    c.equip('P-401', [0.85, 1.15, 2.1], 0, 0.1, 0.5, 0.15);
  });
  const r = 0.085;
  const suction: V3[] = [
    [P.x, suct[1], T.z + W / 2],
    [P.x, suct[1], P.z + suct[2]],
  ];
  k.pipe(m.coolSupply, r * 1.15, suction);
  c.flow('cooling', r * 1.15, suction, (l) => l.anim('P-401', 'flow'));

  const jr = VESSEL.r + 0.13;
  const dx = P.x + disch[0];
  const yS = 2.15;
  const yV = 1.35;
  const supply: V3[] = [
    [dx, disch[1], P.z],
    [dx, yS, P.z],
    [dx, yS, VESSEL.z],
    [18.6, yS, VESSEL.z],
    [18.6, yV, VESSEL.z],
    [VESSEL.x + jr, yV, VESSEL.z],
  ];
  k.pipe(m.coolSupply, r, supply);
  transmitter(c, 19.8, yS, VESSEL.z, 'mag', r); // FT-401
  k.sign('FT-401', '', 0.17, 19.8, yS + 0.51, VESSEL.z + 0.06);
  c.flow('cooling', r, supply, (l) => l.anim('TCV-301', 'flow'));

  const xR = 19.9;
  const yR = 3.05;
  const back: V3[] = [
    [VESSEL.x + jr, 2.6, VESSEL.z - 0.3],
    [16.6, 2.6, VESSEL.z - 0.3],
    [16.6, yR, VESSEL.z - 0.3],
    [xR, yR, VESSEL.z - 0.3],
    [xR, yR, T.z + W / 2 + 0.03],
  ];
  k.pipe(m.coolReturn, r, back);
  c.flow('return', r, back, (l) => l.anim('TCV-301', 'flow'));

  // Pipe rack carrying both lines
  for (const z of [-2.6, 0.9, 4]) {
    for (const x of [19.4, 21.7]) {
      k.box(m.concrete, 0.36, 0.1, 0.36, x, 0, z);
      k.beam(m.steel, [x, 0.1, z], [x, yR + 0.25, z], 0.14, 0.12);
    }
    k.beam(m.steel, [19.4, yR - r - 0.08, z], [21.7, yR - r - 0.08, z], 0.14, 0.1);
    k.beam(m.steel, [19.4, yS - r - 0.08, z], [21.7, yS - r - 0.08, z], 0.14, 0.1);
  }
  k.support(18.05, yV, VESSEL.z, r);

  // Branch to the compressor aftercooler through the side wall
  const branch: V3[] = [
    [dx, yS, -3.6],
    [16.2, yS, -3.6],
    [16.2, yS, -13.4],
    [12.9, yS, -13.4],
    [12.9, 1.2, -13.4],
  ];
  k.pipe(m.coolSupply, 0.05, branch, { flanges: false });
  const ret: V3[] = [
    [12.9, 0.8, -12.9],
    [15.3, 0.8, -12.9],
    [15.3, 0.8, -10.6],
    [T.x - W / 2, 0.8, -10.6],
  ];
  k.pipe(m.coolReturn, 0.05, ret, { flanges: false });
  for (const z of [-6.5, -10]) k.support(16.2, yS, z, 0.05);
  const load = (l: Live) =>
    l.state('C-401') === 'RUNNING' && l.anim('C-401', 'speed') === 1 ? l.anim('P-401', 'flow') * 0.6 : 0;
  c.flow('cooling', 0.05, branch, load);
  c.flow('return', 0.05, ret, load);
}
