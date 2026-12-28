import * as THREE from 'three';

/**
 * Procedural surface textures. Everything is drawn on canvases at start-up, so the page
 * needs no image downloads and has no third-party asset licences.
 */

/** Small deterministic random generator, so the plant looks the same on every visit. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tiling fractal value noise in 0..1. */
function noiseField(size: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells * 2 ** o;
    if (n > size) break;
    const r = rng(seed + o * 101);
    const grid = Float32Array.from({ length: n * n }, () => r());
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * n;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const row0 = (y0 % n) * n;
      const row1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * n;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const sx = fx * fx * (3 - 2 * fx);
        const a = x0 % n;
        const b = (x0 + 1) % n;
        const top = grid[row0 + a] * (1 - sx) + grid[row0 + b] * sx;
        const bot = grid[row1 + a] * (1 - sx) + grid[row1 + b] * sx;
        out[y * size + x] += (top * (1 - sy) + bot * sy) * amp;
      }
    }
    total += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

export function toTexture(c: HTMLCanvasElement, metres: number | [number, number], srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const [u, v] = typeof metres === 'number' ? [metres, metres] : metres;
  t.repeat.set(1 / u, 1 / v);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Normal map from a height field (tiling). */
function normalFromHeight(h: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)];
      const r = h[y * size + ((x + 1) % size)];
      const u = h[((y - 1 + size) % size) * size + x];
      const d = h[((y + 1) % size) * size + x];
      const nx = (l - r) * strength;
      const ny = (d - u) * strength;
      const k = 127.5 / Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      img.data[i] = 127.5 + nx * k;
      img.data[i + 1] = 127.5 + ny * k;
      img.data[i + 2] = 127.5 + k;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

type Rgb = [number, number, number];

function paintNoise(size: number, fields: { f: Float32Array; k: number }[], base: Rgb, speckle: number, seed: number) {
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  const r = rng(seed);
  for (let i = 0; i < size * size; i++) {
    let v = 1;
    for (const { f, k } of fields) v += (f[i] - 0.5) * k;
    v += (r() - 0.5) * speckle;
    img.data[i * 4] = base[0] * v;
    img.data[i * 4 + 1] = base[1] * v;
    img.data[i * 4 + 2] = base[2] * v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return [c, g] as const;
}

export function surfaceSet(kind: 'concrete' | 'floor' | 'asphalt' | 'gravel' | 'grass') {
  const size = 512;
  const r = rng(kind.length * 977);
  const broad = noiseField(size, 3, 4, 11 + kind.length);
  const fine = noiseField(size, 32, 4, 37 + kind.length);
  if (kind === 'concrete' || kind === 'floor') {
    const base: Rgb = kind === 'concrete' ? [158, 154, 146] : [128, 132, 133];
    const [c, g] = paintNoise(
      size,
      [
        { f: broad, k: 0.32 },
        { f: fine, k: 0.16 },
      ],
      base,
      0.05,
      5,
    );
    // Hairline cracks, stains and a slab joint around the tile edge.
    for (let i = 0; i < 9; i++) {
      const x = r() * size,
        y = r() * size,
        rad = 14 + r() * 46;
      const s = g.createRadialGradient(x, y, 0, x, y, rad);
      s.addColorStop(0, `rgba(48,42,36,${0.1 + r() * 0.12})`);
      s.addColorStop(1, 'rgba(48,42,36,0)');
      g.fillStyle = s;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.strokeStyle = 'rgba(50,46,42,.35)';
    g.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      let x = r() * size,
        y = r() * size;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 16; k++) g.lineTo((x += (r() - 0.35) * 22), (y += (r() - 0.5) * 24));
      g.stroke();
    }
    g.strokeStyle = 'rgba(40,38,36,.75)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, size, size);
    const h = fine.map((v, i) => v * 0.6 + broad[i]);
    return {
      map: toTexture(c, 4),
      normalMap: toTexture(normalFromHeight(h, size, kind === 'floor' ? 1.2 : 3), 4, false),
    };
  }
  if (kind === 'asphalt') {
    const [c] = paintNoise(
      size,
      [
        { f: broad, k: 0.35 },
        { f: fine, k: 0.5 },
      ],
      [72, 73, 75],
      0.35,
      9,
    );
    const h = fine.map((v) => v + (r() - 0.5) * 0.5);
    return { map: toTexture(c, 5), normalMap: toTexture(normalFromHeight(h, size, 2.2), 5, false) };
  }
  if (kind === 'gravel') {
    const [c, g] = paintNoise(size, [{ f: broad, k: 0.3 }], [118, 112, 104], 0.2, 13);
    const [hc, hg] = canvas(size);
    hg.fillStyle = '#000';
    hg.fillRect(0, 0, size, size);
    for (let i = 0; i < 5200; i++) {
      const x = r() * size,
        y = r() * size,
        a = 2 + r() * 5,
        b = a * (0.6 + r() * 0.4),
        t = r() * 3.14;
      const v = 88 + r() * 92;
      g.fillStyle = `rgb(${v},${v * 0.97},${v * 0.92})`;
      g.beginPath();
      g.ellipse(x, y, a, b, t, 0, 7);
      g.fill();
      const s = 90 + r() * 165;
      hg.fillStyle = `rgb(${s},${s},${s})`;
      hg.beginPath();
      hg.ellipse(x, y, a, b, t, 0, 7);
      hg.fill();
    }
    const d = hg.getImageData(0, 0, size, size).data;
    const h = Float32Array.from({ length: size * size }, (_, i) => d[i * 4] / 255);
    hc.width = 0;
    return { map: toTexture(c, 2.2), normalMap: toTexture(normalFromHeight(h, size, 2.4), 2.2, false) };
  }
  const [c, g] = paintNoise(
    size,
    [
      { f: broad, k: 0.5 },
      { f: fine, k: 0.55 },
    ],
    [86, 101, 52],
    0.25,
    21,
  );
  for (let i = 0; i < 9000; i++) {
    const x = r() * size,
      y = r() * size,
      v = r();
    g.strokeStyle =
      v > 0.72 ? `rgba(158,150,92,${0.2 + r() * 0.3})` : `rgba(${50 + v * 45},${72 + v * 50},${28 + v * 22},.5)`;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 5, y - 2 - r() * 6);
    g.stroke();
  }
  return { map: toTexture(c, 7), normalMap: toTexture(normalFromHeight(fine, size, 5), 7, false) };
}

/** Trapezoidal cladding profile: ribs run along V. */
export function corrugatedNormal(): THREE.Texture {
  const size = 128;
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = (x / size) % 1;
      h[y * size + x] = Math.min(1, Math.max(0, (0.5 - Math.abs(t - 0.5)) * 6 - 0.8));
    }
  return toTexture(normalFromHeight(h, size, 6), [0.25, 0.25], false);
}

export function beltTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  g.fillStyle = '#26282a';
  g.fillRect(0, 0, 256, 256);
  const r = rng(3);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.07})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 14, 1);
  }
  g.fillStyle = 'rgba(255,255,255,.07)';
  g.fillRect(0, 0, 5, 256);
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.fillRect(5, 0, 4, 256);
  return toTexture(c, 1);
}

export function cartonTexture(reject: boolean): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  g.fillStyle = reject ? '#a9713f' : '#c0925c';
  g.fillRect(0, 0, 256, 256);
  const r = rng(8);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(70,40,15,${r() * 0.07})`;
    g.fillRect(0, r() * 256, 256, 1);
  }
  g.fillStyle = 'rgba(222,200,160,.75)';
  g.fillRect(0, 112, 256, 32);
  g.strokeStyle = 'rgba(60,35,12,.5)';
  g.lineWidth = 5;
  g.strokeRect(0, 0, 256, 256);
  g.fillStyle = reject ? '#c62828' : '#f4f1ea';
  g.fillRect(150, 160, 80, 60);
  g.fillStyle = reject ? '#fff' : '#222';
  if (reject) {
    g.font = 'bold 44px sans-serif';
    g.textAlign = 'center';
    g.fillText('✕', 190, 206);
  } else for (let i = 0; i < 18; i++) g.fillRect(156 + i * 4, 168, 1 + (i % 3), 34);
  const t = toTexture(c, 1);
  t.repeat.set(1, 1);
  return t;
}

export function hazardTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128);
  g.fillStyle = '#e3b014';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#1c1c1c';
  for (let i = -1; i < 3; i++) {
    g.beginPath();
    g.moveTo(i * 64, 128);
    g.lineTo(i * 64 + 32, 128);
    g.lineTo(i * 64 + 160, 0);
    g.lineTo(i * 64 + 128, 0);
    g.fill();
  }
  return toTexture(c, 0.4);
}

/** Chain-link mesh with an alpha channel. */
export function meshTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128);
  g.strokeStyle = '#b5bcc0';
  g.lineWidth = 7;
  g.beginPath();
  for (const o of [-128, 0, 128]) {
    g.moveTo(o, 0);
    g.lineTo(o + 128, 128);
    g.moveTo(o + 128, 0);
    g.lineTo(o, 128);
  }
  g.stroke();
  return toTexture(c, 0.14);
}

/** Open floor grating with an alpha channel. */
export function gratingTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(128);
  g.fillStyle = '#8d959a';
  for (let i = 0; i < 4; i++) g.fillRect(i * 32, 0, 11, 128);
  g.fillRect(0, 0, 128, 10);
  return toTexture(c, 0.16);
}

/** Cluster of leaves with an alpha channel, for tree crowns. */
export function leafTexture(): THREE.CanvasTexture {
  const [c, g] = canvas(256);
  const r = rng(91);
  for (let i = 0; i < 640; i++) {
    const a = r() * 6.283,
      d = r() ** 0.7 * 118;
    const v = 0.55 + r() * 0.45;
    g.fillStyle = `rgb(${104 * v + 12},${124 * v + 16},${58 * v + 8})`;
    g.save();
    g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d);
    g.rotate(r() * 6.283);
    g.beginPath();
    g.ellipse(0, 0, 5 + r() * 3, 2.2 + r() * 1.4, 0, 0, 6.3);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft round puff used by smoke, steam and spray. */
export function puffTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, g] = canvas(size);
  const n = noiseField(size, 4, 4, 77);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
      const i = y * size + x;
      img.data.set([255, 255, 255, 255 * Math.max(0, Math.min(1, (1 - d) * 1.5 * (n[i] * 1.7 - 0.15)))], i * 4);
    }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

/** Fake ambient occlusion where equipment meets the ground. */
export function contactTexture(): THREE.CanvasTexture {
  const size = 128;
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  const edge = (t: number) => Math.min(1, Math.max(0, (1 - Math.abs(t * 2 - 1)) / 0.45));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = edge(x / (size - 1)) * edge(y / (size - 1));
      img.data.set([8, 8, 10, 150 * a * a * (3 - 2 * a)], (y * size + x) * 4);
    }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

export function waterNormal(): THREE.Texture {
  return toTexture(normalFromHeight(noiseField(256, 6, 4, 55), 256, 5), 1.6, false);
}

export type SignStyle = 'plate' | 'danger' | 'warning' | 'safety' | 'dark';
const SIGN: Record<SignStyle, [string, string, string]> = {
  plate: ['#f3f4f2', '#14181c', '#14181c'],
  danger: ['#f4d31f', '#111111', '#111111'],
  warning: ['#c62020', '#ffffff', '#ffffff'],
  safety: ['#14733f', '#ffffff', '#ffffff'],
  dark: ['#1d2730', '#e8eef2', '#53636f'],
};

/** All nameplates and safety signs share one texture, so they cost a single draw call. */
export class SignAtlas {
  private readonly cols = 8;
  private readonly rows = 16;
  private readonly c: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private n = 0;
  readonly texture: THREE.CanvasTexture;
  constructor() {
    [this.c, this.g] = canvas(2048, 2048);
    this.texture = new THREE.CanvasTexture(this.c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }
  /** Draws a sign and returns its UV rectangle [u0, v0, u1, v1]. */
  add(title: string, sub: string, style: SignStyle): [number, number, number, number] {
    const i = this.n++ % (this.cols * this.rows);
    const cx = (i % this.cols) * 256;
    const cy = Math.floor(i / this.cols) * 128;
    const g = this.g;
    const [bg, ink, line] = SIGN[style];
    g.fillStyle = bg;
    g.fillRect(cx, cy, 256, 128);
    g.strokeStyle = line;
    g.lineWidth = 5;
    g.strokeRect(cx + 7, cy + 7, 242, 114);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${sub ? 50 : 56}px Inter, Arial, sans-serif`;
    g.fillText(title, cx + 128, cy + (sub ? 48 : 67), 224);
    if (sub) {
      g.font = '600 25px Inter, Arial, sans-serif';
      g.fillText(sub, cx + 128, cy + 95, 224);
    }
    const e = 2;
    return [(cx + e) / 2048, 1 - (cy + 128 - e) / 2048, (cx + 256 - e) / 2048, 1 - (cy + e) / 2048];
  }
}
