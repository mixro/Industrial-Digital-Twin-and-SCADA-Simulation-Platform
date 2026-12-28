import * as THREE from 'three';
import {
  SignAtlas,
  beltTexture,
  cartonTexture,
  contactTexture,
  corrugatedNormal,
  gratingTexture,
  hazardTexture,
  meshTexture,
  surfaceSet,
  waterNormal,
} from './textures';

/**
 * Breaks up the "computer graphics" flatness of plain colours: soft colour and gloss variation,
 * dust that collects near the ground and faint vertical run marks. Works in object space, so
 * parts that move keep their own dirt.
 */
function weather<T extends THREE.MeshStandardMaterial>(m: T, amount: number, ground = 1): T {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vObj;
float wHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1,0,0)), f.x), mix(wHash(i + vec3(0,1,0)), wHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0,0,1)), wHash(i + vec3(1,0,1)), f.x), mix(wHash(i + vec3(0,1,1)), wHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float wDirt;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{ float a = wNoise(vObj * 1.7) * 0.6 + wNoise(vObj * 6.3) * 0.4;
  float streak = wNoise(vec3(vObj.x * 9.0, vObj.y * 0.7, vObj.z * 9.0));
  wDirt = clamp(smoothstep(0.42, 0.95, a * 0.65 + streak * 0.45), 0.0, 1.0) * ${amount.toFixed(3)};
  wDirt += ${(0.32 * ground * amount).toFixed(3)} * (1.0 - smoothstep(0.0, 0.55, vObj.y)) * (0.5 + a);
  diffuseColor.rgb = mix(diffuseColor.rgb * (0.93 + 0.14 * a), vec3(0.17, 0.145, 0.115), clamp(wDirt, 0.0, 0.7)); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + wDirt * 0.7, 0.04, 1.0);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - clamp(wDirt, 0.0, 0.7);',
      );
  };
  m.customProgramCacheKey = () => `weather-${amount}-${ground}`;
  return m;
}

const paint = (color: string, rough = 0.42, dirt = 0.4) =>
  weather(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.12 }), dirt);
const metal = (color: string, rough: number, dirt = 0.25) =>
  weather(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 1 }), dirt);

export function createMaterials() {
  const signs = new SignAtlas();
  const ribs = corrugatedNormal();
  const water = waterNormal();
  const cladding = (color: string) =>
    weather(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.48,
        metalness: 0.25,
        normalMap: ribs,
        normalScale: new THREE.Vector2(0.9, 0.9),
        side: THREE.DoubleSide,
      }),
      0.35,
    );
  const lamp = (color: string, on: boolean) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.25, emissive: color, emissiveIntensity: on ? 2.6 : 0.04 });
  const m = {
    concrete: weather(new THREE.MeshStandardMaterial({ ...surfaceSet('concrete'), roughness: 0.92 }), 0.3, 0),
    floor: weather(new THREE.MeshStandardMaterial({ ...surfaceSet('floor'), roughness: 0.5 }), 0.25, 0),
    asphalt: new THREE.MeshStandardMaterial({ ...surfaceSet('asphalt'), roughness: 0.95 }),
    gravel: new THREE.MeshStandardMaterial({ ...surfaceSet('gravel'), roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ ...surfaceSet('grass'), roughness: 1 }),
    cladding: cladding('#c9d0d3'),
    claddingBlue: cladding('#3a5669'),
    steel: paint('#59656d', 0.5, 0.35), // painted structural steel
    galv: metal('#aab1b5', 0.46, 0.35), // galvanised
    stainless: metal('#c9cdd0', 0.24, 0.14),
    brushed: metal('#b4b9bd', 0.38, 0.2),
    copper: metal('#c9763f', 0.3, 0.1),
    dark: paint('#23282c', 0.6, 0.3),
    rubber: new THREE.MeshStandardMaterial({ color: '#17191a', roughness: 0.92 }),
    panel: paint('#c8ccc9', 0.45, 0.16), // RAL 7035 light grey enclosures
    panelDark: paint('#4a5258', 0.5, 0.2),
    motorBlue: paint('#1f4f82', 0.38, 0.35),
    pumpBlue: paint('#1c6a94', 0.36, 0.35),
    green: paint('#2c6a4a', 0.42, 0.4),
    genGreen: paint('#3c5a49', 0.45, 0.4),
    yellow: paint('#e2ab12', 0.42, 0.3),
    red: paint('#b3261e', 0.4, 0.25),
    white: paint('#e4e6e3', 0.45, 0.35),
    waterPipe: paint('#2b7d5a', 0.4, 0.3), // water, green per common pipe colour codes
    coolSupply: paint('#2b6fae', 0.4, 0.3),
    coolReturn: paint('#a8562c', 0.42, 0.3),
    airPipe: paint('#8fb8d0', 0.4, 0.25),
    cable: new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.75 }),
    porcelain: new THREE.MeshStandardMaterial({ color: '#6d3a24', roughness: 0.18 }),
    wood: weather(new THREE.MeshStandardMaterial({ color: '#a5835a', roughness: 0.9 }), 0.5),
    bark: new THREE.MeshStandardMaterial({ color: '#4d4033', roughness: 1 }),
    marking: new THREE.MeshStandardMaterial({
      color: '#d8d6cb',
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    markingYellow: new THREE.MeshStandardMaterial({
      color: '#d9a514',
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    hazard: new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.6 }),
    fence: new THREE.MeshStandardMaterial({
      map: meshTexture(),
      roughness: 0.5,
      metalness: 0.6,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
    }),
    grating: new THREE.MeshStandardMaterial({
      map: gratingTexture(),
      roughness: 0.5,
      metalness: 0.7,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
    }),
    carton: new THREE.MeshStandardMaterial({ map: cartonTexture(false), roughness: 0.85 }),
    cartonReject: new THREE.MeshStandardMaterial({ map: cartonTexture(true), roughness: 0.85 }),
    belt: new THREE.MeshStandardMaterial({ map: beltTexture(), roughness: 0.8 }),
    contact: new THREE.MeshBasicMaterial({
      map: contactTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: '#bcd6dc',
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.6,
    }),
    window: new THREE.MeshStandardMaterial({ color: '#26343d', roughness: 0.08, metalness: 0.5 }),
    water: new THREE.MeshStandardMaterial({ color: '#1f6f9c', roughness: 0.12, transparent: true, opacity: 0.86 }),
    waterTop: new THREE.MeshStandardMaterial({
      color: '#4a9cc4',
      roughness: 0.06,
      metalness: 0.1,
      normalMap: water,
      normalScale: new THREE.Vector2(0.35, 0.35),
    }),
    lampOff: new THREE.MeshStandardMaterial({ color: '#d8dbd8', roughness: 0.4 }),
    lampOn: new THREE.MeshStandardMaterial({ color: '#fffaf0', emissive: '#fff1d6', emissiveIntensity: 3 }),
    greenOn: lamp('#20d060', true),
    greenOff: lamp('#1a6b38', false),
    amberOn: lamp('#ffa010', true),
    amberOff: lamp('#80540f', false),
    redOn: lamp('#ff2a1a', true),
    redOff: lamp('#7a1c16', false),
    sign: new THREE.MeshStandardMaterial({ map: signs.texture, roughness: 0.5 }),
  };
  return { ...m, signs };
}

export type Materials = ReturnType<typeof createMaterials>;

export function disposeMaterials(mats: Materials) {
  for (const v of Object.values(mats)) {
    if (!(v instanceof THREE.Material)) continue;
    const s = v as THREE.MeshStandardMaterial;
    s.map?.dispose();
    s.normalMap?.dispose();
    s.dispose();
  }
}
