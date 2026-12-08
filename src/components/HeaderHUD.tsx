import React, { useState, useEffect } from 'react';
import { Cpu, Activity, RotateCcw, Play, Pause, Zap } from 'lucide-react';
import { RENDER_PROFILE_ORDER, RENDER_PROFILES } from '../engine3d/capabilities';
import type { LiveTelemetrySnapshot, RenderProfileId } from '../types';

interface HeaderHUDProps {
  telemetry: LiveTelemetrySnapshot;
  autoRotate: boolean;
  performanceTier: 'HIGH' | 'ECO';
  activeProfile: RenderProfileId;
  onSelectProfile: (profile: RenderProfileId) => void;
  onTogglePerformanceTier: () => void;
  onToggleAutoRotate: () => void;
  onResetView: () => void;
  onTriggerFullDiagnostic: () => void;
}

export const HeaderHUD: React.FC<HeaderHUDProps> = ({
  telemetry,
  autoRotate,
  performanceTier,
  activeProfile,
  onSelectProfile,
  onTogglePerformanceTier,
  onToggleAutoRotate,
  onResetView,
  onTriggerFullDiagnostic,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');

  useEffect(() => {
    const update = () => {
      setCurrentTime(new Date().toISOString().substring(11, 19) + ' UTC');
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="header-hud">
      <div className="header-brand">
        <div className="brand-logo font-mono">
          <Cpu className="icon-glow cyan" size={24} />
          <div className="brand-text">
            <span className="brand-title">XADEN</span>
            <span className="brand-sub font-mono">// NEURAL CORE v2.6</span>
          </div>
        </div>

        <div className={`status-badge font-mono ${telemetry.serverConnected ? 'active' : 'offline'}`}>
          <span className={`pulse-dot ${telemetry.serverConnected ? 'green' : 'amber'}`}></span>
          <span>{telemetry.serverConnected ? 'CORE: CONNECTED' : 'CORE: CLIENT-ONLY'}</span>
        </div>
      </div>

      {/* Real Operational Telemetry Bar */}
      <div className="header-metrics font-mono">
        <div className="metric-item">
          <span className="metric-label">FPS</span>
          <span className="metric-value cyan">
            {telemetry.fps.value !== null ? `${telemetry.fps.value}` : 'READY'}
          </span>
        </div>
        <div className="metric-divider">/</div>

        <div className="metric-item">
          <span className="metric-label">DRAW CALLS</span>
          <span className="metric-value green">
            {telemetry.drawCalls.value !== null ? telemetry.drawCalls.value : '0'}
          </span>
        </div>
        <div className="metric-divider">/</div>

        <div className="metric-item">
          <span className="metric-label">ACTIVE SPECIALISTS</span>
          <span className="metric-value purple">
            {telemetry.activeAgentsCount} / {telemetry.totalSpecialists}
          </span>
        </div>
        <div className="metric-divider">/</div>

        <div className="metric-item">
          <span className="metric-label">MODE</span>
          <span className="metric-value amber">{telemetry.executionMode.toUpperCase()}</span>
        </div>
      </div>

      {/* HUD Control Actions */}
      <div className="header-actions">
        <div className="time-display font-mono">
          <Activity size={14} className="cyan" />
          <span>{currentTime}</span>
        </div>

        <label className="sr-only" htmlFor="render-profile-select">
          Rendering Quality Profile
        </label>
        <select
          id="render-profile-select"
          aria-label="Rendering Quality Profile"
          className="hud-btn"
          value={activeProfile}
          onChange={(e) => onSelectProfile(e.target.value as RenderProfileId)}
        >
          {RENDER_PROFILE_ORDER.map((id) => (
            <option key={id} value={id}>
              GFX: {RENDER_PROFILES[id].label.toUpperCase()}
            </option>
          ))}
        </select>

        <button
          className={`hud-btn tier-btn ${performanceTier === 'HIGH' ? 'tier-high' : 'tier-eco'}`}
          role="switch"
          aria-checked={performanceTier === 'HIGH'}
          onClick={onTogglePerformanceTier}
          title="Toggle UI Visual Tier (HIGH: Blur & Bloom / ECO: Lightweight Interface)"
        >
          <span className="tier-dot" />
          <span>UI: {performanceTier}</span>
        </button>

        <button
          className={`hud-btn ${autoRotate ? 'active' : ''}`}
          onClick={onToggleAutoRotate}
          title="Toggle 3D Orbit Auto-Rotation"
        >
          {autoRotate ? <Pause size={14} /> : <Play size={14} />}
          <span>ORBIT</span>
        </button>

        <button className="hud-btn" onClick={onResetView} title="Reset Camera Matrix">
          <RotateCcw size={14} />
          <span>RESET</span>
        </button>

        <button className="hud-btn primary" onClick={onTriggerFullDiagnostic}>
          <Zap size={14} />
          <span>DIAGNOSTIC</span>
        </button>
      </div>
    </header>
  );
};
