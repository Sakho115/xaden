import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CheckpointRecord,
  DecisionRecord,
  LogEntry,
  OrchestrationPlanSnapshot,
  PerformanceBaseline,
  ProjectManifest,
  SpecialistRuntimeStats,
  VerificationReport,
} from '../src/core/types.js';
import { createInitialSpecialistStats } from '../src/core/specialists.js';

export interface PersistedFrameworkState {
  version: string;
  updatedAt: string;
  activeRunId: string | null;
  specialistStats: Record<string, SpecialistRuntimeStats>;
  logs: LogEntry[];
  runs: Record<string, OrchestrationPlanSnapshot>;
  manifests: Record<string, ProjectManifest>;
}

export class PersistenceStore {
  readonly stateDir: string;
  readonly stateFile: string;
  readonly checkpointsDir: string;
  private state: PersistedFrameworkState;

  constructor(workspaceRoot: string, stateDirName = '.xaden-state') {
    this.stateDir = path.resolve(workspaceRoot, stateDirName);
    this.stateFile = path.join(this.stateDir, 'framework-state.json');
    this.checkpointsDir = path.join(this.stateDir, 'checkpoints');
    fs.mkdirSync(this.stateDir, { recursive: true });
    fs.mkdirSync(this.checkpointsDir, { recursive: true });
    this.state = this.loadFromDisk();
  }

  private createEmptyState(): PersistedFrameworkState {
    return {
      version: '2.6.0',
      updatedAt: new Date().toISOString(),
      activeRunId: null,
      specialistStats: createInitialSpecialistStats(),
      logs: [],
      runs: {},
      manifests: {},
    };
  }

  private loadFromDisk(): PersistedFrameworkState {
    if (!fs.existsSync(this.stateFile)) {
      const initial = this.createEmptyState();
      this.atomicWriteJson(this.stateFile, initial);
      return initial;
    }

    try {
      const raw = fs.readFileSync(this.stateFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedFrameworkState>;
      const base = this.createEmptyState();
      return {
        version: parsed.version ?? base.version,
        updatedAt: parsed.updatedAt ?? base.updatedAt,
        activeRunId: parsed.activeRunId ?? null,
        specialistStats: {
          ...base.specialistStats,
          ...(parsed.specialistStats ?? {}),
        },
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 250) : [],
        runs: parsed.runs ?? {},
        manifests: parsed.manifests ?? {},
      };
    } catch {
      const backup = `${this.stateFile}.corrupt-${Date.now()}`;
      try {
        fs.copyFileSync(this.stateFile, backup);
      } catch {
        // Ignore backup error if file is unreadable
      }
      const recovered = this.createEmptyState();
      this.atomicWriteJson(this.stateFile, recovered);
      return recovered;
    }
  }

  private atomicWriteJson(targetPath: string, payload: unknown): void {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const tmp = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, targetPath);
  }

  private flush(): void {
    this.state.updatedAt = new Date().toISOString();
    this.atomicWriteJson(this.stateFile, this.state);
  }

  getState(): PersistedFrameworkState {
    return this.state;
  }

  appendLog(entry: LogEntry): void {
    this.state.logs = [entry, ...this.state.logs].slice(0, 250);
    this.flush();
  }

  saveRun(run: OrchestrationPlanSnapshot): void {
    run.updatedAt = new Date().toISOString();
    this.state.runs[run.runId] = structuredClone(run);
    this.state.activeRunId = run.runId;
    this.flush();
  }

  getRun(runId: string): OrchestrationPlanSnapshot | null {
    const run = this.state.runs[runId];
    return run ? structuredClone(run) : null;
  }

  listRuns(): OrchestrationPlanSnapshot[] {
    return Object.values(this.state.runs).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  updateSpecialistStats(
    agentId: string,
    updater: (current: SpecialistRuntimeStats) => SpecialistRuntimeStats
  ): SpecialistRuntimeStats {
    const current = this.state.specialistStats[agentId] ?? {
      efficiency: 100,
      load: 0,
      activeTasks: 0,
      completedTasks: 0,
      failedTasks: 0,
      status: 'idle',
      lastUpdatedAt: new Date().toISOString(),
    };
    const next = updater({ ...current });
    next.lastUpdatedAt = new Date().toISOString();
    this.state.specialistStats[agentId] = next;
    this.flush();
    return next;
  }

  saveCheckpoint(checkpoint: CheckpointRecord): void {
    const file = path.join(
      this.checkpointsDir,
      `${checkpoint.runId}-${checkpoint.checkpointId}.json`
    );
    this.atomicWriteJson(file, checkpoint);

    const run = this.state.runs[checkpoint.runId];
    if (run) {
      run.checkpoints = [...run.checkpoints, structuredClone(checkpoint)];
      this.flush();
    }
  }

  getCheckpoint(runId: string, checkpointId: string): CheckpointRecord | null {
    const file = path.join(this.checkpointsDir, `${runId}-${checkpointId}.json`);
    if (!fs.existsSync(file)) return null;
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as CheckpointRecord;
    } catch {
      return null;
    }
  }

  saveManifest(manifest: ProjectManifest): void {
    const reconciled = this.reconcileManifestWithDisk(manifest);
    this.state.manifests[reconciled.workspacePath] = reconciled;
    this.flush();

    // Also persist human-readable manifest inside the target project's .xaden/ dir
    const projectMetaDir = path.join(reconciled.workspacePath, '.xaden');
    if (fs.existsSync(reconciled.workspacePath)) {
      this.atomicWriteJson(path.join(projectMetaDir, 'manifest.json'), reconciled);
      this.atomicWriteJson(path.join(projectMetaDir, 'decisions.json'), reconciled.decisions);
    }
  }

  getManifest(workspacePath: string): ProjectManifest | null {
    const resolved = path.resolve(workspacePath);
    const inState = this.state.manifests[resolved];
    if (inState) {
      const reconciled = this.reconcileManifestWithDisk(inState);
      this.state.manifests[resolved] = reconciled;
      return structuredClone(reconciled);
    }

    const diskManifest = path.join(resolved, '.xaden', 'manifest.json');
    if (fs.existsSync(diskManifest)) {
      try {
        const loaded = JSON.parse(fs.readFileSync(diskManifest, 'utf8')) as ProjectManifest;
        const reconciled = this.reconcileManifestWithDisk(loaded);
        this.state.manifests[resolved] = reconciled;
        return structuredClone(reconciled);
      } catch {
        return null;
      }
    }
    return null;
  }

  recordDecision(workspacePath: string, decision: DecisionRecord): void {
    const manifest = this.getManifest(workspacePath);
    if (!manifest) return;
    manifest.decisions = [...manifest.decisions, decision];
    manifest.updatedAt = new Date().toISOString();
    this.saveManifest(manifest);
  }

  recordVerification(workspacePath: string, report: VerificationReport): void {
    const manifest = this.getManifest(workspacePath);
    if (!manifest) return;
    manifest.latestVerification = report;
    manifest.updatedAt = new Date().toISOString();
    this.saveManifest(manifest);
  }

  recordBaseline(workspacePath: string, baseline: PerformanceBaseline): void {
    const manifest = this.getManifest(workspacePath);
    if (!manifest) return;
    manifest.latestBaseline = baseline;
    manifest.updatedAt = new Date().toISOString();
    this.saveManifest(manifest);
  }

  /**
   * Reconciles persisted manifest file records with actual repository truth on disk.
   * Never trusts stale memory over real filesystem state.
   */
  reconcileManifestWithDisk(manifest: ProjectManifest): ProjectManifest {
    const resolvedRoot = path.resolve(manifest.workspacePath);
    if (!fs.existsSync(resolvedRoot)) {
      return {
        ...manifest,
        workspacePath: resolvedRoot,
        changedFiles: [],
      };
    }

    const scanned: ProjectManifest['changedFiles'] = [];
    const walk = (dir: string): void => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          entry.name === 'node_modules' ||
          entry.name === 'dist' ||
          entry.name === 'dist-server' ||
          entry.name === '.git' ||
          entry.name === '.xaden-state'
        ) {
          continue;
        }
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const buf = fs.readFileSync(full);
          const stat = fs.statSync(full);
          const rel = path.relative(resolvedRoot, full).replace(/\\/g, '/');
          scanned.push({
            path: rel,
            sha256: crypto.createHash('sha256').update(buf).digest('hex'),
            size: stat.size,
            updatedAt: stat.mtime.toISOString(),
          });
        }
      }
    };

    walk(resolvedRoot);
    scanned.sort((a, b) => a.path.localeCompare(b.path));

    return {
      ...manifest,
      workspacePath: resolvedRoot,
      changedFiles: scanned,
      updatedAt: new Date().toISOString(),
    };
  }
}
