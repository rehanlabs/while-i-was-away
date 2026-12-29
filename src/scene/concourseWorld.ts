import * as THREE from 'three';
import type { TimeMood, TradeFxKind } from '../audio/soundEngine';
import type { PlayerController } from '../input/controller';
import { buildConcourseArchitecture, MOODS, PAVILIONS, WAYPOINTS, type ConcourseBuilt } from './concourseLayout';
import { createHumanoid, disposeSharedHumanoidGeo, type HumanoidRig } from './humanoid';
import { createMonolithMaps, createObsidianFloorMaps, createStudioEnvMap, type PbrMapSet } from './pbrTextures';
import { createConcourseMotes, createRiftCore } from './portalShader';
import { VfxRig } from './vfxRig';

export interface WorldStats { fps: number; drawCalls: number; triangles: number; zone: string }
export interface WorldEvents { onFootstep?: () => void }
interface Citizen { rig: HumanoidRig; target: THREE.Vector2; wait: number; speed: number }

const FX_HEX: Record<TradeFxKind, number> = { gold: 0xfbbf24, trust: 0x34d399, warn: 0xf43f5e };

export class ConcourseWorld {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.2, 160);
  private readonly fog = new THREE.FogExp2(MOODS.twilight.fog, MOODS.twilight.fogDens);
  private readonly sun = new THREE.DirectionalLight(MOODS.twilight.sun, MOODS.twilight.sunInt);
  private readonly hemi = new THREE.HemisphereLight(MOODS.twilight.hemiSky, MOODS.twilight.hemiGround, MOODS.twilight.hemiInt);
  private readonly bgColor = new THREE.Color(MOODS.twilight.bg);
  private readonly floorMaps: PbrMapSet;
  private readonly monolithMaps: PbrMapSet;
  private readonly envMap: THREE.Texture;
  private readonly rift = createRiftCore();
  private readonly motes: ReturnType<typeof createConcourseMotes>;
  private readonly vfx = new VfxRig();
  private readonly built: ConcourseBuilt;
  private readonly player: HumanoidRig;
  private readonly citizens: Citizen[] = [];
  private readonly isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
  private mood: TimeMood = 'twilight';
  private titleMode = true;
  private stepTimer = 0;
  private recoilY = 0;
  private recoilVel = 0;
  private elapsed = 0;
  private lastTime = performance.now();
  private avgFrameMs = 16.6;
  private rafId = 0;
  private readonly camGoal = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly moveVec = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement, private readonly input: PlayerController, private readonly events: WorldEvents = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.scene.background = this.bgColor; this.scene.fog = this.fog;

    this.floorMaps = createObsidianFloorMaps();
    this.monolithMaps = createMonolithMaps();
    this.envMap = createStudioEnvMap(this.renderer);
    this.scene.environment = this.envMap;

    this.sun.position.set(16, 28, 18); this.sun.castShadow = true;
    const s = this.isMobile ? 512 : 1024; this.sun.shadow.mapSize.set(s, s);
    Object.assign(this.sun.shadow.camera, { near: 4, far: 72, left: -24, right: 24, top: 24, bottom: -24 });

    this.motes = createConcourseMotes(this.isMobile ? 95 : 165);
    this.scene.add(this.hemi, this.sun, this.rift.mesh, this.rift.beaconLight, this.motes.points, this.vfx.group);
    this.built = buildConcourseArchitecture(this.scene, this.floorMaps, this.monolithMaps, this.vfx);

    this.player = createHumanoid({ cloakHex: 0x1e2433, trimHex: 0xc9a25e, accentHex: 0x38bdf8, scale: 1.04 });
    this.player.root.position.set(0, 0, 10.6); this.player.root.rotation.y = Math.PI;
    const footGlow = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.52, 32),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.6, side: THREE.DoubleSide }),
    );
    footGlow.rotation.x = -Math.PI / 2; footGlow.position.y = 0.05;
    this.player.root.add(footGlow);
    this.scene.add(this.player.root);
    this.spawnCitizens(12);

    window.addEventListener('resize', this.handleResize);
    this.handleResize();
    this.tick(this.lastTime);
  }

  private spawnCitizens(count: number): void {
    const palettes = [[0x273043, 0x9fa8b8, 0x38bdf8], [0x3b2838, 0xc9a25e, 0xf59e0b], [0x1d3538, 0x94b8b5, 0x2dd4bf], [0x2a243d, 0xb8a6cf, 0xa78bfa]];
    for (let i = 0; i < count; i++) {
      const [cloakHex, trimHex, accentHex] = palettes[i % palettes.length];
      const rig = createHumanoid({ cloakHex, trimHex, accentHex, scale: 0.92 + (i % 3) * 0.06 });
      const wp = WAYPOINTS[i % WAYPOINTS.length];
      rig.root.position.set(wp.x + (Math.random() - 0.5) * 3, 0, wp.y + (Math.random() - 0.5) * 3);
      this.scene.add(rig.root);
      this.citizens.push({ rig, target: WAYPOINTS[(i + 2) % WAYPOINTS.length].clone(), wait: Math.random() * 1.5, speed: 1.55 + Math.random() * 0.75 });
    }
  }

  enterConcourse(): void {
    this.titleMode = false; this.input.setActive(true);
    this.vfx.spawnBurst(this.player.root.position.clone().setY(1.2), 0xfbbf24, 24, 10);
  }

  setMood(mood: TimeMood): void {
    this.mood = mood;
    const isProxy = mood === 'midnight';
    this.player.setProxyMode(isProxy, 0x22d3ee);
    this.motes.setColor(MOODS[mood].mote);
    this.vfx.setGateTint(MOODS[mood].riftB);
    this.vfx.spawnBurst(this.player.root.position.clone().setY(1.3), isProxy ? 0x22d3ee : 0xfbbf24, 26, 12);
    this.recoilVel += 1.2;
  }

  triggerPulseFx(): void {
    this.vfx.spawnBurst(new THREE.Vector3(0, 1.8, 7.0), FX_HEX[this.mood === 'midnight' ? 'trust' : 'gold'], 28, 12);
    this.recoilVel += 1.6;
  }

  private getCurrentZone(): string {
    const p = this.player.root.position;
    for (const pv of PAVILIONS) if (Math.hypot(p.x - pv.x, p.z - pv.z) < 3.4) return pv.name;
    return Math.hypot(p.x, p.z + 14) < 7.2 ? 'ASCENSION SPIRE' : 'CONCOURSE 01';
  }

  getStats(): WorldStats {
    return { fps: Math.round(1000 / Math.max(1, this.avgFrameMs)), drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, zone: this.getCurrentZone() };
  }

  private handleResize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private tick = (now: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.avgFrameMs = this.avgFrameMs * 0.92 + (now - this.lastTime) * 0.08;
    this.lastTime = now; this.elapsed += dt;

    const m = MOODS[this.mood];
    this.bgColor.lerp(new THREE.Color(m.bg), dt * 2.2);
    this.fog.color.lerp(new THREE.Color(m.fog), dt * 2.2);
    this.fog.density += (m.fogDens - this.fog.density) * dt * 2.2;
    this.sun.color.lerp(new THREE.Color(m.sun), dt * 2.2);
    this.sun.intensity += (m.sunInt - this.sun.intensity) * dt * 2.2;
    this.hemi.color.lerp(new THREE.Color(m.hemiSky), dt * 2.2);
    this.hemi.intensity += (m.hemiInt - this.hemi.intensity) * dt * 2.2;
    this.built.skyMat.uniforms.uBottom.value.lerp(new THREE.Color(m.skyBot), dt * 2.2);
    this.built.skyMat.uniforms.uTop.value.lerp(new THREE.Color(m.skyTop), dt * 2.2);
    this.rift.material.uniforms.uTime.value = this.elapsed;
    this.rift.material.uniforms.uColorA.value.lerp(new THREE.Color(m.riftA), dt * 2.2);
    this.rift.material.uniforms.uColorB.value.lerp(new THREE.Color(m.riftB), dt * 2.2);
    this.rift.beaconLight.color.lerp(new THREE.Color(m.riftB), dt * 2.2);

    this.built.spireRings.forEach((r, i) => {
      r.rotation.x = this.elapsed * (0.28 + i * 0.14) * (i % 2 === 0 ? 1 : -1);
      r.rotation.y = this.elapsed * (0.4 - i * 0.1);
    });
    this.built.crownRings.forEach((r, i) => { r.rotation.z = this.elapsed * (0.22 + i * 0.04); r.position.y = 5.45 + Math.sin(this.elapsed * 1.1 + i) * 0.12; });
    this.built.relics.forEach((r, i) => { r.rotation.y = this.elapsed * 1.1 + i; r.position.y = 1.78 + Math.sin(this.elapsed * 2.0 + i) * 0.1; });
    this.motes.update(dt, this.elapsed);
    this.vfx.update(dt, this.elapsed, this.camera);

    const inp = this.input.sample();
    const moveMag = Math.hypot(inp.moveX, inp.moveZ);
    const speed = moveMag * (inp.sprint ? 7.2 : 4.2);
    if (moveMag > 0.05) {
      this.fwd.set(-Math.sin(inp.yaw), 0, -Math.cos(inp.yaw));
      this.right.set(Math.cos(inp.yaw), 0, -Math.sin(inp.yaw));
      this.moveVec.set(0, 0, 0).addScaledVector(this.fwd, -inp.moveZ).addScaledVector(this.right, inp.moveX).normalize();
      const pos = this.player.root.position;
      pos.x += this.moveVec.x * speed * dt; pos.z += this.moveVec.z * speed * dt;
      const distOut = Math.hypot(pos.x, pos.z + 1);
      if (distOut > 22.5) { pos.x *= 22.5 / distOut; pos.z = (pos.z + 1) * (22.5 / distOut) - 1; }
      const dSpire = Math.hypot(pos.x, pos.z + 14);
      if (dSpire < 4.9) { pos.x *= 4.9 / Math.max(0.1, dSpire); pos.z = (pos.z + 14) * (4.9 / Math.max(0.1, dSpire)) - 14; }
      for (const pv of PAVILIONS) {
        const dx = pos.x - pv.x; const dz = pos.z - pv.z; const d = Math.hypot(dx, dz);
        if (d < 1.38) { const k = 1.38 / Math.max(0.05, d); pos.x = pv.x + dx * k; pos.z = pv.z + dz * k; }
      }
      let diff = Math.atan2(this.moveVec.x, this.moveVec.z) - this.player.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      this.player.root.rotation.y += diff * Math.min(1, dt * 10);
      this.stepTimer -= dt * (inp.sprint ? 1.45 : 1);
      if (this.stepTimer <= 0) { this.stepTimer = 0.44; this.events.onFootstep?.(); }
    }
    this.player.updateGait(dt, speed, this.elapsed);

    for (const c of this.citizens) {
      if (c.wait > 0) { c.wait -= dt; c.rig.updateGait(dt, 0, this.elapsed); continue; }
      const pos = c.rig.root.position;
      const dx = c.target.x - pos.x; const dz = c.target.y - pos.z; const d = Math.hypot(dx, dz);
      if (d < 0.7) { c.wait = 1.6 + Math.random() * 2.8; c.target.copy(WAYPOINTS[Math.floor(Math.random() * WAYPOINTS.length)]); c.rig.updateGait(dt, 0, this.elapsed); }
      else {
        pos.x += (dx / d) * c.speed * dt; pos.z += (dz / d) * c.speed * dt;
        for (const pv of PAVILIONS) {
          const ax = pos.x - pv.x; const az = pos.z - pv.z; const ad = Math.hypot(ax, az);
          if (ad < 1.45) { const k = 1.45 / Math.max(0.05, ad); pos.x = pv.x + ax * k; pos.z = pv.z + az * k; }
        }
        c.rig.root.rotation.y = Math.atan2(dx, dz); c.rig.updateGait(dt, c.speed, this.elapsed);
      }
    }

    this.recoilVel += (-110 * this.recoilY - 13 * this.recoilVel) * dt;
    this.recoilY += this.recoilVel * dt;
    if (this.titleMode) {
      this.camGoal.set(Math.sin(this.elapsed * 0.12) * 18, 7.6 + Math.sin(this.elapsed * 0.09) * 1.1, Math.cos(this.elapsed * 0.12) * 18 - 1);
      this.camLook.set(0, 4.2, -9.5);
    } else {
      const p = this.player.root.position;
      const ch = Math.cos(inp.pitch) * inp.zoom; const cv = Math.sin(inp.pitch) * inp.zoom;
      this.camGoal.set(p.x + Math.sin(inp.yaw) * ch, p.y + 1.85 + cv + this.recoilY * 0.25, p.z + Math.cos(inp.yaw) * ch);
      this.camLook.set(p.x, p.y + 1.55, p.z);
    }
    this.camera.position.lerp(this.camGoal, Math.min(1, dt * (this.titleMode ? 2 : 8)));
    this.camera.lookAt(this.camLook);
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId); window.removeEventListener('resize', this.handleResize);
    this.floorMaps.dispose(); this.monolithMaps.dispose(); this.envMap.dispose();
    this.motes.dispose(); this.vfx.dispose(); disposeSharedHumanoidGeo();
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh; m.geometry?.dispose();
      (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((mat) => mat.dispose());
    });
    this.renderer.dispose();
  }
}
