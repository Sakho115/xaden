export interface BlueprintEntityConfig {
  id: string;
  label: string;
  kind: string;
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

export interface GeneratedBlueprint {
  slug: string;
  title: string;
  domain: string;
  techStack: {
    renderingEngine: string;
    renderingBackend: string;
    uiFramework: string;
    buildTool: string;
    physicsEngine: string;
    stateManagement: string;
    backendTechnology: string;
    testingTools: string[];
    rationale: string[];
    minimalDependencies: string[];
  };
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  backgroundHex: string;
  fogHex?: string;
  entities: BlueprintEntityConfig[];
  features: string[];
  needsBackend: boolean;
  needsAuth: boolean;
  needsDatabase: boolean;
}

export const APP_BLUEPRINT: GeneratedBlueprint = {
  "slug": "an-architectural-visualization-of",
  "title": "Create an architectural visualization of a city with procedural terrain,",
  "domain": "architecture-viz",
  "techStack": {
    "renderingEngine": "three",
    "renderingBackend": "webgpu-with-webgl2-fallback",
    "uiFramework": "react-typescript",
    "buildTool": "vite",
    "physicsEngine": "none",
    "stateManagement": "react-store",
    "backendTechnology": "none",
    "testingTools": [
      "typescript",
      "eslint",
      "node:test",
      "playwright"
    ],
    "rationale": [
      "Selected imperative Three.js + TypeScript engine for architecture-viz to maximize frame-time predictability, direct GPU resource disposal, and low-end compatibility.",
      "Enabled WebGPU capability probing with automatic WebGL2 fallback for universal browser support."
    ],
    "minimalDependencies": [
      "three",
      "react",
      "react-dom"
    ]
  },
  "features": [
    "interactive-3d-scene",
    "device-adaptive-rendering"
  ],
  "needsBackend": false,
  "needsAuth": false,
  "needsDatabase": false,
  "cameraPosition": [
    12.5,
    10.5,
    14.5
  ],
  "cameraTarget": [
    0,
    1.4,
    0
  ],
  "backgroundHex": "#070f1e",
  "fogHex": "#070f1e",
  "entities": [
    {
      "id": "metro-core",
      "label": "Downtown Innovation District",
      "kind": "city",
      "colorHex": "#38bdf8",
      "secondaryHex": "#0f172a",
      "position": [
        0,
        0,
        0
      ],
      "scale": [
        1,
        1,
        1
      ],
      "metadata": {
        "zone": "Mixed Commercial",
        "blocks": 64,
        "peakHeightM": 210,
        "transitHubs": 4
      }
    },
    {
      "id": "civic-dome",
      "label": "Helios Civic Pavilion",
      "kind": "monument",
      "colorHex": "#00f3ff",
      "secondaryHex": "#1e293b",
      "position": [
        6.4,
        0.2,
        -4.6
      ],
      "scale": [
        1.35,
        1.35,
        1.35
      ],
      "metadata": {
        "zone": "Civic Plaza",
        "heightM": 58,
        "capacity": 4500,
        "solarRoofKw": 420
      }
    },
    {
      "id": "waterfront-spire",
      "label": "Waterfront Horizon Tower",
      "kind": "monument",
      "colorHex": "#a855f7",
      "secondaryHex": "#1e1b4b",
      "position": [
        -6.8,
        0.2,
        5.2
      ],
      "scale": [
        1.15,
        2.2,
        1.15
      ],
      "metadata": {
        "zone": "Waterfront Hub",
        "heightM": 142,
        "greenCert": "LEED Platinum"
      }
    },
    {
      "id": "eco-corridor",
      "label": "Clean Energy Microgrid",
      "kind": "sensor",
      "colorHex": "#10b981",
      "position": [
        6.4,
        1.1,
        5.4
      ],
      "scale": [
        1,
        1.8,
        1
      ],
      "metadata": {
        "zone": "Clean Corridor",
        "outputMw": 18.4,
        "treesPlanted": 1240
      }
    },
    {
      "id": "terrain-base",
      "label": "Topographic Basin",
      "kind": "terrain",
      "colorHex": "#1e3a5f",
      "secondaryHex": "#0b192c",
      "position": [
        0,
        -0.35,
        0
      ],
      "scale": [
        1,
        1,
        1
      ],
      "metadata": {
        "elevationSpanM": 48,
        "areaKm2": 12.6
      }
    }
  ]
};
