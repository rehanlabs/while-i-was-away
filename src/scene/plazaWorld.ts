import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { TradeFxKind } from '../audio/soundEngine';
import { AssetBank } from './assetLoader';
import { BurstFx } from './fxBursts';
import { CAM_VIEWS, MOODS, PLAZA_PROPS, TORCH_POSITIONS, type CameraPreset, type TimeMood } from './plazaConfig';
import { createFloorGate, createPlazaMotes } from './portalShader';

export type { CameraPreset, TimeMood } from './plazaConfig';
export interface WorldStats { fps: number; drawCalls: number; triangles: number }
export interface WorldEvents { onFootstep?: () => void; onVisitorArrive?: () => void }

const FX_HEX: Record<TradeFxKind, number> = { gold: 0xfbbf24, trust: 0x34d399, warn: 0xf43f5e };
const COUNTER_FX_POS = new THREE.Vector3(0, 1.35, 1.2);
const KEEPER_FX_POS = new THREE.Vector3(0, 1.35, 2.65);

export class PlazaWorld {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 80);
  private readonly fog = new THREE.FogExp2(MOODS.twilight.fog, 0.042);
  private readonly sun = new THREE.DirectionalLight(MOODS.twilight.sun, MOODS.twilight.sunInt);
  private readonly hemi = new THREE.HemisphereLight(MOODS.twilight.hemiSky, MOODS.twilight.hemiGround, MOODS.twilight.hemiInt);
  private readonly torchLights: THREE.PointLight[] = [];
  private readonly portal: ReturnType<typeof createFloorGate>;
  private readonly motes: ReturnType<typeof createPlazaMotes>;
  private readonly bursts = new BurstFx();
  private readonly mixers: THREE.AnimationMixer[] = [];
  private readonly keeperMats: THREE.MeshStandardMaterial[] = [];
  private readonly keeperOrigColor = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private readonly proxyHalo: THREE.Mesh;
  private visitorGroup: THREE.Group | null = null;
  private visitorMixer: THREE.AnimationMixer | null = null;
  private visitorClips: THREE.AnimationClip[] = [];
  private visitorAction: THREE.AnimationAction | null = null;
  private visitorIndex = 0;
  private visitorZ = -4.3;
  private visitorArrived = false;
  private stepTimer = 0;
  private shakeAmt = 0;
  private mood: TimeMood = 'twilight';
  private preset: CameraPreset = 'stall';
  private readonly isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
  private readonly bgColor = new THREE.Color(MOODS.twilight.bg);
  private readonly camTargetPos = CAM_VIEWS.stall.pos.clone();
  private readonly camTargetLook = CAM_VIEWS.stall.look.clone();
  private readonly camCurrentLook = CAM_VIEWS.stall.look.clone();
  private rafId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private avgFrameMs = 16.6;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly bank: AssetBank, private readonly events: WorldEvents = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.isMobile, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.isMobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene.background = this.bgColor;
    this.scene.fog = this.fog;
    this.camera.position.copy(CAM_VIEWS.stall.pos);
    this.camera.lookAt(CAM_VIEWS.stall.look);
    this.sun.position.set(6, 9, 6); this.sun.castShadow = true;
    const s = this.isMobile ? 512 : 1024; this.sun.shadow.mapSize.set(s, s);
    Object.assign(this.sun.shadow.camera, { near: 1, far: 26, left: -8.5, right: 8.5, top: 8.5, bottom: -8.5 });
    this.portal = createFloorGate(); this.motes = createPlazaMotes(this.isMobile ? 80 : 140);
    this.scene.add(this.hemi, this.sun, this.portal.mesh, this.portal.rimLight, this.motes.points, this.bursts.points);
    this.proxyHalo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.032, 10, 32), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 }));
    this.proxyHalo.rotation.x = Math.PI / 2; this.proxyHalo.visible = false; this.scene.add(this.proxyHalo);
    this.buildPlaza(); this.buildKeeper();
    this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bs = this.isMobile ? 0.5 : 1;
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.max(1, window.innerWidth * bs), Math.max(1, window.innerHeight * bs)), MOODS.twilight.bloom, 0.55, 0.82);
    this.composer.addPass(this.bloomPass); this.composer.addPass(new OutputPass());
    window.addEventListener('resize', this.handleResize);
    this.handleResize(); this.spawnVisitor(); this.tick(this.lastTime);
  }

  private place(key: string, x: number, y: number, z: number, ry = 0, scale = 1): void {
    const obj = this.bank.cloneStatic(key);
    obj.position.set(x, y, z); obj.rotation.y = ry; obj.scale.setScalar(scale);
    this.scene.add(obj);
  }

  private buildPlaza(): void {
    for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) this.place('floor', gx * 4, 0, gz * 4 - 1);
    for (const p of PLAZA_PROPS) this.place(p.key, p.x, p.y, p.z, p.ry ?? 0, p.scale ?? 1);
    for (const [tx, ty, tz] of TORCH_POSITIONS) {
      this.place('torch', tx, ty, tz, 0, 0.95);
      const light = new THREE.PointLight(0xff9d3b, MOODS.twilight.torchInt, 9, 1.6);
      light.position.set(tx, ty + 0.45, tz + 0.15);
      this.torchLights.push(light); this.scene.add(light);
    }
  }

  private buildKeeper(): void {
    const { root, animations } = this.bank.cloneSkinned('mage');
    root.position.set(0, 0, 2.65); root.rotation.y = Math.PI;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.material = mat;
      this.keeperMats.push(mat);
      this.keeperOrigColor.set(mat, mat.color.clone());
    });
    const mixer = new THREE.AnimationMixer(root);
    const idleClip = this.bank.findClip(animations, ['Idle', 'Idle_A']);
    if (idleClip) mixer.clipAction(idleClip).play();
    this.mixers.push(mixer);
    this.scene.add(root);
    this.proxyHalo.position.set(0, 1.18, 2.65);
  }

  spawnVisitor(): void {
    if (this.visitorGroup) {
      this.scene.remove(this.visitorGroup);
      if (this.visitorMixer) this.mixers.splice(this.mixers.indexOf(this.visitorMixer), 1);
    }
    const key = this.visitorIndex++ % 2 === 0 ? 'knight' : 'rogue';
    const { root, animations } = this.bank.cloneSkinned(key);
    this.visitorGroup = root; this.visitorClips = animations;
    this.visitorZ = -4.25; this.visitorArrived = false; this.stepTimer = 0.2;
    root.position.set(0, 0, this.visitorZ);
    const mixer = new THREE.AnimationMixer(root);
    this.visitorMixer = mixer; this.mixers.push(mixer);
    const walkClip = this.bank.findClip(animations, ['Walking_A', 'Walking_B', 'Running_A', 'Walk']);
    this.visitorAction = walkClip ? mixer.clipAction(walkClip) : null;
    this.visitorAction?.play();
    this.scene.add(root);
    this.bursts.spawn(new THREE.Vector3(0, 1.35, -4.3), 0x38bdf8, 16);
  }

  triggerTradeFx(kind: TradeFxKind): void {
    this.bursts.spawn(COUNTER_FX_POS, FX_HEX[kind], kind === 'warn' ? 18 : 28);
    this.shakeAmt = kind === 'warn' ? 0.16 : 0.08;
  }

  setMood(mood: TimeMood): void {
    this.mood = mood;
    const isProxy = mood === 'midnight';
    this.proxyHalo.visible = isProxy;
    this.motes.setColor(MOODS[mood].mote);
    for (const mat of this.keeperMats) {
      const base = this.keeperOrigColor.get(mat);
      mat.transparent = isProxy;
      mat.opacity = isProxy ? 0.72 : 1;
      mat.emissive.setHex(isProxy ? 0x22d3ee : 0x000000);
      mat.emissiveIntensity = isProxy ? 0.85 : 0;
      if (!isProxy && base) mat.color.copy(base);
    }
    this.bursts.spawn(KEEPER_FX_POS, isProxy ? 0x22d3ee : mood === 'dawn' ? 0xfbbf24 : 0x818cf8, 26);
    this.shakeAmt = 0.09;
  }

  setCameraPreset(preset: CameraPreset): void {
    this.preset = preset;
    this.camTargetPos.copy(CAM_VIEWS[preset].pos);
    this.camTargetLook.copy(CAM_VIEWS[preset].look);
  }

  getStats(): WorldStats {
    return { fps: Math.round(1000 / Math.max(1, this.avgFrameMs)), drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  private handleResize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h);
    const bs = this.isMobile ? 0.5 : 1;
    this.bloomPass.setSize(Math.max(1, w * bs), Math.max(1, h * bs));
  };

  private tick = (now: number): void => {
    this.rafId = requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.avgFrameMs = this.avgFrameMs * 0.92 + (now - this.lastTime) * 0.08;
    this.lastTime = now; this.elapsed += dt;

    const m = MOODS[this.mood];
    this.bgColor.lerp(new THREE.Color(m.bg), dt * 2.5);
    this.fog.color.lerp(new THREE.Color(m.fog), dt * 2.5);
    this.sun.color.lerp(new THREE.Color(m.sun), dt * 2.5);
    this.sun.intensity += (m.sunInt - this.sun.intensity) * dt * 2.5;
    this.hemi.color.lerp(new THREE.Color(m.hemiSky), dt * 2.5);
    this.hemi.intensity += (m.hemiInt - this.hemi.intensity) * dt * 2.5;
    this.bloomPass.strength += (m.bloom - this.bloomPass.strength) * dt * 2.5;
    this.portal.material.uniforms.uTime.value = this.elapsed;
    this.portal.material.uniforms.uColorA.value.lerp(new THREE.Color(m.portalA), dt * 2.5);
    this.portal.material.uniforms.uColorB.value.lerp(new THREE.Color(m.portalB), dt * 2.5);
    this.portal.rimLight.color.lerp(new THREE.Color(m.portalB), dt * 2.5);
    this.torchLights.forEach((l, i) => { l.intensity += (m.torchInt + Math.sin(this.elapsed * 7 + i * 1.9) * 0.45 - l.intensity) * dt * 6; });
    this.motes.update(dt, this.elapsed);
    this.bursts.update(dt);

    if (this.proxyHalo.visible) { this.proxyHalo.position.y = 1.15 + Math.sin(this.elapsed * 2.6) * 0.08; this.proxyHalo.rotation.z = this.elapsed * 1.1; }
    if (this.visitorGroup && !this.visitorArrived) {
      this.visitorZ += dt * 1.85; this.visitorGroup.position.z = Math.min(-0.25, this.visitorZ);
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) { this.stepTimer = 0.42; this.events.onFootstep?.(); }
      if (this.visitorZ >= -0.25) {
        this.visitorArrived = true;
        const idle = this.bank.findClip(this.visitorClips, ['Idle', 'Idle_A']);
        if (idle && this.visitorMixer) {
          const next = this.visitorMixer.clipAction(idle);
          next.reset().play(); this.visitorAction?.crossFadeTo(next, 0.35, true); this.visitorAction = next;
        }
        this.bursts.spawn(new THREE.Vector3(0, 1.35, -0.25), 0xfde68a, 14);
        this.events.onVisitorArrive?.();
      }
    }
    for (const mx of this.mixers) mx.update(dt);
    if (this.preset === 'orbit') this.camTargetPos.set(Math.sin(this.elapsed * 0.22) * 6.8, 4.15 + Math.sin(this.elapsed * 0.14) * 0.35, 7.6 + Math.cos(this.elapsed * 0.22) * 1.6);
    this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 3));
    if (this.shakeAmt > 0.002) {
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt;
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt * 0.6;
      this.shakeAmt *= Math.pow(0.08, dt);
    }
    this.camCurrentLook.lerp(this.camTargetLook, Math.min(1, dt * 3.5));
    this.camera.lookAt(this.camCurrentLook);
    this.renderer.info.reset();
    this.composer.render();
  };

  dispose(): void {
    cancelAnimationFrame(this.rafId); window.removeEventListener('resize', this.handleResize);
    this.bursts.dispose();
    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh; m.geometry?.dispose();
      (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((mat) => mat.dispose());
    });
    this.composer.dispose(); this.renderer.dispose();
  }
}
