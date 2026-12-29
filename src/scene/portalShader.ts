import * as THREE from 'three';

const CORE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    float fresnel = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 2.2);
    float band1 = sin(vUv.y * 26.0 - uTime * 3.1 + sin(vUv.x * 12.566 + uTime) * 1.1) * 0.5 + 0.5;
    float band2 = sin(vUv.y * 10.0 + uTime * 1.7 - vUv.x * 12.566) * 0.5 + 0.5;
    float vFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float plasma = mix(band1, band2, 0.45);
    vec3 col = mix(uColorA, uColorB, clamp(plasma * 0.7 + fresnel * 0.5, 0.0, 1.0));
    col += vec3(0.95, 0.98, 1.0) * pow(fresnel, 3.0) * 1.15;
    float alpha = (0.34 + plasma * 0.36 + fresnel * 0.45) * vFade;
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Tall hand-written GLSL energy column inside the 32m Central Ascension Spire. */
export function createRiftCore(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  beaconLight: THREE.PointLight;
} {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x1e40af) },
      uColorB: { value: new THREE.Color(0x38bdf8) },
    },
    vertexShader: CORE_VERT,
    fragmentShader: CORE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.65, 24, 24, 1, true), material);
  mesh.position.set(0, 12.2, -14);

  const beaconLight = new THREE.PointLight(0x38bdf8, 14, 34, 1.45);
  beaconLight.position.set(0, 6.0, -11.5);

  return { mesh, material, beaconLight };
}

function createSoftDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** Wide atmospheric ember/light-dust field across the 50m concourse. */
export function createConcourseMotes(count = 160): {
  points: THREE.Points;
  update: (dt: number, elapsed: number) => void;
  setColor: (hex: number) => void;
  dispose: () => void;
} {
  const pos = new Float32Array(count * 3);
  const spd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 46;
    pos[i * 3 + 1] = 0.5 + Math.random() * 16;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 46 - 4;
    spd[i] = 0.22 + Math.random() * 0.45;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tex = createSoftDiscTexture();
  const mat = new THREE.PointsMaterial({
    color: 0xffd27a,
    size: 0.24,
    map: tex,
    alphaTest: 0.02,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);

  return {
    points,
    update: (dt: number, elapsed: number) => {
      const attr = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < count; i++) {
        let y = attr.getY(i) + spd[i] * dt;
        if (y > 17) y = 0.5;
        attr.setY(i, y);
        attr.setX(i, attr.getX(i) + Math.sin(elapsed * 0.45 + i * 0.7) * 0.005);
      }
      attr.needsUpdate = true;
    },
    setColor: (hex: number) => { mat.color.setHex(hex); },
    dispose: () => { geo.dispose(); tex.dispose(); mat.dispose(); },
  };
}
