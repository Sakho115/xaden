import type { SpecialistDefinition, SpecialistId, SpecialistRuntimeStats } from './types.js';

export const BUILTIN_SPECIALIST_ORDER: readonly SpecialistId[] = [
  'xaden',
  'zade',
  'warner',
  'michael',
  'damon',
  'ronan',
  'christian',
] as const;

export const BUILTIN_SPECIALISTS: Record<string, SpecialistDefinition> = {
  xaden: {
    id: 'xaden',
    name: 'XADEN',
    title: 'CHIEF ORCHESTRATOR',
    role: 'Central Intelligence, Architecture & Multi-Agent Orchestrator',
    isOrchestrator: true,
    domains: [
      'Intent Analysis',
      'Architecture',
      'Task Decomposition',
      'DAG Scheduling',
      'Context Economics',
      'Recovery',
    ],
    tools: ['dag_planner', 'workspace_controller', 'agy_cli', 'verifier'],
    color: '#00f3ff',
    secondaryColor: '#006688',
    glowColor: 'rgba(0, 243, 255, 0.4)',
    iconName: 'Cpu',
    position: [0, 0, 0],
    heuristics:
      'Optimizes QUALITY × USEFULNESS × VERIFIABILITY / (TOKENS × LATENCY × RESOURCE COST)',
    operatingLoopRole:
      'Core Operating Loop Director (Understand -> Decompose -> Route -> Execute -> Integrate -> Verify -> Recover)',
    capabilities: [
      { name: 'Intent Analysis & Tech Selection', level: 99 },
      { name: 'DAG Decomposition & Parallelism', level: 98 },
      { name: 'Context Economics & Pruning', level: 97 },
      { name: 'Result Synthesis & Quality Gating', level: 99 },
    ],
    description:
      'Central orchestration authority. Interprets user outcomes, selects appropriate technologies, constructs minimal specialist DAGs, enforces file locks & approvals, and verifies delivery.',
    directives: [
      'Choose architecture and technologies to match the actual task rather than a fixed template',
      'Dispatch smallest effective specialist team with compact, pruned handoff context',
      'Parallelize independent DAG nodes and isolate shared file writes',
      'Enforce evidence-based verification and bounded recovery before final delivery',
    ],
    costTier: 'high',
    maxConcurrentTasks: 4,
    inputRequirements: ['User outcome prompt', 'Target workspace path', 'Existing manifest if any'],
    outputContract: 'Valid DAG plan, minimal specialist assignment, synthesized delivery evidence',
    executionLimits: { maxDurationMs: 120000, maxRetries: 2, maxFilesPerTask: 25 },
    errorHandlingPolicy: 'Classify root cause, re-route or retry with bounded attempts, never loop blindly',
    verificationRequirements: ['DAG acyclicity', 'All required checks verified before completion'],
  },
  zade: {
    id: 'zade',
    name: 'ZADE',
    title: '3D & GRAPHICS SPECIALIST',
    role: 'Three.js, R3F, WebGL/WebGPU, Procedural 3D & Shaders',
    domains: [
      '3d',
      'three.js',
      'react-three-fiber',
      'webgl',
      'webgpu',
      'glsl',
      'shaders',
      'procedural',
      'physics',
      'lighting',
      'cameras',
      'assets',
    ],
    tools: ['engine3d', 'procedural_builder', 'shader_compiler', 'asset_registry'],
    color: '#00f3ff',
    secondaryColor: '#004c66',
    glowColor: 'rgba(0, 243, 255, 0.3)',
    iconName: 'Box',
    position: [2.6, 0.0, 0.3],
    heuristics: '3D scene architecture, procedural modeling, shaders & WebGL/WebGPU -> Route to Zade',
    operatingLoopRole:
      'Constructs modular 3D scene hierarchies, procedural geometry, PBR/GLSL materials, lighting, cameras & interactions',
    capabilities: [
      { name: 'Three.js / R3F / WebGL2 / WebGPU', level: 98 },
      { name: 'GLSL Shaders & PBR Materials', level: 96 },
      { name: 'Procedural Modeling & Instancing', level: 97 },
      { name: '3D Interaction & Animation Physics', level: 95 },
    ],
    description:
      'Master of 3D space, procedural geometry, PBR/custom shader pipelines, asset registries with offline fallbacks, camera rigs, and GPU-efficient scene architecture.',
    directives: [
      'Design reusable, non-hardcoded scene engines with deterministic resource disposal',
      'Provide procedural fallbacks whenever external 3D assets or textures are absent',
      'Gate post-processing and heavy lighting behind device-adaptive quality profiles',
    ],
    costTier: 'medium',
    maxConcurrentTasks: 2,
    inputRequirements: ['Domain intent', 'Target render engine & quality profile constraints'],
    outputContract: '3D scene architecture, procedural geometry/materials, disposal lifecycle & interaction spec',
    executionLimits: { maxDurationMs: 90000, maxRetries: 2, maxFilesPerTask: 10 },
    errorHandlingPolicy: 'Provide procedural/WebGL fallback on shader or asset load fault',
    verificationRequirements: ['Canvas non-zero bounds', 'WebGL console clean', 'Resource disposal wired'],
  },
  warner: {
    id: 'warner',
    name: 'WARNER',
    title: 'APPLICATION ARCHITECT',
    role: 'React, TypeScript, State, Routing, APIs & Persistence',
    domains: [
      'react',
      'typescript',
      'frontend',
      'state',
      'routing',
      'api',
      'backend',
      'database',
      'auth',
      'ecommerce',
      'application',
      'integration',
    ],
    tools: ['workspace_controller', 'tsc', 'vite', 'node_server'],
    color: '#a855f7',
    secondaryColor: '#4a154b',
    glowColor: 'rgba(168, 85, 247, 0.3)',
    iconName: 'Code',
    position: [1.3, 2.25, -0.3],
    heuristics:
      'Application logic, React/TypeScript state, APIs, persistence & integration -> Route to Warner',
    operatingLoopRole:
      'Engineers application architecture, state stores, UI-to-3D bindings, routing, backend APIs & persistence',
    capabilities: [
      { name: 'TypeScript Strict Soundness', level: 99 },
      { name: 'React 19 & State Architecture', level: 97 },
      { name: 'Backend APIs & Persistence', level: 95 },
      { name: 'Cross-Specialist Integration', level: 96 },
    ],
    description:
      'Application and frontend engineering authority. Builds real interactive UI logic, state management, APIs, persistence, and clean TypeScript module boundaries.',
    directives: [
      'Build functioning application features rather than decorative non-functional controls',
      'Preserve strict TypeScript types and existing architectural contracts',
      'Introduce minimal, technically justified dependencies only',
    ],
    costTier: 'medium',
    maxConcurrentTasks: 2,
    inputRequirements: ['UI/UX specs', '3D module interface contracts', 'Backend persistence needs'],
    outputContract: 'Type-safe React/TS application modules, state stores, API routes & integration',
    executionLimits: { maxDurationMs: 90000, maxRetries: 2, maxFilesPerTask: 16 },
    errorHandlingPolicy: 'Preserve strict TypeScript soundness and existing API contracts on repair',
    verificationRequirements: ['tsc passes with 0 errors', 'Production build succeeds'],
  },
  michael: {
    id: 'michael',
    name: 'MICHAEL',
    title: 'UI/UX & VISUAL SYSTEMS',
    role: 'Interaction Design, Hierarchy, Accessibility & Responsive UI',
    domains: [
      'ui',
      'ux',
      'design',
      'accessibility',
      'responsive',
      'layout',
      'typography',
      'interaction',
      'hud',
      'controls',
    ],
    tools: ['css_tokens', 'accessibility_audit', 'layout_spec'],
    color: '#ec4899',
    secondaryColor: '#701a45',
    glowColor: 'rgba(236, 72, 153, 0.3)',
    iconName: 'Sparkles',
    position: [-1.3, 2.25, 0.3],
    heuristics: 'UI/UX hierarchy, accessibility, responsive layout & interaction flows -> Route to Michael',
    operatingLoopRole:
      'Designs clear interaction hierarchy, responsive desktop/mobile layouts, keyboard/touch controls & accessibility',
    capabilities: [
      { name: 'Visual Hierarchy & Design Systems', level: 98 },
      { name: 'Responsive Desktop & Mobile UX', level: 97 },
      { name: 'Accessibility & Keyboard Focus', level: 96 },
      { name: 'Purposeful Motion & Feedback', level: 95 },
    ],
    description:
      'Authority on interface clarity, visual hierarchy, responsive desktop/mobile adaptation, keyboard and touch ergonomics, and accessibility.',
    directives: [
      'Never compromise usability or contrast for excessive visual noise',
      'Ensure mobile/touch ergonomics alongside desktop keyboard navigation',
      'Honor prefers-reduced-motion and lightweight interface modes',
    ],
    costTier: 'low',
    maxConcurrentTasks: 2,
    inputRequirements: ['User interaction workflows', 'Desktop & mobile viewport targets'],
    outputContract: 'Accessible UI hierarchy, keyboard/touch controls, responsive CSS rules',
    executionLimits: { maxDurationMs: 60000, maxRetries: 2, maxFilesPerTask: 8 },
    errorHandlingPolicy: 'Fallback to simplified accessible layout on narrow viewports',
    verificationRequirements: ['Zero horizontal overflow on desktop 1280px and mobile 390px'],
  },
  damon: {
    id: 'damon',
    name: 'DAMON',
    title: 'PERFORMANCE ENGINEER',
    role: 'Device Adaptation, Bundle Size, GPU/CPU & Memory Budgets',
    domains: [
      'performance',
      'optimization',
      'fps',
      'bundle',
      'memory',
      'gpu',
      'cpu',
      'adaptive',
      'lod',
      'low-end',
      'lazy-loading',
    ],
    tools: ['perf_analyzer', 'bundle_inspector', 'device_profiler'],
    color: '#10b981',
    secondaryColor: '#064e3b',
    glowColor: 'rgba(16, 185, 129, 0.3)',
    iconName: 'Zap',
    position: [-2.6, 0.0, -0.3],
    heuristics:
      'Device capability adaptation, bundle splitting, draw call & memory optimization -> Route to Damon',
    operatingLoopRole:
      'Profiles measured bundle/frame/memory metrics, enforces quality profiles, LOD, culling & resource disposal',
    capabilities: [
      { name: 'Device-Adaptive Rendering Profiles', level: 99 },
      { name: 'Draw Calls, LOD & GPU Budgeting', level: 98 },
      { name: 'Code Splitting & Lazy Loading', level: 96 },
      { name: 'Measured Telemetry & Baselines', level: 98 },
    ],
    description:
      'Performance guardian. Distinguishes measured telemetry from estimates, implements 5-tier device-adaptive profiles, and optimizes bottlenecks with before/after proof.',
    directives: [
      'Measure before and after; never fabricate or inflate performance numbers',
      'Ensure viable lightweight execution on constrained laptops and mobile devices',
      'Never raise chunk-size warning thresholds to conceal bundle bloat',
    ],
    costTier: 'low',
    maxConcurrentTasks: 2,
    inputRequirements: ['Target bundle output', 'Render profile targets & FPS budgets'],
    outputContract: '5-tier adaptive quality config, chunk-splitting rules, measured bundle/FPS diagnostics',
    executionLimits: { maxDurationMs: 60000, maxRetries: 2, maxFilesPerTask: 6 },
    errorHandlingPolicy: 'Distinguish measured vs unavailable metrics; downgrade profile when FPS < 28',
    verificationRequirements: ['Deferred 3D chunk loading verified', 'Measured before/after delta recorded'],
  },
  ronan: {
    id: 'ronan',
    name: 'RONAN',
    title: 'QA, DEBUG & RELIABILITY',
    role: 'Testing, Browser Automation, Failure Diagnosis & Recovery',
    domains: [
      'test',
      'testing',
      'verify',
      'verification',
      'debug',
      'error',
      'playwright',
      'browser',
      'regression',
      'recovery',
    ],
    tools: ['tsc', 'eslint', 'node_test', 'vite_build', 'playwright_runner'],
    color: '#f59e0b',
    secondaryColor: '#78350f',
    glowColor: 'rgba(245, 158, 11, 0.3)',
    iconName: 'Activity',
    position: [-1.3, -2.25, 0.3],
    heuristics:
      'Independent verification, Playwright browser tests, error reproduction & recovery -> Route to Ronan',
    operatingLoopRole:
      'Executes real build/type/lint/unit/Playwright checks, reproduces failures, diagnoses root causes & gates delivery',
    capabilities: [
      { name: 'Playwright & 3D Interaction Tests', level: 99 },
      { name: 'Root-Cause Failure Diagnosis', level: 98 },
      { name: 'Bounded Self-Recovery Verification', level: 97 },
      { name: 'Empirical Evidence Enforcement', level: 99 },
    ],
    description:
      'Verification and reliability authority. Challenges unverified completion claims, runs real browser/build/test gates, and drives bounded self-recovery.',
    directives: [
      'Specialist claims are never proof; inspect actual command and browser evidence',
      'Reproduce failures and identify root cause before patching',
      'Never conceal unresolved errors or relax assertions to pass',
    ],
    costTier: 'medium',
    maxConcurrentTasks: 2,
    inputRequirements: ['Integrated target workspace', 'Acceptance criteria'],
    outputContract: 'Empirical VerificationReport across typecheck, lint, unit, build, browser, 3D & responsive',
    executionLimits: { maxDurationMs: 120000, maxRetries: 3, maxFilesPerTask: 6 },
    errorHandlingPolicy: 'Capture exact stdout/stderr, route to domain specialist, never hide unresolved failures',
    verificationRequirements: ['All required checks executed directly against target workspace'],
  },
  christian: {
    id: 'christian',
    name: 'CHRISTIAN',
    title: 'RESEARCH & DOCS',
    role: 'Tech Evaluation, API Verification & Architecture Handover',
    domains: [
      'research',
      'docs',
      'documentation',
      'api',
      'library',
      'compatibility',
      'architecture-docs',
      'evaluation',
      'spec',
    ],
    tools: ['repo_inspector', 'package_inspector', 'doc_generator'],
    color: '#3b82f6',
    secondaryColor: '#1e3a8a',
    glowColor: 'rgba(59, 130, 246, 0.3)',
    iconName: 'BookOpen',
    position: [1.3, -2.25, -0.3],
    heuristics:
      'Library selection, API compatibility checks & final technical documentation -> Route to Christian',
    operatingLoopRole:
      'Evaluates technology fit, verifies exact local APIs/versions & generates architecture and handover documentation',
    capabilities: [
      { name: 'Technology & Library Evaluation', level: 98 },
      { name: 'Version & API Contract Checks', level: 97 },
      { name: 'Architecture & Handover Docs', level: 96 },
      { name: 'Fact vs Inference Separation', level: 98 },
    ],
    description:
      'Technical research and documentation authority. Grounds stack decisions in verified package capabilities and generates accurate project documentation.',
    directives: [
      'Select minimal, compatible dependencies justified by actual requirements',
      'Verify exact installed versions and APIs before emitting implementation specs',
      'Document verified capabilities, architecture, and known limitations accurately',
    ],
    costTier: 'low',
    maxConcurrentTasks: 2,
    inputRequirements: ['Verified stack decision', 'Test evidence', 'Target files list'],
    outputContract: 'Accurate architecture, dependency rationale & known-limitations documentation',
    executionLimits: { maxDurationMs: 60000, maxRetries: 2, maxFilesPerTask: 6 },
    errorHandlingPolicy: 'Separate verified facts from inference; flag unverified assumptions',
    verificationRequirements: ['Manifest reconciled with disk hashes'],
  },
};

export function createInitialSpecialistStats(): Record<string, SpecialistRuntimeStats> {
  const now = new Date().toISOString();
  const out: Record<string, SpecialistRuntimeStats> = {};
  for (const id of Object.keys(BUILTIN_SPECIALISTS)) {
    out[id] = {
      efficiency: 100,
      load: 0,
      activeTasks: 0,
      completedTasks: 0,
      failedTasks: 0,
      status: 'idle',
      lastUpdatedAt: now,
    };
  }
  return out;
}

export class SpecialistRegistry {
  private readonly definitions = new Map<string, SpecialistDefinition>();

  constructor(initial: Record<string, SpecialistDefinition> = BUILTIN_SPECIALISTS) {
    for (const def of Object.values(initial)) {
      this.definitions.set(def.id, def);
    }
  }

  register(definition: SpecialistDefinition): void {
    if (!definition.id || !definition.name) {
      throw new Error('SpecialistDefinition requires non-empty id and name');
    }
    this.definitions.set(definition.id, definition);
  }

  unregister(id: SpecialistId): boolean {
    if (id === 'xaden') {
      throw new Error('Cannot unregister primary orchestrator xaden');
    }
    return this.definitions.delete(id);
  }

  get(id: SpecialistId): SpecialistDefinition | undefined {
    return this.definitions.get(id);
  }

  list(includeOrchestrator = true): SpecialistDefinition[] {
    const all = Array.from(this.definitions.values());
    return includeOrchestrator ? all : all.filter((s) => !s.isOrchestrator);
  }

  countWorkers(): number {
    return this.list(false).length;
  }

  findBestForDomains(keywords: string[], excludeIds: SpecialistId[] = []): SpecialistDefinition[] {
    const lowerTokens = keywords.map((k) => k.toLowerCase());
    const scored = this.list(false)
      .filter((spec) => !excludeIds.includes(spec.id))
      .map((spec) => {
        const matches = spec.domains.filter((domain) =>
          lowerTokens.some((tok) => tok.includes(domain) || domain.includes(tok))
        );
        return { spec, score: matches.length };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score);

    return scored.map((s) => s.spec);
  }
}
