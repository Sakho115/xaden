import type { IntentAnalysis, TechnologyStackDecision } from '../core/types.js';

export interface SceneEntitySpec {
  id: string;
  label: string;
  kind:
    | 'star'
    | 'planet'
    | 'vehicle'
    | 'city'
    | 'terrain'
    | 'product'
    | 'player'
    | 'target'
    | 'obstacle'
    | 'bar'
    | 'sensor'
    | 'molecule'
    | 'monument';
  colorHex: string;
  secondaryHex?: string;
  position: [number, number, number];
  scale: [number, number, number];
  orbitRadius?: number;
  orbitSpeed?: number;
  hasRings?: boolean;
  draggable?: boolean;
  metadata: Record<string, string | number>;
}

export interface AppBlueprint {
  slug: string;
  title: string;
  domain: IntentAnalysis['domain'];
  techStack: TechnologyStackDecision;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  backgroundHex: string;
  fogHex?: string;
  entities: SceneEntitySpec[];
  features: string[];
  needsBackend: boolean;
  needsAuth: boolean;
  needsDatabase: boolean;
}

export function generateAppBlueprint(
  analysis: IntentAnalysis,
  techStack: TechnologyStackDecision
): AppBlueprint {
  const base = {
    slug: analysis.estimatedTargetDirName,
    title: analysis.title,
    domain: analysis.domain,
    techStack,
    features: analysis.features,
    needsBackend: analysis.needsBackend,
    needsAuth: analysis.needsAuth,
    needsDatabase: analysis.needsDatabase,
  };

  switch (analysis.domain) {
    case 'solar-system':
      return {
        ...base,
        cameraPosition: [0, 9.5, 16],
        cameraTarget: [0, 0, 0],
        backgroundHex: '#030612',
        entities: [
          {
            id: 'sun',
            label: 'Helios Prime (Star)',
            kind: 'star',
            colorHex: '#fbbf24',
            secondaryHex: '#f97316',
            position: [0, 0, 0],
            scale: [1.8, 1.8, 1.8],
            metadata: { massSolar: 1.0, surfaceTempK: 5778, type: 'G2V Yellow Dwarf' },
          },
          {
            id: 'mercury',
            label: 'Mercury',
            kind: 'planet',
            colorHex: '#94a3b8',
            secondaryHex: '#475569',
            position: [3.2, 0, 0],
            scale: [0.35, 0.35, 0.35],
            orbitRadius: 3.2,
            orbitSpeed: 1.25,
            metadata: { periodDays: 88, distanceAU: 0.39, moons: 0 },
          },
          {
            id: 'venus',
            label: 'Venus',
            kind: 'planet',
            colorHex: '#f59e0b',
            secondaryHex: '#b45309',
            position: [4.8, 0, 0],
            scale: [0.52, 0.52, 0.52],
            orbitRadius: 4.8,
            orbitSpeed: 0.9,
            metadata: { periodDays: 225, distanceAU: 0.72, moons: 0 },
          },
          {
            id: 'earth',
            label: 'Earth',
            kind: 'planet',
            colorHex: '#38bdf8',
            secondaryHex: '#0f766e',
            position: [6.8, 0, 0],
            scale: [0.58, 0.58, 0.58],
            orbitRadius: 6.8,
            orbitSpeed: 0.68,
            metadata: { periodDays: 365, distanceAU: 1.0, moons: 1 },
          },
          {
            id: 'mars',
            label: 'Mars',
            kind: 'planet',
            colorHex: '#ef4444',
            secondaryHex: '#7f1d1d',
            position: [8.8, 0, 0],
            scale: [0.44, 0.44, 0.44],
            orbitRadius: 8.8,
            orbitSpeed: 0.52,
            metadata: { periodDays: 687, distanceAU: 1.52, moons: 2 },
          },
          {
            id: 'saturn',
            label: 'Saturn',
            kind: 'planet',
            colorHex: '#eab308',
            secondaryHex: '#854d0e',
            position: [12.0, 0, 0],
            scale: [0.9, 0.9, 0.9],
            orbitRadius: 12.0,
            orbitSpeed: 0.32,
            hasRings: true,
            metadata: { periodDays: 10759, distanceAU: 9.54, moons: 146 },
          },
        ],
      };

    case 'configurator':
      return {
        ...base,
        cameraPosition: [4.6, 2.2, 5.2],
        cameraTarget: [0, 0.5, 0],
        backgroundHex: '#070b14',
        fogHex: '#070b14',
        entities: [
          {
            id: 'vehicle-main',
            label: 'Apex GT Coupe',
            kind: 'vehicle',
            colorHex: '#0ea5e9',
            secondaryHex: '#0f172a',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            metadata: { basePriceUsd: 64500, horsepower: 540, rangeKm: 580 },
          },
        ],
      };

    case 'ecommerce-3d':
      return {
        ...base,
        cameraPosition: [0, 3.0, 8.8],
        cameraTarget: [0, 0.7, 0],
        backgroundHex: '#070b18',
        fogHex: '#070b18',
        entities: [
          {
            id: 'prod-1',
            label: 'AeroChrono Titanium Watch',
            kind: 'product',
            colorHex: '#00f3ff',
            secondaryHex: '#0f172a',
            position: [-3.9, 0.85, 0],
            scale: [1, 1, 1],
            metadata: { sku: 'XDN-W100', price: 349, category: 'Wearables', stock: 18, finish: 'Cyan Anodized' },
          },
          {
            id: 'prod-2',
            label: 'Helios Spatial XR Visor',
            kind: 'product',
            colorHex: '#a855f7',
            secondaryHex: '#1e1b4b',
            position: [-1.3, 0.85, 0.3],
            scale: [1.1, 1.1, 1.1],
            metadata: { sku: 'XDN-XR20', price: 799, category: 'Spatial XR', stock: 9, finish: 'Violet Carbon' },
          },
          {
            id: 'prod-3',
            label: 'Pulse Acoustic Core',
            kind: 'product',
            colorHex: '#10b981',
            secondaryHex: '#064e3b',
            position: [1.3, 0.85, 0.3],
            scale: [1, 1, 1],
            metadata: { sku: 'XDN-AU08', price: 229, category: 'Audio', stock: 27, finish: 'Emerald Ceramic' },
          },
          {
            id: 'prod-4',
            label: 'Vertex Studio Control Dock',
            kind: 'product',
            colorHex: '#f59e0b',
            secondaryHex: '#451a03',
            position: [3.9, 0.85, 0],
            scale: [1, 1, 1],
            metadata: { sku: 'XDN-DK04', price: 169, category: 'Accessories', stock: 34, finish: 'Solar Gold' },
          },
        ],
      };

    case 'architecture-viz':
      return {
        ...base,
        cameraPosition: [12.5, 10.5, 14.5],
        cameraTarget: [0, 1.4, 0],
        backgroundHex: '#070f1e',
        fogHex: '#070f1e',
        entities: [
          {
            id: 'metro-core',
            label: 'Downtown Innovation District',
            kind: 'city',
            colorHex: '#38bdf8',
            secondaryHex: '#0f172a',
            position: [0, 0, 0],
            scale: [1, 1, 1],
            metadata: { zone: 'Mixed Commercial', blocks: 64, peakHeightM: 210, transitHubs: 4 },
          },
          {
            id: 'civic-dome',
            label: 'Helios Civic Pavilion',
            kind: 'monument',
            colorHex: '#00f3ff',
            secondaryHex: '#1e293b',
            position: [6.4, 0.2, -4.6],
            scale: [1.35, 1.35, 1.35],
            metadata: { zone: 'Civic Plaza', heightM: 58, capacity: 4500, solarRoofKw: 420 },
          },
          {
            id: 'waterfront-spire',
            label: 'Waterfront Horizon Tower',
            kind: 'monument',
            colorHex: '#a855f7',
            secondaryHex: '#1e1b4b',
            position: [-6.8, 0.2, 5.2],
            scale: [1.15, 2.2, 1.15],
            metadata: { zone: 'Waterfront Hub', heightM: 142, greenCert: 'LEED Platinum' },
          },
          {
            id: 'eco-corridor',
            label: 'Clean Energy Microgrid',
            kind: 'sensor',
            colorHex: '#10b981',
            position: [6.4, 1.1, 5.4],
            scale: [1, 1.8, 1],
            metadata: { zone: 'Clean Corridor', outputMw: 18.4, treesPlanted: 1240 },
          },
          {
            id: 'terrain-base',
            label: 'Topographic Basin',
            kind: 'terrain',
            colorHex: '#1e3a5f',
            secondaryHex: '#0b192c',
            position: [0, -0.35, 0],
            scale: [1, 1, 1],
            metadata: { elevationSpanM: 48, areaKm2: 12.6 },
          },
        ],
      };

    case 'desktop-os':
      return {
        ...base,
        cameraPosition: [0, 3.8, 8.6],
        cameraTarget: [0, 0.9, 0],
        backgroundHex: '#040814',
        fogHex: '#040814',
        entities: [
          {
            id: 'os-kernel-core',
            label: 'Spatial Kernel Core',
            kind: 'molecule',
            colorHex: '#00f3ff',
            position: [0, 1.4, 0],
            scale: [1.1, 1.1, 1.1],
            draggable: true,
            metadata: { subsystem: 'Compositor v2', uptimeSec: 1284, activeWorkspaces: 4 },
          },
          {
            id: 'os-terminal-node',
            label: 'Command Shell Surface',
            kind: 'sensor',
            colorHex: '#10b981',
            position: [-3.1, 1.15, 0.6],
            scale: [0.95, 1.9, 0.95],
            metadata: { windowTarget: 'Terminal', shell: 'xsh-posix', status: 'READY' },
          },
          {
            id: 'os-notes-node',
            label: 'Persistent Memory Pad',
            kind: 'monument',
            colorHex: '#a855f7',
            position: [3.1, 0.6, 0.6],
            scale: [0.95, 0.95, 0.95],
            metadata: { windowTarget: 'Notes', storage: 'localStorage', encrypted: 'session' },
          },
          {
            id: 'os-telemetry-node',
            label: 'GPU & Frame Telemetry',
            kind: 'sensor',
            colorHex: '#f59e0b',
            position: [0, 1.2, -2.8],
            scale: [0.9, 2.2, 0.9],
            metadata: { windowTarget: 'Telemetry Monitor', backend: 'WebGL2', pipeline: 'Adaptive' },
          },
        ],
      };

    case 'game-3d':
      return {
        ...base,
        cameraPosition: [0, 9, 10],
        cameraTarget: [0, 0, 0],
        backgroundHex: '#050816',
        entities: [
          {
            id: 'player-craft',
            label: 'Player Interceptor',
            kind: 'player',
            colorHex: '#00f3ff',
            position: [0, 0.5, 3],
            scale: [1, 1, 1],
            metadata: { speed: 7.5, health: 100 },
          },
          {
            id: 'orb-1',
            label: 'Energy Core Alpha',
            kind: 'target',
            colorHex: '#10b981',
            position: [-3, 0.5, -2],
            scale: [0.6, 0.6, 0.6],
            metadata: { points: 100 },
          },
          {
            id: 'orb-2',
            label: 'Energy Core Beta',
            kind: 'target',
            colorHex: '#10b981',
            position: [3.2, 0.5, -3],
            scale: [0.6, 0.6, 0.6],
            metadata: { points: 100 },
          },
          {
            id: 'drone-1',
            label: 'Sentinel Drone',
            kind: 'obstacle',
            colorHex: '#ef4444',
            position: [0, 0.6, -2.5],
            scale: [0.85, 0.85, 0.85],
            metadata: { damage: 20 },
          },
        ],
      };

    case 'data-viz':
    case 'digital-twin':
      return {
        ...base,
        cameraPosition: [6.5, 5.5, 8.5],
        cameraTarget: [0, 1.0, 0],
        backgroundHex: '#070b14',
        entities: [
          { id: 'node-compute', label: 'Compute Cluster A', kind: 'sensor', colorHex: '#00f3ff', position: [-3, 1.4, -1.5], scale: [1, 2.8, 1], metadata: { loadPct: 72, tempC: 54 } },
          { id: 'node-storage', label: 'Storage Array B', kind: 'sensor', colorHex: '#a855f7', position: [-1, 0.9, 1.2], scale: [1, 1.8, 1], metadata: { loadPct: 48, tempC: 41 } },
          { id: 'node-turbine', label: 'Cooling Loop C', kind: 'sensor', colorHex: '#10b981', position: [1, 1.6, -1.2], scale: [1, 3.2, 1], metadata: { loadPct: 81, tempC: 37 } },
          { id: 'node-gateway', label: 'Edge Gateway D', kind: 'sensor', colorHex: '#f59e0b', position: [3, 1.1, 1.5], scale: [1, 2.2, 1], metadata: { loadPct: 63, tempC: 49 } },
        ],
      };

    case 'virtual-lab':
    case 'scientific-sim':
      return {
        ...base,
        cameraPosition: [5.5, 4.5, 7.5],
        cameraTarget: [0, 0.8, 0],
        backgroundHex: '#040914',
        entities: [
          { id: 'atom-core', label: 'Nucleus Chamber', kind: 'molecule', colorHex: '#00f3ff', position: [0, 1.1, 0], scale: [1.1, 1.1, 1.1], draggable: true, metadata: { energyMeV: 14.2, spin: 0.5 } },
          { id: 'atom-ligand-1', label: 'Catalyst Node A', kind: 'molecule', colorHex: '#ec4899', position: [-2.2, 1.0, 0.8], scale: [0.65, 0.65, 0.65], draggable: true, metadata: { charge: -1, bondOrder: 2 } },
          { id: 'atom-ligand-2', label: 'Catalyst Node B', kind: 'molecule', colorHex: '#10b981', position: [2.2, 1.0, -0.8], scale: [0.65, 0.65, 0.65], draggable: true, metadata: { charge: 1, bondOrder: 1 } },
        ],
      };

    default:
      return {
        ...base,
        cameraPosition: [5.2, 3.6, 6.8],
        cameraTarget: [0, 0.8, 0],
        backgroundHex: '#060a14',
        entities: [
          {
            id: 'core-artifact',
            label: 'Primary 3D Module',
            kind: 'monument',
            colorHex: '#00f3ff',
            position: [0, 1.1, 0],
            scale: [1.2, 1.2, 1.2],
            draggable: true,
            metadata: { domain: analysis.domain, interactive: 1 },
          },
          {
            id: 'satellite-a',
            label: 'Interactive Node Alpha',
            kind: 'target',
            colorHex: '#a855f7',
            position: [-2.5, 0.8, 0.6],
            scale: [0.7, 0.7, 0.7],
            draggable: true,
            metadata: { channel: 'alpha' },
          },
          {
            id: 'satellite-b',
            label: 'Interactive Node Beta',
            kind: 'target',
            colorHex: '#10b981',
            position: [2.5, 0.8, -0.6],
            scale: [0.7, 0.7, 0.7],
            draggable: true,
            metadata: { channel: 'beta' },
          },
        ],
      };
  }
}
