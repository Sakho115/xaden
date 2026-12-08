# XADEN System Architecture

This document maps the implemented architecture of Xaden v2.6 across orchestration, specialist contracts, 3D rendering, application generation, persistence, and verification.

---

## 1. Layered Module Map

| Layer | Directory | Responsibilities |
| --- | --- | --- |
| **Domain Core** | `src/core/` | Types, 7 specialist contracts, DAG engine, intent/tech planner, command/path security, 5-tier render profiles, plugin registry. |
| **3D Engine** | `src/engine3d/` | WebGL1/2 + WebGPU probing, hysteresis-gated `AdaptiveRenderController`, `UniversalSceneEngine`, procedural meshes/textures/PMREM, interaction rig, keyframe/AABB physics, lazy asset loader with procedural fallbacks. |
| **App Generators** | `src/generators/` | Domain blueprint compiler (`blueprint.ts`) and buildable React + TypeScript + Three.js + optional `node:http` persistence scaffolding (`scaffold.ts`). |
| **Runtime Server** | `server/` | Orchestrator loop (`orchestrator.ts`), model adapters (`adapters.ts`), atomic JSON persistence (`persistence.ts`), symlink-safe file locks & snapshots (`workspace.ts`), Playwright/`tsc`/`vite` verifier (`verifier.ts`), dist analyzer (`performance.ts`), HTTP + SSE API (`httpServer.ts`). |
| **CLI** | `cli/xaden.ts` | Command-line interface for diagnostics, headless DAG execution, resume, verification, and bundle inspection. |
| **Control Center UI** | `src/components/`, `src/App.tsx` | React frontend with lazy-loaded R3F Synapse Matrix (`NeuralScene`), DAG graph + handoff inspector, Delivery/Adapter panel, Adaptive 3D Studio, and Command Bar. |
| **Flagship Demos & Benchmarks** | `demos/`, `scripts/`, `benchmarks/` | Reproducible demo generation (`scripts/generateDemos.mjs`), visual capture (`scripts/captureScreenshots.mjs`), and empirical benchmark suite (`benchmarks/runBenchmarks.mjs`). |

---

## 2. Specialist Contracts & Work Differentiation

Seven specialist roles live in `src/core/specialists.ts`, each declaring explicit `inputRequirements`, `outputContract`, `executionLimits`, `errorHandlingPolicy`, and `verificationRequirements`:

| Specialist | Role | Default Work Kind (`TaskWorkKind`) | Primary Owned Artifacts |
| --- | --- | --- | --- |
| **Xaden** | Chief Orchestrator | `planning` | DAG plans, arbitration, bounded recovery |
| **Christian** | Research & Documentation | `advisory` / `implementation` | Dependency audit (`package.json`), `.xaden/HANDOVER.md` |
| **Zade** | 3D Architecture & Graphics | `implementation` | `src/scene/buildScene.ts`, `src/engine3d/` |
| **Michael** | UI/UX & Experience Design | `implementation` | `src/styles/theme.css`, `src/components/HudControls.tsx` |
| **Damon** | Performance & Adaptive Budget | `implementation` | `src/performance/adaptiveConfig.ts` |
| **Warner** | Application & Backend Integration | `integration` | `src/App.tsx`, `src/state/appStore.ts`, `server/appServer.mjs` |
| **Ronan** | Verification & Recovery QA | `verification` | Build, TypeScript, Playwright, and runtime audits |

When a task runs through a read-only planning adapter (`agy --mode plan`) or a non-writing spec pass, `task.advisoryOnly` is recorded as `true`. Tasks that write validated files (`proposedFiles` constrained inside `task.filesScope`, materialized integration scaffolds, handover artifacts, or verification reports) record `task.advisoryOnly = false`.

---

## 3. DAG Scheduling & Parallel Safety

`DagEngine` (`src/core/dag.ts`):
1. Validates all `dependsOn` links exist and performs Kahn topological sorting to detect cycles before execution.
2. Groups independent tasks into parallel stages (`batches`).
3. Enforces per-file lock compatibility (`getReadyTasks`) so concurrent running tasks cannot touch overlapping `filesScope` paths.
4. Propagates failures cleanly (`propagateBlockers`): downstream dependents become `blocked` until retried via `POST /api/runs/:id/tasks/:taskId/retry` or rolled back to a workspace checkpoint.

---

## 4. Model Adapter Routing (`server/adapters.ts`)

`ModelAdapterRegistry` routes execution per `run.executionMode`:
- `auto`: Honors `XADEN_MODEL_PROVIDER` override if configured and ready; otherwise selects `agy-cli` -> `gemini-rest` -> `openai-compatible` -> `deterministic`.
- `agy`: Runs `AgyCliExecutionAdapter` (`agy --agent <id> --mode plan --disable-slash-commands --output-format json --json-schema ...`).
- `openai-compatible`: Sends strict JSON-schema prompts to `${XADEN_OPENAI_BASE_URL}/chat/completions` (`Authorization: Bearer ...` optional for local endpoints like Ollama/vLLM).
- `gemini-rest`: Posts to `${XADEN_GEMINI_BASE_URL}/models/${XADEN_GEMINI_MODEL}:generateContent` using `x-goog-api-key` HTTP headers (never query-string keys).
- `deterministic`: Executes zero-network local specification, scaffolding, verification, and documentation workflows cleanly.

---

## 5. Adaptive 3D Pipeline

1. **Initial Load Budget**: `NeuralScene`, `AdaptiveStudioView`, `BloomEffects`, and `ExecutionModal` are dynamically imported via `React.lazy`; Vite `modulePreload` is disabled and `three-loaders` (`GLTFLoader`, `OBJLoader`, `FBXLoader`, `SVGLoader`) is split from `three-core` (`vite.config.ts`).
2. **Generated Applications**: All generated `src/App.tsx` modules lazy-load `./adaptiveEngine` inside `useEffect`, preserving compact initial JS bundles (`~231 KB` in verified flagship demos vs `~798 KB` total JS).
3. **Runtime Scaling (`Ultra`..`Low`)**: Controls device pixel ratio clamping, shadow map casting/resolution, geometry segment detail, instanced building radius, particle draw-range (`BufferGeometry.setDrawRange`), and frame pacing interval.
