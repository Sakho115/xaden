import React from 'react';
import {
  Cpu,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Terminal,
  X,
  Pause,
  Play,
  Square,
  AlertTriangle,
} from 'lucide-react';
import { SPECIALISTS } from '../data/specialists';
import type { LogEntry, OrchestrationPlanSnapshot } from '../types';

interface ExecutionModalProps {
  isOpen: boolean;
  run: OrchestrationPlanSnapshot | null;
  serverConnected: boolean;
  logs: LogEntry[];
  onClose: () => void;
  onPauseRun: (runId: string) => void;
  onResumeRun: (runId: string) => void;
  onCancelRun: (runId: string) => void;
  onDecideApproval: (runId: string, approvalId: string, decision: 'approved' | 'rejected') => void;
}

export const ExecutionModal: React.FC<ExecutionModalProps> = ({
  isOpen,
  run,
  serverConnected,
  logs,
  onClose,
  onPauseRun,
  onResumeRun,
  onCancelRun,
  onDecideApproval,
}) => {
  if (!isOpen || !run) return null;

  const activeTask =
    run.tasks.find((t) => t.status === 'running') ??
    run.tasks.find((t) => t.status === 'awaiting_approval') ??
    run.tasks.find((t) => t.status === 'failed') ??
    run.tasks[run.tasks.length - 1];

  const activeSpec =
    (activeTask && SPECIALISTS[activeTask.assignedAgent]) || SPECIALISTS.xaden;
  const runLogs = logs.filter((l) => !l.runId || l.runId === run.runId).slice(0, 20);
  const pendingApprovals = run.approvals.filter((a) => a.status === 'pending');

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Xaden Execution Pipeline">
      <div className="modal-card font-mono">
        {/* Modal Header */}
        <div className="modal-header">
          <div className="modal-title flex items-center gap-2">
            <Cpu className="cyan" size={20} />
            <span>XADEN // LIVE DAG EXECUTION ({run.status.toUpperCase()})</span>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close execution inspector">
            <X size={18} />
          </button>
        </div>

        {/* User Prompt Banner */}
        <div className="modal-prompt-box">
          <span className="prompt-label">
            DIRECTIVE ({run.analysis.domain.toUpperCase()} / {run.techStack.renderingEngine.toUpperCase()}):
          </span>
          <p className="prompt-text">"{run.prompt}"</p>
          <div className="text-[11px] text-slate-400 mt-1">
            TARGET: {run.targetProjectPath} | TOKENS: {run.totalTokensUsed.toLocaleString()} | DURATION: {run.totalDurationMs}ms
          </div>
        </div>

        {!serverConnected && (
          <div className="notice-banner amber-border">
            <AlertTriangle size={14} className="amber" />
            <span>
              Backend server offline — displaying decomposed DAG plan only. Run `npm run server` to execute real specialist agents and verification.
            </span>
          </div>
        )}

        {/* Task Graph Stepper */}
        <div className="stepper-bar">
          {run.tasks.map((task, idx) => {
            const isCompleted = task.status === 'completed';
            const isCurrent = task.status === 'running' || task.status === 'awaiting_approval';
            const isFailed = task.status === 'failed' || task.status === 'blocked';
            return (
              <div
                key={task.id}
                className={`step-item ${isCompleted ? 'completed' : ''} ${isCurrent ? 'active' : ''}`}
                style={isFailed ? { color: '#ef4444', opacity: 1 } : undefined}
              >
                <div className="step-circle">
                  {isCompleted ? <CheckCircle2 size={14} /> : idx + 1}
                </div>
                <span className="step-phase-name">{task.assignedAgent.toUpperCase()}</span>
              </div>
            );
          })}
        </div>

        {/* Active Task Details */}
        {activeTask && (
          <div
            className="step-detail-card"
            style={{
              borderColor: activeSpec.color,
              boxShadow: `0 0 20px ${activeSpec.glowColor}`,
            }}
          >
            <div className="card-top">
              <span
                className="phase-badge"
                style={{
                  backgroundColor: `${activeSpec.color}22`,
                  color: activeSpec.color,
                  borderColor: activeSpec.color,
                }}
              >
                {activeTask.title.toUpperCase()} [{activeTask.status.toUpperCase()}]
              </span>
              <span className="active-agent-tag" style={{ color: activeSpec.color }}>
                OWNER: {activeSpec.name} ({activeTask.executionEngine ?? 'pending'})
              </span>
            </div>
            <p className="step-details-text">{activeTask.outputSummary || activeTask.objective}</p>
            {activeTask.error && (
              <div className="text-xs red mt-1">ERROR: {activeTask.error}</div>
            )}
          </div>
        )}

        {/* Human Approvals */}
        {pendingApprovals.map((apr) => (
          <div key={apr.id} className="approval-card">
            <div className="approval-info">
              <div className="flex items-center gap-2 amber">
                <ShieldAlert size={15} />
                <span>APPROVAL REQUIRED [{apr.riskLevel}]: {apr.action}</span>
              </div>
              <div className="text-xs text-slate-400">{apr.reason}</div>
            </div>
            {serverConnected && (
              <div className="flex gap-2">
                <button className="hud-btn primary" onClick={() => onDecideApproval(run.runId, apr.id, 'approved')}>
                  APPROVE
                </button>
                <button className="hud-btn" onClick={() => onDecideApproval(run.runId, apr.id, 'rejected')}>
                  REJECT
                </button>
              </div>
            )}
          </div>
        ))}

        {/* Live Telemetry Feed */}
        <div className="modal-logs font-mono">
          <div className="logs-header flex items-center gap-2 mb-1">
            <Terminal size={14} className="green" />
            <span>EXECUTION LOG STREAM:</span>
          </div>
          <div className="logs-body">
            {runLogs.map((lg) => (
              <div key={lg.id} className={`log-line font-mono ${lg.level}`}>
                [{lg.timestamp}] [{lg.source.toUpperCase()}] {lg.message}
              </div>
            ))}
          </div>
        </div>

        {/* Real Verification Evidence Banner */}
        {run.verificationReport && (
          <div
            className={`quality-gate-banner ${
              run.verificationReport.passed ? 'green-border' : 'amber-border'
            }`}
          >
            <div className={`flex items-center gap-2 ${run.verificationReport.passed ? 'green' : 'amber'}`}>
              <ShieldCheck size={20} />
              <span className="font-bold">
                VERIFICATION GATE: {run.verificationReport.passed ? 'VERIFIED & PASSED' : 'FAILED / UNRESOLVED'}
              </span>
            </div>
            <div className="gate-metrics grid grid-cols-3 gap-2 mt-2 text-xs">
              <div>
                CHECKS: <span className="cyan">
                  {run.verificationReport.checks.filter((c) => c.passed).length} / {run.verificationReport.checks.length}
                </span>
              </div>
              <div>
                RECOVERY PASSES: <span className="purple">{run.verificationReport.recoveryAttempts}</span>
              </div>
              <div>
                TOKENS: <span className="green">{run.totalTokensUsed.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}

        {/* Modal Actions */}
        <div className="modal-actions gap-2">
          {serverConnected && run.status === 'running' && (
            <button className="hud-btn" onClick={() => onPauseRun(run.runId)}>
              <Pause size={13} />
              <span>PAUSE</span>
            </button>
          )}
          {serverConnected && (run.status === 'paused' || run.status === 'failed') && (
            <button className="hud-btn primary" onClick={() => onResumeRun(run.runId)}>
              <Play size={13} />
              <span>RESUME</span>
            </button>
          )}
          {serverConnected && (run.status === 'running' || run.status === 'paused' || run.status === 'awaiting_approval') && (
            <button className="hud-btn" onClick={() => onCancelRun(run.runId)}>
              <Square size={13} />
              <span>CANCEL</span>
            </button>
          )}
          <button className="hud-btn primary font-mono" onClick={onClose}>
            CLOSE INSPECTOR
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExecutionModal;
