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
  antialias: boolean;
  particleScale: number;
  targetFps: number;
}

export const PROFILES: Record<QualityProfileId, QualityProfile> = {
  ultra: { id: 'ultra', label: 'Ultra', maxDpr: 2, shadows: true, antialias: true, particleScale: 1, targetFps: 60 },
  high: { id: 'high', label: 'High', maxDpr: 1.5, shadows: true, antialias: true, particleScale: 0.75, targetFps: 60 },
  balanced: { id: 'balanced', label: 'Balanced', maxDpr: 1.25, shadows: true, antialias: true, particleScale: 0.5, targetFps: 60 },
  performance: { id: 'performance', label: 'Performance', maxDpr: 1, shadows: false, antialias: false, particleScale: 0.3, targetFps: 30 },
  low: { id: 'low', label: 'Low', maxDpr: 0.85, shadows: false, antialias: false, particleScale: 0.15, targetFps: 24 },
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
      resetCamera: () => {},
      dispose: () => {},
    };
  }

  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activeProfile.maxDpr));
  renderer.shadowMap.enabled = activeProfile.shadows;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.backgroundHex);

  const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 150);
  camera.position.set(...options.cameraPosition);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.target.set(...options.cameraTarget);

  const hemi = new THREE.HemisphereLight('#7dd3fc', '#0f172a', 0.75);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#ffffff', 1.7);
  sun.position.set(8, 12, 8);
  sun.castShadow = activeProfile.shadows;
  scene.add(sun);

  const grid = new THREE.GridHelper(24, 24, '#1e3a5f', '#0f172a');
  grid.position.y = -0.02;
  scene.add(grid);

  const interactables: THREE.Object3D[] = [];
  const entityMap = new Map<string, THREE.Object3D>();
  const orbitalList: { obj: THREE.Object3D; radius: number; speed: number; angle: number }[] = [];
  const paintMaterials: THREE.MeshPhysicalMaterial[] = [];

  for (let i = 0; i < options.entities.length; i++) {
    const ent = options.entities[i];
    const group = new THREE.Group();
    group.name = ent.id;
    group.position.set(...ent.position);

    if (ent.kind === 'vehicle') {
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: ent.colorHex,
        metalness: 0.65,
        roughness: 0.22,
        clearcoat: 0.9,
      });
      paintMaterials.push(bodyMat);
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.56, 1.5), bodyMat);
      body.position.y = 0.55;
      body.castShadow = true;
      group.add(body);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.46, 1.24),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.3 })
      );
      cabin.position.set(-0.1, 0.98, 0);
      group.add(cabin);
      const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.22, 18);
      wheelGeo.rotateX(Math.PI / 2);
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
      for (const [wx, wy, wz] of [[1, 0.35, 0.8], [1, 0.35, -0.8], [-1, 0.35, 0.8], [-1, 0.35, -0.8]]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, wy, wz);
        group.add(w);
      }
    } else if (ent.kind === 'city') {
      const count = 49;
      const inst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.45, metalness: 0.35 }),
        count
      );
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let gx = -3; gx <= 3; gx++) {
        for (let gz = -3; gz <= 3; gz++) {
          const h = 0.8 + ((Math.abs(gx * 7 + gz * 13) % 7) * 0.55);
          dummy.position.set(gx * 1.8, h * 0.5, gz * 1.8);
          dummy.scale.set(0.95, h, 0.95);
          dummy.updateMatrix();
          inst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    } else if (ent.kind === 'star' || ent.kind === 'planet' || ent.kind === 'molecule') {
      const seg = activeProfile.id === 'low' ? 12 : 24;
      const mat =
        ent.kind === 'star'
          ? new THREE.MeshBasicMaterial({ color: ent.colorHex })
          : new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.55, metalness: 0.15 });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(ent.scale[0], seg, seg), mat);
      sphere.castShadow = ent.kind !== 'star';
      group.add(sphere);
      if (ent.hasRings) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(ent.scale[0] * 1.35, ent.scale[0] * 2.1, 28),
          new THREE.MeshBasicMaterial({ color: ent.colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
        );
        ring.rotation.x = -Math.PI / 2.4;
        group.add(ring);
      }
    } else {
      const mesh = new THREE.Mesh(
        ent.kind === 'product'
          ? new THREE.TorusKnotGeometry(0.45, 0.16, 48, 12)
          : new THREE.BoxGeometry(ent.scale[0], ent.scale[1], ent.scale[2]),
        new THREE.MeshStandardMaterial({ color: ent.colorHex, roughness: 0.35, metalness: 0.4 })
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

  // Ambient particles scaled by quality profile
  const pCount = Math.max(20, Math.round(200 * activeProfile.particleScale));
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (((i * 37) % 100) / 100 - 0.5) * 20;
    pPos[i * 3 + 1] = (((i * 73) % 100) / 100) * 8;
    pPos[i * 3 + 2] = (((i * 53) % 100) / 100 - 0.5) * 20;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: '#38bdf8', size: 0.06, transparent: true, opacity: 0.55 })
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
  let lastTelemetryMs = lastMs;
  const frameDeltas: number[] = [];
  let rafId = 0;
  let disposed = false;

  const tick = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    const rawDelta = now - lastMs;
    lastMs = now;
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

    particles.rotation.y += dt * 0.05;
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
    },
    setTimeScale: (v: number) => {
      timeScale = Math.max(0, Math.min(10, v));
    },
    setPaused: (v: boolean) => {
      paused = v;
    },
    setEntityColor: (hex: string) => {
      for (const mat of paintMaterials) mat.color.set(hex);
      const first = interactables[0];
      if (first) {
        first.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material.color.set(hex);
          }
        });
      }
    },
    setSunElevation: (deg: number) => {
      const rad = (deg * Math.PI) / 180;
      sun.position.set(Math.cos(rad) * 14, Math.max(2, Math.sin(rad) * 16), 8);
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
  --panel: rgba(12, 18, 34, 0.9);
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
  grid-template-columns: 1fr 340px;
  min-height: 0;
}
.viewport { position: relative; min-height: 360px; background: #030612; }
.sidebar {
  background: var(--panel);
  border-left: 1px solid var(--border);
  padding: 14px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.card {
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 8px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.card h3 { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); }
.btn-row { display: flex; flex-wrap: wrap; gap: 6px; }
button, select, input {
  font: inherit;
  font-size: 0.82rem;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.3);
  background: rgba(2, 6, 23, 0.7);
  color: var(--text);
  padding: 6px 10px;
}
button { cursor: pointer; }
button.active, button.primary { border-color: var(--accent); color: var(--accent); background: rgba(0, 243, 255, 0.12); }
.list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  font-size: 0.82rem;
}
@media (max-width: 900px) {
  .layout { height: auto; min-height: 100vh; }
  .workspace { grid-template-columns: 1fr; }
  .viewport { min-height: 55vh; }
  .sidebar { border-left: none; border-top: 1px solid var(--border); }
}
`;
}

function generateAppTsx(): string {
  return `import { useEffect, useMemo, useRef, useState } from 'react';
import { APP_BLUEPRINT } from './blueprint';
import type {
  QualityProfile,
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
  qty: number;
}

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
  const [paintHex, setPaintHex] = useState('#0ea5e9');
  const [sunDeg, setSunDeg] = useState(45);
  const [score, setScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderStatus, setOrderStatus] = useState<string | null>(null);
  const [openWindows, setOpenWindows] = useState<string[]>(['Scene Studio', 'Telemetry Monitor']);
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
        onSelect: setSelectedId,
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
    controllerRef.current?.setEntityColor(paintHex);
  }, [paintHex]);

  useEffect(() => {
    controllerRef.current?.setSunElevation(sunDeg);
  }, [sunDeg]);

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return APP_BLUEPRINT.entities;
    return APP_BLUEPRINT.entities.filter(
      (e) => e.label.toLowerCase().includes(q) || e.kind.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const selectedEntity = useMemo(
    () => APP_BLUEPRINT.entities.find((e) => e.id === selectedId) ?? APP_BLUEPRINT.entities[0] ?? null,
    [selectedId]
  );

  const cartTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  );

  const addToCart = (id: string, label: string, price: number) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === id);
      if (existing) {
        return prev.map((i) => (i.id === id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { id, label, price, qty: 1 }];
    });
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (APP_BLUEPRINT.needsBackend) {
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: cart, total: cartTotal }),
        });
        if (res.ok) {
          const data = (await res.json()) as { orderId: string };
          setOrderStatus(\`Order confirmed: \${data.orderId}\`);
          setCart([]);
          return;
        }
      } catch {
        // Offline client fallback persistence
      }
    }
    setOrderStatus(\`Order recorded locally ($\${cartTotal})\`);
    setCart([]);
  };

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
        <div ref={containerRef} className="viewport" data-testid="viewport-3d" />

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
              Search Entities:
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter 3D objects..."
                style={{ width: '100%', marginTop: 4 }}
              />
            </label>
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
            <label>
              Sun Angle ({sunDeg}deg):
              <input
                type="range"
                min={10}
                max={85}
                value={sunDeg}
                onChange={(e) => setSunDeg(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </label>
            <div className="btn-row">
              {['#0ea5e9', '#ef4444', '#10b981', '#a855f7', '#eab308'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={paintHex === hex ? 'active' : ''}
                  onClick={() => setPaintHex(hex)}
                  style={{ borderColor: hex }}
                >
                  {hex}
                </button>
              ))}
            </div>
          </section>

          <section className="card">
            <h3>Scene Entities ({filteredEntities.length})</h3>
            {filteredEntities.map((ent) => (
              <div key={ent.id} className="list-item">
                <button
                  type="button"
                  className={selectedId === ent.id ? 'active' : ''}
                  onClick={() => setSelectedId(ent.id)}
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

          {(APP_BLUEPRINT.domain === 'desktop-os') && (
            <section className="card" data-testid="desktop-windows">
              <h3>Desktop Windows ({openWindows.length})</h3>
              <div className="btn-row">
                {['Scene Studio', 'Telemetry Monitor', 'Terminal', 'Notes'].map((win) => (
                  <button
                    key={win}
                    type="button"
                    className={openWindows.includes(win) ? 'active' : ''}
                    onClick={() =>
                      setOpenWindows((prev) =>
                        prev.includes(win) ? prev.filter((w) => w !== win) : [...prev, win]
                      )
                    }
                  >
                    {win}
                  </button>
                ))}
              </div>
              {openWindows.map((win) => (
                <div key={win} className="list-item">
                  <span>{win} (Active)</span>
                  <button
                    type="button"
                    onClick={() => setOpenWindows((prev) => prev.filter((w) => w !== win))}
                  >
                    Close
                  </button>
                </div>
              ))}
            </section>
          )}

          {(APP_BLUEPRINT.domain === 'ecommerce-3d' || APP_BLUEPRINT.domain === 'configurator' || cart.length > 0 || orderStatus) && (
            <section className="card" data-testid="cart-panel">
              <h3>Cart & Orders ($\{cartTotal})</h3>
              {cart.map((item) => (
                <div key={item.id} className="list-item">
                  <span>{item.label} × {item.qty}</span>
                  <span>$\{item.price * item.qty}</span>
                </div>
              ))}
              <button type="button" className="primary" onClick={handleCheckout} disabled={cart.length === 0}>
                Place Order
              </button>
              {orderStatus && <div style={{ fontSize: '0.78rem', color: '#10b981' }}>{orderStatus}</div>}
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
  return `import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.PORT || 4343);
const DATA_FILE = path.resolve(process.cwd(), '.data/store.json');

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
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/api/health') {
    res.end(JSON.stringify({ ok: true, app: ${JSON.stringify(blueprint.slug)} }));
    return;
  }
  if (req.url === '/api/orders' && req.method === 'GET') {
    res.end(JSON.stringify({ orders: loadStore().orders }));
    return;
  }
  if (req.url === '/api/orders' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        const store = loadStore();
        const orderId = 'ord-' + Date.now();
        store.orders.push({ orderId, ...parsed, createdAt: new Date().toISOString() });
        saveStore(store);
        res.statusCode = 201;
        res.end(JSON.stringify({ orderId }));
      } catch {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }
  res.statusCode = 404;
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('${blueprint.slug} API listening on http://127.0.0.1:' + PORT);
});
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
