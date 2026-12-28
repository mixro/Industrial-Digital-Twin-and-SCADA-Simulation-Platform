import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlantSnapshot } from '@/types/contracts';
import { reducedMotion, subscribeFrame } from '@/components/process-mimic/ticker';
import { stateVisual } from '@/utils/stateVisual';
import { BuildContext, Live, type Pickable } from './context';
import { puffLight } from './effects';
import type { V3 } from './kit';
import { createMaterials, disposeMaterials } from './materials';
import { buildElectrical } from './electrical';
import { buildLine } from './line';
import { buildSite } from './site';
import { buildThermal } from './thermal';
import { buildUtilities } from './utilities';
import { buildWater } from './water';

export type TimeOfDay = 'day' | 'night';

export interface LabelTarget {
  id: string;
  el: HTMLElement;
}

interface Hooks {
  onPick(id: string | null): void;
  /** The user took over the camera (drag, zoom), so a running tour should stop. */
  onUserMove(): void;
}

const SUN_DAY = new THREE.Vector3(-0.52, 0.62, 0.6).normalize();

/**
 * Owns the WebGL renderer, camera and the plant model. React only passes in snapshots,
 * the selection and view options; everything that moves is updated in the shared frame loop.
 */
export class PlantScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
  private readonly controls: OrbitControls;
  private readonly live = new Live();
  private readonly ctx: BuildContext;
  private readonly mats = createMaterials();
  private readonly roof: THREE.Object3D;
  private readonly sky = new Sky();
  private readonly night: THREE.Mesh;
  private readonly sun = new THREE.DirectionalLight('#fff1dc', 3.6);
  private readonly fill = new THREE.HemisphereLight('#cfe2f5', '#6d675c', 0.35);
  private readonly lamps: { light: THREE.Light; power: number }[] = [];
  private readonly lampGlass: THREE.Mesh[] = [];
  private readonly marker: THREE.Mesh;
  private readonly envs: Partial<Record<TimeOfDay, THREE.WebGLRenderTarget>> = {};
  private stop: () => void = () => {};
  /** Resolves once shaders are compiled (in the background where the browser allows it) and drawing has begun. */
  readonly ready: Promise<void>;
  private drawing: WebGLSync | null = null;
  private drawStart = 0;
  private readonly resize: ResizeObserver;
  private readonly hooks: Hooks;
  private readonly host: HTMLElement;
  private readonly raycaster = new THREE.Raycaster();

  private labels: LabelTarget[] = [];
  private showFlow = true;
  private time: TimeOfDay = 'day';
  private lit: boolean | null = null;
  private selected: string | null = null;
  private fly: { t: number; eye0: THREE.Vector3; eye1: THREE.Vector3; at0: THREE.Vector3; at1: THREE.Vector3 } | null =
    null;
  private t = 0;
  private frameNo = 0;
  private slow = 0;
  private quality = 2;
  /** No graphics card: the browser draws on the processor and needs breathing room between frames. */
  private readonly software = isSoftwareRenderer();
  private restUntil = 0;
  private pendingDt = 0;
  private lastFrameAt = 0;
  private down: { x: number; y: number } | null = null;
  private disposed = false;

  constructor(host: HTMLElement, hooks: Hooks) {
    this.host = host;
    this.hooks = hooks;
    const r = (this.renderer = new THREE.WebGLRenderer({
      antialias: !this.software,
      powerPreference: 'high-performance',
    }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.domElement.className = 'absolute inset-0 block h-full w-full touch-none outline-none';
    r.domElement.setAttribute('aria-hidden', 'true');
    host.prepend(r.domElement);

    const root = new THREE.Group();
    this.scene.add(root);
    this.ctx = new BuildContext(this.mats, root);
    this.roof = buildSite(this.ctx).roof;
    this.roof.visible = false;
    buildElectrical(this.ctx);
    buildLine(this.ctx);
    buildWater(this.ctx);
    buildThermal(this.ctx);
    buildUtilities(this.ctx);
    this.buildLamps();
    root.add(this.ctx.kit.bake());
    this.mats.signs.texture.needsUpdate = true;

    // Selection frame
    this.marker = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({
        color: '#00c2e0',
        toneMapped: false,
        depthTest: false,
        transparent: true,
        fog: false,
      }),
    );
    this.marker.renderOrder = 10;
    this.marker.visible = false;
    this.scene.add(this.marker);

    // Sky, sun and shadows
    this.sky.scale.setScalar(800);
    const u = this.sky.material.uniforms;
    u.rayleigh.value = 1.4;
    u.mieCoefficient.value = 0.004;
    u.cloudCoverage.value = 0.42;
    u.cloudDensity.value = 0.35;
    u.sunPosition.value.copy(SUN_DAY);
    this.night = nightDome();
    this.scene.add(this.sky, this.night);
    const { sun } = this;
    sun.castShadow = true;
    if (this.software) this.quality = 0;
    sun.shadow.mapSize.setScalar(this.software ? 1024 : 4096);
    Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 26, bottom: -26, near: 10, far: 130 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.035;
    sun.position.copy(SUN_DAY).multiplyScalar(70);
    this.scene.add(sun, sun.target, this.fill);

    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      minDistance: 1.6,
      maxDistance: 75,
      maxPolarAngle: Math.PI * 0.492,
      zoomToCursor: true,
    });
    this.controls.addEventListener('start', this.userMove);
    r.domElement.addEventListener('pointerdown', this.pointerDown);
    r.domElement.addEventListener('pointerup', this.pointerUp);
    r.domElement.addEventListener('wheel', this.userMove, { passive: true });

    this.setTime('day');
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    this.camera.position.set(20, 16, 32);
    this.ready = r.compileAsync(this.scene, this.camera).then(() => {
      if (!this.disposed) this.stop = subscribeFrame((dt) => this.frame(dt));
    });
  }

  // ------------------------------------------------------------------ public API

  get pickables(): readonly Pickable[] {
    return this.ctx.pickables;
  }

  setSnapshot(s: PlantSnapshot | null) {
    this.live.snap = s;
  }
  setLabels(l: LabelTarget[]) {
    this.labels = l;
  }
  setFlow(on: boolean) {
    this.showFlow = on;
  }
  setRoof(on: boolean) {
    this.roof.visible = on;
    this.renderer.shadowMap.needsUpdate = true;
  }

  setTime(time: TimeOfDay) {
    this.time = time;
    this.lit = null;
    const day = time === 'day';
    this.sky.visible = day;
    this.night.visible = !day;
    this.sun.color.set(day ? '#fff0da' : '#9db8e6');
    this.sun.intensity = day ? 5.2 : 0.32;
    this.fill.intensity = day ? 0.15 : 0.12;
    this.renderer.toneMappingExposure = day ? 0.74 : 0.85;
    this.scene.fog = new THREE.Fog(day ? '#b9cbd8' : '#0b1220', 50, day ? 330 : 260);
    puffLight.value = day ? 1.25 : 0.22;
    this.scene.environment = this.environment(time);
    this.scene.environmentIntensity = day ? 0.38 : 0.9;
    this.renderer.shadowMap.needsUpdate = true;
  }

  flyTo(eye: V3, target: V3, instant = false) {
    const eye1 = new THREE.Vector3(...eye);
    const at1 = new THREE.Vector3(...target);
    // On tall, narrow screens step back so the same subject still fits.
    const back = Math.min(2, Math.max(1, 1.25 / this.camera.aspect));
    eye1.sub(at1).multiplyScalar(back).add(at1);
    if (instant || this.software || reducedMotion()) {
      this.restUntil = 0;
      this.fly = null;
      this.camera.position.copy(eye1);
      this.controls.target.copy(at1);
      return;
    }
    this.fly = { t: 0, eye0: this.camera.position.clone(), eye1, at0: this.controls.target.clone(), at1 };
  }

  focus(id: string) {
    const p = this.ctx.pickables.find((x) => x.id === id);
    if (!p) return;
    const at = p.box.getCenter(new THREE.Vector3());
    const size = p.box.getSize(new THREE.Vector3()).length();
    const d = Math.max(3.4, size * 2);
    // Look from the yard side, slightly from the right, where equipment fronts face.
    const eye = at.clone().add(new THREE.Vector3(0.38, 0.36, 1).normalize().multiplyScalar(d));
    this.flyTo(eye.toArray() as V3, at.toArray() as V3);
  }

  select(id: string | null) {
    this.selected = id;
    const p = this.ctx.pickables.find((x) => x.id === id);
    this.marker.visible = !!p;
    if (!p) return;
    this.marker.geometry.dispose();
    this.marker.geometry = cornerFrame(p.box.clone().expandByScalar(0.08));
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.resize.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) {
        (mat as THREE.MeshBasicMaterial).map?.dispose();
        mat.dispose();
      }
    });
    this.sky.dispose();
    disposeMaterials(this.mats);
    this.sun.shadow.dispose();
    for (const e of Object.values(this.envs)) e.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ------------------------------------------------------------------ set-up helpers

  /** High-bay lamps in the hall and floodlight columns in the yard, all fed from AUX-01. */
  private buildLamps() {
    const { kit: k, mats: m } = this.ctx;
    const glass = (g: THREE.BufferGeometry, p: V3) => {
      const mesh = new THREE.Mesh(g, m.lampOff);
      mesh.position.set(...p);
      this.scene.add(mesh);
      this.lampGlass.push(mesh);
    };
    const add = (light: THREE.PointLight | THREE.SpotLight, power: number, p: V3, target?: V3) => {
      light.position.set(...p);
      light.intensity = 0;
      this.scene.add(light);
      if (target && light instanceof THREE.SpotLight) {
        light.target.position.set(...target);
        this.scene.add(light.target);
      }
      this.lamps.push({ light, power });
    };
    for (const x of [-10.5, -3.5, 3.5, 10.5])
      for (const z of [-11.8, -6.4]) {
        k.rod(m.galv, 0.01, [x, 4.9, z], [x, 6.1, z], 6);
        k.cyl(m.dark, 0.09, 0.2, x, 4.75, z, 18);
        k.cyl(m.galv, 0.3, 0.22, x, 4.55, z, 28, 0.1);
        glass(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 28), [x, 4.55, z]);
      }
    for (const x of [-9.5, 0.5, 10.5]) add(new THREE.PointLight('#fff0d8', 0, 17, 1.7), 60, [x, 4.3, -8.6]);
    const posts: [V3, V3][] = [
      [
        [-15.6, 7.6, 11.5],
        [-14, 0, 4],
      ],
      [
        [13.2, 7.6, 14.4],
        [3, 0, 5],
      ],
      [
        [25.8, 7.6, 9],
        [17, 0, 2],
      ],
      [
        [-29, 7.6, -5.4],
        [-22, 0, -9],
      ],
    ];
    for (const [[x, y, z], target] of posts) {
      k.cyl(m.concrete, 0.28, 0.5, x, 0, z, 20);
      k.cyl(m.galv, 0.09, y, x, 0, z, 14, 0.05);
      const ry = Math.atan2(target[0] - x, target[2] - z);
      k.box(m.galv, 0.9, 0.06, 0.06, x, y, z, ry);
      for (const s of [-0.3, 0.3]) {
        const px = x + Math.cos(ry) * s,
          pz = z - Math.sin(ry) * s;
        k.box(m.dark, 0.36, 0.28, 0.12, px, y + 0.06, pz, ry, 0.7);
        const g = new THREE.PlaneGeometry(0.3, 0.22).rotateX(0.7).rotateY(ry);
        glass(g, [px + Math.sin(ry) * 0.055, y + 0.15, pz + Math.cos(ry) * 0.055]);
      }
      add(new THREE.SpotLight('#ffeccb', 0, 38, 1, 0.75, 1.5), 400, [x, y, z], target);
    }
  }

  /** Image-based light from the visible sky, plus a ground plane so undersides are not sky-blue. */
  private environment(time: TimeOfDay): THREE.Texture {
    const cached = this.envs[time];
    if (cached) return cached.texture;
    const pm = new THREE.PMREMGenerator(this.renderer);
    const s = new THREE.Scene();
    const dome = time === 'day' ? this.sky : this.night;
    const visible = dome.visible;
    dome.visible = true;
    const disc = this.sky.material.uniforms.showSunDisc;
    disc.value = 0;
    // A hazier, whiter sky for lighting: real shade is neutral, not saturated blue.
    const u = this.sky.material.uniforms;
    const clear = {
      rayleigh: u.rayleigh.value,
      cloudCoverage: u.cloudCoverage.value,
      cloudDensity: u.cloudDensity.value,
    };
    Object.assign(u.rayleigh, { value: 0.45 });
    Object.assign(u.cloudCoverage, { value: 0.75 });
    Object.assign(u.cloudDensity, { value: 0.7 });
    s.add(dome);
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(390, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: time === 'day' ? '#8a8579' : '#0c0f14' }),
    );
    ground.position.y = -4;
    s.add(ground);
    const target = pm.fromScene(s, 0.02, 0.1, 900);
    disc.value = 1;
    u.rayleigh.value = clear.rayleigh;
    u.cloudCoverage.value = clear.cloudCoverage;
    u.cloudDensity.value = clear.cloudDensity;
    dome.visible = visible;
    this.scene.add(dome);
    ground.geometry.dispose();
    (ground.material as THREE.Material).dispose();
    pm.dispose();
    this.envs[time] = target;
    return target.texture;
  }

  private fit() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(
      this.software ? 0.5 : Math.min(window.devicePixelRatio || 1, [0.6, 1, 2][this.quality]),
    );
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ interaction

  private readonly userMove = () => {
    this.fly = null;
    this.hooks.onUserMove();
  };
  private readonly pointerDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY };
  };
  private readonly pointerUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) return;
    const b = this.renderer.domElement.getBoundingClientRect();
    this.raycaster.setFromCamera(
      new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2),
      this.camera,
    );
    let best: string | null = null;
    let near = Infinity;
    const hit = new THREE.Vector3();
    for (const p of this.ctx.pickables) {
      if (!this.raycaster.ray.intersectBox(p.box, hit)) continue;
      // Prefer small items (a photo-eye) over the large ones around them.
      const d2 = hit.distanceTo(this.camera.position) + p.box.getSize(new THREE.Vector3()).length() * 0.25;
      if (d2 < near) {
        near = d2;
        best = p.id;
      }
    }
    this.hooks.onPick(best);
  };

  // ------------------------------------------------------------------ frame loop

  private frame(tick: number) {
    if (this.disposed) return;
    const started = performance.now();
    this.pendingDt = Math.min(0.5, this.pendingDt + tick);
    if (this.software && !this.rested(started)) return;
    const dt = this.pendingDt;
    this.pendingDt = 0;
    const { live, ctx, controls, camera } = this;
    this.frameNo++;
    this.t += dt;
    live.moving = !reducedMotion() && !live.snap?.paused;
    const motion = live.moving ? dt : 0;

    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + dt / 1.5);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      camera.position.lerpVectors(f.eye0, f.eye1, e);
      camera.position.y += Math.sin(e * Math.PI) * Math.min(4, f.eye0.distanceTo(f.eye1) * 0.12);
      controls.target.lerpVectors(f.at0, f.at1, e);
      if (f.t >= 1) this.fly = null;
    }
    controls.target.set(
      THREE.MathUtils.clamp(controls.target.x, -34, 34),
      THREE.MathUtils.clamp(controls.target.y, 0, 9),
      THREE.MathUtils.clamp(controls.target.z, -24, 24),
    );
    controls.update();
    camera.position.y = Math.max(0.4, camera.position.y);

    for (const f of ctx.frame) f(motion, live, this.t);
    for (const f of ctx.flows) f.update(motion, live, this.showFlow);
    this.mats.waterTop.normalMap!.offset.set(this.t * 0.02 * (motion ? 1 : 0), 0);
    this.updateBeacons();
    this.updateLamps();
    if (this.marker.visible)
      (this.marker.material as THREE.MeshBasicMaterial).opacity = reducedMotion()
        ? 1
        : 0.65 + 0.35 * Math.sin(this.t * 4);
    if (this.frameNo % (this.software ? 60 : 6) === 0 || this.frameNo < 3) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, camera);
    this.placeLabels();
    if (this.software) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      this.drawing = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      this.drawStart = started;
    } else this.adapt(started);
  }

  private updateBeacons() {
    const { mats: m, live } = this;
    const flash = reducedMotion() || Math.floor(this.t * 2.5) % 2 === 0;
    for (const { id, lens } of this.ctx.beacons) {
      const kind = live.snap ? stateVisual(live.state(id)).kind : 'unknown';
      lens[0].material = kind === 'running' ? m.greenOn : m.greenOff;
      lens[1].material = (kind === 'transition' || kind === 'warning') && flash ? m.amberOn : m.amberOff;
      lens[2].material = kind === 'fault' && flash ? m.redOn : m.redOff;
    }
  }

  /** Lamps follow AUX-01, so a power cut darkens the plant until the generator picks up the bus. */
  private updateLamps() {
    const lit = !this.live.snap || this.live.on('AUX-01');
    if (lit === this.lit) return;
    this.lit = lit;
    const night = this.time === 'night';
    for (const g of this.lampGlass) g.material = lit ? this.mats.lampOn : this.mats.lampOff;
    for (const { light, power } of this.lamps) {
      light.visible = night;
      light.intensity = lit && night ? power : 0;
    }
  }

  /** Software drawing: true once the last frame is finished and the processor had twice as long for other work. */
  private rested(now: number): boolean {
    if (this.drawing) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl.getSyncParameter(this.drawing, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
      gl.deleteSync(this.drawing);
      this.drawing = null;
      this.restUntil = now + Math.min(1500, (now - this.drawStart) * 2);
    }
    return now >= this.restUntil;
  }

  /** Lower the resolution, then the shadow size, when the device cannot keep up. */
  private adapt(now: number) {
    const gap = now - this.lastFrameAt;
    this.lastFrameAt = now;
    // The first frames compile shaders; long gaps are a hidden tab, not a slow device.
    if (this.frameNo < 12 || gap > 3000 || this.quality === 0) return;
    this.slow = gap > 34 ? this.slow + Math.min(1, gap / 200) : Math.max(0, this.slow - 0.3);
    if (this.slow < 6) return;
    this.quality--;
    this.slow = 0;
    this.frameNo = 3;
    if (this.quality === 0) {
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.fit();
  }

  /** Project labels to the screen; where they would overlap, the nearest or most urgent one wins. */
  private placeLabels() {
    if (!this.labels.length) return;
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    const p = new THREE.Vector3();
    // Close-ups only name what is near the subject; the overview names everything that fits.
    const reach = this.camera.position.distanceTo(this.controls.target) * 1.7 + 6;
    const items: { el: HTMLElement; x: number; y: number; rank: number }[] = [];
    for (const { id, el } of this.labels) {
      const t = this.ctx.pickables.find((q) => q.id === id);
      if (!t) continue;
      const dist = t.label.distanceTo(this.camera.position);
      p.copy(t.label).project(this.camera);
      const urgent = id === this.selected || ['fault', 'warning'].includes(stateVisual(this.live.state(id)).kind);
      if (
        (dist > reach && !urgent) ||
        p.z > 1 ||
        Math.abs(p.x) > 1 ||
        p.y < -1 ||
        p.y > (id === this.selected ? 1.6 : 1.04)
      ) {
        el.style.visibility = 'hidden';
        continue;
      }
      const kind = stateVisual(this.live.state(id)).kind;
      const rank = dist - (id === this.selected ? 1000 : kind === 'fault' ? 500 : kind === 'warning' ? 200 : 0);
      items.push({ el, x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, rank });
    }
    items.sort((a, b) => a.rank - b.rank);
    const used: [number, number, number, number][] = [];
    for (const it of items) {
      const lw = it.el.offsetWidth,
        lh = it.el.offsetHeight;
      const x = THREE.MathUtils.clamp(it.x - lw / 2, 4, Math.max(4, w - lw - 4)),
        y = Math.max(4, it.y - lh);
      const free = used.every(
        ([ux, uy, uw, uh]) => x > ux + uw + 3 || x + lw + 3 < ux || y > uy + uh + 3 || y + lh + 3 < uy,
      );
      it.el.style.visibility = free ? 'visible' : 'hidden';
      if (!free) continue;
      used.push([x, y, lw, lh]);
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
}

/** True when WebGL runs on the processor (no graphics card, or acceleration is switched off). */
function isSoftwareRenderer(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Corner brackets around a box: marks the selection without hiding the equipment. */
function cornerFrame(b: THREE.Box3): THREE.BufferGeometry {
  const s = b.getSize(new THREE.Vector3());
  const len = Math.min(s.x, s.y, s.z) * 0.34;
  const w = THREE.MathUtils.clamp(s.length() * 0.006, 0.01, 0.035);
  const bars: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) {
        const c = b.getCenter(new THREE.Vector3()).add(new THREE.Vector3((x * s.x) / 2, (y * s.y) / 2, (z * s.z) / 2));
        bars.push(new THREE.BoxGeometry(len, w, w).translate(c.x - (x * len) / 2, c.y, c.z));
        bars.push(new THREE.BoxGeometry(w, len, w).translate(c.x, c.y - (y * len) / 2, c.z));
        bars.push(new THREE.BoxGeometry(w, w, len).translate(c.x, c.y, c.z - (z * len) / 2));
      }
  return mergeGeometries(bars);
}

function nightDome(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader:
      'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d;
      float h(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){ vec3 n = normalize(d); float t = clamp(n.y, 0.0, 1.0);
        vec3 c = mix(vec3(0.045, 0.06, 0.1), vec3(0.006, 0.011, 0.028), pow(t, 0.45));
        c += vec3(0.12, 0.07, 0.03) * exp(-t * 14.0) * 0.5;
        vec3 g = n * 190.0; float s = h(floor(g)); vec3 f = fract(g) - 0.5;
        if (s > 0.9965 && n.y > 0.04) c += vec3(0.8, 0.86, 1.0) * smoothstep(0.32, 0.0, length(f)) * (s - 0.9965) * 260.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), mat);
}
