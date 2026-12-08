import type {
  ApprovalRequest,
  ExecutionMode,
  LiveTelemetrySnapshot,
  LogEntry,
  OrchestrationPlanSnapshot,
  PerformanceBaseline,
  ProjectManifest,
  RenderProfileId,
  SpecialistView,
  StructuredHandoff,
  VerificationReport,
} from '../types';

export interface ProjectInspectionData {
  workspacePath: string;
  exists: boolean;
  packageName?: string;
  dependencies: Record<string, string>;
  fileCount: number;
  files: string[];
  manifest: ProjectManifest | null;
}

export interface AdapterStatusEntry {
  id: 'agy-cli' | 'openai-compatible' | 'gemini-rest' | 'deterministic';
  available: boolean;
  label: string;
}

export interface ServerStateSnapshot {
  version: string;
  agyAvailable: boolean;
  adapters?: AdapterStatusEntry[];
  workspaceRoot: string;
  specialists: SpecialistView[];
  telemetry: LiveTelemetrySnapshot;
  activeRun: OrchestrationPlanSnapshot | null;
  runs: OrchestrationPlanSnapshot[];
  logs: LogEntry[];
  projectInspection: ProjectInspectionData;
}

export interface ClientEventHandlers {
  onState: (snapshot: ServerStateSnapshot) => void;
  onLog: (entry: LogEntry) => void;
  onRunUpdated: (run: OrchestrationPlanSnapshot) => void;
  onTelemetry: (telemetry: LiveTelemetrySnapshot) => void;
  onHandoff: (handoff: StructuredHandoff) => void;
  onApprovalRequired: (approval: ApprovalRequest) => void;
  onVerification: (report: VerificationReport) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class XadenClient {
  private eventSource: EventSource | null = null;
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  async fetchState(): Promise<ServerStateSnapshot> {
    const res = await fetch(`${this.baseUrl}/api/state`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ServerStateSnapshot;
  }

  connectEvents(handlers: ClientEventHandlers): () => void {
    if (typeof EventSource === 'undefined') {
      handlers.onConnectionChange(false);
      return () => {};
    }

    const es = new EventSource(`${this.baseUrl}/api/events`);
    this.eventSource = es;

    es.addEventListener('open', () => handlers.onConnectionChange(true));
    es.addEventListener('error', () => handlers.onConnectionChange(false));

    es.addEventListener('state', (e: MessageEvent<string>) => {
      handlers.onConnectionChange(true);
      handlers.onState(JSON.parse(e.data) as ServerStateSnapshot);
    });
    es.addEventListener('log', (e: MessageEvent<string>) => {
      handlers.onLog(JSON.parse(e.data) as LogEntry);
    });
    es.addEventListener('run-updated', (e: MessageEvent<string>) => {
      handlers.onRunUpdated(JSON.parse(e.data) as OrchestrationPlanSnapshot);
    });
    es.addEventListener('telemetry', (e: MessageEvent<string>) => {
      handlers.onTelemetry(JSON.parse(e.data) as LiveTelemetrySnapshot);
    });
    es.addEventListener('handoff', (e: MessageEvent<string>) => {
      handlers.onHandoff(JSON.parse(e.data) as StructuredHandoff);
    });
    es.addEventListener('approval-required', (e: MessageEvent<string>) => {
      handlers.onApprovalRequired(JSON.parse(e.data) as ApprovalRequest);
    });
    es.addEventListener('verification', (e: MessageEvent<string>) => {
      handlers.onVerification(JSON.parse(e.data) as VerificationReport);
    });

    return () => {
      es.close();
      if (this.eventSource === es) this.eventSource = null;
    };
  }

  async startRun(params: {
    prompt: string;
    targetProjectDir?: string;
    executionMode?: ExecutionMode;
    runBrowserVerification?: boolean;
    forceApprovalForWrite?: boolean;
  }): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson('/api/runs', params);
  }

  async pauseRun(runId: string): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson(`/api/runs/${encodeURIComponent(runId)}/pause`, {});
  }

  async resumeRun(runId: string): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson(`/api/runs/${encodeURIComponent(runId)}/resume`, {});
  }

  async cancelRun(runId: string): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson(`/api/runs/${encodeURIComponent(runId)}/cancel`, {});
  }

  async rollbackRun(runId: string, checkpointId: string): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson(`/api/runs/${encodeURIComponent(runId)}/rollback`, { checkpointId });
  }

  async createCheckpoint(runId: string, label: string): Promise<{ checkpoint: unknown }> {
    return await this.postJson(`/api/runs/${encodeURIComponent(runId)}/checkpoints`, { label });
  }

  async retryTask(runId: string, taskId: string): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson(
      `/api/runs/${encodeURIComponent(runId)}/tasks/${encodeURIComponent(taskId)}/retry`,
      {}
    );
  }

  async listDemos(): Promise<{ demos: Array<ProjectInspectionData & { id: string; relativeDir: string; hasDist: boolean }> }> {
    const res = await fetch(`${this.baseUrl}/api/demos`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as { demos: Array<ProjectInspectionData & { id: string; relativeDir: string; hasDist: boolean }> };
  }

  async getBenchmarks(): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}/api/benchmarks`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }

  async decideApproval(
    runId: string,
    approvalId: string,
    decision: 'approved' | 'rejected',
    note?: string
  ): Promise<{ run: OrchestrationPlanSnapshot }> {
    return await this.postJson(
      `/api/runs/${encodeURIComponent(runId)}/approvals/${encodeURIComponent(approvalId)}`,
      { decision, note }
    );
  }

  async verifyProject(params: {
    targetProjectDir?: string;
    runBrowserChecks?: boolean;
  }): Promise<{ report: VerificationReport; baseline: PerformanceBaseline }> {
    return await this.postJson('/api/projects/verify', params);
  }

  async inspectProject(dir?: string): Promise<ProjectInspectionData> {
    const qs = dir ? `?dir=${encodeURIComponent(dir)}` : '';
    const res = await fetch(`${this.baseUrl}/api/projects/inspect${qs}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ProjectInspectionData;
  }

  async setProfile(profile: RenderProfileId): Promise<void> {
    await this.postJson('/api/profile', { profile });
  }

  private async postJson<T>(url: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(json.error || `HTTP ${res.status}`);
    }
    return json;
  }
}
