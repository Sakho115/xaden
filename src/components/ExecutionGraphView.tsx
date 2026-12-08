import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Play,
  Pause,
  Square,
  RotateCcw,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import { DagEngine } from '../core/dag';
import { SPECIALISTS } from '../data/specialists';
import type { OrchestrationPlanSnapshot, TaskStatus } from '../types';

interface ExecutionGraphViewProps {
  run: OrchestrationPlanSnapshot | null;
  serverConnected: boolean;
  onPauseRun: (runId: string) => void;
  onResumeRun: (runId: string) => void;
  onCancelRun: (runId: string) => void;
  onRollbackRun: (runId: string, checkpointId: string) => void;
  onCreateCheckpoint?: (runId: string) => void;
  onRetryTask?: (runId: string, taskId: string) => void;
  onDecideApproval: (runId: string, approvalId: string, decision: 'approved' | 'rejected') => void;
}

const STATUS_COLORS: Record<TaskStatus, string> = {
  pending: '#64748b',
  queued: '#38bdf8',
  running: '#00f3ff',
  blocked: '#f59e0b',
  completed: '#10b981',
  failed: '#ef4444',
  cancelled: '#94a3b8',
  awaiting_approval: '#f59e0b',
};

export const ExecutionGraphView: React.FC<ExecutionGraphViewProps> = ({
  run,
  serverConnected,
  onPauseRun,
  onResumeRun,
  onCancelRun,
  onRollbackRun,
  onCreateCheckpoint,
  onRetryTask,
  onDecideApproval,
}) => {
  if (!run) {
    return (
      <div className="subview-container font-mono">
        <div className="subview-empty">
          <Clock size={28} className="cyan" />
          <h3>NO ACTIVE EXECUTION DAG</h3>
          <p>
            Submit a directive in the command bar below to decompose requirements into a real specialist DAG,
            select technologies, and verify the deliverable.
          </p>
        </div>
      </div>
    );
  }

  const dag = DagEngine.validate(run.tasks);
  const taskMap = new Map(run.tasks.map((t) => [t.id, t]));
  const pendingApprovals = run.approvals.filter((a) => a.status === 'pending');
  const latestCheckpoint = run.checkpoints[run.checkpoints.length - 1];

  return (
    <div className="subview-container font-mono" data-testid="dag-graph-view">
      <div className="subview-header">
        <div>
          <div className="subview-title">EXECUTION DAG // {run.runId}</div>
          <div className="subview-subtitle">
            STATUS: <span className="cyan">{run.status.toUpperCase()}</span> | MODE: {run.executionMode.toUpperCase()} | DOMAIN: {run.analysis.domain} | TOKENS: {run.totalTokensUsed.toLocaleString()}
          </div>
        </div>

        <div className="subview-actions">
          {serverConnected && run.status === 'running' && (
            <button type="button" className="hud-btn" onClick={() => onPauseRun(run.runId)}>
              <Pause size={13} />
              <span>PAUSE</span>
            </button>
          )}
          {serverConnected && (run.status === 'paused' || run.status === 'failed') && (
            <button type="button" className="hud-btn primary" onClick={() => onResumeRun(run.runId)}>
              <Play size={13} />
              <span>RESUME</span>
            </button>
          )}
          {serverConnected && (run.status === 'running' || run.status === 'paused' || run.status === 'awaiting_approval') && (
            <button type="button" className="hud-btn" onClick={() => onCancelRun(run.runId)}>
              <Square size={13} />
              <span>CANCEL</span>
            </button>
          )}
          {serverConnected && onCreateCheckpoint && (
            <button
              type="button"
              className="hud-btn"
              onClick={() => onCreateCheckpoint(run.runId)}
              title="Snapshot current workspace and DAG run state"
            >
              <span>CHECKPOINT</span>
            </button>
          )}
          {serverConnected && latestCheckpoint && (
            <button
              type="button"
              className="hud-btn"
              onClick={() => onRollbackRun(run.runId, latestCheckpoint.checkpointId)}
              title={`Rollback to ${latestCheckpoint.label}`}
            >
              <RotateCcw size={13} />
              <span>ROLLBACK</span>
            </button>
          )}
        </div>
      </div>

      {!serverConnected && (
        <div className="notice-banner amber-border">
          <AlertTriangle size={14} className="amber" />
          <span>Standalone browser mode: showing decomposed plan preview. Start Xaden server (`npm run server`) for live execution.</span>
        </div>
      )}

      {pendingApprovals.length > 0 && (
        <div className="approval-stack" data-testid="approval-gate-panel">
          {pendingApprovals.map((apr) => (
            <div key={apr.id} className="approval-card">
              <div className="approval-info">
                <div className="flex items-center gap-2">
                  <ShieldAlert size={16} className="amber" />
                  <span className="amber font-bold">APPROVAL REQUIRED [{apr.riskLevel}]</span>
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  {apr.action} ({apr.agentId.toUpperCase()}) — {apr.reason}
                </div>
                <div className="text-[11px] text-slate-400">
                  Targets: {apr.targetPaths.join(', ') || 'workspace'}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="hud-btn primary"
                  onClick={() => onDecideApproval(run.runId, apr.id, 'approved')}
                >
                  APPROVE
                </button>
                <button
                  type="button"
                  className="hud-btn"
                  onClick={() => onDecideApproval(run.runId, apr.id, 'rejected')}
                >
                  REJECT
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Topological Batches */}
      <div className="dag-batches">
        {dag.batches.map((batch, batchIdx) => (
          <div key={`batch-${batchIdx}`} className="dag-batch-col">
            <div className="dag-batch-label">STAGE {batchIdx + 1}</div>
            <div className="dag-batch-nodes">
              {batch.map((taskId) => {
                const task = taskMap.get(taskId);
                if (!task) return null;
                const spec = SPECIALISTS[task.assignedAgent];
                const color = STATUS_COLORS[task.status];
                return (
                  <div key={task.id} className="dag-node-card" style={{ borderLeftColor: color }}>
                    <div className="dag-node-top">
                      <span style={{ color: spec?.color ?? '#00f3ff', fontWeight: 700 }}>
                        {spec?.name ?? task.assignedAgent.toUpperCase()}
                      </span>
                      <span className="dag-status-pill" style={{ color, borderColor: color }}>
                        {task.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="dag-node-title">{task.title}</div>
                    <div className="dag-node-meta">
                      <span>{task.executionEngine ?? 'pending'}</span>
                      <span>{task.workKind ?? 'impl'}</span>
                      {task.advisoryOnly !== undefined && (
                        <span>{task.advisoryOnly ? 'ADVISORY' : 'WRITTEN'}</span>
                      )}
                      {task.durationMs !== undefined && <span>{task.durationMs}ms</span>}
                      {task.tokensUsed ? <span>{task.tokensUsed} tok</span> : null}
                    </div>
                    {task.dependsOn.length > 0 && (
                      <div className="dag-node-deps">
                        <ArrowRight size={10} /> deps: {task.dependsOn.join(', ')}
                      </div>
                    )}
                    {task.error && <div className="dag-node-err">{task.error}</div>}
                    {serverConnected &&
                      onRetryTask &&
                      (task.status === 'failed' || task.status === 'blocked') && (
                        <button
                          type="button"
                          className="hud-btn mt-2"
                          onClick={() => onRetryTask(run.runId, task.id)}
                        >
                          <RotateCcw size={11} />
                          <span>RETRY TASK</span>
                        </button>
                      )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Structured Handoffs */}
      {run.handoffs.length > 0 && (
        <div className="handoff-section">
          <div className="section-tag">STRUCTURED SPECIALIST HANDOFFS ({run.handoffs.length})</div>
          <div className="handoff-list">
            {run.handoffs.map((h) => (
              <div key={h.handoffId} className="handoff-card">
                <div className="handoff-top">
                  <span className="cyan">
                    {h.fromAgent.toUpperCase()} → {h.toAgent.toUpperCase()} ({h.taskId})
                  </span>
                  <span className={h.status === 'complete' ? 'green' : 'amber'}>
                    {h.status.toUpperCase()}
                  </span>
                </div>
                {h.findings.slice(0, 2).map((f, i) => (
                  <div key={i} className="handoff-line">
                    <CheckCircle2 size={11} className="green" /> {f}
                  </div>
                ))}
                {h.changes.length > 0 && (
                  <div className="handoff-files">Files: {h.changes.slice(0, 6).join(', ')}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
