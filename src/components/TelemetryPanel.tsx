import React, { useState } from 'react';
import { Activity, Layers, Terminal, Sparkles } from 'lucide-react';
import type { DeviceCapabilities, LiveTelemetrySnapshot, LogEntry } from '../types';

interface TelemetryPanelProps {
  telemetry: LiveTelemetrySnapshot;
  deviceCaps: DeviceCapabilities | null;
  logs: LogEntry[];
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = React.memo(({
  telemetry,
  deviceCaps,
  logs,
}) => {
  const [logFilter, setLogFilter] = useState<'all' | 'dispatch' | 'system'>('all');

  const filteredLogs = logs.filter((log) => {
    if (logFilter === 'dispatch') return log.level === 'dispatch' || log.level === 'success';
    if (logFilter === 'system') {
      return (
        log.source === 'SYSTEM' ||
        log.source === 'ORCHESTRATOR' ||
        log.source === 'SECURITY' ||
        log.source === 'VERIFIER'
      );
    }
    return true;
  });

  const hostMemPct =
    telemetry.hostMemUsedMb.value !== null &&
    telemetry.hostMemTotalMb.value !== null &&
    telemetry.hostMemTotalMb.value > 0
      ? Math.min(100, Math.round((telemetry.hostMemUsedMb.value / telemetry.hostMemTotalMb.value) * 100))
      : null;

  const cpuPct =
    telemetry.hostCpuLoadAvg1m.value !== null
      ? Math.min(100, Math.round((telemetry.hostCpuLoadAvg1m.value / Math.max(1, deviceCaps?.hardwareConcurrency.value ?? 4)) * 100))
      : null;

  const operatingLoopSteps = [
    { name: 'UNDERSTAND', phase: 'Intent & Tech Stack' },
    { name: 'DECOMPOSE', phase: 'Dependency DAG' },
    { name: 'ROUTE', phase: 'Specialist Dispatch' },
    { name: 'EXECUTE', phase: 'Parallel Execution' },
    { name: 'INTEGRATE', phase: 'Workspace Assembly' },
    { name: 'VERIFY', phase: 'Build / Browser QA' },
    { name: 'RECOVER', phase: 'Bounded Repair' },
  ];

  return (
    <aside className="telemetry-panel">
      {/* Section 1: Measured Hardware & Render Telemetry */}
      <div className="panel-section">
        <div className="section-header">
          <Activity size={16} className="cyan" />
          <span className="font-mono text-title">TELEMETRY // MEASURED METRICS</span>
        </div>

        <div className="resource-meters font-mono">
          <div className="meter-group">
            <div className="meter-info">
              <span>HOST CPU LOAD (1M)</span>
              <span className="cyan">
                {telemetry.hostCpuLoadAvg1m.value !== null
                  ? `${telemetry.hostCpuLoadAvg1m.value} (${cpuPct}%)`
                  : 'N/A (CLIENT)'}
              </span>
            </div>
            <div className="meter-bar">
              <div className="meter-fill cyan-fill" style={{ width: `${cpuPct ?? 0}%` }}></div>
            </div>
          </div>

          <div className="meter-group">
            <div className="meter-info">
              <span>HOST MEMORY</span>
              <span className="amber">
                {hostMemPct !== null
                  ? `${telemetry.hostMemUsedMb.value} / ${telemetry.hostMemTotalMb.value} MB`
                  : `${telemetry.processHeapUsedMb.value ?? 'N/A'} MB HEAP`}
              </span>
            </div>
            <div className="meter-bar">
              <div className="meter-fill amber-fill" style={{ width: `${hostMemPct ?? 12}%` }}></div>
            </div>
          </div>

          <div className="meter-group">
            <div className="meter-info">
              <span>3D RENDERER ({telemetry.activeProfile.toUpperCase()})</span>
              <span className="purple">
                {telemetry.fps.value !== null
                  ? `${telemetry.fps.value} FPS / ${telemetry.drawCalls.value ?? 0} DC`
                  : `WEBGL ${deviceCaps?.webgl2Supported ? '2' : deviceCaps?.webglSupported ? '1' : 'OFF'}`}
              </span>
            </div>
            <div className="meter-bar">
              <div
                className="meter-fill purple-fill"
                style={{
                  width: `${
                    telemetry.fps.value !== null
                      ? Math.min(100, Math.round((telemetry.fps.value / 60) * 100))
                      : 0
                  }%`,
                }}
              ></div>
            </div>
          </div>

          {deviceCaps && (
            <div className="text-[10px] text-slate-400 leading-relaxed">
              CORES: {deviceCaps.hardwareConcurrency.value ?? 'masked'} |
              MEM: {deviceCaps.deviceMemoryGb.value !== null ? `${deviceCaps.deviceMemoryGb.value}GB` : 'masked'} |
              WEBGPU: {deviceCaps.webgpuSupported ? 'YES' : 'FALLBACK'} |
              REC: {deviceCaps.recommendedProfile.toUpperCase()}
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Real Token Accounting & Context Economics */}
      <div className="panel-section context-econ-box font-mono">
        <div className="section-header">
          <Sparkles size={16} className="green" />
          <span className="text-title">CONTEXT ECONOMICS</span>
        </div>
        <div className="formula-container">
          <div className="formula-top">
            <span className="cyan">QUALITY</span> × <span className="purple">USEFULNESS</span> × <span className="green">VERIFIABILITY</span>
          </div>
          <div className="formula-divider"></div>
          <div className="formula-bottom">
            <span className="amber">TOKENS</span> × <span className="pink">LATENCY</span> × <span className="red">RESOURCE COST</span>
          </div>
        </div>
        <div className="econ-budget font-mono">
          <span>MEASURED TOKENS: {telemetry.tokensUsed.toLocaleString()} / {telemetry.tokenBudget.toLocaleString()}</span>
        </div>
      </div>

      {/* Section 3: Core Operating Loop */}
      <div className="panel-section">
        <div className="section-header">
          <Layers size={16} className="cyan" />
          <span className="font-mono text-title">CORE OPERATING LOOP</span>
        </div>
        <div className="loop-grid font-mono">
          {operatingLoopSteps.map((step, idx) => (
            <div key={step.name} className="loop-step-card">
              <span className="step-num">{idx + 1}</span>
              <div className="step-content">
                <span className="step-name cyan">{step.name}</span>
                <span className="step-desc">{step.phase}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Section 4: Real Event Stream */}
      <div className="panel-section logs-section">
        <div className="section-header justify-between">
          <div className="flex items-center gap-2">
            <Terminal size={16} className="green" />
            <span className="font-mono text-title">SYNAPSE TELEMETRY LOGS</span>
          </div>
          <div className="log-filters font-mono">
            <button
              className={`filter-btn ${logFilter === 'all' ? 'active' : ''}`}
              onClick={() => setLogFilter('all')}
            >
              ALL
            </button>
            <button
              className={`filter-btn ${logFilter === 'dispatch' ? 'active' : ''}`}
              onClick={() => setLogFilter('dispatch')}
            >
              DISPATCH
            </button>
            <button
              className={`filter-btn ${logFilter === 'system' ? 'active' : ''}`}
              onClick={() => setLogFilter('system')}
            >
              SYS
            </button>
          </div>
        </div>

        <div className="logs-container font-mono">
          {filteredLogs.map((log) => (
            <div key={log.id} className={`log-row ${log.level}`}>
              <span className="log-time">[{log.timestamp}]</span>
              <span className={`log-source source-${log.source}`}>
                [{log.source.toUpperCase()}]
              </span>
              <span className="log-msg">{log.message}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
});
