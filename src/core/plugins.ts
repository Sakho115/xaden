import type {
  IntentAnalysis,
  PhysicsEngineId,
  RenderEngineId,
  SpecialistDefinition,
  SpecialistId,
} from './types.js';
import { SpecialistRegistry } from './specialists.js';

export interface ModelAdapterDescriptor {
  id: string;
  provider: 'antigravity-cli' | 'local-deterministic' | 'custom';
  displayName: string;
  modelId: string;
  costTier: 'free' | 'low' | 'medium' | 'high';
  supportsJsonSchema: boolean;
}

export interface ToolAdapterDescriptor {
  id: string;
  name: string;
  riskLevel: 'READ' | 'WRITE' | 'EXECUTE' | 'EXTERNAL';
  description: string;
}

export interface RenderingEngineAdapterDescriptor {
  id: RenderEngineId;
  name: string;
  packageName: string;
  supportsWebGPU: boolean;
  supportsWebGL2: boolean;
  builtinExecutable: boolean;
  notes: string;
}

export interface AssetPipelineAdapterDescriptor {
  id: string;
  formats: string[];
  hasProceduralFallback: boolean;
  description: string;
}

export interface TestFrameworkAdapterDescriptor {
  id: string;
  categories: ('typecheck' | 'lint' | 'unit' | 'build' | 'browser' | '3d' | 'performance')[];
  command: string;
}

export interface DeploymentTargetDescriptor {
  id: string;
  name: string;
  kind: 'static-spa' | 'node-fullstack' | 'docker';
  entrypoint: string;
}

export interface ApplicationTemplateDescriptor {
  id: string;
  domain: IntentAnalysis['domain'];
  name: string;
  defaultRenderEngine: RenderEngineId;
  defaultPhysics: PhysicsEngineId;
  description: string;
}

export interface XadenPluginBundle {
  id: string;
  name: string;
  version: string;
  specialists?: SpecialistDefinition[];
  models?: ModelAdapterDescriptor[];
  tools?: ToolAdapterDescriptor[];
  renderEngines?: RenderingEngineAdapterDescriptor[];
  assetPipelines?: AssetPipelineAdapterDescriptor[];
  testFrameworks?: TestFrameworkAdapterDescriptor[];
  deploymentTargets?: DeploymentTargetDescriptor[];
  templates?: ApplicationTemplateDescriptor[];
}

export class PluginRegistry {
  readonly specialists: SpecialistRegistry;
  private readonly plugins = new Map<string, XadenPluginBundle>();
  private readonly models = new Map<string, ModelAdapterDescriptor>();
  private readonly tools = new Map<string, ToolAdapterDescriptor>();
  private readonly renderEngines = new Map<string, RenderingEngineAdapterDescriptor>();
  private readonly assetPipelines = new Map<string, AssetPipelineAdapterDescriptor>();
  private readonly testFrameworks = new Map<string, TestFrameworkAdapterDescriptor>();
  private readonly deploymentTargets = new Map<string, DeploymentTargetDescriptor>();
  private readonly templates = new Map<string, ApplicationTemplateDescriptor>();

  constructor(specialistRegistry = new SpecialistRegistry()) {
    this.specialists = specialistRegistry;
    this.registerDefaults();
  }

  private registerDefaults(): void {
    this.registerPlugin({
      id: 'xaden-builtin-core',
      name: 'Xaden Builtin Platform Adapters',
      version: '2.6.0',
      models: [
        {
          id: 'agy-hydrogen-medium',
          provider: 'antigravity-cli',
          displayName: 'Gemini 4 Hydrogen (Medium via agy)',
          modelId: 'gemini-4-hydrogen-medium',
          costTier: 'medium',
          supportsJsonSchema: true,
        },
        {
          id: 'agy-hydrogen-low',
          provider: 'antigravity-cli',
          displayName: 'Gemini 4 Hydrogen (Low via agy)',
          modelId: 'gemini-4-hydrogen-low',
          costTier: 'low',
          supportsJsonSchema: true,
        },
        {
          id: 'agy-hydrogen-high',
          provider: 'antigravity-cli',
          displayName: 'Gemini 4 Hydrogen (High via agy)',
          modelId: 'gemini-4-hydrogen-high',
          costTier: 'high',
          supportsJsonSchema: true,
        },
        {
          id: 'deterministic-engine',
          provider: 'local-deterministic',
          displayName: 'Xaden Deterministic Scaffolding & Verification Engine',
          modelId: 'deterministic-v1',
          costTier: 'free',
          supportsJsonSchema: true,
        },
      ],
      tools: [
        { id: 'workspace_controller', name: 'Workspace Controller', riskLevel: 'WRITE', description: 'Sandboxed atomic file writes with ownership locks and snapshots' },
        { id: 'tsc_runner', name: 'TypeScript Compiler', riskLevel: 'EXECUTE', description: 'Strict static type verification' },
        { id: 'vite_builder', name: 'Vite Production Bundler', riskLevel: 'EXECUTE', description: 'Production bundle generation and chunk inspection' },
        { id: 'playwright_qa', name: 'Playwright Browser QA', riskLevel: 'EXECUTE', description: 'Headless Chromium & Firefox 3D/DOM/FPS verification' },
      ],
      renderEngines: [
        {
          id: 'three',
          name: 'Three.js Direct Engine',
          packageName: 'three',
          supportsWebGPU: true,
          supportsWebGL2: true,
          builtinExecutable: true,
          notes: 'Built-in imperative Three.js engine with adaptive quality profiles and WebGPU/WebGL2 probing.',
        },
        {
          id: 'react-three-fiber',
          name: 'React Three Fiber + Drei',
          packageName: '@react-three/fiber',
          supportsWebGPU: true,
          supportsWebGL2: true,
          builtinExecutable: true,
          notes: 'Declarative React scene graph adapter ideal for HUD-coupled configurators and Neural Core.',
        },
        {
          id: 'babylonjs',
          name: 'Babylon.js Adapter',
          packageName: '@babylonjs/core',
          supportsWebGPU: true,
          supportsWebGL2: true,
          builtinExecutable: false,
          notes: 'Adapter blueprint for Babylon.js PBR/WebGPU workloads when explicitly requested.',
        },
        {
          id: 'playcanvas',
          name: 'PlayCanvas Engine Adapter',
          packageName: 'playcanvas',
          supportsWebGPU: true,
          supportsWebGL2: true,
          builtinExecutable: false,
          notes: 'Adapter blueprint for entity-component PlayCanvas web games.',
        },
      ],
      assetPipelines: [
        {
          id: 'universal-3d-assets',
          formats: ['gltf', 'glb', 'obj', 'fbx', 'svg', 'hdr', 'ktx2', 'png', 'webp'],
          hasProceduralFallback: true,
          description: 'Cached asset registry with offline procedural geometry/texture fallbacks.',
        },
      ],
      testFrameworks: [
        { id: 'tsc', categories: ['typecheck'], command: 'npx tsc --noEmit' },
        { id: 'eslint', categories: ['lint'], command: 'npm run lint' },
        { id: 'node-test', categories: ['unit'], command: 'node --test' },
        { id: 'vite-build', categories: ['build'], command: 'npm run build' },
        { id: 'playwright-3d', categories: ['browser', '3d', 'performance'], command: 'node tests/verify.mjs' },
      ],
      deploymentTargets: [
        { id: 'vite-static', name: 'Static SPA Bundle', kind: 'static-spa', entrypoint: 'dist/index.html' },
        { id: 'node-fullstack', name: 'Node HTTP + Vite App', kind: 'node-fullstack', entrypoint: 'server/appServer.mjs' },
      ],
      templates: [
        { id: 'solar-system', domain: 'solar-system', name: 'Interactive Solar System', defaultRenderEngine: 'three', defaultPhysics: 'verlet-particles', description: 'Orbital mechanics, procedural planets/atmospheres, time warp & planet focus inspector' },
        { id: 'configurator', domain: 'configurator', name: '3D Product/Car Configurator', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'Modular PBR material/paint/wheel/trim customizer, studio lighting, pricing & saved builds' },
        { id: 'ecommerce-3d', domain: 'ecommerce-3d', name: '3D E-Commerce Storefront', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'Interactive 3D product gallery, variants, search/filter, live cart & checkout API' },
        { id: 'architecture-viz', domain: 'architecture-viz', name: 'Architectural City Visualization', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'Instanced procedural city blocks, sun/time-of-day shadows, district inspector & camera tours' },
        { id: 'game-3d', domain: 'game-3d', name: '3D Interactive Arena Game', defaultRenderEngine: 'three', defaultPhysics: 'kinematic-aabb', description: 'Playable 3D character/craft, keyboard/touch controls, AABB collisions, score & wave loop' },
        { id: 'desktop-os', domain: 'desktop-os', name: '3D Spatial Desktop OS', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'OS-inspired window manager over live 3D environment with terminal, notes, and system monitor' },
        { id: 'scientific-sim', domain: 'scientific-sim', name: 'Scientific / Wave Simulation', defaultRenderEngine: 'three', defaultPhysics: 'verlet-particles', description: 'Parametric physics/wave/particle field simulation with live equations, pause/step & telemetry' },
        { id: 'virtual-lab', domain: 'virtual-lab', name: '3D Virtual Laboratory', defaultRenderEngine: 'three', defaultPhysics: 'kinematic-aabb', description: 'Interactive apparatus workbench, compound reactions/experiments & measurement logbook' },
        { id: 'data-viz', domain: 'data-viz', name: 'Immersive 3D Data Dashboard', defaultRenderEngine: 'three', defaultPhysics: 'none', description: '3D spatial bar/network metrics, live dataset filtering, CSV/JSON inspect & detail drawer' },
        { id: 'digital-twin', domain: 'digital-twin', name: 'Interactive Digital Twin', defaultRenderEngine: 'three', defaultPhysics: 'none', description: '3D facility/machine twin with live sensor nodes, fault injection, alerts & inspection mode' },
        { id: 'education-3d', domain: 'education-3d', name: '3D Educational Environment', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'Guided 3D learning modules, annotated hotspots, interactive quiz & progress tracking' },
        { id: 'portfolio', domain: 'portfolio', name: 'Futuristic 3D Portfolio', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'Adaptive 3D hero, interactive project showcase cards, shader backdrop & contact flow' },
        { id: 'general-3d', domain: 'general-3d', name: 'General Interactive 3D Experience', defaultRenderEngine: 'three', defaultPhysics: 'none', description: 'Universal interactive 3D workbench with procedural entities, camera presets & live inspector' },
      ],
    });
  }

  registerPlugin(bundle: XadenPluginBundle): void {
    this.plugins.set(bundle.id, bundle);
    for (const s of bundle.specialists ?? []) this.specialists.register(s);
    for (const m of bundle.models ?? []) this.models.set(m.id, m);
    for (const t of bundle.tools ?? []) this.tools.set(t.id, t);
    for (const r of bundle.renderEngines ?? []) this.renderEngines.set(r.id, r);
    for (const a of bundle.assetPipelines ?? []) this.assetPipelines.set(a.id, a);
    for (const tf of bundle.testFrameworks ?? []) this.testFrameworks.set(tf.id, tf);
    for (const dt of bundle.deploymentTargets ?? []) this.deploymentTargets.set(dt.id, dt);
    for (const tpl of bundle.templates ?? []) this.templates.set(tpl.id, tpl);
  }

  registerCustomSpecialist(specialist: SpecialistDefinition): void {
    this.specialists.register(specialist);
  }

  unregisterCustomSpecialist(id: SpecialistId): boolean {
    return this.specialists.unregister(id);
  }

  snapshot() {
    return {
      plugins: Array.from(this.plugins.values()).map((p) => ({
        id: p.id,
        name: p.name,
        version: p.version,
      })),
      specialists: this.specialists.list(),
      models: Array.from(this.models.values()),
      tools: Array.from(this.tools.values()),
      renderEngines: Array.from(this.renderEngines.values()),
      assetPipelines: Array.from(this.assetPipelines.values()),
      testFrameworks: Array.from(this.testFrameworks.values()),
      deploymentTargets: Array.from(this.deploymentTargets.values()),
      templates: Array.from(this.templates.values()),
    };
  }
}
