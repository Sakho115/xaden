import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import { HeaderHUD } from './components/HeaderHUD';
import { TelemetryPanel } from './components/TelemetryPanel';
import { SpecialistInspector } from './components/SpecialistInspector';
import { CommandBar } from './components/CommandBar';
import { NeuralSceneFallback } from './components/NeuralSceneFallback';
import { CanvasErrorBoundary } from './components/CanvasErrorBoundary';
import { ExecutionGraphView } from './components/ExecutionGraphView';
import { ProjectDeliveryView } from './components/ProjectDeliveryView';
import { buildOrchestrationPlan } from './core/planner';
import { detectDeviceCapabilities } from './engine3d/capabilities';
import { XadenClient, type AdapterStatusEntry, type ProjectInspectionData } from './services/xadenClient';
import {
  SPECIALISTS,
  SPECIALIST_ORDER,
  buildDefaultSpecialistViews,
} from './data/specialists';
import type {
  DeviceCapabilities,
  ExecutionMode,
  LiveTelemetrySnapshot,
  LogEntry,
  OrchestrationPlanSnapshot,
  RenderProfileId,
  SpecialistId,
  SpecialistView,
} from './types';
import './index.css';

// Deferred Dynamic Imports for heavy 3D viewports & live inspector modal
const LazyNeuralScene = lazy(() => import('./components/NeuralScene'));
const LazyAdaptiveStudioView = lazy(() => import('./components/AdaptiveStudioView'));
const ExecutionModal = lazy(() => import('./components/ExecutionModal'));

type ViewportTab = 'core' | 'dag' | 'delivery' | 'studio';

const generateUniqueId = () => `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

const INITIAL_TELEMETRY: LiveTelemetrySnapshot = {
  timestamp: new Date().toISOString(),
  serverConnected: false,
  executionMode: 'auto',
  hostCpuLoadAvg1m: { value: null, status: 'unavailable', source: 'client-only' },
  hostMemUsedMb: { value: null, status: 'unavailable', source: 'client-only' },
  hostMemTotalMb: { value: null, status: 'unavailable', source: 'client-only' },
  processHeapUsedMb: { value: null, status: 'unavailable', source: 'client-only' },
  activeAgentsCount: 0,
  totalSpecialists: 6,
  tokensUsed: 0,
  tokenBudget: 250000,
  fps: { value: null, status: 'unavailable', source: 'awaiting-3d' },
  frameTimeP95Ms: { value: null, status: 'unavailable', source: 'awaiting-3d' },
  drawCalls: { value: null, status: 'unavailable', source: 'awaiting-3d' },
  triangles: { value: null, status: 'unavailable', source: 'awaiting-3d' },
  activeProfile: 'high',
  webglBackend: 'webgl2',
};

export function App() {
  const client = useMemo(() => new XadenClient(), []);
  const [activeTab, setActiveTab] = useState<ViewportTab>('core');
  const [is3DActive, setIs3DActive] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<SpecialistId>('xaden');
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [autoRotate, setAutoRotate] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : true
  );
  const [performanceTier, setPerformanceTier] = useState<'HIGH' | 'ECO'>('HIGH');
  const [activeProfile, setActiveProfile] = useState<RenderProfileId>('high');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('auto');
  const [activePulseNode, setActivePulseNode] = useState<SpecialistId | null>(null);

  const [specialists, setSpecialists] = useState<Record<string, SpecialistView>>(
    () => buildDefaultSpecialistViews()
  );
  const [telemetry, setTelemetry] = useState<LiveTelemetrySnapshot>(INITIAL_TELEMETRY);
  const [deviceCaps, setDeviceCaps] = useState<DeviceCapabilities | null>(null);
  const [activeRun, setActiveRun] = useState<OrchestrationPlanSnapshot | null>(null);
  const [inspection, setInspection] = useState<ProjectInspectionData | null>(null);
  const [adapters, setAdapters] = useState<AdapterStatusEntry[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'log-init',
      timestamp: new Date().toISOString().substring(11, 19),
      source: 'ORCHESTRATOR',
      message: 'Xaden Neural Core v2.6 initialized. Probing device capabilities & backend...',
      level: 'info',
    },
  ]);

  const appendLog = useCallback(
    (source: LogEntry['source'], message: string, level: LogEntry['level'] = 'info') => {
      setLogs((prev) => [
        {
          id: generateUniqueId(),
          timestamp: new Date().toISOString().substring(11, 19),
          source,
          message,
          level,
        },
        ...prev.slice(0, 80),
      ]);
    },
    []
  );

  // Detect browser/GPU capabilities
  useEffect(() => {
    void detectDeviceCapabilities().then((caps) => {
      setDeviceCaps(caps);
      setActiveProfile(caps.recommendedProfile);
      setTelemetry((prev) => ({
        ...prev,
        activeProfile: caps.recommendedProfile,
        webglBackend: caps.webgpuSupported
          ? 'webgpu'
          : caps.webgl2Supported
            ? 'webgl2'
            : caps.webglSupported
              ? 'webgl1'
              : 'unavailable',
      }));
    });
  }, []);

  // Connect to live Xaden Control Server SSE stream
  useEffect(() => {
    const disconnect = client.connectEvents({
      onConnectionChange: (connected) => {
        setTelemetry((prev) => ({ ...prev, serverConnected: connected }));
      },
      onState: (snap) => {
        const specMap = buildDefaultSpecialistViews();
        for (const s of snap.specialists) {
          specMap[s.id] = s;
        }
        setSpecialists(specMap);
        setTelemetry((prev) => ({
          ...snap.telemetry,
          fps: prev.fps.status === 'measured' ? prev.fps : snap.telemetry.fps,
          drawCalls: prev.drawCalls.status === 'measured' ? prev.drawCalls : snap.telemetry.drawCalls,
          triangles: prev.triangles.status === 'measured' ? prev.triangles : snap.telemetry.triangles,
          serverConnected: true,
        }));
        if (snap.activeRun) setActiveRun(snap.activeRun);
        if (snap.logs.length > 0) setLogs(snap.logs);
        if (snap.projectInspection) setInspection(snap.projectInspection);
        if (snap.adapters) setAdapters(snap.adapters);
      },
      onLog: (entry) => {
        setLogs((prev) => [entry, ...prev.slice(0, 80)]);
      },
      onRunUpdated: (run) => {
        setActiveRun(run);
        const working = run.tasks.find((t) => t.status === 'running');
        setActivePulseNode(working ? working.assignedAgent : null);
        void client.fetchState().then((snap) => {
          const specMap = buildDefaultSpecialistViews();
          for (const s of snap.specialists) specMap[s.id] = s;
          setSpecialists(specMap);
          setInspection(snap.projectInspection);
        }).catch(() => {});
      },
      onTelemetry: (nextTel) => {
        setTelemetry((prev) => ({
          ...nextTel,
          fps: prev.fps.status === 'measured' ? prev.fps : nextTel.fps,
          drawCalls: prev.drawCalls.status === 'measured' ? prev.drawCalls : nextTel.drawCalls,
          triangles: prev.triangles.status === 'measured' ? prev.triangles : nextTel.triangles,
        }));
      },
      onHandoff: () => {},
      onApprovalRequired: () => {
        setIsModalOpen(true);
      },
      onVerification: () => {},
    });

    return () => disconnect();
  }, [client]);

  // Sync prefers-reduced-motion changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMq = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) setAutoRotate(false);
    };
    mq.addEventListener('change', handleMq);
    return () => mq.removeEventListener('change', handleMq);
  }, []);

  const handleActivate3D = useCallback(() => {
    setIs3DActive(true);
    appendLog('ORCHESTRATOR', 'Deferred 3D Synapse Matrix chunk activated.', 'dispatch');
  }, [appendLog]);

  const handleSelectNode = useCallback(
    (id: SpecialistId) => {
      setSelectedId(id);
      setActivePulseNode(id);
      if (activeTab === 'core' && !is3DActive) {
        handleActivate3D();
      }
      const spec = specialists[id] ?? SPECIALISTS[id];
      if (spec) {
        appendLog(id, `Selected specialist node -> ${spec.name} (${spec.title})`, 'dispatch');
      }
    },
    [activeTab, is3DActive, handleActivate3D, specialists, appendLog]
  );

  // Keyboard shortcuts 1-7 mapped to SPECIALIST_ORDER
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (isModalOpen) return;

      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }

      const idx = Number(e.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < SPECIALIST_ORDER.length) {
        const nodeId = SPECIALIST_ORDER[idx];
        if (nodeId) handleSelectNode(nodeId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, handleSelectNode]);

  const handleExecuteDirective = useCallback(
    async (prompt: string, targetNode?: SpecialistId, targetDir?: string) => {
      const node = targetNode || selectedId;
      setActivePulseNode(node);

      if (telemetry.serverConnected) {
        try {
          const res = await client.startRun({
            prompt,
            targetProjectDir: targetDir,
            executionMode,
            runBrowserVerification: true,
          });
          setActiveRun(res.run);
          setIsModalOpen(true);
          return;
        } catch (err) {
          appendLog('ORCHESTRATOR', `Run dispatch error: ${(err as Error).message}`, 'error');
        }
      }

      // Offline standalone fallback: construct transparent local DAG preview without claiming server execution
      const previewPlan = buildOrchestrationPlan({
        runId: `preview-${Date.now()}`,
        prompt,
        workspacePath: 'browser-preview',
        targetProjectPath: targetDir || 'generated-apps/preview',
        executionMode,
      });
      setActiveRun(previewPlan);
      setActiveTab('dag');
      setIsModalOpen(true);
      appendLog(
        'ORCHESTRATOR',
        `Constructed local DAG preview (${previewPlan.tasks.length} tasks). Connect Xaden server to execute.`,
        'warning'
      );
    },
    [selectedId, telemetry.serverConnected, client, executionMode, appendLog]
  );

  const handleTriggerFullDiagnostic = useCallback(async () => {
    if (telemetry.serverConnected) {
      appendLog('ronan', 'Triggering real workspace diagnostic verification...', 'dispatch');
      setActiveTab('delivery');
      try {
        const res = await client.verifyProject({ runBrowserChecks: true });
        setInspection((prev) =>
          prev && prev.manifest
            ? {
                ...prev,
                manifest: {
                  ...prev.manifest,
                  latestVerification: res.report,
                  latestBaseline: res.baseline,
                },
              }
            : prev
        );
        setActiveRun((prev) =>
          prev
            ? { ...prev, verificationReport: res.report, performanceBaseline: res.baseline }
            : prev
        );
      } catch (err) {
        appendLog('ronan', `Diagnostic failed: ${(err as Error).message}`, 'error');
      }
      return;
    }

    appendLog(
      'ronan',
      `Client-only capability check: WebGL2=${deviceCaps?.webgl2Supported ?? 'unknown'}, WebGPU=${deviceCaps?.webgpuSupported ?? false}, Profile=${activeProfile}`,
      'info'
    );
    setActiveTab('delivery');
  }, [telemetry.serverConnected, client, appendLog, deviceCaps, activeProfile]);

  const handleSelectProfile = useCallback(
    (profile: RenderProfileId) => {
      setActiveProfile(profile);
      setTelemetry((prev) => ({ ...prev, activeProfile: profile }));
      if (profile === 'low' || profile === 'performance') {
        setPerformanceTier('ECO');
        setAutoRotate(false);
      } else {
        setPerformanceTier('HIGH');
      }
      if (telemetry.serverConnected) {
        void client.setProfile(profile).catch(() => {});
      }
      appendLog('damon', `Adaptive graphics profile switched to ${profile.toUpperCase()}.`, 'info');
    },
    [telemetry.serverConnected, client, appendLog]
  );

  const handleTogglePerformanceTier = useCallback(() => {
    setPerformanceTier((prev) => {
      const next = prev === 'HIGH' ? 'ECO' : 'HIGH';
      if (next === 'ECO') setAutoRotate(false);
      appendLog('damon', `UI interface tier switched to ${next}.`, 'info');
      return next;
    });
  }, [appendLog]);

  const handleRenderTelemetry = useCallback(
    (metrics: { fps: number; drawCalls: number; triangles: number }) => {
      setTelemetry((prev) => ({
        ...prev,
        fps: { value: metrics.fps, status: 'measured', source: 'r3f-useFrame' },
        drawCalls: { value: metrics.drawCalls, status: 'measured', source: 'gl.info.render.calls' },
        triangles: { value: metrics.triangles, status: 'measured', source: 'gl.info.render.triangles' },
      }));
    },
    []
  );

  const workingAgents = useMemo(
    () =>
      Object.values(specialists)
        .filter((s) => !s.isOrchestrator && s.stats.status === 'working')
        .map((s) => s.id),
    [specialists]
  );

  return (
    <div
      className="app-container"
      data-tier={performanceTier.toLowerCase()}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
    >
      <HeaderHUD
        telemetry={telemetry}
        autoRotate={autoRotate}
        performanceTier={performanceTier}
        activeProfile={activeProfile}
        onSelectProfile={handleSelectProfile}
        onTogglePerformanceTier={handleTogglePerformanceTier}
        onToggleAutoRotate={() => setAutoRotate((prev) => !prev)}
        onResetView={() => {
          setSelectedId('xaden');
          setAutoRotate(!reducedMotion);
          setActivePulseNode(null);
        }}
        onTriggerFullDiagnostic={() => void handleTriggerFullDiagnostic()}
      />

      <main className="main-content">
        <TelemetryPanel telemetry={telemetry} deviceCaps={deviceCaps} logs={logs} />

        <div className="center-viewport">
          <div className="quick-select-rail font-mono" role="group" aria-label="Workspace view and specialist selector">
            <div className="tab-group">
              {(
                [
                  { id: 'core', label: '3D CORE' },
                  { id: 'dag', label: 'DAG GRAPH' },
                  { id: 'delivery', label: 'DELIVERY' },
                  { id: 'studio', label: '3D STUDIO' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`quick-pill ${activeTab === tab.id ? 'active' : ''}`}
                  style={
                    activeTab === tab.id
                      ? { borderColor: '#00f3ff', color: '#00f3ff', backgroundColor: 'rgba(0,243,255,0.14)' }
                      : undefined
                  }
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'core' &&
              SPECIALIST_ORDER.map((id, idx) => {
                const spec = specialists[id] ?? SPECIALISTS[id];
                const isSelected = selectedId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={isSelected}
                    aria-keyshortcuts={String(idx + 1)}
                    className={`quick-pill ${isSelected ? 'active' : ''}`}
                    style={
                      isSelected
                        ? {
                            borderColor: spec.color,
                            backgroundColor: `${spec.color}24`,
                            boxShadow: `0 0 10px ${spec.glowColor}`,
                            color: '#ffffff',
                          }
                        : undefined
                    }
                    onClick={() => handleSelectNode(id)}
                  >
                    <span className="quick-pill-key" style={{ color: spec.color }}>
                      {idx + 1}
                    </span>
                    <span>{spec.name}</span>
                  </button>
                );
              })}
          </div>

          {activeTab === 'core' &&
            (!is3DActive ? (
              <NeuralSceneFallback onActivate3D={handleActivate3D} />
            ) : (
              <CanvasErrorBoundary
                onError={(err) => appendLog('ronan', `WebGL viewport error: ${err.message}`, 'error')}
                onFallback={() => setIs3DActive(false)}
              >
                <Suspense fallback={<NeuralSceneFallback onActivate3D={handleActivate3D} />}>
                  <LazyNeuralScene
                    selectedId={selectedId}
                    onSelectNode={handleSelectNode}
                    autoRotate={autoRotate}
                    activePulseNode={activePulseNode}
                    workingAgents={workingAgents}
                    reducedMotion={reducedMotion}
                    performanceTier={performanceTier}
                    activeProfile={activeProfile}
                    onTierChange={setPerformanceTier}
                    onRenderTelemetry={handleRenderTelemetry}
                    onContextLost={() => appendLog('ronan', 'WebGL context lost — awaiting recovery.', 'warning')}
                    onContextRestored={() => appendLog('ronan', 'WebGL context restored cleanly.', 'success')}
                  />
                </Suspense>
              </CanvasErrorBoundary>
            ))}

          {activeTab === 'dag' && (
            <ExecutionGraphView
              run={activeRun}
              serverConnected={telemetry.serverConnected}
              onPauseRun={(id) => void client.pauseRun(id).then((r) => setActiveRun(r.run))}
              onResumeRun={(id) => void client.resumeRun(id).then((r) => setActiveRun(r.run))}
              onCancelRun={(id) => void client.cancelRun(id).then((r) => setActiveRun(r.run))}
              onRollbackRun={(id, chk) =>
                void client.rollbackRun(id, chk).then((r) => setActiveRun(r.run))
              }
              onCreateCheckpoint={(id) =>
                void client
                  .createCheckpoint(id, `ui-${new Date().toISOString().substring(11, 19)}`)
                  .then(() =>
                    void client.fetchState().then((s) => s.activeRun && setActiveRun(s.activeRun))
                  )
              }
              onRetryTask={(id, taskId) =>
                void client.retryTask(id, taskId).then((r) => setActiveRun(r.run))
              }
              onDecideApproval={(runId, aprId, dec) =>
                void client.decideApproval(runId, aprId, dec).then((r) => setActiveRun(r.run))
              }
            />
          )}

          {activeTab === 'delivery' && (
            <ProjectDeliveryView
              run={activeRun}
              inspection={inspection}
              adapters={adapters}
              serverConnected={telemetry.serverConnected}
              onRunVerification={() => void handleTriggerFullDiagnostic()}
            />
          )}

          {activeTab === 'studio' && (
            <Suspense fallback={<NeuralSceneFallback />}>
              <LazyAdaptiveStudioView
                activeProfile={activeProfile}
                onProfileChange={handleSelectProfile}
              />
            </Suspense>
          )}
        </div>

        <SpecialistInspector
          specialists={specialists}
          selectedId={selectedId}
          onSelectNode={handleSelectNode}
          onDispatchTask={(id) =>
            void handleExecuteDirective(
              `Execute specialized architecture and verification pass led by ${
                (specialists[id] ?? SPECIALISTS[id]).name
              }`,
              id
            )
          }
        />
      </main>

      <CommandBar
        executionMode={executionMode}
        onChangeExecutionMode={setExecutionMode}
        onExecuteDirective={(prompt, node, dir) =>
          void handleExecuteDirective(prompt, node, dir)
        }
      />

      {isModalOpen && (
        <Suspense fallback={null}>
          <ExecutionModal
            isOpen={isModalOpen}
            run={activeRun}
            serverConnected={telemetry.serverConnected}
            logs={logs}
            onClose={() => setIsModalOpen(false)}
            onPauseRun={(id) => void client.pauseRun(id).then((r) => setActiveRun(r.run))}
            onResumeRun={(id) => void client.resumeRun(id).then((r) => setActiveRun(r.run))}
            onCancelRun={(id) => void client.cancelRun(id).then((r) => setActiveRun(r.run))}
            onDecideApproval={(runId, aprId, dec) =>
              void client.decideApproval(runId, aprId, dec).then((r) => setActiveRun(r.run))
            }
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
