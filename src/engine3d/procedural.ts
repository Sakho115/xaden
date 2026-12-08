import * as THREE from 'three';

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2d(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function fbm2d(x: number, y: number, octaves = 4, seed = 17): number {
  let total = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;

  for (let o = 0; o < octaves; o++) {
    const fx = x * frequency;
    const fy = y * frequency;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const u = tx * tx * (3 - 2 * tx);
    const v = ty * ty * (3 - 2 * ty);

    const a = hash2d(ix, iy, seed + o);
    const b = hash2d(ix + 1, iy, seed + o);
    const c = hash2d(ix, iy + 1, seed + o);
    const d = hash2d(ix + 1, iy + 1, seed + o);

    const val = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    total += val * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }

  return norm > 0 ? total / norm : 0;
}

export type ProceduralTextureKind =
  | 'grid'
  | 'brushed-metal'
  | 'planet'
  | 'circuit'
  | 'checker';

export function createProceduralTexture(
  kind: ProceduralTextureKind,
  options: {
    size?: number;
    primaryHex?: string;
    secondaryHex?: string;
    seed?: number;
  } = {}
): THREE.DataTexture {
  const size = options.size ?? 128;
  const primary = new THREE.Color(options.primaryHex ?? '#00f3ff');
  const secondary = new THREE.Color(options.secondaryHex ?? '#0f172a');
  const seed = options.seed ?? 42;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      let t = 0;

      if (kind === 'grid') {
        const lineX = x % 16 === 0;
        const lineY = y % 16 === 0;
        t = lineX || lineY ? 0.85 : 0.08;
      } else if (kind === 'checker') {
        const cx = Math.floor(u * 8);
        const cy = Math.floor(v * 8);
        t = (cx + cy) % 2 === 0 ? 0.85 : 0.15;
      } else if (kind === 'brushed-metal') {
        const streak = fbm2d(u * 32, v * 4, 3, seed);
        t = 0.25 + streak * 0.65;
      } else if (kind === 'planet') {
        const n = fbm2d(u * 6, v * 3, 5, seed);
        const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 6 + n * 3.0);
        t = Math.min(1, Math.max(0, n * 0.65 + band * 0.35));
      } else if (kind === 'circuit') {
        const trace = (x % 12 === 0 && (y % 24) < 16) || (y % 18 === 0 && (x % 24) > 6);
        const node = x % 24 === 0 && y % 18 === 0;
        t = node ? 1.0 : trace ? 0.65 : 0.06;
      }

      const r = Math.round((secondary.r + (primary.r - secondary.r) * t) * 255);
      const g = Math.round((secondary.g + (primary.g - secondary.g) * t) * 255);
      const b = Math.round((secondary.b + (primary.b - secondary.b) * t) * 255);
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function createProceduralTerrain(options: {
  width?: number;
  depth?: number;
  segments?: number;
  heightScale?: number;
  seed?: number;
  lowColor?: string;
  highColor?: string;
} = {}): THREE.Mesh {
  const width = options.width ?? 24;
  const depth = options.depth ?? 24;
  const segments = Math.max(8, options.segments ?? 48);
  const heightScale = options.heightScale ?? 2.8;
  const seed = options.seed ?? 101;

  const geo = new THREE.PlaneGeometry(width, depth, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const low = new THREE.Color(options.lowColor ?? '#0f2942');
  const high = new THREE.Color(options.highColor ?? '#38bdf8');
  const temp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = fbm2d(x * 0.16 + 10, z * 0.16 + 10, 4, seed);
    const y = (h - 0.35) * heightScale;
    pos.setY(i, y);

    temp.copy(low).lerp(high, Math.min(1, Math.max(0, h)));
    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.12,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'procedural-terrain';
  return mesh;
}

export function createInstancedCity(options: {
  gridSize?: number;
  spacing?: number;
  maxHeight?: number;
  seed?: number;
  accentHex?: string;
} = {}): THREE.InstancedMesh {
  const grid = Math.max(2, options.gridSize ?? 8);
  const spacing = options.spacing ?? 1.85;
  const maxHeight = options.maxHeight ?? 5.5;
  const rng = createSeededRng(options.seed ?? 77);
  const count = grid * grid;

  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.45,
    metalness: 0.35,
  });

  const instanced = new THREE.InstancedMesh(geo, mat, count);
  instanced.castShadow = true;
  instanced.receiveShadow = true;
  instanced.name = 'instanced-city';

  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color('#1e293b');
  const accentCol = new THREE.Color(options.accentHex ?? '#00f3ff');
  const tempCol = new THREE.Color();

  let index = 0;
  const half = (grid - 1) * 0.5;
  for (let gx = 0; gx < grid; gx++) {
    for (let gz = 0; gz < grid; gz++) {
      const distCenter = Math.hypot(gx - half, gz - half);
      const centralBoost = Math.max(0.25, 1 - distCenter / (grid * 0.75));
      const h = (0.7 + rng() * maxHeight) * centralBoost;
      const w = 0.65 + rng() * 0.55;
      const d = 0.65 + rng() * 0.55;

      dummy.position.set((gx - half) * spacing, h * 0.5, (gz - half) * spacing);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      instanced.setMatrixAt(index, dummy.matrix);

      tempCol.copy(baseCol).lerp(accentCol, 0.15 + centralBoost * 0.45);
      instanced.setColorAt(index, tempCol);
      index++;
    }
  }

  instanced.instanceMatrix.needsUpdate = true;
  if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
  return instanced;
}

export function createProceduralVehicle(options: {
  paintHex?: string;
  trimHex?: string;
  accentHex?: string;
} = {}): {
  group: THREE.Group;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  wheels: THREE.Mesh[];
} {
  const group = new THREE.Group();
  group.name = 'procedural-vehicle';

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: options.paintHex ?? '#0ea5e9',
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: options.trimHex ?? '#0f172a',
    metalness: 0.5,
    roughness: 0.45,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0b1324',
    metalness: 0.1,
    roughness: 0.08,
    transparent: true,
    opacity: 0.78,
  });

  const glowMat = new THREE.MeshBasicMaterial({
    color: options.accentHex ?? '#00f3ff',
  });

  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.56, 1.56), bodyMaterial);
  lowerChassis.position.set(0, 0.52, 0);
  lowerChassis.castShadow = true;
  group.add(lowerChassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.48, 1.32), glassMat);
  cabin.position.set(-0.1, 0.98, 0);
  cabin.castShadow = true;
  group.add(cabin);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.12, 1.62), trimMat);
  splitter.position.set(0, 0.26, 0);
  group.add(splitter);

  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 1.3), glowMat);
  headlight.position.set(1.72, 0.54, 0);
  group.add(headlight);

  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 20);
  wheelGeo.rotateX(Math.PI / 2);
  const wheelOffsets: [number, number, number][] = [
    [1.05, 0.36, 0.82],
    [1.05, 0.36, -0.82],
    [-1.05, 0.36, 0.82],
    [-1.05, 0.36, -0.82],
  ];

  const wheels: THREE.Mesh[] = wheelOffsets.map((pos, idx) => {
    const wheel = new THREE.Mesh(wheelGeo, trimMat);
    wheel.position.set(...pos);
    wheel.castShadow = true;
    wheel.name = `wheel-${idx}`;
    group.add(wheel);
    return wheel;
  });

  return { group, bodyMaterial, wheels };
}

export function createPlanetaryBody(options: {
  name: string;
  radius: number;
  colorHex: string;
  secondaryHex?: string;
  segments?: number;
  hasRings?: boolean;
  seed?: number;
  emissive?: boolean;
}): THREE.Group {
  const group = new THREE.Group();
  group.name = options.name;

  const seg = Math.max(12, options.segments ?? 28);
  const texture = createProceduralTexture('planet', {
    size: 128,
    primaryHex: options.colorHex,
    secondaryHex: options.secondaryHex ?? '#1e293b',
    seed: options.seed ?? 12,
  });

  const geo = new THREE.SphereGeometry(options.radius, seg, seg);
  const mat = options.emissive
    ? new THREE.MeshBasicMaterial({ map: texture, color: options.colorHex })
    : new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.72,
        metalness: 0.08,
      });

  const body = new THREE.Mesh(geo, mat);
  body.castShadow = !options.emissive;
  body.receiveShadow = !options.emissive;
  body.name = `${options.name}-mesh`;
  group.add(body);

  if (options.hasRings) {
    const ringGeo = new THREE.RingGeometry(options.radius * 1.35, options.radius * 2.15, Math.max(24, seg));
    ringGeo.rotateX(-Math.PI / 2.4);
    const ringMat = new THREE.MeshBasicMaterial({
      color: options.colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);
  }

  return group;
}

export function createParticleSystem(options: {
  count: number;
  spread?: number;
  colorHex?: string;
  size?: number;
  seed?: number;
}): THREE.Points {
  const count = Math.max(10, options.count);
  const spread = options.spread ?? 16;
  const rng = createSeededRng(options.seed ?? 99);
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rng() - 0.5) * spread;
    positions[i * 3 + 1] = (rng() - 0.5) * spread * 0.6;
    positions[i * 3 + 2] = (rng() - 0.5) * spread;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: options.colorHex ?? '#38bdf8',
    size: options.size ?? 0.06,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'procedural-particles';
  return points;
}

export function createProceduralEnvironment(
  renderer: THREE.WebGLRenderer,
  topHex = '#1e3a8a',
  bottomHex = '#020617'
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(12, 16, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uBottom: { value: new THREE.Color(bottomHex) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vWorldPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      varying vec3 vWorldPos;
      void main() {
        float t = clamp(normalize(vWorldPos).y * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor = vec4(mix(uBottom, uTop, t), 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(skyMesh);
  const target = pmrem.fromScene(envScene, 0.04);

  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();

  return target.texture;
}
