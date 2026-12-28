import * as THREE from 'three';
import type { BuildContext, Live } from './context';
import type { V3 } from './kit';

/** Reusable machines: motor, centrifugal pump set, control valve, cabinet, cut-away tank and live screens. */

/** Foot-mounted induction motor. Axis along +x, shaft end at +x, feet on y = 0. */
export function motor(c: BuildContext, id: string, mat: THREE.Material, s = 1, coupling = true) {
  const { kit: k, mats: m } = c;
  const h = 0.3 * s;
  const r = 0.2 * s;
  const L = 0.62 * s;
  k.rod(mat, r, [-L / 2, h, 0], [L / 2, h, 0], 32);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    if (Math.sin(a) < -0.8) continue;
    const g = new THREE.BoxGeometry(L * 0.94, 0.045 * s, 0.011 * s);
    k.geo(
      mat,
      g,
      new THREE.Matrix4()
        .makeRotationX(a)
        .multiply(new THREE.Matrix4().setPosition(0, r + 0.02 * s, 0))
        .premultiply(new THREE.Matrix4().setPosition(0, h, 0)),
    );
  }
  for (const e of [-1, 1]) {
    k.rod(mat, r * 1.12, [(e * L) / 2, h, 0], [e * (L / 2 + 0.05 * s), h, 0], 32);
    k.box(mat, 0.09 * s, 0.05 * s, 0.46 * s, e * L * 0.36, 0, 0);
    k.box(mat, 0.05 * s, h - r * 0.7, 0.3 * s, e * L * 0.36, 0.02, 0);
    for (const z of [-0.2, 0.2]) k.cyl(m.galv, 0.014 * s, 0.09 * s, e * L * 0.36, 0, z * s, 6);
  }
  // Fan cowl with a grille, bearing cap and terminal box.
  k.rod(mat, r * 1.12, [-L / 2 - 0.05 * s, h, 0], [-L / 2 - 0.22 * s, h, 0], 32, r * 1.04);
  k.rod(m.dark, r * 0.86, [-L / 2 - 0.2 * s, h, 0], [-L / 2 - 0.224 * s, h, 0], 28);
  for (const R of [0.32, 0.55, 0.78]) k.torus(m.galv, r * R, 0.005 * s, -L / 2 - 0.23 * s, h, 0, 'x', 24);
  k.rod(mat, r * 0.5, [L / 2 + 0.05 * s, h, 0], [L / 2 + 0.09 * s, h, 0], 20);
  k.rbox(mat, 0.24 * s, 0.13 * s, 0.2 * s, -0.02, h + r * 0.95, 0, 0.015);
  k.box(m.stainless, 0.12 * s, 0.07 * s, 0.004, 0.1 * s, h + 0.02, r + 0.045 * s);
  k.rod(m.cable, 0.018 * s, [0, h + r + 0.06 * s, -0.1 * s], [0, h + r + 0.06 * s, -0.24 * s], 8);
  // Rotating shaft with a two-tone coupling, so rotation is visible.
  const rot = c.part([L / 2 + 0.09 * s, h, 0], (p) => {
    p.rod(m.stainless, 0.032 * s, [0, 0, 0], [0.2 * s, 0, 0], 16);
    if (coupling) {
      p.rod(m.brushed, 0.085 * s, [0.05 * s, 0, 0], [0.1 * s, 0, 0], 24);
      p.rod(m.brushed, 0.085 * s, [0.12 * s, 0, 0], [0.17 * s, 0, 0], 24);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        p.box(
          i % 2 ? m.red : m.yellow,
          0.13 * s,
          0.03 * s,
          0.03 * s,
          0.11 * s,
          Math.cos(a) * 0.08 * s - 0.015 * s,
          Math.sin(a) * 0.08 * s,
        );
      }
    } else p.box(m.yellow, 0.12 * s, 0.012 * s, 0.02 * s, 0.08 * s, 0.028 * s, 0);
  });
  c.spin(rot, 'x', id, 2.2);
}

/**
 * End-suction pump set on a grouted baseplate. Suction flange faces -z, discharge faces up,
 * motor towards +z. Returns the two connection points in local coordinates.
 */
export function pumpSet(
  c: BuildContext,
  speedId: string,
  pumpMat: THREE.Material,
  motorMat: THREE.Material,
): { suction: V3; discharge: V3 } {
  const { kit: k, mats: m } = c;
  k.contact(1.7, 3, 0, 0.45);
  k.box(m.concrete, 1, 0.16, 2.3, 0, 0, 0.5);
  k.box(m.steel, 0.72, 0.09, 2.05, 0, 0.16, 0.5);
  k.at([0, 0.25, 0], 0, () => {
    // Volute casing with a tangential discharge.
    k.torus(pumpMat, 0.2, 0.115, 0, 0.42, 0, 'z', 40);
    k.rod(pumpMat, 0.24, [0, 0.42, -0.09], [0, 0.42, 0.1], 36);
    k.rod(pumpMat, 0.115, [0.15, 0.42, 0], [0.15, 0.8, 0], 24, 0.095);
    k.rod(pumpMat, 0.105, [0, 0.42, -0.08], [0, 0.42, -0.32], 24);
    k.flange(pumpMat, 0.095, [0, 0.42, -0.32], new THREE.Vector3(0, 0, 1));
    k.flange(pumpMat, 0.09, [0.15, 0.8, 0], new THREE.Vector3(0, 1, 0));
    k.box(pumpMat, 0.34, 0.24, 0.07, 0, 0, 0.02);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      k.rod(
        m.galv,
        0.012,
        [Math.cos(a) * 0.215, 0.42 + Math.sin(a) * 0.215, 0.09],
        [Math.cos(a) * 0.215, 0.42 + Math.sin(a) * 0.215, 0.125],
        6,
      );
    }
    // Bearing housing.
    k.rod(pumpMat, 0.12, [0, 0.42, 0.1], [0, 0.42, 0.2], 24, 0.09);
    k.rod(pumpMat, 0.09, [0, 0.42, 0.2], [0, 0.42, 0.46], 24);
    k.box(pumpMat, 0.14, 0.34, 0.08, 0, 0, 0.36);
    k.rod(m.stainless, 0.03, [0, 0.42, 0.46], [0, 0.42, 0.54], 12);
    k.at([0, 0.12, 1.08], Math.PI / 2, () => motor(c, speedId, motorMat, 1));
    k.box(m.steel, 0.5, 0.12, 0.62, 0, 0, 1.08);
    // Mesh coupling guard, open at the front so the coupling can be seen turning.
    for (const x of [-0.15, 0.15]) k.box(m.yellow, 0.012, 0.3, 0.26, x, 0.02, 0.62);
  });
  return { suction: [0, 0.67, -0.34], discharge: [0.15, 1.07, 0] };
}

/** Pneumatic globe control valve on a horizontal pipe along x at height y. The stem follows the live position. */
export function controlValve(c: BuildContext, id: string, r: number, x: number, y: number, z: number, onOff = false) {
  const { kit: k, mats: m } = c;
  const X = new THREE.Vector3(1, 0, 0);
  k.ball(m.steel, r * 1.9, x, y, z, 24);
  k.rod(m.steel, r * 1.25, [x - r * 3.2, y, z], [x + r * 3.2, y, z], 20);
  k.flange(m.steel, r, [x - r * 3.4, y, z], X);
  k.flange(m.steel, r, [x + r * 3.4, y, z], X);
  k.cyl(m.steel, r * 0.95, r * 2.2, x, y + r, z, 20);
  k.cyl(m.steel, r * 1.4, 0.03, x, y + r * 2.6, z, 20);
  for (const s of [-1, 1])
    k.rod(m.steel, 0.016, [x + s * r * 0.95, y + r * 2.6, z], [x + s * r * 0.95, y + r * 2.6 + 0.3, z], 8);
  const top = y + r * 2.6 + 0.3;
  if (onOff) {
    // Quarter-turn actuator with a position beacon on top.
    k.rbox(m.red, 0.42, 0.17, 0.17, x, top, z, 0.03);
    for (const s of [-1, 1]) k.rod(m.red, 0.09, [x + s * 0.18, top + 0.085, z], [x + s * 0.27, top + 0.085, z], 20);
    k.cyl(m.dark, 0.06, 0.04, x, top + 0.17, z, 16);
  } else {
    k.cyl(m.yellow, 0.05, 0.05, x, top, z, 16);
    k.dome(m.yellow, 0.22, 0.09, x, top + 0.1, z, -1);
    k.cyl(m.yellow, 0.235, 0.02, x, top + 0.095, z, 32);
    k.dome(m.yellow, 0.22, 0.11, x, top + 0.115, z, 1);
    k.rbox(m.dark, 0.13, 0.18, 0.1, x + r + 0.12, top - 0.2, z + 0.06, 0.02); // positioner
    k.rod(m.airPipe, 0.008, [x + r + 0.12, top - 0.02, z + 0.06], [x + 0.1, top + 0.2, z + 0.02], 6);
  }
  const ind = c.part([x, onOff ? top + 0.21 : top - 0.24, z], (p) => {
    if (onOff) {
      p.cyl(m.yellow, 0.05, 0.05, 0, 0, 0, 16);
      p.box(m.dark, 0.1, 0.012, 0.02, 0, 0.05, 0);
    } else {
      p.cyl(m.stainless, 0.012, 0.2, 0, 0, 0, 10);
      p.cyl(m.red, 0.045, 0.018, 0, 0.08, 0, 18);
    }
  });
  let shown = 0;
  c.frame.push((dt, live) => {
    shown += (live.anim(id, 'position') - shown) * Math.min(1, dt * 4);
    if (onOff) ind.rotation.y = (1 - shown) * (Math.PI / 2);
    else ind.position.y = shown * 0.1;
  });
}

/** Pipe-mounted transmitter with a round head. */
export function transmitter(c: BuildContext, x: number, y: number, z: number, onPipe: 'gauge' | 'mag', r: number) {
  const { kit: k, mats: m } = c;
  if (onPipe === 'mag') {
    k.rod(m.pumpBlue, r * 1.75, [x - 0.17, y, z], [x + 0.17, y, z], 28);
    for (const s of [-1, 1]) k.flange(m.pumpBlue, r, [x + s * 0.21, y, z], new THREE.Vector3(1, 0, 0));
    k.cyl(m.pumpBlue, 0.035, 0.12, x, y + r * 1.7, z, 12);
  } else k.cyl(m.stainless, 0.016, 0.2, x, y + r * 0.8, z, 10);
  const top = y + (onPipe === 'mag' ? r * 1.7 + 0.18 : r * 0.8 + 0.26);
  k.rod(m.pumpBlue, 0.085, [x, top, z - 0.07], [x, top, z + 0.07], 24);
  k.rod(m.stainless, 0.07, [x, top, z + 0.07], [x, top, z + 0.078], 24);
  k.rod(m.window, 0.055, [x, top, z + 0.078], [x, top, z + 0.082], 20);
}

/** Free-standing electrical cubicle, back at z = 0, front at z = 0.8. */
export function cabinet(
  c: BuildContext,
  x: number,
  w: number,
  title: string,
  sub: string,
  opts: { h?: number; doors?: number; vents?: boolean; mat?: THREE.Material } = {},
) {
  const { kit: k, mats: m } = c;
  const h = opts.h ?? 2.1;
  k.box(m.dark, w, 0.1, 0.78, x, 0, 0.4);
  k.rbox(opts.mat ?? m.panel, w - 0.01, h, 0.8, x, 0.1, 0.4, 0.012);
  const doors = opts.doors ?? 1;
  const dw = w / doors;
  for (let i = 0; i < doors; i++) {
    const cx = x - w / 2 + dw * (i + 0.5);
    k.rbox(opts.mat ?? m.panel, dw - 0.05, h - 0.12, 0.03, cx, 0.16, 0.81, 0.01);
    k.box(m.dark, 0.022, 0.16, 0.035, cx + dw / 2 - 0.075, h * 0.5, 0.835);
    for (const y of [0.35, h - 0.3]) k.box(m.dark, 0.02, 0.09, 0.03, cx - dw / 2 + 0.03, y, 0.825);
    if (opts.vents) for (let j = 0; j < 8; j++) k.box(m.dark, dw * 0.5, 0.012, 0.008, cx, 0.3 + j * 0.032, 0.828);
  }
  k.sign(title, sub, Math.min(0.42, w * 0.55), x, h - 0.12, 0.829);
}

/** Row of status lamps. `on` is evaluated every frame. */
export function lampLive(
  c: BuildContext,
  p: V3,
  on: (live: Live) => 'green' | 'red' | 'amber' | null,
  off: 'green' | 'red' | 'amber' = 'green',
  r = 0.025,
) {
  const { mats: m, kit: k } = c;
  k.rod(m.dark, r * 1.35, [p[0], p[1], p[2] - 0.01], [p[0], p[1], p[2] + 0.008], 16);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m.greenOff);
  c.place(lens, [p[0], p[1], p[2] + 0.008]);
  c.frame.push((_, live) => {
    const s = on(live);
    lens.material = s ? m[`${s}On`] : m[`${off}Off`];
  });
}

/** Live display drawn on a canvas a few times per second. */
export function screen(
  c: BuildContext,
  w: number,
  h: number,
  p: V3,
  ry: number,
  draw: (g: CanvasRenderingContext2D, W: number, H: number, live: Live) => void,
  rx = 0,
) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = Math.round((512 * h) / w);
  const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
  );
  mesh.rotation.x = rx;
  c.place(mesh, p, ry);
  let next = 0;
  c.frame.push((_, live, t) => {
    if (t < next || !live.snap) return;
    next = t + 0.5;
    g.fillStyle = '#081018';
    g.fillRect(0, 0, cv.width, cv.height);
    draw(g, cv.width, cv.height, live);
    tex.needsUpdate = true;
  });
}

/** Title plus up to four value rows, the layout used by all local panels. */
export function rows(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  title: string,
  list: [string, string, string?][],
) {
  g.textBaseline = 'middle';
  const rh = H / (list.length + 1);
  g.fillStyle = '#17344d';
  g.fillRect(0, 0, W, rh * 0.9);
  g.fillStyle = '#dff1ff';
  g.textAlign = 'left';
  g.font = `600 ${Math.min(46, rh * 0.52)}px Inter, Arial, sans-serif`;
  g.fillText(title, 20, rh * 0.45);
  list.forEach(([label, value, color], i) => {
    const y = rh * (i + 1.5);
    g.textAlign = 'left';
    g.fillStyle = '#8fa8ba';
    g.font = `500 ${Math.min(38, rh * 0.42)}px Inter, Arial, sans-serif`;
    g.fillText(label, 20, y);
    g.textAlign = 'right';
    g.fillStyle = color ?? '#5ef08a';
    g.font = `700 ${Math.min(52, rh * 0.56)}px "JetBrains Mono", monospace`;
    g.fillText(value, W - 20, y);
  });
}

/** Post-mounted local control panel with a live screen, facing +z. */
export function fieldPanel(
  c: BuildContext,
  id: string,
  x: number,
  z: number,
  title: string,
  list: (live: Live) => [string, string, string?][],
) {
  const { kit: k, mats: m } = c;
  k.box(m.galv, 0.3, 0.015, 0.3, x, 0, z);
  k.box(m.steel, 0.07, 1.15, 0.07, x, 0, z);
  k.rbox(m.panel, 0.62, 0.62, 0.2, x, 1.05, z, 0.02);
  k.box(m.dark, 0.5, 0.36, 0.01, x, 1.24, z + 0.1);
  k.box(m.panelDark, 0.7, 0.02, 0.36, x, 1.7, z + 0.05, 0, 0.12); // rain hood
  k.sign(id, title, 0.24, x - 0.1, 1.14, z + 0.103);
  screen(c, 0.46, 0.32, [x, 1.42, z + 0.108], 0, (g, W, H, live) => rows(g, W, H, id, list(live)));
  lampLive(c, [x + 0.2, 1.14, z + 0.105], (l) =>
    l.state('PLC-01') === 'COMMS LOST' ? null : l.state(id) === 'HOLD' ? 'amber' : 'green',
  );
  k.rod(m.cable, 0.018, [x + 0.12, 0, z - 0.02], [x + 0.12, 1.06, z - 0.02], 8);
  c.equip(id, [0.75, 1.75, 0.45], x, 0, z, 0.2);
}

/**
 * Storage tank with a glazed inspection strip, so the real liquid level is visible.
 * `level` gives 0..1 of the straight shell height.
 */
export function glazedTank(
  c: BuildContext,
  o: {
    x: number;
    z: number;
    r: number;
    h: number;
    y: number;
    mat: THREE.Material;
    facing: number;
    gap: number;
    level: (live: Live) => number;
  },
) {
  const { kit: k, mats: m } = c;
  const { x, z, r, h, y, mat, facing, gap } = o;
  const place = new THREE.Matrix4().setPosition(x, y + h / 2, z);
  const start = facing + gap / 2;
  const sweep = Math.PI * 2 - gap;
  k.geo(mat, new THREE.CylinderGeometry(r, r, h, 64, 1, true, start, sweep), place);
  const inner = new THREE.CylinderGeometry(r - 0.03, r - 0.03, h, 64, 1, true, start, sweep);
  const idx = inner.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    idx.setX(i, idx.getX(i + 1));
    idx.setX(i + 1, a);
  }
  const n = inner.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  k.geo(m.panelDark, inner, place);
  k.geo(m.glass, new THREE.CylinderGeometry(r - 0.005, r - 0.005, h, 24, 1, true, facing - gap / 2, gap), place);
  const at = (a: number, R: number): [number, number] => [x + Math.sin(a) * R, z + Math.cos(a) * R];
  for (const a of [facing - gap / 2, facing + gap / 2]) {
    const [px, pz] = at(a, r);
    k.rod(m.steel, 0.035, [px, y, pz], [px, y + h, pz], 8);
  }
  for (const f of [0, 0.5, 1]) {
    const seg = 14;
    for (let i = 0; i < seg; i++) {
      const [ax, az] = at(facing - gap / 2 + (gap * i) / seg, r + 0.01);
      const [bx, bz] = at(facing - gap / 2 + (gap * (i + 1)) / seg, r + 0.01);
      k.rod(m.steel, 0.028, [ax, y + h * f, az], [bx, y + h * f, bz], 6);
    }
  }
  k.torus(m.steel, r + 0.01, 0.03, x, y + 0.02, z, 'y', 64);
  k.torus(m.steel, r + 0.01, 0.03, x, y + h, z, 'y', 64);

  // Graduated level scale beside the window.
  const [sx, sz] = at(facing - gap / 2 - 0.12, r + 0.03);
  for (let i = 0; i <= 20; i++)
    k.box(i % 5 ? m.dark : m.red, i % 5 ? 0.07 : 0.15, 0.014, 0.012, sx, y + (h * i) / 20, sz, facing - gap / 2 - 0.12);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(r - 0.04, r - 0.04, 1, 48, 1, true).translate(0, 0.5, 0),
    m.water,
  );
  const top = new THREE.Mesh(new THREE.CircleGeometry(r - 0.04, 48).rotateX(-Math.PI / 2), m.waterTop);
  body.renderOrder = 1;
  c.place(body, [x, y, z]);
  c.place(top, [x, y, z]);
  let shown = -1;
  c.frame.push((dt, live, t) => {
    if (!live.snap) return;
    const target = Math.max(0.004, Math.min(1, o.level(live)));
    shown = shown < 0 ? target : shown + (target - shown) * Math.min(1, dt * 3);
    body.scale.y = shown * h;
    top.position.y = shown * h + (live.moving ? Math.sin(t * 1.7) * 0.004 : 0);
  });
  return { body, top };
}
