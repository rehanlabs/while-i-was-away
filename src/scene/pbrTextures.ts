import * as THREE from 'three';

export interface PbrMapSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy);
  const b = hash2D(ix + 1, iy);
  const c = hash2D(ix, iy + 1);
  const d = hash2D(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function configureTex(canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural 512px wet-obsidian architectural plaza slabs with brass hairline inlays. */
export function createObsidianFloorMaps(): PbrMapSet {
  const size = 512;
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = colC.height = rghC.width = rghC.height = bmpC.width = bmpC.height = size;

  const cq = colC.getContext('2d')!;
  const rq = rghC.getContext('2d')!;
  const bq = bmpC.getContext('2d')!;

  const cImg = cq.createImageData(size, size);
  const rImg = rq.createImageData(size, size);
  const bImg = bq.createImageData(size, size);

  const tiles = 4;
  const step = size / tiles;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n1 = smoothNoise(x * 0.02, y * 0.02);
      const n2 = smoothNoise(x * 0.075, y * 0.075);
      const puddle = Math.max(0, Math.min(1, (n1 * 0.72 + n2 * 0.28 - 0.36) * 2.2));

      const tx = Math.floor(x / step);
      const ty = Math.floor(y / step);
      const tileTone = (hash2D(tx, ty) - 0.5) * 14;
      const lx = x % step;
      const ly = y % step;
      const edge = Math.min(lx, step - lx, ly, step - ly);
      const isSeam = edge < 2;
      const isInlay = (tx + ty) % 2 === 0 && edge >= 2 && edge < 4.5;

      let r = 24 + tileTone + n2 * 10 - puddle * 7;
      let g = 27 + tileTone + n2 * 11 - puddle * 6;
      let b = 38 + tileTone + n2 * 14 - puddle * 4;
      let rough = 152 - puddle * 112 + n2 * 24; // wet rain-sheen mirrors vs matte slate
      let bump = 165 + tileTone * 1.4 + n2 * 28;

      if (isSeam) {
        r = 10; g = 11; b = 16;
        rough = 215;
        bump = 42;
      } else if (isInlay) {
        r = 148; g = 118; b = 68;
        rough = 82;
        bump = 195;
      }

      cImg.data[idx] = Math.max(0, Math.min(255, r));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[idx + 3] = 255;

      const rv = Math.max(24, Math.min(240, rough));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;

      const bv = Math.max(0, Math.min(255, bump));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }

  cq.putImageData(cImg, 0, 0);
  rq.putImageData(rImg, 0, 0);
  bq.putImageData(bImg, 0, 0);

  const map = configureTex(colC, 12, 12, true);
  const roughnessMap = configureTex(rghC, 12, 12, false);
  const bumpMap = configureTex(bmpC, 12, 12, false);
  return {
    map, roughnessMap, bumpMap,
    dispose: () => { map.dispose(); roughnessMap.dispose(); bumpMap.dispose(); },
  };
}

/** Procedural vertically fluted dark basalt with subtle recessed bronze ribs. */
export function createMonolithMaps(): PbrMapSet {
  const size = 256;
  const colC = document.createElement('canvas');
  const rghC = document.createElement('canvas');
  const bmpC = document.createElement('canvas');
  colC.width = colC.height = rghC.width = rghC.height = bmpC.width = bmpC.height = size;
  const cq = colC.getContext('2d')!;
  const rq = rghC.getContext('2d')!;
  const bq = bmpC.getContext('2d')!;

  const cImg = cq.createImageData(size, size);
  const rImg = rq.createImageData(size, size);
  const bImg = bq.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const band = y % 64 < 2;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const flute = Math.sin((x / size) * Math.PI * 16) * 0.5 + 0.5;
      const grain = smoothNoise(x * 0.11, y * 0.04);
      const r = band ? 132 : 26 + flute * 18 + grain * 10;
      const g = band ? 102 : 28 + flute * 19 + grain * 10;
      const b = band ? 58 : 38 + flute * 22 + grain * 12;
      const rough = band ? 92 : 120 + (1 - flute) * 70 + grain * 20;
      const bump = band ? 60 : 90 + flute * 140;
      cImg.data[idx] = r; cImg.data[idx + 1] = g; cImg.data[idx + 2] = b; cImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough; rImg.data[idx + 3] = 255;
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bump; bImg.data[idx + 3] = 255;
    }
  }
  cq.putImageData(cImg, 0, 0);
  rq.putImageData(rImg, 0, 0);
  bq.putImageData(bImg, 0, 0);

  const map = configureTex(colC, 1, 2, true);
  const roughnessMap = configureTex(rghC, 1, 2, false);
  const bumpMap = configureTex(bmpC, 1, 2, false);
  return {
    map, roughnessMap, bumpMap,
    dispose: () => { map.dispose(); roughnessMap.dispose(); bumpMap.dispose(); },
  };
}

/** Bakes a procedural twilight/amber-horizon PMREM environment map for metallic & wet-stone reflections. */
export function createStudioEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 nadir = vec3(0.04, 0.05, 0.10);
        vec3 horizon = vec3(0.55, 0.36, 0.24);
        vec3 zenith = vec3(0.10, 0.14, 0.30);
        vec3 col = h < 0.5 ? mix(nadir, horizon, smoothstep(0.28, 0.5, h)) : mix(horizon, zenith, smoothstep(0.5, 0.88, h));
        float keyGlow = pow(max(0.0, dot(vDir, normalize(vec3(0.0, 0.28, -1.0)))), 8.0);
        col += vec3(0.32, 0.65, 0.95) * keyGlow * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  const warmPanel = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.2), ringMat);
  warmPanel.position.set(10, 4, 6);
  warmPanel.lookAt(0, 0, 0);
  envScene.add(warmPanel);

  const coolMat = new THREE.MeshBasicMaterial({ color: 0x52c7ff });
  const coolPanel = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), coolMat);
  coolPanel.position.set(-8, 6, -10);
  coolPanel.lookAt(0, 0, 0);
  envScene.add(coolPanel);

  const rt = pmrem.fromScene(envScene, 0.04);
  domeGeo.dispose(); domeMat.dispose();
  warmPanel.geometry.dispose(); ringMat.dispose();
  coolPanel.geometry.dispose(); coolMat.dispose();
  pmrem.dispose();
  return rt.texture;
}
