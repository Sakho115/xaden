import { BUILTIN_SPECIALISTS, SpecialistRegistry } from './specialists.js';
import { classifyActionRisk, sanitizeUserPrompt } from './security.js';
import type {
  IntentAnalysis,
  OrchestrationPlanSnapshot,
  ProjectManifest,
  RiskLevel,
  StructuredHandoff,
  TaskNode,
  TechnologyStackDecision,
  ExecutionMode,
} from './types.js';

function slugifyTitle(input: string): string {
  const words = input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !['build', 'create', 'make', 'construct', 'with', 'that', 'from', 'into', 'this', 'your', 'about'].includes(w))
    .slice(0, 4);
  return (words.join('-') || 'xaden-3d-app').slice(0, 40);
}

export function analyzeIntent(rawPrompt: string): IntentAnalysis {
  const cleaned = sanitizeUserPrompt(rawPrompt);
  const lower = cleaned.toLowerCase();

  let domain: IntentAnalysis['domain'] = 'general-3d';
  if (/\b(operating[\s-]*system|desktop\s+os|spatial\s+desktop|window\s*manager|interactive.*\bdesktop\b|\bdesktop\b.*\bwindows\b|\bos\b)\b/.test(lower)) {
    domain = 'desktop-os';
  } else if (/\b(solar\s*system|planets?|orbits?|outer\s*space|galaxy|cosmos)\b/.test(lower)) {
    domain = 'solar-system';
  } else if (/\b(car\s*config\w*|vehicle|automotive|configurator|customizer)\b/.test(lower)) {
    domain = 'configurator';
  } else if (/\b(e-?commerce|store|storefront|shop|cart|checkout|catalog)\b/.test(lower)) {
    domain = 'ecommerce-3d';
  } else if (/\b(city|urban|architect\w*|building|skyline|interior)\b/.test(lower)) {
    domain = 'architecture-viz';
  } else if (/\b(game|multiplayer|arena|arcade|player|collision|score)\b/.test(lower)) {
    domain = 'game-3d';
  } else if (/\b(lab|chemistry|molecules?|physics\s*lab|experiments?|reactors?)\b/.test(lower)) {
    domain = 'virtual-lab';
  } else if (/\b(simulation|fluid|wave|particle\s*sim|climate|scientific)\b/.test(lower)) {
    domain = 'scientific-sim';
  } else if (/\b(digital\s*twin|factory|sensors?|telemetry|iot|plant)\b/.test(lower)) {
    domain = 'digital-twin';
  } else if (/\b(dashboard|analytics|charts?|graphs?|data\s*viz|metrics)\b/.test(lower)) {
    domain = 'data-viz';
  } else if (/\b(education|learning|anatomy|classroom|tutorial|museum)\b/.test(lower)) {
    domain = 'education-3d';
  } else if (/\b(portfolio|showcase|personal\s*site|resume)\b/.test(lower)) {
    domain = 'portfolio';
  }

  const needsAuth = /\b(auth|login|account|signup|session|user\s*profile|admin)\b/.test(lower);
  const needsDatabase = /\b(database|sqlite|postgres|persist|storage|save|inventory|orders|records)\b/.test(lower);
  const needsRealtime = /\b(realtime|real-time|multiplayer|websocket|sse|live\s*stream|sync)\b/.test(lower);
  const needsBackend =
    needsAuth ||
    needsDatabase ||
    needsRealtime ||
    /\b(api|backend|server|upload|payment|checkout|search\s*endpoint)\b/.test(lower);
  const needsPhysics =
    domain === 'game-3d' ||
    domain === 'scientific-sim' ||
    domain === 'virtual-lab' ||
    /\b(physics|gravity|collision|bounce|rigid|particle|orbit)\b/.test(lower);
  const needsShaders =
    domain === 'solar-system' ||
    domain === 'scientific-sim' ||
    domain === 'portfolio' ||
    /\b(shader|glsl|fresnel|glow|bloom|water|atmosphere|hologram)\b/.test(lower);
  const needsAudio = /\b(audio|sound|synth|spatial\s*audio|music)\b/.test(lower);

  const features: string[] = ['interactive-3d-scene', 'device-adaptive-rendering'];
  if (needsPhysics) features.push('physics-simulation');
  if (needsShaders) features.push('custom-shaders');
  if (needsBackend) features.push('backend-api');
  if (needsAuth) features.push('authentication');
  if (needsDatabase) features.push('persistent-storage');
  if (needsRealtime) features.push('realtime-updates');
  if (needsAudio) features.push('web-audio-synthesis');
  if (domain === 'ecommerce-3d' || domain === 'configurator') {
    features.push('variant-customization', 'cart-or-state-persistence');
  }
  if (domain === 'desktop-os') {
    features.push('window-management', 'interactive-apps');
  }

  const requirements: string[] = [
    'Render interactive 3D viewport with mouse, touch, and keyboard navigation',
    'Support 5-tier device-adaptive quality profiles (ultra..low) with WebGL fallback',
    'Provide real application UI state and responsive mobile/desktop layout',
    'Verify build, TypeScript types, and runtime console cleanliness',
  ];
  if (needsBackend) {
    requirements.push('Implement functional backend API and persistent data store');
  }
  if (needsPhysics) {
    requirements.push('Simulate deterministic motion and collision/orbital bounds');
  }

  const complexityScore =
    (needsBackend ? 2 : 0) +
    (needsAuth ? 1 : 0) +
    (needsDatabase ? 1 : 0) +
    (needsRealtime ? 1 : 0) +
    (needsPhysics ? 1 : 0) +
    (needsShaders ? 1 : 0) +
    (cleaned.length > 180 ? 1 : 0);

  const complexity: IntentAnalysis['complexity'] =
    complexityScore >= 4 ? 'high' : complexityScore >= 2 ? 'medium' : 'low';

  const title = cleaned.split(/[.!?\n]/)[0].trim().slice(0, 72) || 'Xaden 3D Application';

  return {
    rawPrompt: cleaned,
    domain,
    title,
    requirements,
    features,
    needsBackend,
    needsAuth,
    needsDatabase,
    needsRealtime,
    needsPhysics,
    needsShaders,
    needsAudio,
    complexity,
    estimatedTargetDirName: slugifyTitle(cleaned),
  };
}

export function selectTechnologyStack(
  analysis: IntentAnalysis,
  explicitPreference?: { renderingEngine?: TechnologyStackDecision['renderingEngine'] }
): TechnologyStackDecision {
  const lower = analysis.rawPrompt.toLowerCase();

  let renderingEngine: TechnologyStackDecision['renderingEngine'];
  const rationale: string[] = [];

  if (explicitPreference?.renderingEngine) {
    renderingEngine = explicitPreference.renderingEngine;
    rationale.push(`Selected ${renderingEngine} from explicit workspace/adapter preference.`);
  } else if (/\bbabylon\b/.test(lower)) {
    renderingEngine = 'babylonjs';
    rationale.push('User requested Babylon.js; configured Babylon.js engine adapter.');
  } else if (/\bplaycanvas\b/.test(lower)) {
    renderingEngine = 'playcanvas';
    rationale.push('User requested PlayCanvas; configured PlayCanvas engine adapter.');
  } else if (/\breact\s*three\s*fiber\b|\br3f\b/.test(lower)) {
    renderingEngine = 'react-three-fiber';
    rationale.push('React Three Fiber explicitly requested or tightly matched to declarative component UI.');
  } else if (
    analysis.domain === 'configurator' ||
    analysis.domain === 'ecommerce-3d' ||
    analysis.domain === 'data-viz'
  ) {
    // Declarative React UI state synchronized tightly with 3D controls works cleanly with imperative Three.js
    // OR R3F; imperative Three.js keeps bundle smaller & zero React reconciliation per frame for mobile!
    renderingEngine = 'three';
    rationale.push(
      `Selected imperative Three.js + React HUD for ${analysis.domain} to minimize per-frame React reconciliation overhead and bundle size on constrained devices.`
    );
  } else {
    renderingEngine = 'three';
    rationale.push(
      `Selected imperative Three.js + TypeScript engine for ${analysis.domain} to maximize frame-time predictability, direct GPU resource disposal, and low-end compatibility.`
    );
  }

  const renderingBackend: TechnologyStackDecision['renderingBackend'] =
    analysis.needsShaders || analysis.domain === 'scientific-sim' || analysis.domain === 'architecture-viz'
      ? 'webgpu-with-webgl2-fallback'
      : 'webgl2';
  rationale.push(
    renderingBackend === 'webgpu-with-webgl2-fallback'
      ? 'Enabled WebGPU capability probing with automatic WebGL2 fallback for universal browser support.'
      : 'Targeted WebGL2 rendering path for maximum cross-device browser compatibility.'
  );

  let physicsEngine: TechnologyStackDecision['physicsEngine'] = 'none';
  if (/\brapier\b/.test(lower)) {
    physicsEngine = 'rapier';
    rationale.push('Selected Rapier WASM physics adapter per explicit rigid-body simulation request.');
  } else if (/\bcannon\b/.test(lower)) {
    physicsEngine = 'cannon';
    rationale.push('Selected Cannon physics adapter per explicit request.');
  } else if (analysis.domain === 'game-3d' || analysis.domain === 'virtual-lab') {
    physicsEngine = 'kinematic-aabb';
    rationale.push('Used built-in zero-dependency kinematic + AABB/sphere collision engine to avoid unnecessary WASM bundle bloat.');
  } else if (analysis.needsPhysics || analysis.domain === 'scientific-sim' || analysis.domain === 'solar-system') {
    physicsEngine = 'verlet-particles';
    rationale.push('Used built-in Verlet/Kepler analytical physics engine for deterministic lightweight simulation.');
  }

  let backendTechnology: TechnologyStackDecision['backendTechnology'] = 'none';
  if (analysis.needsDatabase || analysis.needsAuth) {
    backendTechnology = 'node-http-sqlite';
    rationale.push('Selected Node HTTP API + persistent structured JSON/SQLite store for auth/persistence without external DB daemons.');
  } else if (analysis.needsBackend) {
    backendTechnology = 'node-http-json';
    rationale.push('Selected lightweight Node HTTP + JSON state API for application endpoints and search.');
  }

  const minimalDependencies = ['three', 'react', 'react-dom'];
  if (renderingEngine === 'react-three-fiber') {
    minimalDependencies.push('@react-three/fiber', '@react-three/drei');
  }

  return {
    renderingEngine,
    renderingBackend,
    uiFramework: 'react-typescript',
    buildTool: 'vite',
    physicsEngine,
    stateManagement: 'react-store',
    backendTechnology,
    testingTools: ['typescript', 'eslint', 'node:test', 'playwright'],
    rationale,
    minimalDependencies,
  };
}

export function compileSpecialistPrompt(params: {
  task: TaskNode;
  analysis: IntentAnalysis;
  techStack: TechnologyStackDecision;
  targetProjectPath: string;
  upstreamSummaries: string[];
  upstreamHandoffs?: StructuredHandoff[];
}): string {
  const spec = BUILTIN_SPECIALISTS[params.task.assignedAgent];
  const lines: string[] = [
    `OBJECTIVE: ${params.task.objective}`,
    `SPECIALIST: ${spec?.name ?? params.task.assignedAgent} (${spec?.title ?? 'Specialist'})`,
    `WORK_KIND: ${params.task.workKind ?? 'implementation'}`,
    `DOMAIN: ${params.analysis.domain} | COMPLEXITY: ${params.analysis.complexity}`,
    `TARGET_WORKSPACE: ${params.targetProjectPath}`,
    `TECH_STACK: engine=${params.techStack.renderingEngine}, backend=${params.techStack.backendTechnology}, physics=${params.techStack.physicsEngine}`,
  ];

  if (spec?.inputRequirements && spec.inputRequirements.length > 0) {
    lines.push(`INPUT_REQUIREMENTS: ${spec.inputRequirements.join(' | ')}`);
  }
  if (spec?.outputContract) {
    lines.push(`OUTPUT_CONTRACT: ${spec.outputContract}`);
  }
  if (params.task.filesScope.length > 0) {
    lines.push(`FILES_INVOLVED: ${params.task.filesScope.join(', ')}`);
  }
  if (params.task.constraints.length > 0) {
    lines.push(`CONSTRAINTS: ${params.task.constraints.join(' | ')}`);
  }
  if (params.task.acceptanceCriteria.length > 0) {
    lines.push(`ACCEPTANCE: ${params.task.acceptanceCriteria.join(' | ')}`);
  }
  if (params.upstreamHandoffs && params.upstreamHandoffs.length > 0) {
    const handoffLines = params.upstreamHandoffs.slice(-4).map((h) => {
      const f = h.findings.slice(0, 2).join('; ');
      const c = h.changes.slice(0, 2).join('; ');
      return `[${h.fromAgent}:${h.status}] findings=${f || 'none'} | changes=${c || 'none'}`;
    });
    lines.push(`UPSTREAM_HANDOFFS: ${handoffLines.join(' || ')}`);
  } else if (params.upstreamSummaries.length > 0) {
    lines.push(`UPSTREAM_CONTEXT: ${params.upstreamSummaries.slice(0, 4).join(' || ')}`);
  }
  lines.push(
    `EXPECTED_OUTPUT: ${params.task.expectedOutput}`,
    'HANDOFF_RULES: Return concise JSON with findings, changes, verification, and unresolvedIssues. Distinguish measured facts from estimates.'
  );

  return lines.join('\n');
}

export interface PlanBuildOptions {
  runId: string;
  prompt: string;
  workspacePath: string;
  targetProjectPath: string;
  executionMode: ExecutionMode;
  registry?: SpecialistRegistry;
  manifest?: ProjectManifest | null;
}

export function buildOrchestrationPlan(options: PlanBuildOptions): OrchestrationPlanSnapshot {
  const analysis = analyzeIntent(options.prompt);
  const techStack = selectTechnologyStack(analysis);
  const registry = options.registry ?? new SpecialistRegistry();
  const lower = analysis.rawPrompt.toLowerCase();
  const now = new Date().toISOString();

  const tasks: TaskNode[] = [];
  const implTaskIds: string[] = [];

  const needsResearch =
    analysis.complexity === 'high' ||
    /\b(api|library|version|compatibility|doc|babylon|playcanvas|webgpu|rapier|research)\b/.test(lower);

  const needsPerfReview =
    analysis.complexity !== 'low' ||
    /\b(perf|fps|fast|optimi|mobile|low-end|bundle|memory|lod|adaptive)\b/.test(lower);

  const needsDesign =
    analysis.complexity !== 'low' ||
    /\b(ui|ux|design|layout|responsive|mobile|accessib|portfolio|ecommerce|desktop|dashboard|configurator)\b/.test(lower);

  const needsAppEngineering =
    analysis.needsBackend ||
    analysis.domain !== 'general-3d' ||
    /\b(react|typescript|state|route|cart|auth|api|db|database|form|search|app)\b/.test(lower);

  const taskRisk = classifyActionRisk(analysis.rawPrompt);
  const requiresApprovalForMutations = taskRisk === 'DESTRUCTIVE' || taskRisk === 'EXTERNAL';

  // 1. Optional upstream research & technology verification (Christian)
  let researchId: string | null = null;
  if (needsResearch && registry.get('christian')) {
    researchId = 'task-research-spec';
    tasks.push({
      id: researchId,
      title: 'Tech Stack & Compatibility Audit',
      objective: `Verify exact library compatibility, minimal dependencies (${techStack.minimalDependencies.join(', ')}), and API specs for ${analysis.domain}.`,
      workKind: 'advisory',
      assignedAgent: 'christian',
      dependsOn: [],
      status: 'pending',
      riskLevel: 'READ',
      requiresApproval: false,
      filesScope: ['package.json', 'ARCHITECTURE.md'],
      constraints: ['Minimal dependency strategy', 'Verify installed package versions'],
      acceptanceCriteria: ['Technology rationale and API constraints documented'],
      expectedOutput: 'Verified stack constraints and dependency compatibility notes',
      attempts: 0,
      maxAttempts: 2,
    });
  }

  // 2. 3D Architecture & Scene Engineering (Zade) — core of 3D-first Xaden
  const zadeTaskId = 'task-3d-architecture';
  tasks.push({
    id: zadeTaskId,
    title: '3D Scene & Procedural Engine Setup',
    objective: `Design and construct the interactive 3D architecture for "${analysis.title}" using ${techStack.renderingEngine} (${techStack.renderingBackend}) with procedural fallbacks and deterministic resource disposal.`,
    workKind: 'implementation',
    assignedAgent: 'zade',
    dependsOn: researchId ? [researchId] : [],
    status: 'pending',
    riskLevel: 'WRITE',
    requiresApproval: requiresApprovalForMutations,
    approvalStatus: requiresApprovalForMutations ? 'pending' : undefined,
    filesScope: ['src/scene/buildScene.ts', 'src/engine3d/'],
    constraints: ['No hardcoded external CDN dependency', 'Use adaptive quality profiles'],
    acceptanceCriteria: ['Interactive 3D scene renders, animates, responds to pointer/keyboard, disposes cleanly'],
    expectedOutput: 'Modular 3D scene specification, camera rig, lighting, procedural assets, and interactions',
    attempts: 0,
    maxAttempts: 2,
  });
  implTaskIds.push(zadeTaskId);

  // 3. UI/UX & Responsive Interaction Design (Michael) — independent of Zade's 3D file scope!
  if (needsDesign && registry.get('michael')) {
    const michaelTaskId = 'task-ux-system';
    tasks.push({
      id: michaelTaskId,
      title: 'UI/UX & Responsive Controls Spec',
      objective: `Design clear visual hierarchy, responsive desktop/mobile HUD controls, and accessible UI-to-3D interactions for ${analysis.domain}.`,
      workKind: 'implementation',
      assignedAgent: 'michael',
      dependsOn: researchId ? [researchId] : [],
      status: 'pending',
      riskLevel: 'WRITE',
      requiresApproval: false,
      filesScope: ['src/styles/theme.css', 'src/components/HudControls.tsx'],
      constraints: ['Support desktop & mobile viewports', 'Honor prefers-reduced-motion'],
      acceptanceCriteria: ['Accessible controls, keyboard hints, clear contrast and layout'],
      expectedOutput: 'Responsive CSS layout system and accessible control bindings',
      attempts: 0,
      maxAttempts: 2,
    });
    implTaskIds.push(michaelTaskId);
  }

  // 4. Performance & Device-Adaptive Budget (Damon) — independent until integration!
  if (needsPerfReview && registry.get('damon')) {
    const damonTaskId = 'task-adaptive-perf';
    tasks.push({
      id: damonTaskId,
      title: 'Device-Adaptive Profiles & Budget',
      objective: `Configure 5-tier rendering quality profiles (ultra..low), dynamic DPR, culling, and bundle splitting for ${analysis.domain}.`,
      workKind: 'implementation',
      assignedAgent: 'damon',
      dependsOn: [],
      status: 'pending',
      riskLevel: 'WRITE',
      requiresApproval: false,
      filesScope: ['src/performance/adaptiveConfig.ts'],
      constraints: ['Do not inflate bundle warning limits', 'Distinguish measured vs estimated metrics'],
      acceptanceCriteria: ['Fallback profile works smoothly on constrained/software WebGL'],
      expectedOutput: 'Device capability thresholds, profile rules, and measured baseline targets',
      attempts: 0,
      maxAttempts: 2,
    });
    implTaskIds.push(damonTaskId);
  }

  // 5. Application State, Backend APIs & Integration (Warner)
  const warnerTaskId = needsAppEngineering ? 'task-app-integration' : 'task-integrate';
  tasks.push({
    id: warnerTaskId,
    title: needsAppEngineering ? 'Application Logic, State & Integration' : 'Component & Scene Integration',
    objective: needsAppEngineering
      ? `Build functioning React/TypeScript state, interactive application features (${analysis.features.join(', ')}), ${techStack.backendTechnology !== 'none' ? `plus ${techStack.backendTechnology} backend API/persistence,` : ''} and integrate 3D/UX/performance modules.`
      : 'Integrate 3D scene engine, adaptive profiles, and UI state into a cohesive buildable application.',
    workKind: 'integration',
    assignedAgent: 'warner',
    dependsOn: [...implTaskIds],
    status: 'pending',
    riskLevel: requiresApprovalForMutations ? taskRisk : 'WRITE',
    requiresApproval: requiresApprovalForMutations,
    approvalStatus: requiresApprovalForMutations ? 'pending' : undefined,
    filesScope: ['src/App.tsx', 'src/state/appStore.ts', ...(analysis.needsBackend ? ['server/appServer.mjs'] : [])],
    constraints: ['No placeholder non-functional controls', 'Strict TypeScript soundness'],
    acceptanceCriteria: ['All components compile cleanly and wire UI <-> 3D <-> backend state'],
    expectedOutput: 'Integrated application source files and state store',
    attempts: 0,
    maxAttempts: 2,
  });

  // 6. Evidence-Based Verification & Browser/3D QA Gate (Ronan)
  const verifyTaskId = 'task-verify-gate';
  tasks.push({
    id: verifyTaskId,
    title: 'Build, TypeScript & Browser QA Gate',
    objective: `Run TypeScript checks, production Vite build, bundle audit, and Playwright browser/3D/responsive verification on ${options.targetProjectPath}.`,
    workKind: 'verification',
    assignedAgent: 'ronan',
    dependsOn: [warnerTaskId],
    status: 'pending',
    riskLevel: 'EXECUTE',
    requiresApproval: false,
    filesScope: ['tests/verify.mjs'],
    constraints: ['Never conceal failures', 'Bounded recovery on real failure'],
    acceptanceCriteria: ['tsc passes', 'build succeeds', 'Playwright confirms 0 page errors and live canvas'],
    expectedOutput: 'Empirical verification report with build, test, and browser telemetry',
    attempts: 0,
    maxAttempts: 3,
  });

  // 7. Handover & Architecture Documentation (Christian) for medium/high complexity
  if (analysis.complexity !== 'low' && registry.get('christian')) {
    tasks.push({
      id: 'task-handover-docs',
      title: 'Architecture & Handover Docs',
      objective: 'Generate concise architecture map, technology rationale, verification evidence summary, and known limitations.',
      workKind: 'implementation',
      assignedAgent: 'christian',
      dependsOn: [verifyTaskId],
      status: 'pending',
      riskLevel: 'WRITE',
      requiresApproval: false,
      filesScope: ['README.md', '.xaden/manifest.json'],
      constraints: ['Report only verified facts and measurements'],
      acceptanceCriteria: ['Accurate documentation and updated project manifest'],
      expectedOutput: 'Updated project README and durable architecture record',
      attempts: 0,
      maxAttempts: 2,
    });
  }

  const upstreamPromptContext = options.manifest
    ? [`Existing project: ${options.manifest.name}`, `Prior tech: ${options.manifest.techStack.renderingEngine}`]
    : [];

  for (const task of tasks) {
    task.promptPacket = compileSpecialistPrompt({
      task,
      analysis,
      techStack,
      targetProjectPath: options.targetProjectPath,
      upstreamSummaries: upstreamPromptContext,
    });
  }

  const approvals = tasks
    .filter((t) => t.requiresApproval)
    .map((t) => ({
      id: `apr-${t.id}`,
      runId: options.runId,
      taskId: t.id,
      agentId: t.assignedAgent,
      riskLevel: t.riskLevel as RiskLevel,
      action: t.title,
      reason: `Task risk classified as ${t.riskLevel} and requires human approval before execution`,
      targetPaths: t.filesScope,
      status: 'pending' as const,
      createdAt: now,
    }));

  return {
    runId: options.runId,
    prompt: analysis.rawPrompt,
    workspacePath: options.workspacePath,
    targetProjectPath: options.targetProjectPath,
    executionMode: options.executionMode,
    status: approvals.length > 0 ? 'awaiting_approval' : 'planned',
    analysis,
    techStack,
    tasks,
    handoffs: [],
    approvals,
    checkpoints: [],
    createdAt: now,
    updatedAt: now,
    totalTokensUsed: 0,
    totalDurationMs: 0,
  };
}
