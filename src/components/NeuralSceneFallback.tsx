import React from 'react';
import { Cpu, Activity, Zap } from 'lucide-react';

interface NeuralSceneFallbackProps {
  onActivate3D?: () => void;
}

export const NeuralSceneFallback: React.FC<NeuralSceneFallbackProps> = ({ onActivate3D }) => {
  return (
    <div
      className="neural-scene-container font-mono"
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        background: 'radial-gradient(circle at 50% 50%, rgba(13, 18, 30, 0.9) 0%, rgba(7, 10, 19, 0.95) 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '16px',
        padding: '20px',
        textAlign: 'center'
      }}
    >
      <div className="flex items-center gap-3">
        <Cpu className="cyan" size={40} style={{ filter: 'drop-shadow(0 0 12px #00f3ff)' }} />
      </div>

      <div className="flex flex-col items-center gap-1">
        <h2 className="text-cyan text-xl font-bold tracking-widest">XADEN // NEURAL CORE COMMAND CENTER</h2>
        <span className="text-slate-400 text-xs tracking-wider">XADEN ORCHESTRATOR + 6 SPECIALISTS // AUTONOMOUS DAG</span>
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-300 background-black-30 px-4 py-2 border border-slate-700 rounded-md">
        <Activity size={14} className="green" />
        <span>INITIAL NAVIGATION READY // 3D SYNAPSE MATRIX DEFERRED</span>
      </div>

      {onActivate3D && (
        <button
          className="dispatch-node-btn font-mono"
          style={{
            maxWidth: '320px',
            marginTop: '12px',
            borderColor: '#00f3ff',
            color: '#00f3ff',
            boxShadow: '0 0 20px rgba(0, 243, 255, 0.3)',
            cursor: 'pointer'
          }}
          onClick={onActivate3D}
        >
          <Zap size={18} />
          <span>INITIALIZE 3D SYNAPSE MATRIX</span>
        </button>
      )}
    </div>
  );
};
