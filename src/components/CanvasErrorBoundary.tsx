import React from 'react';
import { AlertTriangle, RotateCcw, Layers } from 'lucide-react';

interface CanvasErrorBoundaryProps {
  children: React.ReactNode;
  onError?: (error: Error, info: React.ErrorInfo) => void;
  onFallback?: () => void;
}

type CanvasErrorBoundaryState =
  | { status: 'ok' }
  | { status: 'error'; error: Error };

/**
 * Isolates WebGL / Three.js rendering errors so the surrounding Command Center HUD remains interactive.
 */
export class CanvasErrorBoundary extends React.Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  state: CanvasErrorBoundaryState = { status: 'ok' };

  static getDerivedStateFromError(error: Error): CanvasErrorBoundaryState {
    return { status: 'error', error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  private handleRetry = (): void => {
    this.setState({ status: 'ok' });
  };

  render(): React.ReactNode {
    if (this.state.status === 'error') {
      return (
        <div
          className="neural-scene-container font-mono"
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '14px',
            padding: '24px',
            textAlign: 'center',
            background: 'radial-gradient(circle at 50% 50%, rgba(13, 18, 30, 0.95) 0%, rgba(5, 7, 13, 0.98) 100%)',
          }}
        >
          <AlertTriangle size={36} style={{ color: '#f59e0b' }} />
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#ffffff', letterSpacing: '0.1em' }}>
            WEBGL VIEWPORT RECOVERY
          </div>
          <p style={{ fontSize: '0.78rem', color: '#94a3b8', maxWidth: '380px', lineHeight: 1.5 }}>
            The 3D Synapse Matrix encountered a graphics context fault ({this.state.error.message}).
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="hud-btn primary" onClick={this.handleRetry}>
              <RotateCcw size={14} />
              <span>RETRY 3D</span>
            </button>
            {this.props.onFallback && (
              <button className="hud-btn" onClick={this.props.onFallback}>
                <Layers size={14} />
                <span>2D SCHEMATIC</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
