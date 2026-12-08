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
  "slug": "complete-3d-e-commerce-experience",
  "title": "Build a complete 3D e-commerce experience with procedural showcase produ",
  "domain": "ecommerce-3d",
  "techStack": {
    "renderingEngine": "three",
    "renderingBackend": "webgl2",
    "uiFramework": "react-typescript",
    "buildTool": "vite",
    "physicsEngine": "none",
    "stateManagement": "react-store",
    "backendTechnology": "node-http-json",
    "testingTools": [
      "typescript",
      "eslint",
      "node:test",
      "playwright"
    ],
    "rationale": [
      "Selected imperative Three.js + React HUD for ecommerce-3d to minimize per-frame React reconciliation overhead and bundle size on constrained devices.",
      "Targeted WebGL2 rendering path for maximum cross-device browser compatibility.",
      "Selected lightweight Node HTTP + JSON state API for application endpoints and search."
    ],
    "minimalDependencies": [
      "three",
      "react",
      "react-dom"
    ]
  },
  "features": [
    "interactive-3d-scene",
    "device-adaptive-rendering",
    "backend-api",
    "variant-customization",
    "cart-or-state-persistence"
  ],
  "needsBackend": true,
  "needsAuth": false,
  "needsDatabase": false,
  "cameraPosition": [
    0,
    3,
    8.8
  ],
  "cameraTarget": [
    0,
    0.7,
    0
  ],
  "backgroundHex": "#070b18",
  "fogHex": "#070b18",
  "entities": [
    {
      "id": "prod-1",
      "label": "AeroChrono Titanium Watch",
      "kind": "product",
      "colorHex": "#00f3ff",
      "secondaryHex": "#0f172a",
      "position": [
        -3.9,
        0.85,
        0
      ],
      "scale": [
        1,
        1,
        1
      ],
      "metadata": {
        "sku": "XDN-W100",
        "price": 349,
        "category": "Wearables",
        "stock": 18,
        "finish": "Cyan Anodized"
      }
    },
    {
      "id": "prod-2",
      "label": "Helios Spatial XR Visor",
      "kind": "product",
      "colorHex": "#a855f7",
      "secondaryHex": "#1e1b4b",
      "position": [
        -1.3,
        0.85,
        0.3
      ],
      "scale": [
        1.1,
        1.1,
        1.1
      ],
      "metadata": {
        "sku": "XDN-XR20",
        "price": 799,
        "category": "Spatial XR",
        "stock": 9,
        "finish": "Violet Carbon"
      }
    },
    {
      "id": "prod-3",
      "label": "Pulse Acoustic Core",
      "kind": "product",
      "colorHex": "#10b981",
      "secondaryHex": "#064e3b",
      "position": [
        1.3,
        0.85,
        0.3
      ],
      "scale": [
        1,
        1,
        1
      ],
      "metadata": {
        "sku": "XDN-AU08",
        "price": 229,
        "category": "Audio",
        "stock": 27,
        "finish": "Emerald Ceramic"
      }
    },
    {
      "id": "prod-4",
      "label": "Vertex Studio Control Dock",
      "kind": "product",
      "colorHex": "#f59e0b",
      "secondaryHex": "#451a03",
      "position": [
        3.9,
        0.85,
        0
      ],
      "scale": [
        1,
        1,
        1
      ],
      "metadata": {
        "sku": "XDN-DK04",
        "price": 169,
        "category": "Accessories",
        "stock": 34,
        "finish": "Solar Gold"
      }
    }
  ]
};
