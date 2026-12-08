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
  "slug": "an-interactive-operating-system-inspired",
  "title": "Create an interactive operating-system-inspired desktop with draggable s",
  "domain": "desktop-os",
  "techStack": {
    "renderingEngine": "three",
    "renderingBackend": "webgl2",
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
      "Selected imperative Three.js + TypeScript engine for desktop-os to maximize frame-time predictability, direct GPU resource disposal, and low-end compatibility.",
      "Targeted WebGL2 rendering path for maximum cross-device browser compatibility."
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
    "window-management",
    "interactive-apps"
  ],
  "needsBackend": false,
  "needsAuth": false,
  "needsDatabase": false,
  "cameraPosition": [
    0,
    3.8,
    8.6
  ],
  "cameraTarget": [
    0,
    0.9,
    0
  ],
  "backgroundHex": "#040814",
  "fogHex": "#040814",
  "entities": [
    {
      "id": "os-kernel-core",
      "label": "Spatial Kernel Core",
      "kind": "molecule",
      "colorHex": "#00f3ff",
      "position": [
        0,
        1.4,
        0
      ],
      "scale": [
        1.1,
        1.1,
        1.1
      ],
      "draggable": true,
      "metadata": {
        "subsystem": "Compositor v2",
        "uptimeSec": 1284,
        "activeWorkspaces": 4
      }
    },
    {
      "id": "os-terminal-node",
      "label": "Command Shell Surface",
      "kind": "sensor",
      "colorHex": "#10b981",
      "position": [
        -3.1,
        1.15,
        0.6
      ],
      "scale": [
        0.95,
        1.9,
        0.95
      ],
      "metadata": {
        "windowTarget": "Terminal",
        "shell": "xsh-posix",
        "status": "READY"
      }
    },
    {
      "id": "os-notes-node",
      "label": "Persistent Memory Pad",
      "kind": "monument",
      "colorHex": "#a855f7",
      "position": [
        3.1,
        0.6,
        0.6
      ],
      "scale": [
        0.95,
        0.95,
        0.95
      ],
      "metadata": {
        "windowTarget": "Notes",
        "storage": "localStorage",
        "encrypted": "session"
      }
    },
    {
      "id": "os-telemetry-node",
      "label": "GPU & Frame Telemetry",
      "kind": "sensor",
      "colorHex": "#f59e0b",
      "position": [
        0,
        1.2,
        -2.8
      ],
      "scale": [
        0.9,
        2.2,
        0.9
      ],
      "metadata": {
        "windowTarget": "Telemetry Monitor",
        "backend": "WebGL2",
        "pipeline": "Adaptive"
      }
    }
  ]
};
