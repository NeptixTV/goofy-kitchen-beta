// Loads the licensed glTF models (see CREDITS) and normalises their size/orientation so they
// can be used as drop-in replacements for the procedural fallbacks.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AssetName = 'pot' | 'board' | 'plate' | 'bowl' | 'pan' | 'stove' | 'fryer' | 'sink' | 'dishwasher' | 'toast' | 'udon' | 'dottedpan';

interface Spec { file: string; node?: string; skip?: string[]; fit: { axis: 'xz' | 'x' | 'y' | 'z'; size: number }; rotY?: number }

const BASE = '/assets/models/';
const SPECS: Record<AssetName, Spec> = {
  pot: { file: 'kitchen_props/scene.gltf', node: 'cookingpot_8', skip: ['cookingpotpot_7'], fit: { axis: 'xz', size: 0.6 } },
  board: { file: 'kitchen_props/scene.gltf', node: 'cuttingboard_4', fit: { axis: 'xz', size: 0.78 } },
  plate: { file: 'kitchen_props/scene.gltf', node: 'plate_6', fit: { axis: 'xz', size: 0.56 } },
  bowl: { file: 'kitchen_props/scene.gltf', node: 'bowl_9', fit: { axis: 'xz', size: 0.36 } },
  pan: { file: 'frying_pan/scene.gltf', fit: { axis: 'xz', size: 0.78 } },
  stove: { file: 'oven/scene.gltf', fit: { axis: 'y', size: 0.9 } },
  fryer: { file: 'deep_fryer/scene.gltf', fit: { axis: 'y', size: 0.9 } },
  sink: { file: 'sink/scene.gltf', fit: { axis: 'y', size: 0.9 } },
  dishwasher: { file: 'dishwasher/scene.gltf', fit: { axis: 'y', size: 0.9 } },
  toast: { file: 'burnt_toast/scene.gltf', fit: { axis: 'xz', size: 0.34 } },
  udon: { file: 'udon_meal/scene.gltf', fit: { axis: 'xz', size: 1.2 } },
  dottedpan: { file: 'dotted_pan/scene.gltf', fit: { axis: 'xz', size: 0.5 } },
};

const loaded = new Map<AssetName, THREE.Object3D>();
const files = new Map<string, Promise<THREE.Object3D | null>>();
const loader = new GLTFLoader();

function loadFile(file: string): Promise<THREE.Object3D | null> {
  let p = files.get(file);
  if (!p) {
    p = loader.loadAsync(BASE + file).then((g) => { g.scene.updateMatrixWorld(true); return g.scene; }).catch((e) => { console.warn('[assets] failed', file, e); return null; });
    files.set(file, p);
  }
  return p;
}

function normalise(obj: THREE.Object3D, spec: Spec): THREE.Object3D {
  const holder = new THREE.Group();
  holder.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const cur = spec.fit.axis === 'xz' ? Math.max(size.x, size.z) : size[spec.fit.axis];
  const s = cur > 0 ? spec.fit.size / cur : 1;
  obj.scale.multiplyScalar(s);
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj);
  const c = b2.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
  if (spec.rotY) holder.rotation.y = spec.rotY;
  holder.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true; m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mm of mats) { const sm = mm as THREE.MeshStandardMaterial; if (sm.isMeshStandardMaterial) sm.envMapIntensity = 0.9; }
    }
  });
  return holder;
}

export async function loadAssets(onProgress?: (p: number) => void): Promise<void> {
  const names = Object.keys(SPECS) as AssetName[];
  let done = 0;
  await Promise.all(names.map(async (name) => {
    const spec = SPECS[name];
    const root = await loadFile(spec.file);
    if (root) {
      let src: THREE.Object3D | undefined = root;
      if (spec.node) src = root.getObjectByName(spec.node);
      if (src) {
        const c = src.clone(true);
        if (spec.node) {
          c.matrix.copy(src.matrixWorld);
          c.matrix.decompose(c.position, c.quaternion, c.scale);
        }
        for (const s of spec.skip ?? []) { const k = c.getObjectByName(s); k?.parent?.remove(k); }
        loaded.set(name, normalise(c, spec));
      }
    }
    done++;
    onProgress?.(done / names.length);
  }));
}

export function asset(name: AssetName): THREE.Object3D | null {
  const a = loaded.get(name);
  return a ? a.clone(true) : null;
}
export const hasAsset = (name: AssetName) => loaded.has(name);
