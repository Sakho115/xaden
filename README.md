# XADEN // NEURAL CORE v2.6

General-purpose, autonomous, multi-agent 3D architecture and application creation framework + real-time Control Center.

## Architecture Overview

- **Core Orchestration & Security (`src/core/`)**:
  - `specialists.ts` — Extensible specialist registry (`xaden` orchestrator + `zade`, `warner`, `michael`, `damon`, `ronan`, `christian`, plus runtime custom specialist plugins).
  - `dag.ts` — Directed Acyclic Graph (DAG) validation, cycle detection, topological batching, file-lock collision avoidance, and blocker propagation.
  - `planner.ts` — Intent analysis, domain classification, minimal-dependency technology stack selection (`three`, `react-three-fiber`, `babylonjs`/`playcanvas` descriptors, `webgpu` with `webgl2` fallback, physics, backend/DB), and Context Economics prompt compiler.
  - `security.ts` — Lexical + symlink-safe workspace boundary guards, command risk classification (`READ | WRITE | EXECUTE | NETWORK | EXTERNAL | DESTRUCTIVE`), human approval policies, and secret redaction.
  - `profiles.ts` — 5-tier device-adaptive rendering profiles (`ultra`, `high`, `balanced`, `performance`, `low`) and hardware capability profile recommender.
  - `plugins.ts` — Modular plugin registry for specialists, model adapters, tools, render engines, asset pipelines, test runners, deployment targets, and application templates.

- **Universal 3D Architecture & Adaptive Engine (`src/engine3d/`)**:
  - `capabilities.ts` — Browser WebGL1/WebGL2/WebGPU, memory, CPU concurrency, DPR, viewport, `prefers-reduced-motion`, network Save-Data, and battery probing.
  - `adaptiveController.ts` — Rolling FPS/frame-time watchdog with hysteresis-gated profile scaling and DPR clamping.
  - `sceneEngine.ts` — Reusable `UniversalSceneEngine` with procedural PMREM environment fallback, visibility/offscreen pausing, demand-based rendering, `webglcontextlost`/`restored` recovery, live `gl.info` telemetry, and full resource disposal.
  - `procedural.ts` — Deterministic procedural textures, FBM heightfield terrain, instanced cities, modular PBR vehicles, planetary bodies, and GPU particle clouds.
  - `assets.ts` — Lazy format loaders (`GLTF/GLB`, `OBJ`, `FBX`, `SVG`, `HDR`, textures) with caching and automatic procedural offline fallbacks.
  - `interaction.ts` & `animationPhysics.ts` — Pointer raycast selection, plane dragging, keyboard/touch controls, bidirectional UI-to-3D event bus, keyframe timelines, orbital mechanics, and AABB/sphere physics.

- **Application & Blueprint Generators (`src/generators/`)**:
  - `blueprint.ts` & `scaffold.ts` — Synthesizes domain-tailored, buildable multi-file React + TypeScript + Three.js projects (and Node HTTP persistence servers when backend/auth/DB features are requested).

- **Execution, Persistence, Verification & Control Server (`server/`, `cli/`)**:
  - `adapters.ts` — `AgyCliExecutionAdapter` using the documented `agy --agent <id> --output-format json --json-schema ...` CLI surface alongside `deterministic` scaffolding/verification operations.
  - `persistence.ts` & `workspace.ts` — Atomic persisted runs, checkpoints, project manifests reconciled against disk hashes, per-file ownership locks, and snapshot rollback.
  - `verifier.ts` & `performance.ts` — Real `tsc`, `eslint`, `node --test`, `vite build`, Playwright Chromium/Firefox 3D/DOM/responsive checks, bounded failure recovery, and measured bundle/FPS telemetry.
  - `httpServer.ts` & `cli/xaden.ts` — Zero-dependency `node:http` + Server-Sent Events (SSE) server and CLI.

## Commands

```bash
npm run build        # Typecheck app + server and build Vite bundle
npm run lint         # ESLint across src/, server/, cli/, tests/
npm test             # Run Node unit & integration test suite
npm run server       # Start Xaden Control Server on http://127.0.0.1:4242
npm run dev          # Start Vite dev server (proxies /api to 127.0.0.1:4242)
npm run xaden -- help
```
