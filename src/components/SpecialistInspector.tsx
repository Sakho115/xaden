import React from 'react';
import {
  Cpu,
  Box,
  Code,
  Sparkles,
  Zap,
  Activity,
  BookOpen,
  ShieldCheck,
  CornerDownRight,
  Play,
} from 'lucide-react';
import type { SpecialistId, SpecialistView } from '../types';

interface SpecialistInspectorProps {
  specialists: Record<string, SpecialistView>;
  selectedId: SpecialistId;
  onSelectNode: (id: SpecialistId) => void;
  onDispatchTask: (id: SpecialistId) => void;
}

const ICON_MAP: Record<string, React.FC<{ size?: number; className?: string }>> = {
  Cpu,
  Box,
  Code,
  Sparkles,
  Zap,
  Activity,
  BookOpen,
};

export const SpecialistInspector: React.FC<SpecialistInspectorProps> = ({
  specialists,
  selectedId,
  onSelectNode,
  onDispatchTask,
}) => {
  const allSpecialistIds = Object.keys(specialists);
  const specialist = specialists[selectedId] || specialists.xaden || Object.values(specialists)[0];
  const IconComponent = ICON_MAP[specialist.iconName] || Cpu;

  return (
    <aside className="specialist-inspector">
      {/* Node Selector Ribbon */}
      <div className="node-selector-ribbon font-mono">
        <span className="ribbon-label">TARGET NODE:</span>
        <div className="node-chips">
          {allSpecialistIds.map((id) => {
            const spec = specialists[id];
            const active = selectedId === id;
            const working = spec.stats.status === 'working';
            return (
              <button
                key={id}
                className={`node-chip ${active ? 'active' : ''}`}
                style={{
                  borderColor: active ? spec.color : working ? '#10b981' : 'rgba(255,255,255,0.1)',
                  color: active ? spec.color : working ? '#10b981' : '#94a3b8',
                  boxShadow: active ? `0 0 10px ${spec.glowColor}` : 'none',
                }}
                onClick={() => onSelectNode(id)}
              >
                {spec.name}
                {working ? ' •' : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Specialist Card Banner */}
      <div
        className="inspector-header"
        style={{
          borderLeftColor: specialist.color,
          background: `linear-gradient(135deg, ${specialist.glowColor} 0%, rgba(15, 23, 42, 0.6) 100%)`,
        }}
      >
        <div className="header-top">
          <div className="icon-wrapper" style={{ borderColor: specialist.color, color: specialist.color }}>
            <IconComponent size={24} />
          </div>
          <div className="title-block font-mono">
            <div className="spec-name" style={{ color: specialist.color }}>{specialist.name}</div>
            <div className="spec-title">
              {specialist.title} // {specialist.stats.status.toUpperCase()}
            </div>
          </div>
        </div>
        <p className="spec-role">{specialist.role}</p>
        <div
          className="font-mono"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '10px',
            marginTop: '6px',
            color: '#cbd5e1',
          }}
        >
          <span>ACTIVE: {specialist.stats.activeTasks}</span>
          <span>DONE: {specialist.stats.completedTasks}</span>
          <span>FAILED: {specialist.stats.failedTasks}</span>
          <span>EFF: {specialist.stats.efficiency}%</span>
        </div>
      </div>

      {/* Domain Expertise Tags */}
      <div className="inspector-section">
        <span className="font-mono section-tag">CORE DOMAIN & TOOLS</span>
        <div className="domain-tags font-mono">
          {specialist.domains.slice(0, 8).map((tag) => (
            <span
              key={tag}
              className="domain-tag"
              style={{ borderColor: `${specialist.color}44`, color: specialist.color }}
            >
              #{tag}
            </span>
          ))}
        </div>
        {specialist.agentMarkdownPath && (
          <div
            className="font-mono"
            style={{ fontSize: '10px', color: '#94a3b8', wordBreak: 'break-word', marginTop: '4px' }}
          >
            DEF: {specialist.agentMarkdownPath.replace(/^\/(?:home|Users)\/[^/]+/, '~')}
          </div>
        )}
      </div>

      {/* Routing Heuristics Rule */}
      <div className="inspector-section heuristics-box font-mono">
        <div className="flex items-center gap-2 mb-1">
          <CornerDownRight size={14} style={{ color: specialist.color }} />
          <span className="text-amber">ROUTING HEURISTIC</span>
        </div>
        <p className="heuristics-text">{specialist.heuristics}</p>
      </div>

      {/* Capabilities Proficiency Progress Bars */}
      <div className="inspector-section">
        <span className="font-mono section-tag">CAPABILITY BENCHMARKS</span>
        <div className="capability-list font-mono">
          {specialist.capabilities.map((cap) => (
            <div key={cap.name} className="cap-item">
              <div className="cap-info">
                <span className="cap-name">{cap.name}</span>
                <span style={{ color: specialist.color }}>{cap.level}%</span>
              </div>
              <div className="cap-bar">
                <div
                  className="cap-fill"
                  style={{ width: `${cap.level}%`, backgroundColor: specialist.color }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Directives & Operating Instructions */}
      <div className="inspector-section">
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck size={16} style={{ color: specialist.color }} />
          <span className="font-mono section-tag">SYSTEM DIRECTIVES & CONSTRAINTS</span>
        </div>
        <ul className="directives-list font-mono">
          {specialist.directives.map((dir, idx) => (
            <li key={idx} className="directive-item">
              <span className="bullet" style={{ color: specialist.color }}>›</span>
              <span>{dir}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Specialist Dispatch Action Button */}
      <div className="inspector-actions">
        <button
          className="dispatch-node-btn font-mono"
          style={{
            borderColor: specialist.color,
            color: specialist.color,
            boxShadow: `0 0 15px ${specialist.glowColor}`,
          }}
          onClick={() => onDispatchTask(specialist.id)}
        >
          <Play size={16} />
          <span>DISPATCH {specialist.name} TASK EXECUTION</span>
        </button>
      </div>
    </aside>
  );
};
