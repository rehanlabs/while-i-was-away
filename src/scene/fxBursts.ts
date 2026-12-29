import * as THREE from 'three';

const MAX_PARTICLES = 96;

function createGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** Pooled single-draw-call particle burst system (zero per-click allocation). */
export class BurstFx {
  readonly points: THREE.Points;
  private readonly positions = new Float32Array(MAX_PARTICLES * 3);
  private readonly colors = new Float32Array(MAX_PARTICLES * 3);
  private readonly vel = new Float32Array(MAX_PARTICLES * 3);
  private readonly life = new Float32Array(MAX_PARTICLES);
  private readonly maxLife = new Float32Array(MAX_PARTICLES);
  private readonly geo = new THREE.BufferGeometry();
  private readonly tex: THREE.CanvasTexture;
  private readonly mat: THREE.PointsMaterial;
  private cursor = 0;

  constructor() {
    for (let i = 0; i < MAX_PARTICLES; i++) this.positions[i * 3 + 1] = -99;
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.tex = createGlowTexture();
    this.mat = new THREE.PointsMaterial({
      size: 0.28,
      map: this.tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  spawn(origin: THREE.Vector3, colorHex: number, count = 24): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 2.4;
      this.positions[idx * 3] = origin.x;
      this.positions[idx * 3 + 1] = origin.y;
      this.positions[idx * 3 + 2] = origin.z;
      this.vel[idx * 3] = Math.cos(angle) * speed * 0.7;
      this.vel[idx * 3 + 1] = 1.4 + Math.random() * 2.4;
      this.vel[idx * 3 + 2] = Math.sin(angle) * speed * 0.7;
      this.colors[idx * 3] = col.r;
      this.colors[idx * 3 + 1] = col.g;
      this.colors[idx * 3 + 2] = col.b;
      this.life[idx] = this.maxLife[idx] = 0.55 + Math.random() * 0.45;
    }
    this.geo.getAttribute('position').needsUpdate = true;
    this.geo.getAttribute('color').needsUpdate = true;
  }

  update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      dirty = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -99;
        continue;
      }
      this.vel[i * 3 + 1] -= 4.2 * dt;
      this.positions[i * 3] += this.vel[i * 3] * dt;
      this.positions[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const fade = Math.max(0, this.life[i] / this.maxLife[i]);
      this.colors[i * 3] *= 0.96 + fade * 0.03;
      this.colors[i * 3 + 1] *= 0.96 + fade * 0.03;
      this.colors[i * 3 + 2] *= 0.96 + fade * 0.03;
    }
    if (dirty) {
      this.geo.getAttribute('position').needsUpdate = true;
      this.geo.getAttribute('color').needsUpdate = true;
    }
  }

  dispose(): void {
    this.geo.dispose();
    this.tex.dispose();
    this.mat.dispose();
  }
}
