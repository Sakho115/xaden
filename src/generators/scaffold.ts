import type { AppBlueprint } from './blueprint.js';

export interface GeneratedFile {
  path: string;
  content: string;
}

export function generateProjectFiles(blueprint: AppBlueprint): GeneratedFile[] {
  const files: GeneratedFile[] = [];

  files.push({
    path: 'package.json',
    content: JSON.stringify(
      {
        name: blueprint.slug,
        private: true,
        version: '0.1.0',
        type: 'module',
        scripts: {
          dev: 'vite',
          build: 'tsc --noEmit && vite build',
          preview: 'vite preview',
          ...(blueprint.needsBackend ? { server: 'node server/appServer.mjs' } : {}),
        },
        dependencies: {
          react: '^19.2.8',
          'react-dom': '^19.2.8',
          three: '^0.186.1',
        },
        devDependencies: {
          '@types/react': '^19.2.18',
          '@types/react-dom': '^19.2.7',
          '@types/three': '^0.186.0',
          '@vitejs/plugin-react': '^6.1.1',
          typescript: '~6.0.2',
          vite: '^8.3.0',
        },
      },
      null,
      2
    ) + '\n',
  });

  files.push({
    path: 'tsconfig.json',
    content: JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2023',
          lib: ['ES2023', 'DOM', 'DOM.Iterable'],
          module: 'ESNext',
          moduleResolution: 'bundler',
          jsx: 'react-jsx',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          types: ['vite/client'],
        },
        include: ['src'],
      },
      null,
      2
    ) + '\n',
  });

  files.push({
    path: 'vite.config.ts',
    content: [
      "import react from '@vitejs/plugin-react';",
      "import { defineConfig } from 'vite';",
      '',
      'export default defineConfig({',
      '  plugins: [react()],',
      ...(blueprint.needsBackend
        ? [
            '  server: {',
            '    proxy: {',
            "      '/api': {",
            "        target: process.env.VITE_API_URL || 'http://127.0.0.1:4343',",
            '        changeOrigin: true,',
            '      },',
            '    },',
            '  },',
          ]
        : []),
      '  build: {',
      "    target: 'esnext',",
      '    modulePreload: false,',
      '    rolldownOptions: {',
      '      output: {',
      '        codeSplitting: {',
      '          groups: [',
      "            { name: 'react-vendor', test: /node_modules\\/(react|react-dom|scheduler)\\//, priority: 30 },",
      "            { name: 'three-core', test: /node_modules\\/three\\//, priority: 20 },",
      '          ],',
      '        },',
      '      },',
      '    },',
      '  },',
      '});',
      '',
    ].join('\n'),
  });

  files.push({
    path: 'index.html',
    content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(blueprint.title)} — Xaden 3D</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
  });

  files.push({
    path: 'src/blueprint.ts',
    content: `export interface BlueprintEntityConfig {
  id: string;
  label: string;
  kind: string;
  colorHex: string;
  secondaryHex?: string;
  position: [number, number, number];
  scale: [number, number, number];
  orbitRadius?: number;
  orbitSpeed?: number;
  hasRings?: boolean;
  draggable?: boolean;
  metadata: Record<string, string | number>;
}

export interface GeneratedBlueprint {
  slug: string;
  title: string;
  domain: string;
  techStack: {
    renderingEngine: string;
    renderingBackend: string;
    uiFramework: string;
    buildTool: string;
    physicsEngine: string;
    stateManagement: string;
    backendTechnology: string;
    testingTools: string[];
    rationale: string[];
    minimalDependencies: string[];
  };
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  backgroundHex: string;
  fogHex?: string;
  entities: BlueprintEntityConfig[];
  features: string[];
  needsBackend: boolean;
  needsAuth: boolean;
  needsDatabase: boolean;
}

export const APP_BLUEPRINT: GeneratedBlueprint = ${JSON.stringify(blueprint, null, 2)};\n`,
  });

  files.push({
    path: 'src/adaptiveEngine.ts',
    content: generateAdaptiveSceneModule(),
  });

  files.push({
    path: 'src/styles.css',
    content: generateStylesCss(),
  });

  files.push({
    path: 'src/App.tsx',
    content: generateAppTsx(),
  });

  files.push({
    path: 'src/main.tsx',
    content: `import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(<App />);
`,
  });

  if (blueprint.needsBackend) {
    files.push({
      path: 'server/appServer.mjs',
      content: generateBackendServerMjs(blueprint),
    });
  }

  files.push({
    path: 'README.md',
    content: generateReadmeMd(blueprint),
  });

  return files;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateAdaptiveSceneModule(): string {
  return `import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type QualityProfileId = 'ultra' | 'high' | 'balanced' | 'performance' | 'low';
export type SceneController = ReturnType<typeof mountAdaptiveScene>;

export interface QualityProfile {
  id: QualityProfileId;
  label: string;
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  particleScale: number;
  segmentDetail: number;
  cityRadius: number;
  targetFps: number;
}

export const PROFILES: Record<QualityProfileId, QualityProfile> = {
  ultra: { id: 'ultra', label: 'Ultra', maxDpr: 2, shadows: true, shadowMapSize: 2048, antialias: true, particleScale: 1, segmentDetail: 32, cityRadius: 4, targetFps: 60 },
  high: { id: 'high', label: 'High', maxDpr: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, particleScale: 0.75, segmentDetail: 24, cityRadius: 3, targetFps: 60 },
  balanced: { id: 'balanced', label: 'Balanced', maxDpr: 1.25, shadows: true, shadowMapSize: 512, antialias: true, particleScale: 0.5, segmentDetail: 20, cityRadius: 3, targetFps: 60 },
  performance: { id: 'performance', label: 'Performance', maxDpr: 1, shadows: false, shadowMapSize: 0, antialias: false, particleScale: 0.3, segmentDetail: 14, cityRadius: 2, targetFps: 30 },
  low: { id: 'low', label: 'Low', maxDpr: 0.85, shadows: false, shadowMapSize: 0, antialias: false, particleScale: 0.15, segmentDetail: 10, cityRadius: 2, targetFps: 24 },
};

export interface SceneTelemetry {
  fps: number | null;
  drawCalls: number;
  triangles: number;
  profileId: QualityProfileId;
  webglBackend: 'webgl2' | 'webgl1' | 'fallback-2d';
}

export interface BlueprintEntity {
  id: string;
  label: string;
  kind: string;
  colorHex: string;
  secondaryHex?: string;
  position: readonly [number, number, number];
  scale: readonly [number, number, number];
  orbitRadius?: number;
  orbitSpeed?: number;
  hasRings?: boolean;
  draggable?: boolean;
  metadata: Record<string, string | number>;
}

export interface SceneMountOptions {
  domain: string;
  backgroundHex: string;
  cameraPosition: readonly [number, number, number];
  cameraTarget: readonly [number, number, number];
  entities: readonly BlueprintEntity[];
  profileId: QualityProfileId;
  onSelect: (id: string | null) => void;
  onTelemetry: (telemetry: SceneTelemetry) => void;
  onScoreChange?: (delta: number) => void;
}

export function detectRecommendedProfile(): QualityProfileId {
  if (typeof window === 'undefined') return 'low';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return 'low';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'balanced';
  if ((nav.deviceMemory && nav.deviceMemory <= 2) || navigator.hardwareConcurrency <= 2) return 'low';
  if (window.innerWidth < 768) return 'balanced';
  return 'high';
}

function sampleTerrainHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const basinMask = THREE.MathUtils.smoothstep(dist, 5.0, 14.0);
  const wave =
    Math.sin(x * 0.35) * Math.cos(z * 0.32) * 1.15 +
    Math.sin(x * 0.8 + z * 0.6) * 0.38;
  return basinMask * (0.9 + wave);
}

export function mountAdaptiveScene(container: HTMLElement, options: SceneMountOptions) {
  let activeProfile = PROFILES[options.profileId];
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: activeProfile.antialias,
      powerPreference: activeProfile.id === 'low' ? 'low-power' : 'high-performance',
    });
  } catch {
    options.onTelemetry({
      fps: null,
      drawCalls: 0,
      triangles: 0,
      profileId: 'low',
      webglBackend: 'fallback-2d',
    });
    return {
      setProfile: () => {},
      setTimeScale: () => {},
      setPaused: () => {},
      setEntityColor: () => {},
      setSunElevation: () => {},
      setSunAzimuth: () => {},
      focusEntity: () => {},
      resetCamera: () => {},
      dispose: () => {},
    };
  }

  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activeProfile.maxDpr));
  renderer.shadowMap.enabled = activeProfile.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.backgroundHex);
  scene.fog = new THREE.FogExp2(options.backgroundHex, 0.018);

  const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 180);
  camera.position.set(...options.cameraPosition);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.maxDistance = 60;
  controls.minDistance = 2;
  controls.target.set(...options.cameraTarget);

  const hemi = new THREE.HemisphereLight('#7dd3fc', '#0b1120', 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffffff', 1.85);
  let currentElevationDeg = 45;
  let currentAzimuthDeg = 35;
  const updateSunVector = () => {
    const el = THREE.MathUtils.degToRad(currentElevationDeg);
    const az = THREE.MathUtils.degToRad(currentAzimuthDeg);
    const radius = 18;
    sun.position.set(
      Math.cos(el) * Math.sin(az) * radius,
      Math.max(2, Math.sin(el) * radius),
      Math.cos(el) * Math.cos(az) * radius
    );
  };
  updateSunVector();
  sun.castShadow = activeProfile.shadows;
  if (activeProfile.shadowMapSize > 0) {
    sun.shadow.mapSize.set(activeProfile.shadowMapSize, activeProfile.shadowMapSize);
  }
  scene.add(sun);

  const accentLight = new THREE.PointLight('#00f3ff', 1.2, 24);
  accentLight.position.set(-5, 6, 4);
  scene.add(accentLight);

  const grid = new THREE.GridHelper(32, 32, '#1e3a5f', '#0f172a');
  grid.position.y = -0.02;
  scene.add(grid);

  const interactables: THREE.Object3D[] = [];
  const entityMap = new Map<string, THREE.Object3D>();
  const entityMetaPos = new Map<string, [number, number, number]>();
  const primaryMaterials = new Map<string, THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>();
  const paintMaterials: THREE.MeshPhysicalMaterial[] = [];
  const orbitalList: { obj: THREE.Object3D; radius: number; speed: number; angle: number }[] = [];
  const pulseRings: THREE.Object3D[] = [];
  const productGroups: THREE.Group[] = [];

  for (let i = 0; i < options.entities.length; i++) {
    const ent = options.entities[i];
    const group = new THREE.Group();
    group.name = ent.id;
    group.position.set(...ent.position);
    entityMetaPos.set(ent.id, [ent.position[0], ent.position[1], ent.position[2]]);

    if (ent.kind === 'vehicle') {
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: ent.colorHex,
        metalness: 0.7,
        roughness: 0.2,
        clearcoat: 0.92,
      });
      paintMaterials.push(bodyMat);
      primaryMaterials.set(ent.id, bodyMat);
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.56, 1.54), bodyMat);
      body.position.y = 0.55;
      body.castShadow = true;
      group.add(body);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.46, 1.26),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.14, metalness: 0.35 })
      );
      cabin.position.set(-0.1, 0.98, 0);
      cabin.castShadow = true;
      group.add(cabin);
      const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.22, activeProfile.segmentDetail);
      wheelGeo.rotateX(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
      for (const [wx, wy, wz] of [[1.05, 0.35, 0.82], [1.05, 0.35, -0.82], [-1.05, 0.35, 0.82], [-1.05, 0.35, -0.82]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, wy, wz);
        w.castShadow = true;
        group.add(w);
      }
    } else if (ent.kind === 'terrain') {
      const segs = activeProfile.id === 'low' ? 14 : activeProfile.id === 'performance' ? 20 : 36;
      const geo = new THREE.PlaneGeometry(34, 34, segs, segs);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const lowCol = new THREE.Color(ent.secondaryHex ?? '#0b192c');
      const highCol = new THREE.Color(ent.colorHex);
      const tempCol = new THREE.Color();
      for (let v = 0; v < pos.count; v++) {
        const vx = pos.getX(v);
        const vz = pos.getZ(v);
        const h = sampleTerrainHeight(vx, vz);
        pos.setY(v, h - 0.1);
        tempCol.copy(lowCol).lerp(highCol, THREE.MathUtils.clamp(h / 2.2, 0, 1));
        colors[v * 3] = tempCol.r;
        colors[v * 3 + 1] = tempCol.g;
        colors[v * 3 + 2] = tempCol.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.1 });
      const terrainMesh = new THREE.Mesh(geo, mat);
      terrainMesh.receiveShadow = true;
      group.add(terrainMesh);
    } else if (ent.kind === 'city') {
      const half = activeProfile.cityRadius;
      const span = half * 2 + 1;
      const maxCount = span * span;
      const inst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.45 }),
        maxCount
      );
      inst.castShadow = true;
      inst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const baseCol = new THREE.Color('#1e293b');
      const accentCol = new THREE.Color(ent.colorHex);
      const col = new THREE.Color();
      let idx = 0;
      for (let gx = -half; gx <= half; gx++) {
        for (let gz = -half; gz <= half; gz++) {
          // Leave avenues open every 3rd strip
          const avenue = gx === 0 || gz === 0;
          const dist = Math.hypot(gx, gz);
          const height = avenue
            ? 0.25
            : Math.max(0.6, (1.2 + ((Math.abs(gx * 7 + gz * 13) % 8) * 0.52)) * Math.max(0.3, 1 - dist / (half + 2.5)));
          dummy.position.set(gx * 1.55, height * 0.5, gz * 1.55);
          dummy.scale.set(avenue ? 1.2 : 0.88, height, avenue ? 1.2 : 0.88);
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          col.copy(baseCol).lerp(accentCol, avenue ? 0.12 : 0.2 + (height / 5.5) * 0.65);
          inst.setColorAt(idx, col);
          idx++;
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      group.add(inst);
      // Road crosslines
      const roadMat = new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.25 });
      const roadX = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.65, 0.45), roadMat);
      roadX.rotation.x = -Math.PI / 2;
      roadX.position.y = 0.03;
      const roadZ = new THREE.Mesh(new THREE.PlaneGeometry(0.45, span * 1.65), roadMat);
      roadZ.rotation.x = -Math.PI / 2;
      roadZ.position.y = 0.03;
      group.add(roadX, roadZ);
    } else if (ent.kind === 'monument') {
      const mat = new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.28, metalness: 0.62 });
      primaryMaterials.set(ent.id, mat);
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1 * ent.scale[0], 1.35 * ent.scale[0], 0.4, activeProfile.segmentDetail),
        new THREE.MeshStandardMaterial({ color: ent.secondaryHex ?? '#1e293b', roughness: 0.5, metalness: 0.4 })
      );
      plinth.position.y = 0.2;
      plinth.castShadow = true;
      group.add(plinth);
      const core = new THREE.Mesh(
        ent.scale[1] > 1.5
          ? new THREE.CylinderGeometry(0.32 * ent.scale[0], 0.72 * ent.scale[0], 1.8 * ent.scale[1], activeProfile.segmentDetail)
          : new THREE.SphereGeometry(0.85 * ent.scale[0], activeProfile.segmentDetail, activeProfile.segmentDetail, 0, Math.PI * 2, 0, Math.PI * 0.58),
        mat
      );
      core.position.y = ent.scale[1] > 1.5 ? 0.4 + 0.9 * ent.scale[1] : 0.4;
      core.castShadow = true;
      group.add(core);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95 * ent.scale[0], 0.04, 12, activeProfile.segmentDetail),
        new THREE.MeshBasicMaterial({ color: ent.colorHex })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.45;
      group.add(halo);
      pulseRings.push(halo);
    } else if (ent.kind === 'product') {
      const prodMat = new THREE.MeshPhysicalMaterial({
        color: ent.colorHex,
        roughness: 0.22,
        metalness: 0.72,
        clearcoat: 0.85,
      });
      primaryMaterials.set(ent.id, prodMat);
      const accentMat = new THREE.MeshStandardMaterial({
        color: ent.secondaryHex ?? '#0f172a',
        roughness: 0.38,
        metalness: 0.5,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.14, activeProfile.segmentDetail), accentMat);
      base.position.y = -0.6;
      base.receiveShadow = true;
      group.add(base);

      const variant = productGroups.length % 4;
      if (variant === 0) {
        // Watch bezel + core face
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.11, 16, activeProfile.segmentDetail), prodMat);
        bezel.castShadow = true;
        const face = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, activeProfile.segmentDetail), accentMat);
        face.rotation.x = Math.PI / 2;
        group.add(bezel, face);
      } else if (variant === 1) {
        // Spatial XR Visor
        const shield = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 0.42), prodMat);
        shield.castShadow = true;
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 12, activeProfile.segmentDetail, Math.PI), accentMat);
        band.rotation.x = Math.PI / 2;
        group.add(shield, band);
      } else if (variant === 2) {
        // Acoustic speaker cylinder + woofer ring
        const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.05, activeProfile.segmentDetail), prodMat);
        speaker.castShadow = true;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 12, activeProfile.segmentDetail), new THREE.MeshBasicMaterial({ color: ent.colorHex }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.32;
        group.add(speaker, ring);
      } else {
        // Studio Control Dock
        const wedge = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.24, 0.72), accentMat);
        const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.22, activeProfile.segmentDetail), prodMat);
        dial.position.set(0, 0.2, 0);
        dial.castShadow = true;
        group.add(wedge, dial);
      }
      productGroups.push(group);
    } else if (ent.kind === 'sensor') {
      const mat = new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.3, metalness: 0.55 });
      primaryMaterials.set(ent.id, mat);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28 * ent.scale[0], 0.42 * ent.scale[0], ent.scale[1], activeProfile.segmentDetail),
        mat
      );
      pillar.castShadow = true;
      group.add(pillar);
      const beaconRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.65 * ent.scale[0], 0.04, 10, activeProfile.segmentDetail),
        new THREE.MeshBasicMaterial({ color: ent.colorHex })
      );
      beaconRing.rotation.x = Math.PI / 2;
      beaconRing.position.y = ent.scale[1] * 0.42;
      group.add(beaconRing);
      pulseRings.push(beaconRing);
    } else if (ent.kind === 'star' || ent.kind === 'planet' || ent.kind === 'molecule') {
      const seg = activeProfile.segmentDetail;
      const mat =
        ent.kind === 'star'
          ? new THREE.MeshBasicMaterial({ color: ent.colorHex })
          : new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.5, metalness: 0.2 });
      if (mat instanceof THREE.MeshStandardMaterial) {
        primaryMaterials.set(ent.id, mat);
      }
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(ent.scale[0], seg, seg), mat);
      sphere.castShadow = ent.kind !== 'star';
      group.add(sphere);
      if (ent.hasRings) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(ent.scale[0] * 1.35, ent.scale[0] * 2.1, seg),
          new THREE.MeshBasicMaterial({ color: ent.colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
        );
        ring.rotation.x = -Math.PI / 2.4;
        group.add(ring);
      }
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.35, metalness: 0.4 });
      primaryMaterials.set(ent.id, mat);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(ent.scale[0], ent.scale[1], ent.scale[2]),
        mat
      );
      mesh.castShadow = true;
      group.add(mesh);
    }

    scene.add(group);
    interactables.push(group);
    entityMap.set(ent.id, group);
    if (ent.orbitRadius && ent.orbitSpeed) {
      orbitalList.push({ obj: group, radius: ent.orbitRadius, speed: ent.orbitSpeed, angle: i * 1.1 });
    }
  }

  // Ambient particles scaled cleanly via BufferGeometry.setDrawRange across quality profiles
  const maxParticles = 240;
  const pPos = new Float32Array(maxParticles * 3);
  for (let i = 0; i < maxParticles; i++) {
    pPos[i * 3] = (((i * 37) % 100) / 100 - 0.5) * 26;
    pPos[i * 3 + 1] = (((i * 73) % 100) / 100) * 10;
    pPos[i * 3 + 2] = (((i * 53) % 100) / 100 - 0.5) * 26;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setDrawRange(0, Math.max(12, Math.round(maxParticles * activeProfile.particleScale)));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: '#38bdf8', size: 0.07, transparent: true, opacity: 0.65 })
  );
  scene.add(particles);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pressedKeys = new Set<string>();

  const onPointerDown = (e: PointerEvent) => {
    const rect = renderer!.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(interactables, true);
    if (hits.length === 0) {
      options.onSelect(null);
      return;
    }
    let cur: THREE.Object3D | null = hits[0].object;
    while (cur && !entityMap.has(cur.name)) {
      cur = cur.parent;
    }
    options.onSelect(cur ? cur.name : null);
  };

  const onKeyDown = (e: KeyboardEvent) => pressedKeys.add(e.key.toLowerCase());
  const onKeyUp = (e: KeyboardEvent) => pressedKeys.delete(e.key.toLowerCase());
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const resizeObserver = new ResizeObserver(() => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer!.setSize(w, h);
  });
  resizeObserver.observe(container);

  let paused = false;
  let timeScale = 1;
  let elapsed = 0;
  let lastMs = performance.now();
  let lastRenderMs = lastMs;
  let lastTelemetryMs = lastMs;
  const frameDeltas: number[] = [];
  let rafId = 0;
  let disposed = false;

  const tick = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    const minIntervalMs = 1000 / Math.max(1, activeProfile.targetFps);
    if (now - lastRenderMs < minIntervalMs * 0.85) {
      return;
    }
    const rawDelta = now - lastMs;
    lastMs = now;
    lastRenderMs = now;
    if (rawDelta > 0 && rawDelta < 1000) {
      frameDeltas.push(rawDelta);
      if (frameDeltas.length > 45) frameDeltas.shift();
    }

    const dt = Math.min(rawDelta / 1000, 0.05) * (paused ? 0 : timeScale);
    elapsed += dt;

    for (const orb of orbitalList) {
      const a = orb.angle + elapsed * orb.speed;
      orb.obj.position.x = Math.cos(a) * orb.radius;
      orb.obj.position.z = Math.sin(a) * orb.radius * 0.85;
      orb.obj.rotation.y += dt * 0.5;
    }

    for (const pg of productGroups) {
      pg.rotation.y += dt * 0.45;
    }
    for (const ring of pulseRings) {
      ring.rotation.z += dt * 0.8;
    }

    // Game player controls + collectible collision
    const player = entityMap.get('player-craft');
    if (player && !paused) {
      const moveSpeed = 5.5 * dt;
      if (pressedKeys.has('w') || pressedKeys.has('arrowup')) player.position.z -= moveSpeed;
      if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) player.position.z += moveSpeed;
      if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) player.position.x -= moveSpeed;
      if (pressedKeys.has('d') || pressedKeys.has('arrowright')) player.position.x += moveSpeed;
      player.position.x = THREE.MathUtils.clamp(player.position.x, -8, 8);
      player.position.z = THREE.MathUtils.clamp(player.position.z, -8, 8);

      for (const ent of options.entities) {
        if (ent.kind !== 'target') continue;
        const orb = entityMap.get(ent.id);
        if (orb && orb.visible && orb.position.distanceTo(player.position) < 1.1) {
          orb.visible = false;
          options.onScoreChange?.(100);
          setTimeout(() => {
            if (!disposed) {
              orb.position.set(
                (Math.random() - 0.5) * 10,
                0.5,
                (Math.random() - 0.5) * 10
              );
              orb.visible = true;
            }
          }, 800);
        }
      }
    }

    particles.rotation.y += dt * 0.04;
    controls.update();
    renderer!.render(scene, camera);

    if (now - lastTelemetryMs > 500) {
      lastTelemetryMs = now;
      const avg = frameDeltas.length
        ? frameDeltas.reduce((a, b) => a + b, 0) / frameDeltas.length
        : 0;
      options.onTelemetry({
        fps: avg > 0 ? Number((1000 / avg).toFixed(1)) : null,
        drawCalls: renderer!.info.render.calls,
        triangles: renderer!.info.render.triangles,
        profileId: activeProfile.id,
        webglBackend: renderer!.capabilities.isWebGL2 ? 'webgl2' : 'webgl1',
      });
    }
  };

  rafId = requestAnimationFrame(tick);

  return {
    setProfile: (id: QualityProfileId) => {
      activeProfile = PROFILES[id];
      renderer?.setPixelRatio(Math.min(window.devicePixelRatio || 1, activeProfile.maxDpr));
      if (renderer) renderer.shadowMap.enabled = activeProfile.shadows;
      sun.castShadow = activeProfile.shadows;
      pGeo.setDrawRange(0, Math.max(12, Math.round(maxParticles * activeProfile.particleScale)));
    },
    setTimeScale: (v: number) => {
      timeScale = Math.max(0, Math.min(10, v));
    },
    setPaused: (v: boolean) => {
      paused = v;
    },
    setEntityColor: (hex: string, targetId?: string) => {
      if (targetId && primaryMaterials.has(targetId)) {
        primaryMaterials.get(targetId)!.color.set(hex);
        return;
      }
      for (const mat of paintMaterials) mat.color.set(hex);
      const first = interactables[0];
      if (first) {
        const mat = primaryMaterials.get(first.name);
        if (mat) mat.color.set(hex);
      }
    },
    setSunElevation: (deg: number) => {
      currentElevationDeg = deg;
      updateSunVector();
    },
    setSunAzimuth: (deg: number) => {
      currentAzimuthDeg = deg;
      updateSunVector();
    },
    focusEntity: (id: string) => {
      const pos = entityMetaPos.get(id);
      if (!pos) return;
      controls.target.set(pos[0], pos[1] + 0.6, pos[2]);
      camera.position.set(pos[0] + 4.2, pos[1] + 3.4, pos[2] + 5.2);
      controls.update();
    },
    resetCamera: () => {
      camera.position.set(...options.cameraPosition);
      controls.target.set(...options.cameraTarget);
      controls.update();
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m?.dispose();
        }
      });
      renderer?.dispose();
      if (renderer?.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
`;
}

function generateStylesCss(): string {
  return `:root {
  color-scheme: dark;
  --bg: #050814;
  --panel: rgba(12, 18, 34, 0.92);
  --border: rgba(56, 189, 248, 0.28);
  --accent: #00f3ff;
  --text: #f8fafc;
  --muted: #94a3b8;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  background: var(--bg);
  color: var(--text);
  font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
  min-height: 100vh;
}
.layout {
  display: grid;
  grid-template-rows: auto 1fr;
  height: 100vh;
}
.topbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  background: var(--panel);
  border-bottom: 1px solid var(--border);
}
.brand { font-weight: 700; letter-spacing: 0.06em; color: var(--accent); font-size: 0.95rem; }
.metrics { display: flex; flex-wrap: wrap; gap: 10px; font-family: ui-monospace, monospace; font-size: 0.78rem; color: var(--muted); }
.workspace {
  display: grid;
  grid-template-columns: 1fr 350px;
  min-height: 0;
}
.viewport-stage { position: relative; min-height: 360px; overflow: hidden; background: #030612; }
.viewport { position: absolute; inset: 0; }
.sidebar {
  background: var(--panel);
  border-left: 1px solid var(--border);
  padding: 14px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.card {
  background: rgba(15, 23, 42, 0.76);
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.card h3 { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); }
.btn-row { display: flex; flex-wrap: wrap; gap: 6px; }
button, select, input, textarea {
  font: inherit;
  font-size: 0.82rem;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(2, 6, 23, 0.75);
  color: var(--text);
  padding: 6px 10px;
}
button { cursor: pointer; }
button.active, button.primary { border-color: var(--accent); color: var(--accent); background: rgba(0, 243, 255, 0.14); }
.list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  font-size: 0.8rem;
}
.os-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  padding: 12px;
}
.os-window {
  position: absolute;
  width: 340px;
  max-width: calc(100% - 24px);
  background: rgba(9, 14, 28, 0.88);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(56, 189, 248, 0.38);
  border-radius: 10px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  pointer-events: auto;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.os-window.maximized {
  left: 14px !important;
  top: 14px !important;
  width: calc(100% - 28px);
  height: calc(100% - 70px);
}
.os-window-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  background: rgba(15, 23, 42, 0.92);
  border-bottom: 1px solid rgba(56, 189, 248, 0.24);
  cursor: move;
  user-select: none;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent);
}
.os-window-actions { display: flex; gap: 4px; }
.os-window-actions button { padding: 2px 7px; font-size: 0.72rem; }
.os-window-body { padding: 10px; font-size: 0.8rem; display: flex; flex-direction: column; gap: 8px; max-height: 240px; overflow-y: auto; }
.os-terminal-log {
  font-family: ui-monospace, monospace;
  font-size: 0.74rem;
  background: rgba(2, 6, 23, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 6px;
  padding: 8px;
  min-height: 105px;
  max-height: 135px;
  overflow-y: auto;
  color: #cbd5e1;
}
.os-dock {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  display: flex;
  gap: 8px;
  padding: 6px 10px;
  background: rgba(9, 14, 28, 0.9);
  border: 1px solid rgba(56, 189, 248, 0.35);
  border-radius: 999px;
  pointer-events: auto;
  z-index: 40;
}
@media (max-width: 900px) {
  .layout { height: auto; min-height: 100vh; }
  .workspace { grid-template-columns: 1fr; }
  .viewport-stage { min-height: 58vh; }
  .sidebar { border-left: none; border-top: 1px solid var(--border); }
  .os-layer { position: static; pointer-events: auto; display: flex; flex-direction: column; gap: 10px; margin-top: 58vh; }
  .os-window { position: static !important; width: 100%; }
  .os-dock { position: static; transform: none; justify-content: center; flex-wrap: wrap; border-radius: 10px; }
}
`;
}

function generateAppTsx(): string {
  return `import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { APP_BLUEPRINT } from './blueprint';
import type {
  QualityProfileId,
  SceneController,
  SceneTelemetry,
} from './adaptiveEngine';

const PROFILE_LABELS: Record<QualityProfileId, string> = {
  ultra: 'Ultra',
  high: 'High',
  balanced: 'Balanced',
  performance: 'Performance',
  low: 'Low',
};

const FINISH_PRESETS = [
  { label: 'Cyan Anodized', hex: '#00f3ff' },
  { label: 'Brushed Silver', hex: '#e2e8f0' },
  { label: 'Matte Crimson', hex: '#ef4444' },
  { label: 'Violet Carbon', hex: '#a855f7' },
  { label: 'Solar Gold', hex: '#eab308' },
];

function detectInitialProfile(): QualityProfileId {
  if (typeof window === 'undefined') return 'low';
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return 'low';
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'balanced';
  if ((nav.deviceMemory && nav.deviceMemory <= 2) || navigator.hardwareConcurrency <= 2) return 'low';
  if (window.innerWidth < 768) return 'balanced';
  return 'high';
}

interface CartItem {
  id: string;
  label: string;
  price: number;
  finish: string;
  qty: number;
}

interface PersistedOrder {
  orderId: string;
  customer?: string;
  total: number;
  items: CartItem[];
  createdAt: string;
}

interface OsWindowState {
  id: string;
  title: string;
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
  z: number;
}

const INITIAL_OS_WINDOWS: OsWindowState[] = [
  { id: 'Terminal', title: 'XSH Terminal', open: true, minimized: false, maximized: false, x: 18, y: 18, z: 12 },
  { id: 'Notes', title: 'Spatial Notes (LocalStorage)', open: true, minimized: false, maximized: false, x: 376, y: 18, z: 11 },
  { id: 'Telemetry Monitor', title: 'Telemetry Monitor', open: true, minimized: false, maximized: false, x: 18, y: 274, z: 10 },
  { id: 'Scene Studio', title: '3D Kernel Studio', open: false, minimized: false, maximized: false, x: 376, y: 274, z: 9 },
];

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);

  const [profileId, setProfileId] = useState<QualityProfileId>(() => detectInitialProfile());
  const initialProfileRef = useRef<QualityProfileId>(profileId);
  const [selectedId, setSelectedId] = useState<string | null>(
    APP_BLUEPRINT.entities[0]?.id ?? null
  );
  const [paused, setPaused] = useState(false);
  const [timeScale, setTimeScale] = useState(1);
  const [paintHex, setPaintHex] = useState('#00f3ff');
  const [sunDeg, setSunDeg] = useState(45);
  const [sunAzimuthDeg, setSunAzimuthDeg] = useState(35);
  const [score, setScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [orders, setOrders] = useState<PersistedOrder[]>([]);
  const [orderStatus, setOrderStatus] = useState<string | null>(null);

  // Spatial OS window manager state
  const [osWindows, setOsWindows] = useState<OsWindowState[]>(INITIAL_OS_WINDOWS);
  const [topZ, setTopZ] = useState(15);
  const [termInput, setTermInput] = useState('');
  const [termLines, setTermLines] = useState<string[]>([
    'XSH v2.6 — Spatial Shell Ready. Type "help" for commands.',
  ]);
  const [notesText, setNotesText] = useState<string>(() => {
    try {
      return localStorage.getItem('xaden_os_notes') ?? 'Xaden Spatial OS workspace notes synced to localStorage.';
    } catch {
      return 'Spatial OS workspace notes.';
    }
  });
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const [telemetry, setTelemetry] = useState<SceneTelemetry>({
    fps: null,
    drawCalls: 0,
    triangles: 0,
    profileId,
    webglBackend: 'webgl2',
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let cancelled = false;
    void import('./adaptiveEngine').then(({ mountAdaptiveScene }) => {
      if (cancelled) return;
      const ctrl = mountAdaptiveScene(el, {
        domain: APP_BLUEPRINT.domain,
        backgroundHex: APP_BLUEPRINT.backgroundHex,
        cameraPosition: APP_BLUEPRINT.cameraPosition,
        cameraTarget: APP_BLUEPRINT.cameraTarget,
        entities: APP_BLUEPRINT.entities,
        profileId: initialProfileRef.current,
        onSelect: (id) => {
          setSelectedId(id);
          if (APP_BLUEPRINT.domain === 'desktop-os' && id) {
            const ent = APP_BLUEPRINT.entities.find((e) => e.id === id);
            const targetWin = ent?.metadata?.windowTarget;
            if (typeof targetWin === 'string') {
              setOsWindows((prev) =>
                prev.map((w) => (w.id === targetWin ? { ...w, open: true, minimized: false, z: 99 } : w))
              );
            }
          }
        },
        onTelemetry: setTelemetry,
        onScoreChange: (delta) => setScore((s) => s + delta),
      });
      controllerRef.current = ctrl;
    });
    return () => {
      cancelled = true;
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.setProfile(profileId);
  }, [profileId]);

  useEffect(() => {
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    controllerRef.current?.setTimeScale(timeScale);
  }, [timeScale]);

  useEffect(() => {
    controllerRef.current?.setEntityColor(paintHex, selectedId ?? undefined);
  }, [paintHex, selectedId]);

  useEffect(() => {
    controllerRef.current?.setSunElevation(sunDeg);
  }, [sunDeg]);

  useEffect(() => {
    controllerRef.current?.setSunAzimuth(sunAzimuthDeg);
  }, [sunAzimuthDeg]);

  useEffect(() => {
    if (!APP_BLUEPRINT.needsBackend) return;
    void fetch('/api/orders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { orders?: PersistedOrder[] } | null) => {
        if (data?.orders) setOrders(data.orders);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      setOsWindows((prev) =>
        prev.map((w) =>
          w.id === d.id ? { ...w, x: Math.max(8, d.origX + dx), y: Math.max(8, d.origY + dy) } : w
        )
      );
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const e of APP_BLUEPRINT.entities) {
      if (typeof e.metadata.category === 'string') set.add(e.metadata.category);
    }
    return Array.from(set);
  }, []);

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return APP_BLUEPRINT.entities.filter((e) => {
      if (categoryFilter !== 'All' && e.metadata.category !== categoryFilter) return false;
      if (!q) return true;
      return e.label.toLowerCase().includes(q) || e.kind.toLowerCase().includes(q);
    });
  }, [searchQuery, categoryFilter]);

  const selectedEntity = useMemo(
    () => APP_BLUEPRINT.entities.find((e) => e.id === selectedId) ?? APP_BLUEPRINT.entities[0] ?? null,
    [selectedId]
  );

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  );

  const addToCart = (id: string, label: string, price: number) => {
    const finishName = FINISH_PRESETS.find((f) => f.hex === paintHex)?.label ?? paintHex;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === id && i.finish === finishName);
      if (existing) {
        return prev.map((i) => (i.id === id && i.finish === finishName ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { id, label, price, finish: finishName, qty: 1 }];
    });
  };

  const updateCartQty = (id: string, finish: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id && i.finish === finish ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (APP_BLUEPRINT.needsBackend) {
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customer: customerName.trim() || 'Guest Buyer',
            items: cart,
            total: cartTotal,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { order: PersistedOrder; orderId: string };
          setOrderStatus(\`Order confirmed: \${data.orderId}\`);
          if (data.order) setOrders((prev) => [data.order, ...prev]);
          setCart([]);
          return;
        }
      } catch {
        // Offline client fallback persistence
      }
    }
    const localOrd: PersistedOrder = {
      orderId: 'local-' + Date.now(),
      customer: customerName.trim() || 'Guest Buyer',
      items: cart,
      total: cartTotal,
      createdAt: new Date().toISOString(),
    };
    setOrders((prev) => [localOrd, ...prev]);
    setOrderStatus(\`Order recorded locally ($\${cartTotal})\`);
    setCart([]);
  };

  const focusOsWindow = (id: string) => {
    const nextZ = topZ + 1;
    setTopZ(nextZ);
    setOsWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, open: true, minimized: false, z: nextZ } : w))
    );
  };

  const handleTerminalSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = termInput.trim();
    if (!raw) return;
    const [cmd, ...args] = raw.split(/\\s+/);
    let out = '';
    if (cmd === 'help') {
      out = 'Commands: help | status | apps | profile <ultra|high|balanced|performance|low> | date | echo <msg> | clear';
    } else if (cmd === 'clear') {
      setTermLines([]);
      setTermInput('');
      return;
    } else if (cmd === 'status') {
      out = \`backend=\${telemetry.webglBackend} profile=\${telemetry.profileId} fps=\${telemetry.fps ?? 'measuring'} drawCalls=\${telemetry.drawCalls}\`;
    } else if (cmd === 'apps') {
      out = osWindows.map((w) => \`\${w.id}(\${w.open ? (w.minimized ? 'min' : 'open') : 'closed'})\`).join(' ');
    } else if (cmd === 'date') {
      out = new Date().toISOString();
    } else if (cmd === 'echo') {
      out = args.join(' ');
    } else if (cmd === 'profile' && args[0] && args[0] in PROFILE_LABELS) {
      setProfileId(args[0] as QualityProfileId);
      out = \`Switched render profile to \${args[0]}\`;
    } else {
      out = \`Unknown command: \${cmd}\`;
    }
    setTermLines((prev) => [...prev.slice(-24), \`$ \${raw}\`, out]);
    setTermInput('');
  };

  const openOsCount = osWindows.filter((w) => w.open && !w.minimized).length;
  const showSunControls =
    APP_BLUEPRINT.domain === 'architecture-viz' ||
    APP_BLUEPRINT.domain === 'configurator' ||
    APP_BLUEPRINT.domain === 'solar-system' ||
    APP_BLUEPRINT.domain === 'game-3d';
  const showFinishControls =
    APP_BLUEPRINT.domain === 'ecommerce-3d' ||
    APP_BLUEPRINT.domain === 'configurator' ||
    APP_BLUEPRINT.domain === 'portfolio';

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">{APP_BLUEPRINT.title} // {APP_BLUEPRINT.domain.toUpperCase()}</div>
        <div className="metrics" data-testid="telemetry-bar">
          <span>ENGINE: {APP_BLUEPRINT.techStack.renderingEngine}</span>
          <span>BACKEND: {telemetry.webglBackend}</span>
          <span>PROFILE: {telemetry.profileId}</span>
          <span>FPS: {telemetry.fps ?? 'measuring'}</span>
          <span>DRAW CALLS: {telemetry.drawCalls}</span>
          <span>TRIS: {telemetry.triangles}</span>
          {APP_BLUEPRINT.domain === 'game-3d' && <span>SCORE: {score}</span>}
        </div>
      </header>

      <main className="workspace">
        <div className="viewport-stage">
          <div ref={containerRef} className="viewport" data-testid="viewport-3d" />

          {APP_BLUEPRINT.domain === 'desktop-os' && (
            <div className="os-layer">
              {osWindows
                .filter((w) => w.open && !w.minimized)
                .map((w) => (
                  <section
                    key={w.id}
                    className={\`os-window \${w.maximized ? 'maximized' : ''}\`}
                    style={{ left: w.x, top: w.y, zIndex: w.z }}
                    data-testid={\`os-window-\${w.id.toLowerCase().replace(/\\s+/g, '-')}\`}
                    onPointerDown={() => focusOsWindow(w.id)}
                  >
                    <header
                      className="os-window-header"
                      onPointerDown={(e) => {
                        focusOsWindow(w.id);
                        dragRef.current = { id: w.id, startX: e.clientX, startY: e.clientY, origX: w.x, origY: w.y };
                      }}
                    >
                      <span>{w.title}</span>
                      <div className="os-window-actions" onPointerDown={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={\`Minimize \${w.title}\`}
                          onClick={() =>
                            setOsWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, minimized: true } : x)))
                          }
                        >
                          _
                        </button>
                        <button
                          type="button"
                          aria-label={\`Maximize \${w.title}\`}
                          onClick={() =>
                            setOsWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, maximized: !x.maximized } : x)))
                          }
                        >
                          □
                        </button>
                        <button
                          type="button"
                          aria-label={\`Close \${w.title}\`}
                          onClick={() =>
                            setOsWindows((prev) => prev.map((x) => (x.id === w.id ? { ...x, open: false, maximized: false } : x)))
                          }
                        >
                          ×
                        </button>
                      </div>
                    </header>

                    <div className="os-window-body">
                      {w.id === 'Terminal' && (
                        <>
                          <div className="os-terminal-log" data-testid="os-terminal-log">
                            {termLines.map((line, i) => (
                              <div key={i}>{line}</div>
                            ))}
                          </div>
                          <form onSubmit={handleTerminalSubmit} style={{ display: 'flex', gap: 6 }}>
                            <input
                              type="text"
                              value={termInput}
                              onChange={(e) => setTermInput(e.target.value)}
                              placeholder="Type help, status, profile low..."
                              style={{ flex: 1 }}
                            />
                            <button type="submit" className="primary">Run</button>
                          </form>
                        </>
                      )}

                      {w.id === 'Notes' && (
                        <>
                          <textarea
                            rows={5}
                            value={notesText}
                            onChange={(e) => {
                              const next = e.target.value;
                              setNotesText(next);
                              try {
                                localStorage.setItem('xaden_os_notes', next);
                              } catch {
                                // ignore storage quota errors
                              }
                            }}
                            style={{ width: '100%', resize: 'vertical' }}
                          />
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                            Characters: {notesText.length} • Persisted in localStorage
                          </div>
                        </>
                      )}

                      {w.id === 'Telemetry Monitor' && (
                        <>
                          <div className="list-item"><span>WebGL Backend</span><span>{telemetry.webglBackend}</span></div>
                          <div className="list-item"><span>Active Profile</span><span>{telemetry.profileId}</span></div>
                          <div className="list-item"><span>Frame Rate</span><span>{telemetry.fps ?? 'measuring'} FPS</span></div>
                          <div className="list-item"><span>Draw Calls / Tris</span><span>{telemetry.drawCalls} / {telemetry.triangles}</span></div>
                        </>
                      )}

                      {w.id === 'Scene Studio' && (
                        <>
                          <div className="list-item"><span>Motion State</span><span>{paused ? 'PAUSED' : \`LIVE (\${timeScale}x)\`}</span></div>
                          <div className="btn-row">
                            <button type="button" onClick={() => setPaused((p) => !p)}>{paused ? 'Resume' : 'Pause'}</button>
                            <button type="button" onClick={() => controllerRef.current?.resetCamera()}>Reset Camera</button>
                          </div>
                        </>
                      )}
                    </div>
                  </section>
                ))}

              <nav className="os-dock" aria-label="Spatial OS Taskbar">
                {osWindows.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={w.open && !w.minimized ? 'active' : ''}
                    onClick={() => focusOsWindow(w.id)}
                  >
                    {w.id}
                  </button>
                ))}
              </nav>
            </div>
          )}
        </div>

        <aside className="sidebar">
          <section className="card">
            <h3>Adaptive Rendering Profile</h3>
            <div className="btn-row">
              {(Object.keys(PROFILE_LABELS) as QualityProfileId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className={profileId === id ? 'active' : ''}
                  onClick={() => setProfileId(id)}
                >
                  {PROFILE_LABELS[id]}
                </button>
              ))}
            </div>
            <div className="btn-row">
              <button type="button" onClick={() => setPaused((p) => !p)}>
                {paused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" onClick={() => controllerRef.current?.resetCamera()}>
                Reset Camera
              </button>
            </div>
          </section>

          <section className="card">
            <h3>Domain Controls</h3>
            <label>
              Search {APP_BLUEPRINT.domain === 'ecommerce-3d' ? 'Catalog' : 'Entities'}:
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter 3D objects..."
                style={{ width: '100%', marginTop: 4 }}
              />
            </label>
            {APP_BLUEPRINT.domain === 'ecommerce-3d' && categories.length > 1 && (
              <div className="btn-row">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={categoryFilter === cat ? 'active' : ''}
                    onClick={() => setCategoryFilter(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
            <label>
              Simulation Speed ({timeScale}x):
              <input
                type="range"
                min={0}
                max={5}
                step={0.5}
                value={timeScale}
                onChange={(e) => setTimeScale(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
            {showSunControls && (
              <>
                <label>
                  Sun Elevation ({sunDeg}deg):
                  <input
                    type="range"
                    min={10}
                    max={85}
                    value={sunDeg}
                    onChange={(e) => setSunDeg(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </label>
                {APP_BLUEPRINT.domain === 'architecture-viz' && (
                  <label>
                    Sun Azimuth ({sunAzimuthDeg}deg):
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={sunAzimuthDeg}
                      onChange={(e) => setSunAzimuthDeg(Number(e.target.value))}
                      style={{ width: '100%' }}
                    />
                  </label>
                )}
              </>
            )}
            {showFinishControls && (
              <div className="btn-row">
                {FINISH_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    className={paintHex === preset.hex ? 'active' : ''}
                    onClick={() => setPaintHex(preset.hex)}
                    style={{ borderColor: preset.hex }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <h3>
              {APP_BLUEPRINT.domain === 'ecommerce-3d' ? '3D Catalog' : 'Scene Entities'} ({filteredEntities.length})
            </h3>
            {filteredEntities.map((ent) => (
              <div key={ent.id} className="list-item">
                <button
                  type="button"
                  className={selectedId === ent.id ? 'active' : ''}
                  onClick={() => {
                    setSelectedId(ent.id);
                    controllerRef.current?.focusEntity(ent.id);
                  }}
                >
                  {ent.label}
                </button>
                {(APP_BLUEPRINT.domain === 'ecommerce-3d' || APP_BLUEPRINT.domain === 'configurator') && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() =>
                      addToCart(
                        ent.id,
                        ent.label,
                        Number(ent.metadata.price ?? ent.metadata.basePriceUsd ?? 199)
                      )
                    }
                  >
                    + Add ($\{Number(ent.metadata.price ?? ent.metadata.basePriceUsd ?? 199)})
                  </button>
                )}
              </div>
            ))}
          </section>

          {selectedEntity && (
            <section className="card" data-testid="entity-inspector">
              <h3>Selected: {selectedEntity.label}</h3>
              {Object.entries(selectedEntity.metadata).map(([k, v]) => (
                <div key={k} className="list-item">
                  <span>{k}</span>
                  <span>{String(v)}</span>
                </div>
              ))}
            </section>
          )}

          {APP_BLUEPRINT.domain === 'desktop-os' && (
            <section className="card" data-testid="desktop-windows">
              <h3>Window Manager ({openOsCount}/{osWindows.length} Active)</h3>
              {osWindows.map((win) => (
                <div key={win.id} className="list-item">
                  <span>{win.id} ({win.open ? (win.minimized ? 'Minimized' : 'Active') : 'Closed'})</span>
                  <button
                    type="button"
                    onClick={() =>
                      win.open && !win.minimized
                        ? setOsWindows((prev) => prev.map((w) => (w.id === win.id ? { ...w, open: false } : w)))
                        : focusOsWindow(win.id)
                    }
                  >
                    {win.open && !win.minimized ? 'Close' : 'Launch'}
                  </button>
                </div>
              ))}
            </section>
          )}

          {(APP_BLUEPRINT.domain === 'ecommerce-3d' || APP_BLUEPRINT.domain === 'configurator' || cart.length > 0 || orderStatus || orders.length > 0) && (
            <section className="card" data-testid="cart-panel">
              <h3>Cart & Orders ($\{cartTotal})</h3>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Buyer name for order receipt..."
                style={{ width: '100%' }}
              />
              {cart.map((item) => (
                <div key={item.id + item.finish} className="list-item">
                  <span>{item.label} ({item.finish}) × {item.qty}</span>
                  <div className="btn-row">
                    <button type="button" onClick={() => updateCartQty(item.id, item.finish, -1)}>-</button>
                    <button type="button" onClick={() => updateCartQty(item.id, item.finish, 1)}>+</button>
                    <span>$\{item.price * item.qty}</span>
                  </div>
                </div>
              ))}
              <button type="button" className="primary" onClick={handleCheckout} disabled={cart.length === 0}>
                Place Order ($\{cartTotal})
              </button>
              {orderStatus && <div style={{ fontSize: '0.78rem', color: '#10b981' }}>{orderStatus}</div>}
              {orders.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }} data-testid="persisted-orders">
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Persisted Orders ({orders.length})</div>
                  {orders.slice(0, 4).map((o) => (
                    <div key={o.orderId} className="list-item">
                      <span>{o.orderId}</span>
                      <span>$\{o.total}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </aside>
      </main>
    </div>
  );
}
`;
}

function generateBackendServerMjs(blueprint: AppBlueprint): string {
  const catalogJson = JSON.stringify(
    blueprint.entities
      .filter((e) => e.kind === 'product' || e.kind === 'vehicle')
      .map((e) => ({
        id: e.id,
        label: e.label,
        colorHex: e.colorHex,
        ...e.metadata,
      })),
    null,
    2
  );
  return `import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.PORT || 4343);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_FILE = path.resolve(process.cwd(), '.data/store.json');
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const PRODUCTS = ${catalogJson};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return /^https?:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$/i.test(origin);
}

function loadStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const initial = { orders: [], users: [], updatedAt: new Date().toISOString() };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveStore(store) {
  store.updatedAt = new Date().toISOString();
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (origin) {
    if (!isAllowedOrigin(origin)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Origin not allowed' }));
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.end();
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];
  if (reqPath === '/api/health') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, app: ${JSON.stringify(blueprint.slug)}, products: PRODUCTS.length }));
    return;
  }
  if (reqPath === '/api/products' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ products: PRODUCTS }));
    return;
  }
  if (reqPath === '/api/orders' && req.method === 'GET') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ orders: loadStore().orders }));
    return;
  }
  if (reqPath === '/api/orders' && req.method === 'POST') {
    let body = '';
    let size = 0;
    let rejected = false;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1024 * 1024) {
        rejected = true;
        res.statusCode = 413;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Payload too large' }));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (rejected) return;
      try {
        const parsed = JSON.parse(body || '{}');
        if (!Array.isArray(parsed.items) || parsed.items.length === 0 || typeof parsed.total !== 'number') {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'items array and numeric total are required' }));
          return;
        }
        const store = loadStore();
        const order = {
          orderId: 'ord-' + Date.now(),
          customer: typeof parsed.customer === 'string' && parsed.customer.trim() ? parsed.customer.trim().slice(0, 80) : 'Guest Buyer',
          items: parsed.items,
          total: parsed.total,
          createdAt: new Date().toISOString(),
        };
        store.orders.unshift(order);
        saveStore(store);
        res.statusCode = 201;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ orderId: order.orderId, order }));
      } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  if (fs.existsSync(DIST_DIR) && req.method === 'GET' && !reqPath.startsWith('/api/')) {
    const clean = reqPath === '/' ? '/index.html' : reqPath;
    const candidate = path.resolve(DIST_DIR, '.' + clean);
    const prefix = DIST_DIR.endsWith(path.sep) ? DIST_DIR : DIST_DIR + path.sep;
    const target = candidate.startsWith(prefix) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(DIST_DIR, 'index.html');
    const ext = path.extname(target);
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(target).pipe(res);
    return;
  }

  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: 'Not found' }));
});

if (import.meta.url === 'file://' + process.argv[1]) {
  server.listen(PORT, HOST, () => {
    console.log('${blueprint.slug} API listening on http://' + HOST + ':' + PORT);
  });
}

export { server };
`;
}

function generateReadmeMd(blueprint: AppBlueprint): string {
  return `# ${blueprint.title}

Generated by **XADEN Framework**.

## Architecture & Tech Stack
- **Domain**: \`${blueprint.domain}\`
- **Rendering Engine**: \`${blueprint.techStack.renderingEngine}\` (\`${blueprint.techStack.renderingBackend}\`)
- **Physics**: \`${blueprint.techStack.physicsEngine}\`
- **Backend**: \`${blueprint.techStack.backendTechnology}\`

## Rationale
${blueprint.techStack.rationale.map((r) => `- ${r}`).join('\n')}

## Commands
- \`npm run dev\` — Start development server
- \`npm run build\` — Type-check and build production bundle
${blueprint.needsBackend ? '- `npm run server` — Start backend HTTP persistence API\n' : ''}`;
}
