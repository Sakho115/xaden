import React, { useState } from 'react';
import { Terminal, Send } from 'lucide-react';
import type { ExecutionMode, SpecialistId } from '../types';

interface CommandBarProps {
  executionMode: ExecutionMode;
  onChangeExecutionMode: (mode: ExecutionMode) => void;
  onExecuteDirective: (prompt: string, targetNode?: SpecialistId, targetDir?: string) => void;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  executionMode,
  onChangeExecutionMode,
  onExecuteDirective,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [targetDir, setTargetDir] = useState('');

  const PRESETS: { label: string; target: SpecialistId; prompt: string }[] = [
    {
      label: 'Solar System 3D',
      target: 'zade',
      prompt: 'Construct an interactive 3D solar system with orbital simulation, planetary inspection, and device-adaptive rendering.',
    },
    {
      label: '3D Car Configurator',
      target: 'zade',
      prompt: 'Create a realistic 3D car configurator with paint customization, studio lighting, pricing, and saved builds.',
    },
    {
      label: '3D E-Commerce + API',
      target: 'warner',
      prompt: 'Build a complete 3D e-commerce experience with product search, live cart, backend persistence API, and checkout.',
    },
    {
      label: 'Arch City Viz',
      target: 'zade',
      prompt: 'Create an architectural visualization of a city with instanced buildings, sun shadow angle controls, and district inspection.',
    },
    {
      label: '3D Arena Game',
      target: 'warner',
      prompt: 'Build a 3D game environment with keyboard player movement, collision detection, collectibles, and live score.',
    },
    {
      label: 'Spatial OS Desktop',
      target: 'michael',
      prompt: 'Create an interactive operating-system-inspired desktop with draggable spatial windows, interactive terminal, notes, and 3D workspace.',
    },
    {
      label: 'Digital Twin',
      target: 'damon',
      prompt: 'Build a fully interactive digital twin dashboard with 3D sensor nodes, real-time telemetry, and low-end adaptive mode.',
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim()) return;
    onExecuteDirective(promptInput.trim(), undefined, targetDir.trim() || undefined);
    setPromptInput('');
  };

  return (
    <footer className="command-bar font-mono">
      {/* Quick Preset Action Triggers */}
      <div className="preset-triggers">
        <span className="preset-label">BLUEPRINT DIRECTIVES:</span>
        <div className="preset-scroll">
          {PRESETS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              className="preset-pill"
              onClick={() =>
                onExecuteDirective(preset.prompt, preset.target, targetDir.trim() || undefined)
              }
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Terminal Directive Input */}
      <form className="directive-form" onSubmit={handleSubmit}>
        <div className="terminal-prefix cyan">
          <Terminal size={18} />
          <span>XADEN&gt;</span>
        </div>

        <input
          type="text"
          className="directive-input font-mono"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder="Describe any 3D app, simulation, configurator, dashboard, or verification task..."
        />

        <input
          type="text"
          className="directive-dir-input font-mono"
          value={targetDir}
          onChange={(e) => setTargetDir(e.target.value)}
          placeholder="dir (optional)"
          aria-label="Optional target project subdirectory"
        />

        <select
          aria-label="Execution engine mode"
          className="hud-btn"
          value={executionMode}
          onChange={(e) => onChangeExecutionMode(e.target.value as ExecutionMode)}
        >
          <option value="auto">MODE: AUTO</option>
          <option value="agy">MODE: AGY CLI</option>
          <option value="openai-compatible">MODE: OPENAI API</option>
          <option value="gemini-rest">MODE: GEMINI REST</option>
          <option value="deterministic">MODE: DETERMINISTIC</option>
        </select>

        <button type="submit" className="execute-btn" disabled={!promptInput.trim()}>
          <Send size={14} />
          <span>EXECUTE</span>
        </button>
      </form>
    </footer>
  );
};
