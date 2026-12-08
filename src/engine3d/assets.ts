import * as THREE from 'three';
import { createProceduralTexture } from './procedural.js';

export type AssetFormat = 'gltf' | 'glb' | 'obj' | 'fbx' | 'svg' | 'hdr' | 'texture';
export type AssetLoadState = 'idle' | 'loading' | 'loaded' | 'fallback' | 'error';

export interface AssetMetadata {
  id: string;
  format: AssetFormat;
  url?: string;
  state: AssetLoadState;
  usedFallback: boolean;
  estimatedBytes: number;
  error?: string;
  loadedAt?: string;
}

export interface AssetLoadOptions {
  id: string;
  url?: string;
  format: AssetFormat;
  fallbackColorHex?: string;
  fallbackLabel?: string;
}

export class AssetRegistry {
  private readonly metadata = new Map<string, AssetMetadata>();
  private readonly objectCache = new Map<string, THREE.Object3D>();
  private readonly textureCache = new Map<string, THREE.Texture>();
  private readonly animationsCache = new Map<string, THREE.AnimationClip[]>();

  getMetadata(id: string): AssetMetadata | undefined {
    return this.metadata.get(id);
  }

  listMetadata(): AssetMetadata[] {
    return Array.from(this.metadata.values());
  }

  getAnimations(id: string): THREE.AnimationClip[] {
    return this.animationsCache.get(id) ?? [];
  }

  async loadModel(options: AssetLoadOptions): Promise<THREE.Object3D> {
    const cached = this.objectCache.get(options.id);
    if (cached) {
      return cached.clone(true);
    }

    const meta: AssetMetadata = {
      id: options.id,
      format: options.format,
      url: options.url,
      state: 'loading',
      usedFallback: false,
      estimatedBytes: 0,
    };
    this.metadata.set(options.id, meta);

    if (!options.url) {
      return this.createAndStoreFallbackObject(options, 'No external asset URL specified; using procedural fallback');
    }

    try {
      let root: THREE.Object3D;
      let clips: THREE.AnimationClip[] = [];

      if (options.format === 'gltf' || options.format === 'glb') {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(options.url);
        root = gltf.scene;
        clips = gltf.animations ?? [];
      } else if (options.format === 'obj') {
        const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js');
        const loader = new OBJLoader();
        root = await loader.loadAsync(options.url);
      } else if (options.format === 'fbx') {
        const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
        const loader = new FBXLoader();
        root = await loader.loadAsync(options.url);
        clips = root.animations ?? [];
      } else if (options.format === 'svg') {
        const { SVGLoader } = await import('three/examples/jsm/loaders/SVGLoader.js');
        const loader = new SVGLoader();
        const svgData = await loader.loadAsync(options.url);
        const svgGroup = new THREE.Group();
        for (const svgPath of svgData.paths) {
          const mat = new THREE.MeshBasicMaterial({
            color: svgPath.color,
            side: THREE.DoubleSide,
          });
          const shapes = SVGLoader.createShapes(svgPath);
          for (const shape of shapes) {
            const geo = new THREE.ShapeGeometry(shape);
            svgGroup.add(new THREE.Mesh(geo, mat));
          }
        }
        root = svgGroup;
      } else {
        throw new Error(`Unsupported 3D model format: ${options.format}`);
      }

      root.name = options.id;
      this.objectCache.set(options.id, root);
      if (clips.length > 0) {
        this.animationsCache.set(options.id, clips);
      }
      meta.state = 'loaded';
      meta.usedFallback = false;
      meta.estimatedBytes = this.estimateObjectBytes(root);
      meta.loadedAt = new Date().toISOString();
      this.metadata.set(options.id, { ...meta });
      return root.clone(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return this.createAndStoreFallbackObject(options, msg);
    }
  }

  async loadTexture(options: {
    id: string;
    url?: string;
    format?: 'texture' | 'hdr';
    fallbackColorHex?: string;
  }): Promise<THREE.Texture> {
    const cached = this.textureCache.get(options.id);
    if (cached) return cached;

    const meta: AssetMetadata = {
      id: options.id,
      format: options.format ?? 'texture',
      url: options.url,
      state: 'loading',
      usedFallback: false,
      estimatedBytes: 0,
    };
    this.metadata.set(options.id, meta);

    if (!options.url) {
      return this.createAndStoreFallbackTexture(options, 'No texture URL specified; using procedural fallback');
    }

    try {
      let texture: THREE.Texture;
      if (options.format === 'hdr') {
        const { RGBELoader } = await import('three/examples/jsm/loaders/RGBELoader.js');
        const loader = new RGBELoader();
        texture = await loader.loadAsync(options.url);
        texture.mapping = THREE.EquirectangularReflectionMapping;
      } else {
        const loader = new THREE.TextureLoader();
        texture = await loader.loadAsync(options.url);
        texture.colorSpace = THREE.SRGBColorSpace;
      }

      this.textureCache.set(options.id, texture);
      meta.state = 'loaded';
      meta.usedFallback = false;
      meta.estimatedBytes = 128 * 128 * 4;
      meta.loadedAt = new Date().toISOString();
      this.metadata.set(options.id, { ...meta });
      return texture;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return this.createAndStoreFallbackTexture(options, msg);
    }
  }

  private createAndStoreFallbackObject(options: AssetLoadOptions, reason: string): THREE.Object3D {
    const group = new THREE.Group();
    group.name = `${options.id}-fallback`;
    const geo = new THREE.IcosahedronGeometry(0.75, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: options.fallbackColorHex ?? '#00f3ff',
      roughness: 0.35,
      metalness: 0.45,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    this.objectCache.set(options.id, group);
    this.metadata.set(options.id, {
      id: options.id,
      format: options.format,
      url: options.url,
      state: 'fallback',
      usedFallback: true,
      estimatedBytes: this.estimateObjectBytes(group),
      error: reason,
      loadedAt: new Date().toISOString(),
    });
    return group.clone(true);
  }

  private createAndStoreFallbackTexture(
    options: { id: string; url?: string; format?: 'texture' | 'hdr'; fallbackColorHex?: string },
    reason: string
  ): THREE.Texture {
    const tex = createProceduralTexture('grid', {
      size: 128,
      primaryHex: options.fallbackColorHex ?? '#38bdf8',
      secondaryHex: '#0f172a',
    });
    this.textureCache.set(options.id, tex);
    this.metadata.set(options.id, {
      id: options.id,
      format: options.format ?? 'texture',
      url: options.url,
      state: 'fallback',
      usedFallback: true,
      estimatedBytes: 128 * 128 * 4,
      error: reason,
      loadedAt: new Date().toISOString(),
    });
    return tex;
  }

  private estimateObjectBytes(root: THREE.Object3D): number {
    let bytes = 0;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const geo = obj.geometry;
        for (const attr of Object.values(geo.attributes)) {
          if (attr instanceof THREE.BufferAttribute || attr instanceof THREE.InterleavedBufferAttribute) {
            bytes += attr.array.byteLength;
          }
        }
        if (geo.index?.array) {
          bytes += geo.index.array.byteLength;
        }
      }
    });
    return bytes;
  }

  dispose(): void {
    for (const obj of this.objectCache.values()) {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) m?.dispose();
        }
      });
    }
    this.objectCache.clear();
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    this.textureCache.clear();
    this.animationsCache.clear();
  }
}
