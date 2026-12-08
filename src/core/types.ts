export type BuiltinSpecialistId =
  | 'xaden'
  | 'zade'
  | 'warner'
  | 'michael'
  | 'damon'
  | 'ronan'
  | 'christian';

export type SpecialistId = BuiltinSpecialistId | (string & {});

export type RiskLevel =
  | 'READ'
  | 'WRITE'
  | 'EXECUTE'
  | 'NETWORK'
  | 'EXTERNAL'
  | 'DESTRUCTIVE';

export type TaskStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'blocked'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'awaiting_approval';

export type ExecutionMode =
  | 'auto'
  | 'agy'
  | 'openai-compatible'
  | 'gemini-rest'
  | 'deterministic';

export type TaskWorkKind =
  | 'planning'
  | 'advisory'
  | 'implementation'
  | 'integration'
  | 'verification';

export type RenderProfileId =
  | 'ultra'
  | 'high'
  | 'balanced'
  | 'performance'
  | 'low';

export type RenderEngineId =
  | 'three'
  | 'react-three-fiber'
  | 'babylonjs'
  | 'playcanvas';

export type PhysicsEngineId =
  | 'none'
  | 'kinematic-aabb'
  | 'verlet-particles'
  | 'rapier'
  | 'cannon';

export interface MeasuredValue<T> {
  value: T | null;
  status: 'measured' | 'estimated' | 'unavailable';
  source: string;
}

export interface SpecialistCapability {
  name: string;
  level: number;
}

export interface SpecialistDefinition {
  id: SpecialistId;
  name: string;
  title: string;
  role: string;
  isOrchestrator?: boolean;
  domains: string[];
  tools: string[];
  color: string;
  secondaryColor: string;
  glowColor: string;
  iconName: string;
  position: [number, number, number];
  heuristics: string;
  operatingLoopRole: string;
  description: string;
  directives: string[];
  capabilities: SpecialistCapability[];
  costTier: 'low' | 'medium' | 'high';
  maxConcurrentTasks: number;
  agentMarkdownPath?: string;
  inputRequirements?: string[];
  outputContract?: string;
  executionLimits?: {
    maxDurationMs: number;
    maxRetries: number;
    maxFilesPerTask: number;
  };
  errorHandlingPolicy?: string;
  verificationRequirements?: string[];
}

export interface SpecialistRuntimeStats {
  efficiency: number;
  load: number;
  activeTasks: number;
  completedTasks: number;
  failedTasks: number;
  status: 'idle' | 'working' | 'waiting' | 'error';
  currentTaskId?: string;
  lastUpdatedAt: string;
}

export interface SpecialistView extends SpecialistDefinition {
  stats: SpecialistRuntimeStats;
}

export interface StructuredHandoff {
  handoffId: string;
  taskId: string;
  fromAgent: SpecialistId;
  toAgent: SpecialistId;
  objective: string;
  contextSummary: string;
  filesInvolved: string[];
  constraints: string[];
  expectedOutput: string;
  acceptanceCriteria: string[];
  status: 'complete' | 'partial' | 'blocked' | 'failed';
  findings: string[];
  changes: string[];
  verification: string[];
  errors: string[];
  unresolvedIssues: string[];
  tokensUsed: number;
  durationMs: number;
  timestamp: string;
}

export interface TaskNode {
  id: string;
  title: string;
  objective: string;
  workKind?: TaskWorkKind;
  assignedAgent: SpecialistId;
  dependsOn: string[];
  status: TaskStatus;
  riskLevel: RiskLevel;
  requiresApproval: boolean;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  filesScope: string[];
  constraints: string[];
  acceptanceCriteria: string[];
  expectedOutput: string;
  promptPacket?: string;
  attempts: number;
  maxAttempts: number;
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  tokensUsed?: number;
  executionEngine?: 'agy-cli' | 'openai-compatible' | 'gemini-rest' | 'deterministic' | 'subagent';
  advisoryOnly?: boolean;
  outputSummary?: string;
  artifacts?: string[];
  error?: string;
  handoff?: StructuredHandoff;
}

export interface ApprovalRequest {
  id: string;
  runId: string;
  taskId: string;
  agentId: SpecialistId;
  riskLevel: RiskLevel;
  action: string;
  reason: string;
  targetPaths: string[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface IntentAnalysis {
  rawPrompt: string;
  domain:
    | 'portfolio'
    | 'configurator'
    | 'solar-system'
    | 'ecommerce-3d'
    | 'architecture-viz'
    | 'game-3d'
    | 'desktop-os'
    | 'scientific-sim'
    | 'virtual-lab'
    | 'data-viz'
    | 'digital-twin'
    | 'education-3d'
    | 'general-3d';
  title: string;
  requirements: string[];
  features: string[];
  needsBackend: boolean;
  needsAuth: boolean;
  needsDatabase: boolean;
  needsRealtime: boolean;
  needsPhysics: boolean;
  needsShaders: boolean;
  needsAudio: boolean;
  complexity: 'low' | 'medium' | 'high';
  estimatedTargetDirName: string;
}

export interface TechnologyStackDecision {
  renderingEngine: RenderEngineId;
  renderingBackend: 'webgpu-with-webgl2-fallback' | 'webgl2';
  uiFramework: 'react-typescript' | 'vanilla-typescript';
  buildTool: 'vite';
  physicsEngine: PhysicsEngineId;
  stateManagement: 'react-store' | 'event-bus';
  backendTechnology: 'none' | 'node-http-json' | 'node-http-sqlite';
  testingTools: string[];
  rationale: string[];
  minimalDependencies: string[];
}

export interface VerificationCheckResult {
  name: string;
  category: 'typecheck' | 'lint' | 'unit' | 'build' | 'browser' | '3d' | 'performance' | 'responsive';
  passed: boolean;
  durationMs: number;
  details: string;
  command?: string;
  metrics?: Record<string, number | string | boolean>;
  errors?: string[];
}

export interface VerificationReport {
  runId: string;
  workspacePath: string;
  passed: boolean;
  timestamp: string;
  checks: VerificationCheckResult[];
  unresolvedFailures: string[];
  recoveryAttempts: number;
}

export interface BundleChunkMetric {
  file: string;
  bytes: number;
  gzipEstimateBytes: number;
  isInitial: boolean;
}

export interface PerformanceBaseline {
  id: string;
  workspacePath: string;
  label: string;
  timestamp: string;
  buildDurationMs: MeasuredValue<number>;
  initialJsBytes: MeasuredValue<number>;
  totalJsBytes: MeasuredValue<number>;
  totalAssetBytes: MeasuredValue<number>;
  chunkCount: MeasuredValue<number>;
  oversizedChunks: string[];
  chunks: BundleChunkMetric[];
  browserAvgFps: MeasuredValue<number>;
  browserMaxFrameTimeMs: MeasuredValue<number>;
  drawCalls: MeasuredValue<number>;
  triangles: MeasuredValue<number>;
  heapUsedMb: MeasuredValue<number>;
  recommendations: string[];
}

export interface CheckpointRecord {
  checkpointId: string;
  runId: string;
  label: string;
  createdAt: string;
  completedTaskIds: string[];
  snapshotId?: string;
  gitCommit?: string;
  planSnapshot: OrchestrationPlanSnapshot;
}

export interface OrchestrationPlanSnapshot {
  runId: string;
  prompt: string;
  workspacePath: string;
  targetProjectPath: string;
  executionMode: ExecutionMode;
  status: 'created' | 'planned' | 'running' | 'paused' | 'awaiting_approval' | 'verifying' | 'recovering' | 'completed' | 'failed' | 'cancelled';
  analysis: IntentAnalysis;
  techStack: TechnologyStackDecision;
  tasks: TaskNode[];
  handoffs: StructuredHandoff[];
  approvals: ApprovalRequest[];
  checkpoints: CheckpointRecord[];
  verificationReport?: VerificationReport;
  performanceBaseline?: PerformanceBaseline;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  totalTokensUsed: number;
  totalDurationMs: number;
  error?: string;
}

export interface DecisionRecord {
  id: string;
  timestamp: string;
  category: 'architecture' | 'technology' | 'optimization' | 'security' | 'recovery';
  title: string;
  decision: string;
  rationale: string;
  approvedByUser: boolean;
}

export interface ProjectManifest {
  projectId: string;
  name: string;
  workspacePath: string;
  createdAt: string;
  updatedAt: string;
  architectureSummary: string;
  techStack: TechnologyStackDecision;
  requirements: string[];
  constraints: string[];
  completedTaskIds: string[];
  pendingTaskIds: string[];
  changedFiles: { path: string; sha256: string; size: number; updatedAt: string }[];
  failedAttempts: { taskId: string; error: string; timestamp: string }[];
  decisions: DecisionRecord[];
  latestBaseline?: PerformanceBaseline;
  latestVerification?: VerificationReport;
}

export interface RenderQualityProfile {
  id: RenderProfileId;
  label: string;
  dprRange: [number, number];
  shadows: boolean;
  shadowMapSize: 512 | 1024 | 2048 | 0;
  antialias: boolean;
  postProcessing: boolean;
  bloom: boolean;
  particleDensity: number; // 0.15 .. 1.0
  geometryDetail: number; // 0.25 .. 1.0
  textureScale: number; // 0.25 .. 1.0
  maxPointLights: number;
  animationRateHz: number;
  demandRendering: boolean;
  preferWebGPU: boolean;
  toneMappingExposure: number;
}

export interface DeviceCapabilities {
  detectedAt: string;
  webglSupported: boolean;
  webgl2Supported: boolean;
  webgpuSupported: boolean;
  rendererName: MeasuredValue<string>;
  vendorName: MeasuredValue<string>;
  maxTextureSize: MeasuredValue<number>;
  hardwareConcurrency: MeasuredValue<number>;
  deviceMemoryGb: MeasuredValue<number>;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  prefersReducedMotion: boolean;
  networkEffectiveType: MeasuredValue<string>;
  saveData: MeasuredValue<boolean>;
  batteryLevel: MeasuredValue<number>;
  batteryCharging: MeasuredValue<boolean>;
  recommendedProfile: RenderProfileId;
  tierReason: string;
}

export interface LiveTelemetrySnapshot {
  timestamp: string;
  serverConnected: boolean;
  executionMode: ExecutionMode;
  hostCpuLoadAvg1m: MeasuredValue<number>;
  hostMemUsedMb: MeasuredValue<number>;
  hostMemTotalMb: MeasuredValue<number>;
  processHeapUsedMb: MeasuredValue<number>;
  activeAgentsCount: number;
  totalSpecialists: number;
  tokensUsed: number;
  tokenBudget: number;
  fps: MeasuredValue<number>;
  frameTimeP95Ms: MeasuredValue<number>;
  drawCalls: MeasuredValue<number>;
  triangles: MeasuredValue<number>;
  activeProfile: RenderProfileId;
  webglBackend: 'webgpu' | 'webgl2' | 'webgl1' | 'unavailable';
}

export interface LogEntry {
  id: string;
  timestamp: string;
  source: SpecialistId | 'SYSTEM' | 'ORCHESTRATOR' | 'SECURITY' | 'VERIFIER';
  message: string;
  level: 'info' | 'success' | 'warning' | 'error' | 'dispatch';
  runId?: string;
  taskId?: string;
}
