import React from 'react';
import { CheckCircle2, XCircle, FolderGit2, Gauge, ShieldCheck, FileCode2, Cpu } from 'lucide-react';
import type { AdapterStatusEntry, ProjectInspectionData } from '../services/xadenClient';
import type { OrchestrationPlanSnapshot } from '../types';

interface ProjectDeliveryViewProps {
  run: OrchestrationPlanSnapshot | null;
  inspection: ProjectInspectionData | null;
  adapters?: AdapterStatusEntry[];
  serverConnected: boolean;
  onRunVerification: (targetDir?: string) => void;
}

export const ProjectDeliveryView: React.FC<ProjectDeliveryViewProps> = ({
  run,
  inspection,
  adapters,
  serverConnected,
  onRunVerification,
}) => {
  const manifest = inspection?.manifest ?? null;
  const verification = run?.verificationReport ?? manifest?.latestVerification ?? null;
  const baseline = run?.performanceBaseline ?? manifest?.latestBaseline ?? null;
  const techStack = run?.techStack ?? manifest?.techStack ?? null;

  return (
    <div className="subview-container font-mono" data-testid="project-delivery-view">
      <div className="subview-header">
        <div>
          <div className="subview-title">PROJECT INSPECTOR & DELIVERY GATE</div>
          <div className="subview-subtitle">
            WORKSPACE:{' '}
            {(inspection?.workspacePath ?? run?.targetProjectPath ?? 'Local workspace').replace(
              /^\/(?:home|Users)\/[^/]+/,
              '~'
            )}
          </div>
        </div>
        {serverConnected && (
          <button
            type="button"
            className="hud-btn primary"
            onClick={() => onRunVerification(inspection?.workspacePath)}
          >
            <ShieldCheck size={14} />
            <span>VERIFY TARGET</span>
          </button>
        )}
      </div>

      <div className="delivery-grid">
        {/* Technology Selection Card */}
        <section className="panel-section">
          <div className="section-header">
            <FolderGit2 size={15} className="cyan" />
            <span className="text-title">ARCHITECTURE & TECH STACK</span>
          </div>
          {techStack ? (
            <div className="kv-list">
              <div className="kv-row"><span>Render Engine</span><span className="cyan">{techStack.renderingEngine}</span></div>
              <div className="kv-row"><span>GPU Path</span><span>{techStack.renderingBackend}</span></div>
              <div className="kv-row"><span>Physics</span><span>{techStack.physicsEngine}</span></div>
              <div className="kv-row"><span>Backend</span><span>{techStack.backendTechnology}</span></div>
              <div className="kv-row"><span>Dependencies</span><span>{techStack.minimalDependencies.join(', ')}</span></div>
              {techStack.rationale.map((r, i) => (
                <div key={i} className="text-[11px] text-slate-300 mt-1">• {r}</div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400">
              {inspection?.packageName ? `Package: ${inspection.packageName}` : 'No stack decision recorded yet.'}
            </div>
          )}
        </section>

        {/* Performance Baseline Card */}
        <section className="panel-section">
          <div className="section-header">
            <Gauge size={15} className="green" />
            <span className="text-title">MEASURED PERFORMANCE TELEMETRY</span>
          </div>
          {baseline ? (
            <div className="kv-list">
              <div className="kv-row">
                <span>Initial JS</span>
                <span className="cyan">
                  {baseline.initialJsBytes.value !== null
                    ? `${(baseline.initialJsBytes.value / 1024).toFixed(1)} KB (${baseline.initialJsBytes.status})`
                    : 'unavailable'}
                </span>
              </div>
              <div className="kv-row">
                <span>Total JS</span>
                <span>
                  {baseline.totalJsBytes.value !== null
                    ? `${(baseline.totalJsBytes.value / 1024).toFixed(1)} KB`
                    : 'unavailable'}
                </span>
              </div>
              <div className="kv-row">
                <span>Build Duration</span>
                <span>
                  {baseline.buildDurationMs.value !== null ? `${baseline.buildDurationMs.value} ms` : 'unavailable'}
                </span>
              </div>
              <div className="kv-row">
                <span>Browser FPS</span>
                <span className="green">
                  {baseline.browserAvgFps.value !== null ? `${baseline.browserAvgFps.value} FPS` : 'unavailable'}
                </span>
              </div>
              {baseline.oversizedChunks.length > 0 && (
                <div className="text-[11px] amber mt-1">
                  Chunks &gt;500KB: {baseline.oversizedChunks.join(', ')}
                </div>
              )}
              {baseline.recommendations.map((rec, i) => (
                <div key={i} className="text-[11px] text-slate-300 mt-1">› {rec}</div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400">Run verification or benchmark to record measured dist/ and FPS telemetry.</div>
          )}
        </section>

        {/* Verification Evidence Card */}
        <section className="panel-section">
          <div className="section-header">
            <ShieldCheck size={15} className={verification?.passed ? 'green' : 'amber'} />
            <span className="text-title">
              VERIFICATION EVIDENCE {verification ? (verification.passed ? '[PASSED]' : '[FAILED]') : '[NOT RUN]'}
            </span>
          </div>
          {verification ? (
            <div className="kv-list">
              {verification.checks.map((chk, idx) => (
                <div key={idx} className="verify-check-row">
                  <div className="flex items-center gap-2">
                    {chk.passed ? <CheckCircle2 size={13} className="green" /> : <XCircle size={13} className="red" />}
                    <span>{chk.name}</span>
                  </div>
                  <span className="text-slate-400">{chk.durationMs}ms</span>
                </div>
              ))}
              {verification.unresolvedFailures.length > 0 && (
                <div className="text-[11px] red mt-1">
                  Unresolved: {verification.unresolvedFailures.join(' | ')}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-400">No verification report recorded yet.</div>
          )}
        </section>

        {/* Project Files Card */}
        <section className="panel-section">
          <div className="section-header">
            <FileCode2 size={15} className="purple" />
            <span className="text-title">DISK FILES ({inspection?.fileCount ?? 0})</span>
          </div>
          <div className="file-tree-list">
            {(inspection?.files ?? []).slice(0, 45).map((file) => (
              <div key={file} className="file-tree-item">{file}</div>
            ))}
          </div>
        </section>

        {/* Model Adapters & Platform Boundaries Card */}
        <section className="panel-section">
          <div className="section-header">
            <Cpu size={15} className="cyan" />
            <span className="text-title">MODEL ADAPTERS & BOUNDARIES</span>
          </div>
          <div className="kv-list">
            {(adapters ?? []).map((a) => (
              <div key={a.id} className="kv-row">
                <span>{a.label}</span>
                <span className={a.available ? 'green' : 'amber'}>
                  {a.available ? 'READY' : 'UNCONFIGURED'}
                </span>
              </div>
            ))}
            <div className="text-[11px] text-slate-300 mt-1">
              • Supported runtime engines: Three.js & React Three Fiber (Babylon.js/PlayCanvas registered as descriptors).
            </div>
            <div className="text-[11px] text-slate-300">
              • Headless Chromium/Firefox metrics represent software-rasterized CI telemetry unless run on physical GPU hardware.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
