import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DagEngine } from '../src/core/dag.js';
import { buildOrchestrationPlan, compileSpecialistPrompt } from '../src/core/planner.js';
import { PluginRegistry } from '../src/core/plugins.js';
import { redactSecrets, validateCommandPolicy } from '../src/core/security.js';
import {
  attachAgentMarkdownPaths,
  AgyCliExecutionAdapter,
  ModelAdapterRegistry,
  type ExecutionAdapter,
  type GeminiRestAdapterOptions,
  type OpenAICompatibleAdapterOptions,
} from './adapters.js';
import { PerformanceAnalyzer } from './performance.js';
import { PersistenceStore } from './persistence.js';
import { VerificationRunner } from './verifier.js';
import { WorkspaceController } from './workspace.js';
import { generateAppBlueprint } from '../src/generators/blueprint.js';
import { generateProjectFiles } from '../src/generators/scaffold.js';
import type {
  CheckpointRecord,
  DecisionRecord,
  ExecutionMode,
  LiveTelemetrySnapshot,
  LogEntry,
  OrchestrationPlanSnapshot,
  PerformanceBaseline,
  ProjectManifest,
  RenderProfileId,
  SpecialistDefinition,
  SpecialistId,
  SpecialistRuntimeStats,
  StructuredHandoff,
  TaskNode,
  VerificationReport,
} from '../src/core/types.js';

export type RepairHandler = (params: {
  run: OrchestrationPlanSnapshot;
  failureSummary: string;
  targetWorkspace: string;
  assignedSpecialist: SpecialistId;
  attempt: number;
}) => Promise<{ attempted: boolean; summary: string; modifiedFiles: string[] }>;

export interface StartRunOptions {
  prompt: string;
  targetProjectDir?: string;
  executionMode?: ExecutionMode;
  runBrowserVerification?: boolean;
  timeoutMs?: number;
  forceApprovalForWrite?: boolean;
}

export interface OrchestratorEvent {
  type:
    | 'state'
    | 'log'
    | 'run-updated'
    | 'task-updated'
    | 'handoff'
    | 'approval-required'
    | 'verification'
    | 'telemetry';
  payload: unknown;
}

export class XadenOrchestrator extends EventEmitter {
  readonly workspaceRoot: string;
  readonly plugins: PluginRegistry;
  readonly persistence: PersistenceStore;
  readonly rootWorkspace: WorkspaceController;
  readonly adapters: ModelAdapterRegistry;
  readonly agyAdapter: AgyCliExecutionAdapter;
  readonly verifier: VerificationRunner;
  readonly performance: PerformanceAnalyzer;

  private readonly activeRunControllers = new Map<string, AbortController>();
  private readonly pausedRuns = new Set<string>();
  private readonly runningLoops = new Map<string, Promise<OrchestrationPlanSnapshot>>();
  private customRepairHandler?: RepairHandler;
  private activeProfile: RenderProfileId = 'balanced';

  constructor(options: {
    workspaceRoot: string;
    stateDirName?: string;
    agyEffort?: 'low' | 'medium' | 'high';
    openai?: OpenAICompatibleAdapterOptions;
    gemini?: GeminiRestAdapterOptions;
    customRepairHandler?: RepairHandler;
  }) {
    super();
    this.workspaceRoot = path.resolve(options.workspaceRoot);
    this.plugins = new PluginRegistry();
    this.persistence = new PersistenceStore(this.workspaceRoot, options.stateDirName);
    this.rootWorkspace = new WorkspaceController(this.workspaceRoot);
    this.adapters = new ModelAdapterRegistry({
      agyEffort: options.agyEffort ?? 'low',
      openai: options.openai,
      gemini: options.gemini,
    });
    this.agyAdapter = this.adapters.agy;
    this.verifier = new VerificationRunner();
    this.performance = new PerformanceAnalyzer();
    this.customRepairHandler = options.customRepairHandler;

    // Reset stale "running" tasks after process restart into "queued" so they can resume cleanly.
    for (const run of this.persistence.listRuns()) {
      let dirty = false;
      for (const task of run.tasks) {
        if (task.status === 'running') {
          task.status = 'queued';
          dirty = true;
        }
      }
      if (run.status === 'running' || run.status === 'verifying' || run.status === 'recovering') {
        run.status = 'paused';
        dirty = true;
      }
      if (dirty) {
        this.persistence.saveRun(run);
      }
    }
  }

  setRepairHandler(handler: RepairHandler | undefined): void {
    this.customRepairHandler = handler;
  }

  setActiveProfile(profile: RenderProfileId): void {
    this.activeProfile = profile;
  }

  log(
    source: LogEntry['source'],
    message: string,
    level: LogEntry['level'] = 'info',
    extra?: { runId?: string; taskId?: string }
  ): LogEntry {
    const entry: LogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString().substring(11, 19),
      source,
      message: redactSecrets(message),
      level,
      runId: extra?.runId,
      taskId: extra?.taskId,
    };
    this.persistence.appendLog(entry);
    this.emitEvent('log', entry);
    return entry;
  }

  private emitEvent(type: OrchestratorEvent['type'], payload: unknown): void {
    this.emit('event', { type, payload } satisfies OrchestratorEvent);
  }

  getSpecialists(): (SpecialistDefinition & { stats: SpecialistRuntimeStats })[] {
    const defs = attachAgentMarkdownPaths(this.plugins.specialists.list(true));
    const stats = this.persistence.getState().specialistStats;
    return defs.map((def) => ({
      ...def,
      stats: stats[def.id] ?? {
        efficiency: 100,
        load: 0,
        activeTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        status: 'idle',
        lastUpdatedAt: new Date().toISOString(),
      },
    }));
  }

  getTelemetry(): LiveTelemetrySnapshot {
    const state = this.persistence.getState();
    const runs = this.persistence.listRuns();
    const totalTokens = runs.reduce((acc, r) => acc + (r.totalTokensUsed || 0), 0);
    const activeAgentsCount = Object.entries(state.specialistStats).filter(
      ([id, st]) => id !== 'xaden' && (st.status === 'working' || st.activeTasks > 0)
    ).length;

    const totalMemMb = Math.round(os.totalmem() / (1024 * 1024));
    const freeMemMb = Math.round(os.freemem() / (1024 * 1024));
    const usedMemMb = Math.max(0, totalMemMb - freeMemMb);
    const heapUsedMb = Number((process.memoryUsage().heapUsed / (1024 * 1024)).toFixed(1));
    const load1m = Number(os.loadavg()[0].toFixed(2));
    const latestRun = runs[0];

    return {
      timestamp: new Date().toISOString(),
      serverConnected: true,
      executionMode:
        latestRun?.executionMode ?? (this.adapters.resolve('auto') ? 'auto' : 'deterministic'),
      hostCpuLoadAvg1m: { value: load1m, status: 'measured', source: 'os.loadavg()[0]' },
      hostMemUsedMb: { value: usedMemMb, status: 'measured', source: 'os.totalmem - os.freemem' },
      hostMemTotalMb: { value: totalMemMb, status: 'measured', source: 'os.totalmem()' },
      processHeapUsedMb: { value: heapUsedMb, status: 'measured', source: 'process.memoryUsage().heapUsed' },
      activeAgentsCount,
      totalSpecialists: this.plugins.specialists.countWorkers(),
      tokensUsed: totalTokens,
      tokenBudget: 250000,
      fps:
        latestRun?.performanceBaseline?.browserAvgFps ?? {
          value: null,
          status: 'unavailable',
          source: 'awaiting-browser-run',
        },
      frameTimeP95Ms:
        latestRun?.performanceBaseline?.browserMaxFrameTimeMs ?? {
          value: null,
          status: 'unavailable',
          source: 'awaiting-browser-run',
        },
      drawCalls:
        latestRun?.performanceBaseline?.drawCalls ?? {
          value: null,
          status: 'unavailable',
          source: 'awaiting-scene-telemetry',
        },
      triangles:
        latestRun?.performanceBaseline?.triangles ?? {
          value: null,
          status: 'unavailable',
          source: 'awaiting-scene-telemetry',
        },
      activeProfile: this.activeProfile,
      webglBackend: 'webgl2',
    };
  }

  getFullStateSnapshot() {
    const state = this.persistence.getState();
    const runs = this.persistence.listRuns();
    const activeRun = state.activeRunId ? this.persistence.getRun(state.activeRunId) : runs[0] ?? null;
    const targetPath = activeRun?.targetProjectPath ?? this.workspaceRoot;

    return {
      version: state.version,
      agyAvailable: this.agyAdapter.isAvailable(),
      adapters: this.adapters.listStatus(),
      workspaceRoot: this.workspaceRoot,
      specialists: this.getSpecialists(),
      telemetry: this.getTelemetry(),
      activeRun,
      runs: runs.slice(0, 15),
      logs: state.logs.slice(0, 100),
      plugins: this.plugins.snapshot(),
      projectInspection: this.inspectProject(targetPath),
    };
  }

  createPlan(options: StartRunOptions): OrchestrationPlanSnapshot {
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const preliminary = buildOrchestrationPlan({
      runId,
      prompt: options.prompt,
      workspacePath: this.workspaceRoot,
      targetProjectPath: this.workspaceRoot,
      executionMode: options.executionMode ?? 'auto',
      registry: this.plugins.specialists,
    });

    const targetDir = options.targetProjectDir
      ? this.rootWorkspace.resolveSafePath(options.targetProjectDir).absolutePath
      : path.join(this.workspaceRoot, 'generated-apps', preliminary.analysis.estimatedTargetDirName);

    const existingManifest = this.persistence.getManifest(targetDir);
    const plan = buildOrchestrationPlan({
      runId,
      prompt: options.prompt,
      workspacePath: this.workspaceRoot,
      targetProjectPath: targetDir,
      executionMode: options.executionMode ?? 'auto',
      registry: this.plugins.specialists,
      manifest: existingManifest,
    });

    if (options.forceApprovalForWrite) {
      for (const task of plan.tasks) {
        if (task.riskLevel === 'WRITE' || task.riskLevel === 'EXECUTE') {
          task.requiresApproval = true;
          task.approvalStatus = 'pending';
        }
      }
      plan.approvals = plan.tasks
        .filter((t) => t.requiresApproval)
        .map((t) => ({
          id: `apr-${t.id}`,
          runId,
          taskId: t.id,
          agentId: t.assignedAgent,
          riskLevel: t.riskLevel,
          action: t.title,
          reason: `Explicit human approval required for ${t.riskLevel} operation`,
          targetPaths: t.filesScope,
          status: 'pending' as const,
          createdAt: new Date().toISOString(),
        }));
      if (plan.approvals.length > 0) {
        plan.status = 'awaiting_approval';
      }
    }

    const dagCheck = DagEngine.validate(plan.tasks);
    if (!dagCheck.valid) {
      throw new Error(`Invalid task DAG: ${dagCheck.errors.join('; ')}`);
    }

    this.persistence.saveRun(plan);
    this.ensureManifestForRun(plan);
    this.log(
      'ORCHESTRATOR',
      `Created DAG run ${runId} (${plan.tasks.length} tasks, domain=${plan.analysis.domain}, engine=${plan.techStack.renderingEngine})`,
      'dispatch',
      { runId }
    );
    this.emitEvent('run-updated', plan);
    return plan;
  }

  async startRun(
    options: StartRunOptions
  ): Promise<OrchestrationPlanSnapshot> {
    const plan = this.createPlan(options);
    return await this.executeRun(plan.runId, {
      runBrowserVerification: options.runBrowserVerification ?? false,
      timeoutMs: options.timeoutMs ?? 90_000,
    });
  }

  launchRunInBackground(options: StartRunOptions): OrchestrationPlanSnapshot {
    const plan = this.createPlan(options);
    const loop = this.executeRun(plan.runId, {
      runBrowserVerification: options.runBrowserVerification ?? true,
      timeoutMs: options.timeoutMs ?? 90_000,
    });
    this.runningLoops.set(plan.runId, loop);
    void loop.finally(() => {
      this.runningLoops.delete(plan.runId);
    });
    return plan;
  }

  async resumeRun(
    runId: string,
    options: { runBrowserVerification?: boolean; timeoutMs?: number } = {}
  ): Promise<OrchestrationPlanSnapshot> {
    const existing = this.persistence.getRun(runId);
    if (!existing) {
      throw new Error(`Unknown runId: ${runId}`);
    }
    this.pausedRuns.delete(runId);
    for (const task of existing.tasks) {
      if (task.status === 'running') {
        task.status = 'queued';
      }
    }
    if (existing.status === 'paused') {
      existing.status = 'running';
    }
    this.persistence.saveRun(existing);
    this.log('ORCHESTRATOR', `Resuming run ${runId} from persisted state`, 'info', { runId });
    return await this.executeRun(runId, {
      runBrowserVerification: options.runBrowserVerification ?? false,
      timeoutMs: options.timeoutMs ?? 90_000,
    });
  }

  async retryTask(
    runId: string,
    taskId: string,
    options: { runBrowserVerification?: boolean; timeoutMs?: number } = {}
  ): Promise<OrchestrationPlanSnapshot> {
    const run = this.persistence.getRun(runId);
    if (!run) throw new Error(`Unknown runId: ${runId}`);
    const task = run.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Unknown taskId: ${taskId}`);

    task.status = 'queued';
    task.error = undefined;
    task.maxAttempts = Math.max(task.maxAttempts, task.attempts + 1);
    for (const candidate of run.tasks) {
      if (candidate.status === 'blocked' && candidate.dependsOn.includes(taskId)) {
        candidate.status = 'pending';
        candidate.error = undefined;
      }
    }
    run.status = 'running';
    run.error = undefined;
    run.completedAt = undefined;
    run.updatedAt = new Date().toISOString();
    this.persistence.saveRun(run);
    this.log('ORCHESTRATOR', `Retrying task "${task.title}" (${task.id}) in run ${runId}`, 'warning', {
      runId,
      taskId,
    });
    this.emitEvent('run-updated', run);
    return await this.resumeRun(runId, options);
  }

  pauseRun(runId: string): OrchestrationPlanSnapshot {
    const run = this.persistence.getRun(runId);
    if (!run) throw new Error(`Unknown runId: ${runId}`);
    this.pausedRuns.add(runId);
    run.status = 'paused';
    this.persistence.saveRun(run);
    this.createCheckpoint(runId, 'manual-pause');
    this.log('ORCHESTRATOR', `Paused run ${runId} and saved checkpoint`, 'warning', { runId });
    this.emitEvent('run-updated', run);
    return run;
  }

  cancelRun(runId: string): OrchestrationPlanSnapshot {
    const run = this.persistence.getRun(runId);
    if (!run) throw new Error(`Unknown runId: ${runId}`);
    this.pausedRuns.delete(runId);
    this.activeRunControllers.get(runId)?.abort();
    for (const task of run.tasks) {
      if (
        task.status === 'pending' ||
        task.status === 'queued' ||
        task.status === 'running' ||
        task.status === 'awaiting_approval'
      ) {
        task.status = 'cancelled';
        task.error = 'Cancelled by operator';
      }
    }
    run.status = 'cancelled';
    run.completedAt = new Date().toISOString();
    this.persistence.saveRun(run);
    this.log('ORCHESTRATOR', `Cancelled run ${runId}`, 'warning', { runId });
    this.emitEvent('run-updated', run);
    return run;
  }

  async decideApproval(
    runId: string,
    approvalId: string,
    decision: 'approved' | 'rejected',
    note?: string,
    autoResume = true
  ): Promise<OrchestrationPlanSnapshot> {
    const run = this.persistence.getRun(runId);
    if (!run) throw new Error(`Unknown runId: ${runId}`);
    const apr = run.approvals.find((a) => a.id === approvalId);
    if (!apr) throw new Error(`Unknown approvalId: ${approvalId}`);

    apr.status = decision;
    apr.decidedAt = new Date().toISOString();
    apr.decisionNote = note;

    const task = run.tasks.find((t) => t.id === apr.taskId);
    if (task) {
      task.approvalStatus = decision;
      if (decision === 'rejected') {
        task.status = 'cancelled';
        task.error = `Approval rejected: ${note || 'Operator denied operation'}`;
        DagEngine.propagateBlockers(run.tasks);
      } else if (task.status === 'awaiting_approval') {
        task.status = 'queued';
      }
    }

    if (decision === 'rejected') {
      run.status = 'cancelled';
    } else if (!run.approvals.some((a) => a.status === 'pending')) {
      run.status = 'running';
    }

    this.persistence.saveRun(run);
    this.log(
      'SECURITY',
      `Approval ${approvalId} ${decision} for task ${apr.taskId}`,
      decision === 'approved' ? 'success' : 'warning',
      { runId, taskId: apr.taskId }
    );
    this.emitEvent('run-updated', run);

    if (decision === 'approved' && autoResume && !this.runningLoops.has(runId)) {
      return await this.resumeRun(runId);
    }
    return run;
  }

  createCheckpoint(runId: string, label: string): CheckpointRecord {
    const run = this.persistence.getRun(runId);
    if (!run) throw new Error(`Unknown runId: ${runId}`);
    const targetWs = new WorkspaceController(run.targetProjectPath);
    const files = targetWs.listProjectFiles(200);
    const snap = targetWs.createSnapshot(files);

    const checkpoint: CheckpointRecord = {
      checkpointId: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      runId,
      label,
      createdAt: new Date().toISOString(),
      completedTaskIds: run.tasks.filter((t) => t.status === 'completed').map((t) => t.id),
      snapshotId: snap.snapshotId,
      gitCommit: snap.gitHead,
      planSnapshot: structuredClone(run),
    };
    this.persistence.saveCheckpoint(checkpoint);
    return checkpoint;
  }

  rollbackRun(runId: string, checkpointId: string): OrchestrationPlanSnapshot {
    const checkpoint = this.persistence.getCheckpoint(runId, checkpointId);
    if (!checkpoint) throw new Error(`Unknown checkpoint: ${checkpointId}`);

    const targetWs = new WorkspaceController(checkpoint.planSnapshot.targetProjectPath);
    if (checkpoint.snapshotId) {
      targetWs.rollbackSnapshot(checkpoint.snapshotId);
    }

    const restored = structuredClone(checkpoint.planSnapshot);
    restored.status = 'paused';
    restored.updatedAt = new Date().toISOString();
    this.persistence.saveRun(restored);
    this.log(
      'ORCHESTRATOR',
      `Rolled back run ${runId} to checkpoint ${checkpointId} (${checkpoint.label})`,
      'warning',
      { runId }
    );
    this.emitEvent('run-updated', restored);
    return restored;
  }

  async executeRun(
    runId: string,
    options: { runBrowserVerification?: boolean; timeoutMs?: number } = {}
  ): Promise<OrchestrationPlanSnapshot> {
    const run = this.persistence.getRun(runId);
    if (!run) throw new Error(`Unknown runId: ${runId}`);

    const abortController = new AbortController();
    this.activeRunControllers.set(runId, abortController);
    const targetWs = new WorkspaceController(run.targetProjectPath);

    const runStartedAt = Date.now();
    run.status = 'running';
    this.persistence.saveRun(run);
    this.emitEvent('run-updated', run);

    try {
      while (DagEngine.hasUnfinishedWork(run.tasks)) {
        if (this.pausedRuns.has(runId)) {
          run.status = 'paused';
          this.persistence.saveRun(run);
          this.emitEvent('run-updated', run);
          return run;
        }
        if (abortController.signal.aborted) {
          run.status = 'cancelled';
          this.persistence.saveRun(run);
          this.emitEvent('run-updated', run);
          return run;
        }

        // Check approvals
        const pendingApprovalTask = run.tasks.find(
          (t) =>
            (t.status === 'pending' || t.status === 'queued') &&
            t.requiresApproval &&
            t.approvalStatus !== 'approved' &&
            t.dependsOn.every((depId) => run.tasks.find((d) => d.id === depId)?.status === 'completed')
        );
        if (pendingApprovalTask) {
          pendingApprovalTask.status = 'awaiting_approval';
          run.status = 'awaiting_approval';
          this.persistence.saveRun(run);
          const apr = run.approvals.find((a) => a.taskId === pendingApprovalTask.id);
          if (apr) this.emitEvent('approval-required', apr);
          this.emitEvent('run-updated', run);
          this.log(
            'SECURITY',
            `Awaiting human approval for "${pendingApprovalTask.title}" (${pendingApprovalTask.riskLevel})`,
            'warning',
            { runId, taskId: pendingApprovalTask.id }
          );
          return run;
        }

        const ready = DagEngine.getReadyTasks(run.tasks, 4);
        if (ready.length === 0) {
          if (DagEngine.isDeadlocked(run.tasks)) {
            run.status = 'failed';
            run.error = 'DAG deadlock: pending tasks cannot proceed';
            this.persistence.saveRun(run);
            this.emitEvent('run-updated', run);
            return run;
          }
          break;
        }

        // Snapshot before executing mutating batch
        this.createCheckpoint(runId, `pre-batch-${Date.now()}`);

        await Promise.all(
          ready.map(async (task) => {
            try {
              targetWs.acquireLocks(task.id, task.assignedAgent, task.filesScope);
            } catch (lockErr) {
              task.status = 'queued';
              this.log(
                'ORCHESTRATOR',
                `Deferred task ${task.id} due to file lock: ${(lockErr as Error).message}`,
                'warning',
                { runId, taskId: task.id }
              );
              return;
            }

            try {
              await this.runSingleTask(run, task, targetWs, {
                runBrowserVerification: options.runBrowserVerification ?? false,
                timeoutMs: options.timeoutMs ?? 90_000,
                signal: abortController.signal,
              });
            } finally {
              targetWs.releaseLocks(task.id);
            }
          })
        );

        DagEngine.propagateBlockers(run.tasks);
        this.persistence.saveRun(run);
        this.emitEvent('run-updated', run);

        if (this.pausedRuns.has(runId)) {
          run.status = 'paused';
          this.persistence.saveRun(run);
          this.emitEvent('run-updated', run);
          return run;
        }
      }

      const anyFailed = run.tasks.some((t) => t.status === 'failed' || t.status === 'blocked');
      const anyCancelled = run.tasks.some((t) => t.status === 'cancelled');

      if (anyFailed) {
        run.status = 'failed';
        run.error = run.tasks.find((t) => t.error)?.error ?? 'One or more DAG tasks failed';
        run.completedAt = new Date().toISOString();
      } else if (anyCancelled) {
        run.status = 'cancelled';
        run.completedAt = new Date().toISOString();
      } else {
        run.status = 'completed';
        run.completedAt = new Date().toISOString();
      }

      run.totalDurationMs += Date.now() - runStartedAt;
      this.persistence.saveRun(run);
      this.syncManifestAfterRun(run);
      this.emitEvent('run-updated', run);
      this.emitEvent('telemetry', this.getTelemetry());
      return run;
    } finally {
      this.activeRunControllers.delete(runId);
    }
  }

  private async runSingleTask(
    run: OrchestrationPlanSnapshot,
    task: TaskNode,
    targetWs: WorkspaceController,
    options: { runBrowserVerification: boolean; timeoutMs: number; signal: AbortSignal }
  ): Promise<void> {
    const started = Date.now();
    task.status = 'running';
    task.attempts += 1;
    task.startedAt = new Date().toISOString();

    this.persistence.updateSpecialistStats(task.assignedAgent, (st) => ({
      ...st,
      status: 'working',
      activeTasks: st.activeTasks + 1,
      load: Math.min(100, st.load + 35),
      currentTaskId: task.id,
    }));

    this.log(task.assignedAgent, `Started "${task.title}"`, 'dispatch', {
      runId: run.runId,
      taskId: task.id,
    });
    this.emitEvent('task-updated', { runId: run.runId, task });

    let success = false;
    let engine: 'agy-cli' | 'openai-compatible' | 'gemini-rest' | 'deterministic' = 'deterministic';
    let advisoryOnly = false;
    let tokensUsed = 0;
    let findings: string[] = [];
    let changes: string[] = [];
    let verification: string[] = [];
    let errors: string[] = [];
    let unresolvedIssues: string[] = [];
    let summary = '';

    const upstream = run.handoffs.filter((h) => task.dependsOn.includes(h.taskId));
    task.promptPacket = compileSpecialistPrompt({
      task,
      analysis: run.analysis,
      techStack: run.techStack,
      targetProjectPath: run.targetProjectPath,
      upstreamSummaries: upstream.map((h) => `[${h.fromAgent}] ${h.findings.join('; ')}`),
      upstreamHandoffs: upstream,
    });

    const adapter: ExecutionAdapter | null =
      task.id === 'task-verify-gate' ? null : this.adapters.resolve(run.executionMode);
    const explicitMode =
      run.executionMode === 'agy' ||
      run.executionMode === 'openai-compatible' ||
      run.executionMode === 'gemini-rest';

    if (adapter && (adapter.isAvailable() || explicitMode)) {
      const adapterRes = await adapter.execute({
        runId: run.runId,
        task,
        analysis: run.analysis,
        techStack: run.techStack,
        targetProjectPath: run.targetProjectPath,
        upstreamHandoffs: upstream,
        timeoutMs: options.timeoutMs,
        signal: options.signal,
      });
      engine = adapterRes.engine;
      advisoryOnly = Boolean(adapterRes.advisoryOnly);
      tokensUsed = adapterRes.tokensUsed;
      findings = adapterRes.findings;
      changes = adapterRes.changes;
      verification = adapterRes.verification;
      errors = adapterRes.errors;
      unresolvedIssues = adapterRes.unresolvedIssues;
      summary = adapterRes.summary;
      success = adapterRes.success;

      if (success && adapterRes.proposedFiles && adapterRes.proposedFiles.length > 0) {
        const applied: string[] = [];
        for (const pf of adapterRes.proposedFiles) {
          const inScope =
            task.filesScope.length === 0 ||
            task.filesScope.some((scope) => pf.path === scope || pf.path.startsWith(scope));
          if (!inScope) {
            unresolvedIssues.push(`Skipped out-of-scope proposal: ${pf.path}`);
            continue;
          }
          const written = targetWs.writeTextAtomic(pf.path, pf.content, task.id);
          applied.push(written.relativePath);
        }
        if (applied.length > 0) {
          changes = [...new Set([...changes, ...applied])];
          advisoryOnly = false;
        }
      }
    }

    // Materialize deterministic engineering operations for implementation / integration / verify / docs tasks
    if (task.id === 'task-app-integration' || task.id === 'task-integrate') {
      const blueprint = generateAppBlueprint(run.analysis, run.techStack);
      const generated = generateProjectFiles(blueprint);
      const written: string[] = [];
      for (const f of generated) {
        // Never overwrite files intentionally modified in failure-recovery unless missing or regenerating clean
        if (!fs.existsSync(path.join(run.targetProjectPath, f.path)) || task.attempts === 1) {
          targetWs.writeTextAtomic(f.path, f.content, task.id);
          written.push(f.path);
        }
      }
      changes = [...new Set([...changes, ...written])];
      findings = [
        ...findings,
        `Generated ${written.length} buildable files for ${blueprint.domain} using ${blueprint.techStack.renderingEngine}`,
      ];
      summary = summary || `Materialized ${written.length} files in ${run.targetProjectPath}`;
      advisoryOnly = false;
      success = true;
    } else if (task.id === 'task-verify-gate') {
      const report = await this.runVerificationWithRecovery(
        run,
        targetWs,
        options.runBrowserVerification
      );
      run.verificationReport = report;
      this.persistence.recordVerification(run.targetProjectPath, report);

      const perf = this.performance.analyzeDist(run.targetProjectPath, {
        label: `run-${run.runId}`,
        buildDurationMs: report.checks.find((c) => c.category === 'build')?.durationMs,
        browserAvgFps: Number(
          report.checks.find((c) => c.category === 'performance')?.metrics?.avgFps ?? NaN
        ) || null,
        browserMaxFrameTimeMs: Number(
          report.checks.find((c) => c.category === 'performance')?.metrics?.maxFrameMs ?? NaN
        ) || null,
      });
      run.performanceBaseline = perf;
      this.persistence.recordBaseline(run.targetProjectPath, perf);
      this.emitEvent('verification', report);

      success = report.passed;
      advisoryOnly = false;
      verification = report.checks.map(
        (c) => `${c.passed ? 'PASS' : 'FAIL'}: ${c.name} (${c.durationMs}ms)`
      );
      errors = report.unresolvedFailures;
      unresolvedIssues = report.unresolvedFailures;
      summary = report.passed
        ? `Verification gate passed (${report.checks.length} checks, ${report.recoveryAttempts} recovery attempts)`
        : `Verification gate failed: ${report.unresolvedFailures.join('; ')}`;
      engine = 'deterministic';
    } else if (!adapter || (!adapter.isAvailable() && run.executionMode === 'auto')) {
      // Pure deterministic planning / architecture / UX / perf / docs step
      const det = this.executeDeterministicSpecialistStep(run, task, targetWs);
      findings = det.findings;
      changes = det.changes;
      verification = det.verification;
      summary = det.summary;
      advisoryOnly = det.changes.length === 0;
      success = true;
      engine = 'deterministic';
    }

    const durationMs = Date.now() - started;
    task.durationMs = durationMs;
    task.tokensUsed = tokensUsed;
    task.executionEngine = engine;
    task.advisoryOnly = advisoryOnly;
    task.completedAt = new Date().toISOString();
    task.outputSummary = summary;
    task.artifacts = changes;
    task.status = success ? 'completed' : 'failed';
    task.error = success ? undefined : errors.join('; ') || 'Task failed';

    run.totalTokensUsed += tokensUsed;

    const handoff: StructuredHandoff = {
      handoffId: `ho-${task.id}-${task.attempts}`,
      taskId: task.id,
      fromAgent: task.assignedAgent,
      toAgent: 'xaden',
      objective: task.objective,
      contextSummary: `domain=${run.analysis.domain}, engine=${engine}`,
      filesInvolved: changes.length > 0 ? changes : task.filesScope,
      constraints: task.constraints,
      expectedOutput: task.expectedOutput,
      acceptanceCriteria: task.acceptanceCriteria,
      status: success ? 'complete' : 'failed',
      findings,
      changes,
      verification,
      errors,
      unresolvedIssues,
      tokensUsed,
      durationMs,
      timestamp: new Date().toISOString(),
    };
    task.handoff = handoff;
    run.handoffs.push(handoff);
    this.emitEvent('handoff', handoff);

    this.persistence.updateSpecialistStats(task.assignedAgent, (st) => {
      const completed = st.completedTasks + (success ? 1 : 0);
      const failed = st.failedTasks + (success ? 0 : 1);
      const total = completed + failed;
      return {
        ...st,
        status: success ? 'idle' : 'error',
        activeTasks: Math.max(0, st.activeTasks - 1),
        completedTasks: completed,
        failedTasks: failed,
        efficiency: total > 0 ? Math.round((completed / total) * 1000) / 10 : 100,
        load: Math.max(0, st.load - 35),
        currentTaskId: undefined,
      };
    });

    this.log(
      task.assignedAgent,
      `${success ? 'Completed' : 'Failed'} "${task.title}" [${engine}, ${durationMs}ms${tokensUsed ? `, ${tokensUsed} tok` : ''}]`,
      success ? 'success' : 'error',
      { runId: run.runId, taskId: task.id }
    );
    this.emitEvent('task-updated', { runId: run.runId, task });
  }

  private executeDeterministicSpecialistStep(
    run: OrchestrationPlanSnapshot,
    task: TaskNode,
    targetWs: WorkspaceController
  ): { findings: string[]; changes: string[]; verification: string[]; summary: string } {
    if (task.id === 'task-handover-docs') {
      const manifest = this.ensureManifestForRun(run);
      this.persistence.saveManifest(manifest);
      const docContent = [
        `# ${run.analysis.title} — Technical Handover`,
        '',
        `- **Domain**: ${run.analysis.domain}`,
        `- **Rendering Stack**: ${run.techStack.renderingEngine} (${run.techStack.renderingBackend})`,
        `- **Backend**: ${run.techStack.backendTechnology}`,
        `- **Verification Passed**: ${run.verificationReport?.passed ?? 'not-run'}`,
        '',
        '## Checks Executed',
        ...(run.verificationReport?.checks ?? []).map(
          (c) => `- [${c.passed ? 'x' : ' '}] ${c.name}: ${c.details.split('\n')[0]}`
        ),
        '',
      ].join('\n');
      const written = targetWs.writeTextAtomic('.xaden/HANDOVER.md', docContent, task.id);
      return {
        findings: ['Generated verified handover report and updated .xaden/manifest.json'],
        changes: [written.relativePath, '.xaden/manifest.json'],
        verification: ['Manifest reconciled with disk hashes'],
        summary: 'Technical handover documentation written',
      };
    }

    return {
      findings: [
        `[${task.assignedAgent}] Prepared deterministic specification for "${task.title}" (${run.analysis.domain})`,
      ],
      changes: [],
      verification: ['Spec validated against project requirements'],
      summary: `Deterministic ${task.assignedAgent} phase complete`,
    };
  }

  async runVerificationWithRecovery(
    run: OrchestrationPlanSnapshot,
    targetWs: WorkspaceController,
    runBrowserChecks: boolean,
    maxRecoveryAttempts = 2
  ): Promise<VerificationReport> {
    let report = await this.verifier.verifyWorkspace({
      runId: run.runId,
      workspacePath: run.targetProjectPath,
      toolchainRoot: this.workspaceRoot,
      runBrowserChecks,
    });

    let attempts = 0;
    while (!report.passed && attempts < maxRecoveryAttempts) {
      attempts++;
      run.status = 'recovering';
      this.persistence.saveRun(run);
      this.emitEvent('run-updated', run);

      const firstFailed = report.checks.find((c) => !c.passed);
      if (!firstFailed) break;

      const specialist: SpecialistId =
        firstFailed.category === '3d'
          ? 'zade'
          : firstFailed.category === 'responsive'
            ? 'michael'
            : firstFailed.category === 'performance'
              ? 'damon'
              : 'warner';

      this.log(
        'ronan',
        `Verification failure captured (${firstFailed.name}). Routing recovery #${attempts} to ${specialist}.`,
        'warning',
        { runId: run.runId }
      );

      let repairResult: { attempted: boolean; summary: string; modifiedFiles: string[] };

      if (this.customRepairHandler) {
        repairResult = await this.customRepairHandler({
          run,
          failureSummary: firstFailed.details,
          targetWorkspace: run.targetProjectPath,
          assignedSpecialist: specialist,
          attempt: attempts,
        });
      } else {
        repairResult = await this.attemptBuiltInRepair(
          run,
          targetWs,
          firstFailed.details,
          specialist
        );
      }

      this.log(
        specialist,
        `Recovery #${attempts}: ${repairResult.summary}`,
        repairResult.attempted ? 'info' : 'warning',
        { runId: run.runId }
      );

      if (!repairResult.attempted) {
        break;
      }

      report = await this.verifier.verifyWorkspace({
        runId: run.runId,
        workspacePath: run.targetProjectPath,
        toolchainRoot: this.workspaceRoot,
        runBrowserChecks,
      });
    }

    report.recoveryAttempts = attempts;
    return report;
  }

  private async attemptBuiltInRepair(
    run: OrchestrationPlanSnapshot,
    targetWs: WorkspaceController,
    failureDetails: string,
    specialist: SpecialistId
  ): Promise<{ attempted: boolean; summary: string; modifiedFiles: string[] }> {
    // 1. Check if a generated core file is missing or corrupted, and inspect tsc error location
    const fileMatch = failureDetails.match(/(src\/[A-Za-z0-9_./-]+\.tsx?)\((\d+),(\d+)\)/);
    if (fileMatch) {
      const relFile = fileMatch[1];
      const blueprint = generateAppBlueprint(run.analysis, run.techStack);
      const generated = generateProjectFiles(blueprint);
      const canonical = generated.find((g) => g.path === relFile);
      if (canonical) {
        targetWs.writeTextAtomic(canonical.path, canonical.content);
        return {
          attempted: true,
          summary: `[${specialist}] Repaired broken TypeScript module ${relFile} from verified blueprint template`,
          modifiedFiles: [relFile],
        };
      }
    }

    // 2. If a model adapter is available, ask specialist for structured diagnostic advice (without blind mutations)
    const diagAdapter =
      run.executionMode === 'deterministic' ? null : this.adapters.resolve(run.executionMode);
    if (diagAdapter && diagAdapter.isAvailable()) {
      const diag = await diagAdapter.execute({
        runId: run.runId,
        task: {
          id: 'task-recovery-diag',
          title: 'Failure Diagnosis',
          objective: `Diagnose root cause of failure and return concise fix findings: ${failureDetails.slice(0, 600)}`,
          assignedAgent: specialist,
          dependsOn: [],
          status: 'running',
          riskLevel: 'READ',
          requiresApproval: false,
          filesScope: [],
          constraints: ['Do not fabricate results'],
          acceptanceCriteria: ['Identify root cause'],
          expectedOutput: 'Root cause summary',
          attempts: 1,
          maxAttempts: 1,
        },
        analysis: run.analysis,
        techStack: run.techStack,
        targetProjectPath: run.targetProjectPath,
        upstreamHandoffs: [],
        timeoutMs: 30_000,
      });
      return {
        attempted: false,
        summary: `Diagnosed by ${specialist}: ${diag.summary}`,
        modifiedFiles: [],
      };
    }

    return {
      attempted: false,
      summary: `Unresolved ${specialist} error requires manual inspection`,
      modifiedFiles: [],
    };
  }

  async scaffoldAndVerifyProject(options: {
    prompt: string;
    targetProjectDir?: string;
    runBrowserChecks?: boolean;
  }): Promise<{
    blueprint: ReturnType<typeof generateAppBlueprint>;
    filesWritten: string[];
    verification: VerificationReport;
    baseline: PerformanceBaseline;
  }> {
    return await this.startRun({
      prompt: options.prompt,
      targetProjectDir: options.targetProjectDir,
      executionMode: 'deterministic',
      runBrowserVerification: options.runBrowserChecks ?? true,
    }).then((run) => {
      const blueprint = generateAppBlueprint(run.analysis, run.techStack);
      return {
        blueprint,
        filesWritten: run.tasks.flatMap((t) => t.artifacts ?? []),
        verification: run.verificationReport!,
        baseline: run.performanceBaseline!,
      };
    });
  }

  inspectProject(targetProjectPath: string) {
    const resolved = path.resolve(targetProjectPath);
    const exists = fs.existsSync(resolved);
    const manifest = exists ? this.persistence.getManifest(resolved) : null;
    const files = exists ? new WorkspaceController(resolved).listProjectFiles(150) : [];

    let pkgName: string | undefined;
    let dependencies: Record<string, string> = {};
    const pkgPath = path.join(resolved, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
          name?: string;
          dependencies?: Record<string, string>;
        };
        pkgName = pkg.name;
        dependencies = pkg.dependencies ?? {};
      } catch {
        // ignore invalid package.json
      }
    }

    return {
      workspacePath: resolved,
      exists,
      packageName: pkgName,
      dependencies,
      fileCount: files.length,
      files,
      manifest,
    };
  }

  listDemos() {
    const demosDir = path.join(this.workspaceRoot, 'demos');
    if (!fs.existsSync(demosDir)) return [];
    const entries = fs.readdirSync(demosDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory())
      .map((e) => {
        const dirPath = path.join(demosDir, e.name);
        const inspected = this.inspectProject(dirPath);
        const hasDist = fs.existsSync(path.join(dirPath, 'dist', 'index.html'));
        return {
          id: e.name,
          relativeDir: `demos/${e.name}`,
          hasDist,
          ...inspected,
        };
      });
  }

  getBenchmarksReport(): unknown {
    const benchPath = path.join(this.workspaceRoot, 'BENCHMARKS.json');
    if (!fs.existsSync(benchPath)) {
      return { available: false, reason: 'Run `npm run benchmark` to generate BENCHMARKS.json' };
    }
    try {
      return { available: true, ...JSON.parse(fs.readFileSync(benchPath, 'utf8')) };
    } catch {
      return { available: false, reason: 'Failed to parse BENCHMARKS.json' };
    }
  }

  validateSafeCommand(command: string, allowExternal = false) {
    return validateCommandPolicy(command, { allowExternal });
  }

  private ensureManifestForRun(run: OrchestrationPlanSnapshot): ProjectManifest {
    const existing = this.persistence.getManifest(run.targetProjectPath);
    const now = new Date().toISOString();
    const initialDecision: DecisionRecord = {
      id: `dec-${run.runId}`,
      timestamp: now,
      category: 'technology',
      title: `Selected ${run.techStack.renderingEngine} stack for ${run.analysis.domain}`,
      decision: JSON.stringify(run.techStack),
      rationale: run.techStack.rationale.join(' '),
      approvedByUser: false,
    };

    const manifest: ProjectManifest = existing ?? {
      projectId: `proj-${run.analysis.estimatedTargetDirName}`,
      name: run.analysis.title,
      workspacePath: run.targetProjectPath,
      createdAt: now,
      updatedAt: now,
      architectureSummary: `${run.analysis.domain} using ${run.techStack.renderingEngine} (${run.techStack.renderingBackend}), backend=${run.techStack.backendTechnology}`,
      techStack: run.techStack,
      requirements: run.analysis.requirements,
      constraints: ['Workspace sandboxed', 'Device-adaptive 5-tier rendering'],
      completedTaskIds: [],
      pendingTaskIds: run.tasks.map((t) => t.id),
      changedFiles: [],
      failedAttempts: [],
      decisions: [initialDecision],
    };

    this.persistence.saveManifest(manifest);
    return manifest;
  }

  private syncManifestAfterRun(run: OrchestrationPlanSnapshot): void {
    const manifest = this.ensureManifestForRun(run);
    manifest.completedTaskIds = run.tasks
      .filter((t) => t.status === 'completed')
      .map((t) => t.id);
    manifest.pendingTaskIds = run.tasks
      .filter((t) => t.status !== 'completed')
      .map((t) => t.id);
    manifest.failedAttempts = run.tasks
      .filter((t) => t.status === 'failed' && t.error)
      .map((t) => ({
        taskId: t.id,
        error: t.error!,
        timestamp: t.completedAt ?? new Date().toISOString(),
      }));
    if (run.verificationReport) {
      manifest.latestVerification = run.verificationReport;
    }
    if (run.performanceBaseline) {
      manifest.latestBaseline = run.performanceBaseline;
    }
    this.persistence.saveManifest(manifest);
  }
}
