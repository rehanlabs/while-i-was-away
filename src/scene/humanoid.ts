import * as THREE from 'three';

export interface HumanoidSpec {
  cloakHex: number;
  trimHex: number;
  accentHex: number;
  scale?: number;
}

export interface HumanoidRig {
  root: THREE.Group;
  updateGait: (dt: number, speed: number, elapsed: number) => void;
  setProxyMode: (enabled: boolean, tintHex?: number) => void;
}

interface SharedGeo {
  cloak: THREE.CylinderGeometry;
  torso: THREE.CylinderGeometry;
  mantle: THREE.CylinderGeometry;
  head: THREE.SphereGeometry;
  visor: THREE.BoxGeometry;
  spine: THREE.BoxGeometry;
  limb: THREE.CapsuleGeometry;
  ring: THREE.TorusGeometry;
}

let shared: SharedGeo | null = null;

function getSharedGeo(): SharedGeo {
  if (shared) return shared;
  shared = {
    cloak: new THREE.CylinderGeometry(0.18, 0.34, 0.92, 12),
    torso: new THREE.CylinderGeometry(0.21, 0.16, 0.56, 10),
    mantle: new THREE.CylinderGeometry(0.27, 0.23, 0.14, 12),
    head: new THREE.SphereGeometry(0.125, 14, 12),
    visor: new THREE.BoxGeometry(0.18, 0.042, 0.08),
    spine: new THREE.BoxGeometry(0.035, 0.52, 0.03),
    limb: new THREE.CapsuleGeometry(0.058, 0.48, 4, 8),
    ring: new THREE.TorusGeometry(0.58, 0.022, 8, 36),
  };
  return shared;
}

export function disposeSharedHumanoidGeo(): void {
  if (!shared) return;
  Object.values(shared).forEach((g) => g.dispose());
  shared = null;
}

/** Creates a sleek 1.85m articulated architectural humanoid (shared geometry, zero chibi look). */
export function createHumanoid(spec: HumanoidSpec): HumanoidRig {
  const geo = getSharedGeo();
  const root = new THREE.Group();
  root.scale.setScalar(spec.scale ?? 1);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const cloakMat = new THREE.MeshStandardMaterial({ color: spec.cloakHex, roughness: 0.58, metalness: 0.18 });
  const trimMat = new THREE.MeshStandardMaterial({ color: spec.trimHex, roughness: 0.32, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: spec.accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const baseCloakColor = cloakMat.color.clone();
  const baseTrimColor = trimMat.color.clone();

  // Legs (articulated at hip y = 0.78)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.105, 0.78, 0);
  const leftLeg = new THREE.Mesh(geo.limb, cloakMat);
  leftLeg.position.y = -0.34;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.105, 0.78, 0);
  const rightLeg = new THREE.Mesh(geo.limb, cloakMat);
  rightLeg.position.y = -0.34;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);

  // Lower trench-coat skirt
  const cloak = new THREE.Mesh(geo.cloak, cloakMat);
  cloak.position.y = 0.76;
  cloak.scale.set(1.0, 1.0, 0.85);
  cloak.castShadow = true;

  // Upper torso & shoulder mantle
  const torso = new THREE.Mesh(geo.torso, cloakMat);
  torso.position.y = 1.24;
  torso.scale.set(1.05, 1.0, 0.72);
  torso.castShadow = true;

  const mantle = new THREE.Mesh(geo.mantle, trimMat);
  mantle.position.y = 1.48;
  mantle.scale.set(1.08, 1.0, 0.78);
  mantle.castShadow = true;

  const spine = new THREE.Mesh(geo.spine, accentMat);
  spine.position.set(0, 1.26, -0.135);

  // Sleek head + luminous optical visor
  const head = new THREE.Mesh(geo.head, trimMat);
  head.position.y = 1.71;
  head.scale.set(0.92, 1.08, 1.0);
  head.castShadow = true;

  const visor = new THREE.Mesh(geo.visor, accentMat);
  visor.position.set(0, 1.715, 0.095);

  // Arms (articulated at shoulder y = 1.44)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.27, 1.44, 0);
  const leftArm = new THREE.Mesh(geo.limb, cloakMat);
  leftArm.scale.setScalar(0.84);
  leftArm.position.y = -0.26;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.27, 1.44, 0);
  const rightArm = new THREE.Mesh(geo.limb, cloakMat);
  rightArm.scale.setScalar(0.84);
  rightArm.position.y = -0.26;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  // Orbiting proxy telemetry ring (hidden unless proxy mode is active)
  const proxyRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
  const proxyRing = new THREE.Mesh(geo.ring, proxyRingMat);
  proxyRing.rotation.x = Math.PI / 2;
  proxyRing.position.y = 1.15;
  proxyRing.visible = false;

  bodyPivot.add(leftLegPivot, rightLegPivot, cloak, torso, mantle, spine, head, visor, leftArmPivot, rightArmPivot);
  root.add(proxyRing);

  let phase = Math.random() * Math.PI * 2;

  return {
    root,
    updateGait(dt: number, speed: number, elapsed: number): void {
      const moveWeight = Math.min(1, speed / 3.4);
      phase += dt * (2.4 + moveWeight * 7.6);
      const swing = Math.sin(phase) * 0.56 * moveWeight;

      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      leftArmPivot.rotation.x = -swing * 0.65;
      rightArmPivot.rotation.x = swing * 0.65;
      leftArmPivot.rotation.z = 0.08;
      rightArmPivot.rotation.z = -0.08;

      bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.045 * moveWeight + Math.sin(elapsed * 2.2) * 0.012 * (1 - moveWeight);
      bodyPivot.rotation.x = moveWeight * 0.095;
      cloak.rotation.x = moveWeight * 0.14 + Math.abs(Math.sin(phase)) * 0.03 * moveWeight;

      if (proxyRing.visible) {
        proxyRing.position.y = 1.12 + Math.sin(elapsed * 2.5) * 0.1;
        proxyRing.rotation.z = elapsed * 1.15;
      }
    },
    setProxyMode(enabled: boolean, tintHex = 0x22d3ee): void {
      proxyRing.visible = enabled;
      proxyRingMat.color.setHex(tintHex);
      if (enabled) {
        cloakMat.transparent = true;
        cloakMat.opacity = 0.66;
        cloakMat.color.setHex(tintHex);
        cloakMat.emissive.setHex(tintHex);
        cloakMat.emissiveIntensity = 0.62;
        trimMat.transparent = true;
        trimMat.opacity = 0.82;
        trimMat.emissive.setHex(tintHex);
        trimMat.emissiveIntensity = 0.45;
        accentMat.color.setHex(0xe0f2fe);
        accentMat.emissive.setHex(tintHex);
      } else {
        cloakMat.transparent = false;
        cloakMat.opacity = 1;
        cloakMat.color.copy(baseCloakColor);
        cloakMat.emissive.setHex(0x000000);
        cloakMat.emissiveIntensity = 0;
        trimMat.transparent = false;
        trimMat.opacity = 1;
        trimMat.color.copy(baseTrimColor);
        trimMat.emissive.setHex(0x000000);
        trimMat.emissiveIntensity = 0;
        accentMat.color.setHex(spec.accentHex);
        accentMat.emissive.setHex(spec.accentHex);
      }
    },
  };
}
