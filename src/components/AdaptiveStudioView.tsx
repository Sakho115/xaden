import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Sliders, RotateCcw } from 'lucide-react';
import { RENDER_PROFILES, RENDER_PROFILE_ORDER, detectDeviceCapabilities } from '../engine3d/capabilities';
import {
  createInstancedCity,
  createParticleSystem,
  createPlanetaryBody,
  createProceduralTerrain,
  createProceduralVehicle,
} from '../engine3d/procedural';
import { UniversalSceneEngine, type EngineTelemetrySnapshot } from '../engine3d/sceneEngine';
import type { DeviceCapabilities, RenderProfileId } from '../types';

type StudioDemoMode = 'solar' | 'vehicle' | 'city' | 'terrain';

interface AdaptiveStudioViewProps {
  activeProfile: RenderProfileId;
  onProfileChange: (profile: RenderProfileId) => void;
}

export const AdaptiveStudioView: React.FC<AdaptiveStudioViewProps> = ({
  activeProfile,
  onProfileChange,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<UniversalSceneEngine | null>(null);
  const initialProfileRef = useRef<RenderProfileId>(activeProfile);
  const [demoMode, setDemoMode] = useState<StudioDemoMode>('solar');
  const [selectedLabel, setSelectedLabel] = useState<string>('None');
  const [caps, setCaps] = useState<DeviceCapabilities | null>(null);
  const [telemetry, setTelemetry] = useState<EngineTelemetrySnapshot | null>(null);

  useEffect(() => {
    void detectDeviceCapabilities().then(setCaps);
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const engine = new UniversalSceneEngine(el, {
      initialProfile: initialProfileRef.current,
      cameraPosition: [0, 6, 11],
      cameraTarget: [0, 0.5, 0],
      presets: [
        { id: 'overview', label: 'Overview', position: [0, 6, 11], target: [0, 0.5, 0] },
        { id: 'close', label: 'Close-Up', position: [3.2, 2.2, 4.2], target: [0, 0.5, 0] },
      ],
    });
    engineRef.current = engine;

    const unsub = engine.interaction.subscribe((evt) => {
      if (evt.type === 'select') {
        setSelectedLabel(evt.payload.objectId ?? 'None');
      }
    });

    const timer = window.setInterval(() => {
      setTelemetry(engine.getTelemetrySnapshot());
    }, 500);

    return () => {
      window.clearInterval(timer);
      unsub();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.adaptive.setProfile(activeProfile, 'Control Center profile switch');
  }, [activeProfile]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    // Clear previous demo group
    const existing = engine.scene.getObjectByName('studio-demo-root');
    if (existing) {
      engine.scene.remove(existing);
      existing.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m?.dispose();
        }
      });
    }
    engine.interaction.clearInteractables();
    engine.physics.clear();

    const root = new THREE.Group();
    root.name = 'studio-demo-root';
    const profile = RENDER_PROFILES[activeProfile];
    const seg = Math.max(12, Math.round(28 * profile.geometryDetail));

    if (demoMode === 'solar') {
      const sun = createPlanetaryBody({ name: 'Sun', radius: 1.3, colorHex: '#fbbf24', segments: seg, emissive: true });
      const earth = createPlanetaryBody({ name: 'Earth', radius: 0.45, colorHex: '#38bdf8', segments: seg });
      earth.position.set(3.4, 0, 0);
      const saturn = createPlanetaryBody({ name: 'Saturn', radius: 0.65, colorHex: '#eab308', segments: seg, hasRings: true });
      saturn.position.set(5.8, 0, 0);
      root.add(sun, earth, saturn);
      engine.interaction.registerInteractable(sun);
      engine.interaction.registerInteractable(earth);
      engine.interaction.registerInteractable(saturn);
      engine.physics.addOrbitalMotion({ target: earth, semiMajorAxis: 3.4, eccentricity: 0.1, angularSpeed: 0.75, initialAngle: 0, spinSpeed: 0.8 });
      engine.physics.addOrbitalMotion({ target: saturn, semiMajorAxis: 5.8, eccentricity: 0.15, angularSpeed: 0.4, initialAngle: 2.1, spinSpeed: 0.4 });
      engine.setCameraView([0, 6.5, 10.5], [0, 0, 0]);
    } else if (demoMode === 'vehicle') {
      const car = createProceduralVehicle({ paintHex: '#00f3ff' });
      root.add(car.group);
      engine.interaction.registerInteractable(car.group, true);
      engine.setCameraView([4.2, 2.2, 4.6], [0, 0.5, 0]);
    } else if (demoMode === 'city') {
      const city = createInstancedCity({ gridSize: activeProfile === 'low' ? 5 : 8, accentHex: '#00f3ff' });
      root.add(city);
      engine.interaction.registerInteractable(city);
      engine.setCameraView([8, 7.5, 10], [0, 1.5, 0]);
    } else {
      const terrain = createProceduralTerrain({ segments: Math.max(12, Math.round(48 * profile.geometryDetail)) });
      const particles = createParticleSystem({ count: Math.round(280 * profile.particleDensity) });
      root.add(terrain, particles);
      engine.interaction.registerInteractable(terrain);
      engine.setCameraView([9, 6.5, 10], [0, 0.5, 0]);
    }

    engine.scene.add(root);
    engine.requestRender();
  }, [demoMode, activeProfile]);

  return (
    <div className="subview-container font-mono" data-testid="adaptive-studio-view">
      <div className="subview-header">
        <div>
          <div className="subview-title">UNIVERSAL 3D ENGINE // ADAPTIVE SANDBOX</div>
          <div className="subview-subtitle">
            SELECTED: {selectedLabel} | WEBGPU: {caps?.webgpuSupported ? 'SUPPORTED' : 'FALLBACK->WEBGL2'} | GPU: {caps?.rendererName.value ?? 'masked'}
          </div>
        </div>
        <div className="subview-actions">
          {(['solar', 'vehicle', 'city', 'terrain'] as StudioDemoMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`hud-btn ${demoMode === mode ? 'active' : ''}`}
              onClick={() => setDemoMode(mode)}
            >
              {mode.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            className="hud-btn"
            onClick={() => engineRef.current?.setCameraView([0, 6, 11], [0, 0, 0])}
          >
            <RotateCcw size={12} />
            <span>RESET</span>
          </button>
        </div>
      </div>

      <div className="studio-toolbar">
        <div className="flex items-center gap-2 text-xs">
          <Sliders size={13} className="cyan" />
          <span>PROFILE:</span>
          {RENDER_PROFILE_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`quick-pill ${activeProfile === id ? 'active' : ''}`}
              onClick={() => onProfileChange(id)}
            >
              {RENDER_PROFILES[id].label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-300">
          FPS: <span className="green">{telemetry?.fps.value ?? 'measuring'}</span> |
          DRAW CALLS: <span className="cyan">{telemetry?.drawCalls.value ?? 0}</span> |
          TRIS: <span className="purple">{telemetry?.triangles.value ?? 0}</span> |
          DPR: {telemetry?.dpr ?? 1}
        </div>
      </div>

      <div ref={hostRef} className="studio-canvas-host" />
    </div>
  );
};

export default AdaptiveStudioView;
