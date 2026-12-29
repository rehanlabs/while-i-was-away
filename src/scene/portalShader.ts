import * as THREE from 'three';

const PORTAL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PORTAL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    vec2 centered = (vUv - vec2(0.5, 0.48)) * vec2(2.05, 1.85);
    float dist = length(centered);
    float angle = atan(centered.y, centered.x);

    float swirl = sin(angle * 4.0 + dist * 9.0 - uTime * 2.1) * 0.5 + 0.5;
    float ripple = sin(dist * 15.0 - uTime * 3.0 + swirl * 1.4) * 0.5 + 0.5;
    float rim = smoothstep(0.62, 0.88, dist) * (1.0 - smoothstep(0.88, 1.0, dist));
    float core = 1.0 - smoothstep(0.0, 0.92, dist);
    float alpha = smoothstep(1.0, 0.72, dist) * (0.78 + 0.18 * swirl);

    vec3 col = mix(uColorA, uColorB, clamp(ripple * 0.65 + swirl * 0.35, 0.0, 1.0));
    col += vec3(0.65, 0.85, 1.0) * rim * (1.45 + 0.35 * sin(uTime * 3.6));
    col += uColorB * pow(core, 2.2) * 0.85;

    float sparkle = step(0.992, hash(floor(vUv * 42.0) + floor(uTime * 5.0))) * core;
    col += vec3(1.0) * sparkle * 0.9;

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createFloorGate(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  rimLight: THREE.PointLight;
} {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x1e40af) },
      uColorB: { value: new THREE.Color(0x38bdf8) },
    },
    vertexShader: PORTAL_VERT,
    fragmentShader: PORTAL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 3.0), material);
  mesh.position.set(0, 1.75, -5.0);

  const rimLight = new THREE.PointLight(0x38bdf8, 4.2, 12, 1.5);
  rimLight.position.set(0, 2.0, -4.15);

  return { mesh, material, rimLight };
}

function createMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function createPlazaMotes(count = 140): {
  points: THREE.Points;
  update: (dt: number, elapsed: number) => void;
  setColor: (hex: number) => void;
} {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = 0.25 + Math.random() * 4.4;
    positions[i * 3 + 2] = -5.4 + Math.random() * 11;
    speeds[i] = 0.14 + Math.random() * 0.28;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xffd27a,
    size: 0.14,
    map: createMoteTexture(),
    alphaTest: 0.02,
    transparent: true,
    opacity: 0.85,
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
        let y = attr.getY(i) + speeds[i] * dt;
        if (y > 4.9) y = 0.25;
        attr.setY(i, y);
        attr.setX(i, attr.getX(i) + Math.sin(elapsed * 0.7 + i) * 0.0025);
      }
      attr.needsUpdate = true;
    },
    setColor: (hex: number) => {
      mat.color.setHex(hex);
    },
  };
}
