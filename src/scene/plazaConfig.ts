import * as THREE from 'three';

export type TimeMood = 'twilight' | 'midnight' | 'dawn';
export type CameraPreset = 'orbit' | 'stall' | 'gate';

export interface MoodSpec {
  bg: number;
  fog: number;
  sun: number;
  sunInt: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  torchInt: number;
  portalA: number;
  portalB: number;
  mote: number;
  bloom: number;
}

export const MOODS: Record<TimeMood, MoodSpec> = {
  twilight: {
    bg: 0x1c182c, fog: 0x1c182c, sun: 0xffb878, sunInt: 2.0,
    hemiSky: 0x9aa8ff, hemiGround: 0x3b271c, hemiInt: 0.9, torchInt: 4.0,
    portalA: 0x1d4ed8, portalB: 0x38bdf8, mote: 0xffcb74, bloom: 0.42,
  },
  midnight: {
    bg: 0x090b18, fog: 0x090b18, sun: 0x6b8bff, sunInt: 0.85,
    hemiSky: 0x4f46e5, hemiGround: 0x111827, hemiInt: 0.55, torchInt: 5.8,
    portalA: 0x6d28d9, portalB: 0x22d3ee, mote: 0x67e8f9, bloom: 0.62,
  },
  dawn: {
    bg: 0x3b3148, fog: 0x463a52, sun: 0xffdfae, sunInt: 2.5,
    hemiSky: 0xffe4c4, hemiGround: 0x4a3525, hemiInt: 1.15, torchInt: 2.4,
    portalA: 0x0d9488, portalB: 0xfde68a, mote: 0xfff0b8, bloom: 0.34,
  },
};

export const CAM_VIEWS: Record<CameraPreset, { pos: THREE.Vector3; look: THREE.Vector3 }> = {
  orbit: { pos: new THREE.Vector3(6.8, 4.4, 8.6), look: new THREE.Vector3(0, 1.35, -1.2) },
  stall: { pos: new THREE.Vector3(1.95, 2.65, 4.45), look: new THREE.Vector3(-0.1, 1.25, 0.25) },
  gate: { pos: new THREE.Vector3(-2.6, 2.5, -0.35), look: new THREE.Vector3(0, 1.85, -5.0) },
};

export interface PropPlacement {
  key: string;
  x: number;
  y: number;
  z: number;
  ry?: number;
  scale?: number;
}

export const PLAZA_PROPS: readonly PropPlacement[] = [
  // Back monumental arch & flanking columns/banners
  { key: 'arch', x: 0, y: 0, z: -5.25, scale: 1.38 },
  { key: 'pillar', x: -3.4, y: 0, z: -4.8, scale: 1.15 },
  { key: 'pillar', x: 3.4, y: 0, z: -4.8, scale: 1.15 },
  { key: 'pillar', x: -5.2, y: 0, z: 0.8, scale: 1.05 },
  { key: 'pillar', x: 5.2, y: 0, z: 0.8, scale: 1.05 },
  { key: 'bannerBlue', x: -3.4, y: 1.55, z: -4.42 },
  { key: 'bannerGold', x: 3.4, y: 1.55, z: -4.42 },
  // Guild Trade Stall & wares (rotated 90deg to run wide across X)
  { key: 'stall', x: 0, y: 0, z: 1.3, ry: Math.PI / 2, scale: 0.92 },
  { key: 'coins', x: -1.05, y: 1.0, z: 1.28, ry: 0.3, scale: 0.85 },
  { key: 'candles', x: 1.05, y: 1.0, z: 1.24, ry: -0.2, scale: 1.0 },
  { key: 'bottle', x: -0.28, y: 1.0, z: 1.32, scale: 1.1 },
  { key: 'crates', x: -2.9, y: 0, z: 1.55, ry: 0.45, scale: 0.9 },
  { key: 'chest', x: 2.8, y: 0, z: 1.7, ry: -Math.PI * 0.28, scale: 0.85 },
  { key: 'crates', x: 3.3, y: 0, z: -1.6, ry: -0.4, scale: 0.92 },
  { key: 'crates', x: -3.6, y: 0, z: -1.4, ry: 0.65, scale: 0.88 },
];

export const TORCH_POSITIONS: readonly (readonly [number, number, number])[] = [
  [-2.1, 1.85, -4.45],
  [2.1, 1.85, -4.45],
  [-2.5, 1.65, 2.0],
  [2.5, 1.65, 2.0],
];
