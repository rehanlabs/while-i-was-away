import * as THREE from 'three';
import type { TimeMood } from '../audio/soundEngine';
import type { PbrMapSet } from './pbrTextures';
import type { VfxRig } from './vfxRig';

export interface MoodTheme {
  bg: number; fog: number; skyBot: number; skyTop: number; sun: number; sunInt: number;
  hemiSky: number; hemiGround: number; hemiInt: number; riftA: number; riftB: number; mote: number; fogDens: number;
}

export const MOODS: Record<TimeMood, MoodTheme> = {
  twilight: {
    bg: 0x101528, fog: 0x181f38, skyBot: 0x3b2a3c, skyTop: 0x0b1229,
    sun: 0xffc68f, sunInt: 2.35, hemiSky: 0x95b2ff, hemiGround: 0x2a1f1e, hemiInt: 1.0,
    riftA: 0x1d4ed8, riftB: 0x38bdf8, mote: 0xffcf7d, fogDens: 0.019,
  },
  midnight: {
    bg: 0x050814, fog: 0x070d20, skyBot: 0x122245, skyTop: 0x03050c,
    sun: 0x6f9bff, sunInt: 1.15, hemiSky: 0x38bdf8, hemiGround: 0x0a1020, hemiInt: 0.68,
    riftA: 0x6d28d9, riftB: 0x22d3ee, mote: 0x67e8f9, fogDens: 0.022,
  },
  dawn: {
    bg: 0x694858, fog: 0x825b66, skyBot: 0xf4a878, skyTop: 0x2c3663,
    sun: 0xffe4b8, sunInt: 3.1, hemiSky: 0xffdfd0, hemiGround: 0x4f3528, hemiInt: 1.35,
    riftA: 0x0d9488, riftB: 0xfde68a, mote: 0xfff3c4, fogDens: 0.014,
  },
};

export const PAVILIONS: readonly { name: string; x: number; z: number; ry: number; accent: number }[] = [
  { name: 'YOUR SANCTUM', x: 0, z: 7.5, ry: 0, accent: 0xf59e0b },
  { name: 'WEST EXCHANGE', x: -12.5, z: -2, ry: Math.PI / 2, accent: 0x14b8a6 },
  { name: 'EAST ARCHIVE', x: 12.5, z: -2, ry: -Math.PI / 2, accent: 0x38bdf8 },
  { name: 'NORTH BROKER', x: -10.5, z: -13.5, ry: Math.PI * 0.3, accent: 0xa78bfa },
];

export const WAYPOINTS: readonly THREE.Vector2[] = [
  new THREE.Vector2(0, 3.2), new THREE.Vector2(-8.6, -2), new THREE.Vector2(8.6, -2),
  new THREE.Vector2(-7.2, -10.5), new THREE.Vector2(7.2, -10.5), new THREE.Vector2(0, -6.2),
  new THREE.Vector2(-5.5, 6.2), new THREE.Vector2(5.5, 6.2),
];

export interface ConcourseBuilt {
  spireRings: THREE.Mesh[];
  crownRings: THREE.Mesh[];
  relics: THREE.Mesh[];
  skyMat: THREE.ShaderMaterial;
}

export function buildConcourseArchitecture(
  scene: THREE.Scene,
  floorMaps: PbrMapSet,
  monolithMaps: PbrMapSet,
  vfx: VfxRig,
): ConcourseBuilt {
  // Gradient atmospheric sky dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uBottom: { value: new THREE.Color(MOODS.twilight.skyBot) },
      uTop: { value: new THREE.Color(MOODS.twilight.skyTop) },
    },
    vertexShader: `varying vec3 vPos; void main(){ vPos = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uBottom; uniform vec3 uTop; varying vec3 vPos; void main(){ float h = smoothstep(-0.08, 0.72, vPos.y); gl_FragColor = vec4(mix(uBottom, uTop, h), 1.0); }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(92, 24, 16), skyMat));

  // Wet-obsidian & brass-inlaid 60m plaza
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMaps.map, roughnessMap: floorMaps.roughnessMap, bumpMap: floorMaps.bumpMap,
    bumpScale: 0.08, roughness: 0.85, metalness: 0.25,
  });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(28, 30, 0.8, 48), floorMat);
  floor.position.y = -0.4; floor.receiveShadow = true;
  scene.add(floor);

  const obsidian = new THREE.MeshStandardMaterial({ color: 0x161926, roughness: 0.28, metalness: 0.74 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4ab63, roughness: 0.22, metalness: 0.92, emissive: 0x54380a, emissiveIntensity: 0.34 });
  for (const r of [5.5, 13.5, 22.8]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.075, 8, 72), brass);
    ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.03, r === 5.5 ? -14 : -1);
    scene.add(ring);
  }

  // 24 towering fluted basalt monoliths in 1 InstancedMesh draw call
  const monoMat = new THREE.MeshStandardMaterial({
    map: monolithMaps.map, roughnessMap: monolithMaps.roughnessMap, bumpMap: monolithMaps.bumpMap,
    bumpScale: 0.16, roughness: 0.78, metalness: 0.22,
  });
  const count = 24;
  const monoMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 1, 2.2), monoMat, count);
  monoMesh.castShadow = monoMesh.receiveShadow = true;
  const stripMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 1, 0.18),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
    count,
  );
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2;
    const h = 16 + (i % 3) * 8 + ((i * 7) % 5) * 2;
    dummy.position.set(Math.cos(ang) * 26.2, h / 2, Math.sin(ang) * 26.2 - 1);
    dummy.rotation.set(0, -ang + Math.PI / 2, 0); dummy.scale.set(1, h, 1); dummy.updateMatrix();
    monoMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(Math.cos(ang) * 25.05, h * 0.44, Math.sin(ang) * 25.05 - 1);
    dummy.scale.set(1, h * 0.72, 1); dummy.updateMatrix();
    stripMesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(monoMesh, stripMesh);

  // 32m Central Ascension Spire
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.8, 1.4, 8), obsidian);
  plinth.position.set(0, 0.7, -14); plinth.castShadow = plinth.receiveShadow = true;
  scene.add(plinth);
  for (const [x, z] of [[-2.7, -14], [2.7, -14], [0, -16.7]] as const) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 28, 1.5), obsidian);
    fin.position.set(x, 14, z); fin.castShadow = true; scene.add(fin);
  }
  const spireRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 0.85, 0.14, 10, 48), i === 1 ? brass : obsidian);
    ring.position.set(0, 10 + i * 3.8, -14); spireRings.push(ring); scene.add(ring);
  }

  // 4 Open-Air Sculptural Sanctum Pavilions (no view-blocking slab roofs!)
  const crownRings: THREE.Mesh[] = [];
  const relics: THREE.Mesh[] = [];
  for (const p of PAVILIONS) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = p.ry;
    const accentGlow = new THREE.MeshBasicMaterial({ color: p.accent, transparent: true, opacity: 0.9 });

    // Raised octagonal obsidian dais + luminous rim sigil
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.05, 0.16, 8), obsidian);
    dais.position.y = 0.08; dais.receiveShadow = true;
    const sigil = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.045, 8, 48), accentGlow);
    sigil.rotation.x = Math.PI / 2; sigil.position.y = 0.18;

    // Two soaring tapered obelisk pylons flanking the sanctum (open center sightline!)
    for (const sx of [-2.45, 2.45]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 5.2, 4), obsidian);
      pylon.position.set(sx, 2.6, 0); pylon.rotation.y = Math.PI / 4; pylon.rotation.z = sx > 0 ? 0.09 : -0.09;
      pylon.castShadow = true;
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.05, 4.1, 0.06), accentGlow);
      vein.position.set(sx + (sx > 0 ? -0.18 : 0.18), 2.5, 0.18); vein.rotation.z = sx > 0 ? 0.09 : -0.09;
      g.add(pylon, vein);
    }

    // Floating overhead brass/light crown ring (leaves center & sky wide open)
    const crown = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.065, 8, 48), brass);
    crown.rotation.x = Math.PI / 2; crown.position.y = 5.45;
    crownRings.push(crown);

    // Sculpted central pedestal altar + hovering crystalline trade relic
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 1.05, 6), obsidian);
    altar.position.y = 0.62; altar.castShadow = altar.receiveShadow = true;
    const altarCap = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.72, 0.08, 6), brass);
    altarCap.position.y = 1.16;
    const relic = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: p.accent, emissive: p.accent, emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.6 }),
    );
    relic.position.y = 1.78;
    relics.push(relic);

    g.add(dais, sigil, crown, altar, altarCap, relic);
    scene.add(g);
    vfx.addLightHalo(p.x, 1.82, p.z, 2.1, p.accent);
  }

  return { spireRings, crownRings, relics, skyMat };
}
