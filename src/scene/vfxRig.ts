import * as THREE from 'three';

function mkCanvas(size: number, draw: (q: CanvasRenderingContext2D, r: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const q = c.getContext('2d')!;
  q.translate(size / 2, size / 2);
  draw(q, size / 2);
  return new THREE.CanvasTexture(c);
}

function softStops(n: number, k: number, rgb: string): [number, string][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const a = k * (Math.exp(-4.2 * u * u) - 0.015 * u) * (1 - u) ** 0.6;
    return [u, `rgba(${rgb},${Math.max(0, a).toFixed(3)})`];
  });
}

function radial(q: CanvasRenderingContext2D, r: number, stops: [number, string][]): void {
  const g = q.createRadialGradient(0, 0, 0, 0, 0, r);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  q.fillStyle = g;
  q.beginPath();
  q.arc(0, 0, r, 0, Math.PI * 2);
  q.fill();
}

const SPARK_COUNT = 64;
const STREAK_COUNT = 24;

interface StreakSlot {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class VfxRig {
  readonly group = new THREE.Group();
  private readonly glowTex: THREE.CanvasTexture;
  private readonly shockTex: THREE.CanvasTexture;
  private readonly streakTex: THREE.CanvasTexture;
  private readonly beamsTex: THREE.CanvasTexture;
  private readonly beamsMesh: THREE.Mesh;
  private readonly shockMesh: THREE.Mesh;
  private readonly shockMat: THREE.MeshBasicMaterial;
  private readonly halos: { sprite: THREE.Sprite; baseScale: number; phase: number }[] = [];
  private readonly streaks: StreakSlot[] = [];
  private readonly sparkPos = new Float32Array(SPARK_COUNT * 3);
  private readonly sparkCol = new Float32Array(SPARK_COUNT * 3);
  private readonly sparkVel = new Float32Array(SPARK_COUNT * 3);
  private readonly sparkLife = new Float32Array(SPARK_COUNT);
  private readonly sparkMax = new Float32Array(SPARK_COUNT);
  private readonly sparkGeo = new THREE.BufferGeometry();
  private sparkCursor = 0;
  private streakCursor = 0;
  private shockLife = 0;
  private shockMax = 0.55;

  constructor() {
    this.glowTex = mkCanvas(128, (q, r) => radial(q, r, softStops(12, 1, '255,244,218')));
    this.shockTex = mkCanvas(256, (q, r) =>
      radial(q, r, [[0, 'rgba(255,255,255,0)'], [0.64, 'rgba(255,255,255,0)'], [0.82, 'rgba(255,244,214,0.32)'], [0.91, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,255,255,0)']]),
    );
    const sc = document.createElement('canvas');
    sc.width = 128; sc.height = 24;
    const sq = sc.getContext('2d')!;
    for (let i = 0; i < 64; i++) {
      const u = i / 63;
      const h = 1 + 9 * u ** 1.5 * (u > 0.9 ? Math.sqrt(Math.max(0, 1 - ((u - 0.9) / 0.1) ** 2)) : 1);
      const grad = sq.createLinearGradient(0, 12 - h, 0, 12 + h);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, `rgba(255,255,255,${(u ** 1.4).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sq.fillStyle = grad;
      sq.fillRect(i * 2, 12 - h, 2, h * 2);
    }
    this.streakTex = new THREE.CanvasTexture(sc);

    this.beamsTex = mkCanvas(256, (q, r) => {
      const N = 12;
      for (let i = 0; i < N; i++) {
        const w = [0.14, 0.08, 0.17, 0.1, 0.19, 0.09][i % 6];
        const a = [0.8, 0.45, 0.72, 0.55, 0.95, 0.5][i % 6];
        const g = q.createRadialGradient(0, 0, r * 0.05, 0, 0, r * (0.85 + 0.14 * a));
        g.addColorStop(0, `rgba(255,255,255,${(0.22 * a).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(255,255,255,${(0.08 * a).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        q.fillStyle = g;
        q.beginPath(); q.moveTo(0, 0);
        const ang = (i / N) * Math.PI * 2;
        q.arc(0, 0, r, ang - w, ang + w); q.fill();
      }
    });

    // Volumetric Spire god-rays towering behind the 32m Rift Core
    this.beamsMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({ map: this.beamsTex, color: 0x38bdf8, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.beamsMesh.position.set(0, 10.5, -16.2);
    this.group.add(this.beamsMesh);

    // Expanding shockwave ring
    this.shockMat = new THREE.MeshBasicMaterial({ map: this.shockTex, color: 0xfbbf24, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.shockMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), this.shockMat);
    this.shockMesh.rotation.x = -Math.PI * 0.35;
    this.shockMesh.visible = false;
    this.group.add(this.shockMesh);

    // Pooled directional light streaks
    const streakGeo = new THREE.PlaneGeometry(0.65, 0.11);
    for (let i = 0; i < STREAK_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: this.streakTex, color: 0xfbbf24, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(streakGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.streaks.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.45 });
    }

    // Pooled Gaussian sparkles (single draw call)
    for (let i = 0; i < SPARK_COUNT; i++) this.sparkPos[i * 3 + 1] = -99;
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    const sparkMat = new THREE.PointsMaterial({ size: 0.42, map: this.glowTex, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
    const sparks = new THREE.Points(this.sparkGeo, sparkMat);
    sparks.frustumCulled = false;
    this.group.add(sparks);
  }

  addLightHalo(x: number, y: number, z: number, scale: number, colorHex: number): void {
    const mat = new THREE.SpriteMaterial({ map: this.glowTex, color: colorHex, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    this.group.add(sprite);
    this.halos.push({ sprite, baseScale: scale, phase: Math.random() * Math.PI * 2 });
  }

  setGateTint(hex: number): void {
    (this.beamsMesh.material as THREE.MeshBasicMaterial).color.setHex(hex);
  }

  spawnBurst(origin: THREE.Vector3, colorHex: number, sparks = 22, streaks = 10): void {
    const col = new THREE.Color(colorHex);
    this.shockMesh.position.copy(origin);
    this.shockMat.color.set(col);
    this.shockLife = this.shockMax = 0.52;
    this.shockMesh.visible = true;

    for (let i = 0; i < streaks; i++) {
      const slot = this.streaks[this.streakCursor++ % STREAK_COUNT];
      const ang = (i / streaks) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = 2.6 + Math.random() * 2.2;
      slot.vel.set(Math.cos(ang) * spd, 0.8 + Math.random() * 2.2, Math.sin(ang) * spd * 0.6);
      slot.mesh.position.copy(origin);
      slot.mesh.rotation.set(0, 0, Math.atan2(slot.vel.y, slot.vel.x));
      (slot.mesh.material as THREE.MeshBasicMaterial).color.set(col);
      slot.life = slot.maxLife = 0.36 + Math.random() * 0.2;
      slot.mesh.visible = true;
    }

    for (let i = 0; i < sparks; i++) {
      const idx = this.sparkCursor++ % SPARK_COUNT;
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 2.2;
      this.sparkPos[idx * 3] = origin.x; this.sparkPos[idx * 3 + 1] = origin.y; this.sparkPos[idx * 3 + 2] = origin.z;
      this.sparkVel[idx * 3] = Math.cos(a) * sp * 0.7; this.sparkVel[idx * 3 + 1] = 1.2 + Math.random() * 2.3; this.sparkVel[idx * 3 + 2] = Math.sin(a) * sp * 0.7;
      this.sparkCol[idx * 3] = col.r; this.sparkCol[idx * 3 + 1] = col.g; this.sparkCol[idx * 3 + 2] = col.b;
      this.sparkLife[idx] = this.sparkMax[idx] = 0.5 + Math.random() * 0.45;
    }
    this.sparkGeo.getAttribute('position').needsUpdate = true;
    this.sparkGeo.getAttribute('color').needsUpdate = true;
  }

  update(dt: number, elapsed: number, cam: THREE.Camera): void {
    this.beamsMesh.rotation.z = elapsed * 0.12;
    (this.beamsMesh.material as THREE.MeshBasicMaterial).opacity = 0.38 + Math.sin(elapsed * 1.4) * 0.08;
    for (const h of this.halos) {
      const pulse = 1 + Math.sin(elapsed * 6.5 + h.phase) * 0.11 + Math.sin(elapsed * 13 + h.phase) * 0.04;
      h.sprite.scale.setScalar(h.baseScale * pulse);
    }
    if (this.shockLife > 0) {
      this.shockLife = Math.max(0, this.shockLife - dt);
      const t = 1 - this.shockLife / this.shockMax;
      const eased = 1 - (1 - t) ** 3;
      this.shockMesh.scale.setScalar(0.25 + eased * 1.85);
      this.shockMat.opacity = (1 - t) * 0.85;
      this.shockMesh.lookAt(cam.position);
      if (this.shockLife <= 0) this.shockMesh.visible = false;
    }
    for (const s of this.streaks) {
      if (s.life <= 0) continue;
      s.life = Math.max(0, s.life - dt);
      s.vel.multiplyScalar(Math.pow(0.18, dt));
      s.mesh.position.addScaledVector(s.vel, dt);
      const fade = s.life / s.maxLife;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      s.mesh.scale.set(0.6 + fade * 0.8, 0.7 + fade * 0.5, 1);
      if (s.life <= 0) s.mesh.visible = false;
    }
    let dirty = false;
    for (let i = 0; i < SPARK_COUNT; i++) {
      if (this.sparkLife[i] <= 0) continue;
      dirty = true;
      this.sparkLife[i] -= dt;
      if (this.sparkLife[i] <= 0) { this.sparkPos[i * 3 + 1] = -99; continue; }
      this.sparkVel[i * 3 + 1] -= 2.9 * dt;
      this.sparkPos[i * 3] += this.sparkVel[i * 3] * dt;
      this.sparkPos[i * 3 + 1] += this.sparkVel[i * 3 + 1] * dt;
      this.sparkPos[i * 3 + 2] += this.sparkVel[i * 3 + 2] * dt;
      const f = 0.96 + (this.sparkLife[i] / this.sparkMax[i]) * 0.035;
      this.sparkCol[i * 3] *= f; this.sparkCol[i * 3 + 1] *= f; this.sparkCol[i * 3 + 2] *= f;
    }
    if (dirty) { this.sparkGeo.getAttribute('position').needsUpdate = true; this.sparkGeo.getAttribute('color').needsUpdate = true; }
  }

  dispose(): void {
    this.glowTex.dispose(); this.shockTex.dispose(); this.streakTex.dispose(); this.beamsTex.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh; m.geometry?.dispose();
      (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((mat) => mat.dispose());
    });
  }
}
