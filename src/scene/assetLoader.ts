import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedObject } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface AssetEntry {
  key: string;
  file: string;
  label: string;
}

export const PLAZA_ASSETS: readonly AssetEntry[] = [
  { key: 'mage', file: 'Mage.glb', label: 'Keeper Avatar' },
  { key: 'knight', file: 'Knight.glb', label: 'Guild Knight' },
  { key: 'rogue', file: 'Rogue_Hooded.glb', label: 'Hooded Rogue' },
  { key: 'floor', file: 'floor_tile_large.gltf.glb', label: 'Plaza Stonework' },
  { key: 'arch', file: 'wall_arched.gltf.glb', label: 'Floor Gate Arch' },
  { key: 'pillar', file: 'pillar_decorated.gltf.glb', label: 'Plaza Pillars' },
  { key: 'stall', file: 'table_long_tablecloth_decorated_A.gltf.glb', label: 'Guild Stall' },
  { key: 'shelves', file: 'shelves.gltf.glb', label: 'Display Shelves' },
  { key: 'chest', file: 'chest_gold.glb', label: 'Treasury Chest' },
  { key: 'coins', file: 'coin_stack_large.gltf.glb', label: 'Trade Coins' },
  { key: 'crates', file: 'crates_stacked.gltf.glb', label: 'Merchant Cargo' },
  { key: 'torch', file: 'torch_lit.gltf.glb', label: 'Plaza Torches' },
  { key: 'candles', file: 'candle_triple.gltf.glb', label: 'Stall Candles' },
  { key: 'bannerBlue', file: 'banner_patternA_blue.gltf.glb', label: 'Guild Banner (Blue)' },
  { key: 'bannerGold', file: 'banner_patternA_yellow.gltf.glb', label: 'Guild Banner (Gold)' },
  { key: 'bottle', file: 'bottle_A_green.gltf.glb', label: 'Realm Elixir' },
];

export class AssetBank {
  private readonly items = new Map<string, LoadedAsset>();

  private constructor() {}

  static async loadAll(
    onProgress: (loaded: number, total: number, label: string) => void,
  ): Promise<AssetBank> {
    const bank = new AssetBank();
    const loader = new GLTFLoader();
    const total = PLAZA_ASSETS.length;
    let done = 0;

    await Promise.all(
      PLAZA_ASSETS.map(async (entry) => {
        const gltf = await loader.loadAsync(`./assets/models/${entry.file}`);
        gltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.roughness = Math.min(0.95, Math.max(0.28, mat.roughness));
            }
          }
        });
        bank.items.set(entry.key, { scene: gltf.scene, animations: gltf.animations });
        done += 1;
        onProgress(done, total, entry.label);
      }),
    );

    return bank;
  }

  cloneStatic(key: string): THREE.Group {
    const item = this.items.get(key);
    if (!item) throw new Error(`Missing static asset: ${key}`);
    return item.scene.clone(true);
  }

  cloneSkinned(key: string): { root: THREE.Group; animations: THREE.AnimationClip[] } {
    const item = this.items.get(key);
    if (!item) throw new Error(`Missing skinned asset: ${key}`);
    return {
      root: cloneSkinnedObject(item.scene) as THREE.Group,
      animations: item.animations,
    };
  }

  findClip(clips: THREE.AnimationClip[], candidates: readonly string[]): THREE.AnimationClip | null {
    for (const token of candidates) {
      const exact = clips.find((c) => c.name.toLowerCase() === token.toLowerCase());
      if (exact) return exact;
    }
    for (const token of candidates) {
      const partial = clips.find((c) => c.name.toLowerCase().includes(token.toLowerCase()));
      if (partial) return partial;
    }
    return clips[0] ?? null;
  }
}
