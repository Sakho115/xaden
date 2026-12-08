<p align="center">
  <img src="docs/assets/xaden-banner.svg" alt="XADEN // NEURAL CORE v2.6 — Autonomous Multi-Agent 3D Engineering Framework" width="100%" />
</p>

<p align="center">
  <strong>An Autonomous, Model-Agnostic Multi-Agent 3D Architecture &amp; Application Engineering Platform</strong>
</p>

<p align="center">
  <a href="#visual-showcase--screenshots">Screenshots</a> •
  <a href="#flagship-3d-demos">Flagship Demos</a> •
  <a href="#system-architecture">Architecture</a> •
  <a href="#specialist-roster--contracts">Specialists</a> •
  <a href="#supported-domains--tech-stack-selection">13 Domains</a> •
  <a href="#5-tier-adaptive-3d-rendering-pipeline">Adaptive Engine</a> •
  <a href="#http--sse-api-reference">API Reference</a> •
  <a href="#benchmarks--verification-evidence">Benchmarks</a> •
  <a href="#quick-start--github-deployment">Quick Start</a>
</p>

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Overview

**XADEN v2.6** transforms a natural-language product or 3D engineering directive into a complete, type-checked, bundle-optimized, Playwright-verified React + TypeScript + Three.js application (plus a live `node:http` persistence server when backend capabilities are requested).

Rather than routing every request to one fixed template or one single prompt loop, Xaden decomposes requirements through an explicit **Directed Acyclic Graph (DAG)** orchestrator (`XadenOrchestrator`), dispatches parallel specialist passes with non-overlapping file ownership (`WorkspaceController`), integrates code artifacts into isolated target workspaces, and gates delivery on real compiler (`tsc --noEmit`), Vite bundler, and headless browser telemetry (`VerificationRunner`).

**Core Design Invariants:**
- **Measured vs. Estimated Integrity:** Runtime metrics follow `MeasuredValue<T>` (`status: 'measured' | 'estimated' | 'unavailable'`), distinguishing live WebGL/Node observations from fallbacks.
- **Advisory vs. Materialized Separation:** Read-only planning adapters (`agy --mode plan`) record `task.advisoryOnly = true` instead of impersonating file edits; workspace writes go strictly through scoped `proposedFiles`, deterministic generators, or bounded recovery.
- **Deferred 3D Budget:** Initial navigation routes avoid loading WebGL bundles (`modulePreload: false`), deferring heavy Three.js chunks (`304.1 KB` initial transfer on Neural Core; `580.4 KB` saved on generated application startup).
- **Zero Concealed Warnings or Escapes:** Path traversals, secret reads (`.env`), unsafe commands, untrusted cross-origin `Origin` headers, and >500 KB static bundler warnings remain transparently enforced and reported.

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Visual Showcase & Screenshots

Every screenshot below was captured directly against live production builds (`scripts/captureScreenshots.mjs`) using headless Chromium with WebGL2 enabled.

### Control Center — Neural Core UI (`v2.6.0`)

#### 1. 3D Synapse Matrix & Specialist Telemetry (`3D CORE`)

![XADEN Neural Core 3D Synapse Matrix](docs/screenshots/neural-core.png)

| Region | Implemented Modules & Live Behavior |
| --- | --- |
| **Top Status HUD (`HeaderHUD`)** | Live SSE server connection indicator, FPS (`requestAnimationFrame`), WebGL draw calls (`gl.info.render.calls`), active worker counter, execution mode indicator, live profile selector (`Ultra`..`Low`), `UI: HIGH / ECO` toggle, orbit auto-rotate, reset, and diagnostic trigger. |
| **Left Telemetry Rail (`TelemetryPanel`)** | Real Node OS host CPU load (`os.loadavg()[0]`), host RAM (`os.totalmem - os.freemem`), WebGL2/WebGPU capability probe summary, Context Economics objective card (`QUALITY × USEFULNESS × VERIFIABILITY / (TOKENS × LATENCY × RESOURCE COST)`), and live 7-stage operating loop state. |
| **Center Lazy 3D Viewport (`NeuralScene`)** | Dynamically imported React Three Fiber + Drei canvas featuring custom GLSL shaders (Fresnel energy-band Xaden core + interleaved-gradient-noise dithered backdrop), orbital specialist icosahedra (`1`–`7` keyboard shortcuts), animated synapse particle conduits, and optional post-processing bloom (`Ultra`/`High`). |
| **Right Specialist Inspector (`SpecialistInspector`)** | Quick target ribbon (`XADEN`, `ZADE`, `WARNER`, `MICHAEL`, `DAMON`, `RONAN`, `CHRISTIAN`), live active/completed/failed counters, efficiency score, domain expertise tags, sanitized agent definition path (`~/.gemini/config/agents/<id>/agent.md`), routing heuristic, capability bars, and system constraints. |
| **Bottom Directive Terminal (`CommandBar`)** | 7 one-click domain blueprint triggers (`Solar System 3D`, `3D Car Configurator`, `3D E-Commerce + API`, `Arch City Viz`, `3D Arena Game`, `Spatial OS Desktop`, `Digital Twin`), prompt input, optional target directory field, and 5-mode execution selector (`auto`, `agy`, `openai-compatible`, `gemini-rest`, `deterministic`). |

---

#### 2. Live Execution DAG & Structured Handoffs (`DAG GRAPH`)

![XADEN Execution DAG and Structured Specialist Handoffs](docs/screenshots/execution-graph.png)

- **Topological Parallel Batches:** `DagEngine.validate()` partitions tasks into conflict-free parallel stages (`STAGE 1` → `STAGE 2` → `STAGE 3`), preventing concurrent tasks from mutating overlapping `filesScope` paths.
- **Work-Kind & Materialization Badges:** Every node explicitly prints its execution engine (`agy-cli`, `openai-compatible`, `gemini-rest`, `deterministic`), `TaskWorkKind` (`planning`, `advisory`, `implementation`, `integration`, `verification`), measured duration, token usage, and `ADVISORY` vs. `WRITTEN` state.
- **Interactive Controls:** Supports live `PAUSE`, `RESUME`, `CANCEL`, manual `CHECKPOINT`, workspace `ROLLBACK`, `RETRY TASK` on failed/blocked steps, human `APPROVE`/`REJECT` approval cards for risky tasks, and inspectable upstream handoff trails.

---

#### 3. Project Delivery Gate & Model Adapter Inspector (`DELIVERY`)

![XADEN Project Delivery Gate and Verification Inspector](docs/screenshots/delivery-inspector.png)

- **Architecture & Tech Stack Card:** Documents the selected rendering engine, GPU backend, physics solver, backend target, minimal runtime dependency list, and planner rationale.
- **Measured Performance Telemetry:** Reads real files under `dist/` (`PerformanceAnalyzer.analyzeDist`) to display measured Initial JS (`231.9 KB` on solar-app preview), Total JS (`798.7 KB`), production build duration (`3979 ms`), browser FPS (`34.5 FPS`), and explicit warnings when lazy 3D chunks exceed `500 KB`.
- **Verification Evidence (`[PASSED]`):** Lists individual check verdicts and durations across TypeScript (`tsc --noEmit`), Vite build, Playwright runtime console/page-error audit, 3D canvas bounds check, desktop + mobile layout overflow check, and browser frame-rate sampling.
- **Disk Manifest & Adapter Matrix:** Inspects live workspace files tracked in `.xaden/manifest.json` alongside model provider readiness (`Antigravity CLI`, `OpenAI-Compatible REST`, `Gemini REST API`, `Deterministic Generator`) and documented engine/hardware boundaries.

---

#### 4. Universal 3D Engine Sandbox (`3D STUDIO`)

![XADEN Adaptive 3D Studio Sandbox](docs/screenshots/adaptive-studio.png)

- **Live WebGL / Hardware Probe Banner:** Displays exact detected `WEBGL_debug_renderer_info` string, WebGPU fallback status, active WebGL2 path, selected 3D mesh ID, frame rate (`FPS`), draw calls, triangle count (`TRIS`), and live pixel ratio (`DPR`).
- **Four Interactive Procedural Presets (`SOLAR`, `VEHICLE`, `CITY`, `TERRAIN`):** Powered directly by `UniversalSceneEngine` (`src/engine3d/sceneEngine.ts`) and `src/engine3d/procedural.ts` with OrbitControls, raycast selection, resize/intersection observers, visibility throttling, and deterministic WebGL disposal on unmount.
- **Instant 5-Profile Live Switching:** Click `Ultra`, `High`, `Balanced`, `Performance`, or `Low` to observe live pixel ratio, shadow casting, geometry segment complexity, and particle density adaptation in real time.

---

### Flagship 3D Demos

Generated end-to-end by `XadenOrchestrator` (`npm run demos`), compiled cleanly with `tsc --noEmit && vite build`, and verified in headless Chromium across `1366×840` desktop and `390×844` mobile viewports with zero runtime or layout errors.

#### 5. Architectural City Visualization (`demos/architectural-world`)

![Architectural World 3D Demo](docs/screenshots/demo-architectural-world.png)

- **Domain:** `architecture-viz` • **Stack:** Three.js (`webgpu-with-webgl2-fallback`), React 19, TypeScript
- **3D Scene Features:** Multi-octave basin heightfield terrain (`fbm` valley relief with elevation vertex coloring), instanced downtown skyline district split by orthogonal arterial avenues, sculpted monumental landmarks (`Helios Civic Pavilion` dome, `Waterfront Horizon Tower` spire with rotating halo rings, `Clean Energy Microgrid` beacon), and adaptive particle clouds scaled via `BufferGeometry.setDrawRange`.
- **Interactive Controls:** Dynamic `Sun Elevation (10°–85°)` and `Sun Azimuth (0°–360°)` shadow sliders, `Simulation Speed`, search filtering, landmark camera focus (`focusEntity`), zone metadata inspector, and 5-tier quality switching (`Ultra` → `Low`).

```bash
npm run demos          # Regenerates & verifies all 3 demos
vite preview --port 4173 -- --cwd demos/architectural-world   # Or cd demos/architectural-world && npm run dev
```

---

#### 6. Interactive Spatial Desktop OS (`demos/spatial-desktop`)

![Interactive Spatial Desktop OS Demo](docs/screenshots/demo-spatial-desktop.png)

- **Domain:** `desktop-os` • **Stack:** Three.js (`webgl2`), React Window Compositor, `localStorage` persistence
- **3D + Compositor Integration:** Combines an interactive 3D spatial kernel workspace behind draggable, focus-layered (z-index managed) translucent glass OS windows with minimize (`_`), maximize (`□`), close (`×`), a bottom taskbar dock, and full mobile stack adaptation (`<= 900px`).
- **Built-in Working Spatial Apps:**
  - **`XSH Terminal`:** Interactive shell accepting `help`, `status` (live backend/profile/FPS/drawCalls), `apps`, `profile <ultra|high|balanced|performance|low>`, `date`, `echo <msg>`, and `clear`.
  - **`Spatial Notes`:** Persistent scratchpad synced to `localStorage` (`xaden_os_notes`) with character count and page-reload durability.
  - **`Telemetry Monitor` & `3D Kernel Studio`:** Real-time FPS, draw calls, triangle counts, motion pause/resume, and camera reset.

---

#### 7. Full-Stack 3D E-Commerce Platform (`demos/commerce-3d`)

![Full-Stack 3D E-Commerce Showcase Demo](docs/screenshots/demo-commerce-3d.png)

- **Domain:** `ecommerce-3d` • **Stack:** Three.js + React + bundled `node:http` REST & static asset server (`server/appServer.mjs`)
- **Distinct Procedural Hardware Catalog:** Four purpose-built procedural 3D hardware models (`AeroChrono Titanium Watch`, `Helios Spatial XR Visor`, `Pulse Acoustic Core`, `Vertex Studio Control Dock`) rotating on beveled pedestals.
- **Full-Stack Features:** Category filter pills (`All`, `Wearables`, `Spatial XR`, `Audio`, `Accessories`), live text search, finish material swatches (`Cyan Anodized`, `Brushed Silver`, `Matte Crimson`, `Violet Carbon`, `Solar Gold`) mutating active PBR materials in real time, quantity cart drawer, buyer receipt input, local-origin CORS protection, `GET /api/products`, `GET/POST /api/orders` persisted to `.data/store.json`, and automatic order history reload.

```bash
cd demos/commerce-3d
../../node_modules/.bin/vite build   # Or build via npm run demos from repo root
PORT=4343 node server/appServer.mjs  # Serves dist/ + /api/products + /api/orders on http://127.0.0.1:4343
```

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## System Architecture

```mermaid
flowchart LR
  User["User / CLI / Neural Core UI"] -->|Directive + Mode| API["HTTP + SSE Server (server/httpServer.ts)"]
  API --> Orch["XadenOrchestrator (server/orchestrator.ts)"]
  Orch --> Planner["Intent & Stack Planner (src/core/planner.ts)"]
  Planner --> DAG["DAG Scheduler & File Locks (src/core/dag.ts)"]

  subgraph Adapters["Model-Agnostic Specialist Adapters (server/adapters.ts)"]
    Agy["agy-cli (Read-Only Plan Dispatch)"]
    OAI["openai-compatible (/chat/completions)"]
    Gem["gemini-rest (x-goog-api-key)"]
    Det["deterministic (Local Engine)"]
  end

  DAG --> Adapters
  Adapters --> WS["WorkspaceController (server/workspace.ts)"]
  WS --> Gen["Blueprint & Scaffold Generators (src/generators/)"]
  Gen --> Ver["VerificationRunner: tsc + vite build + Playwright (server/verifier.ts)"]
  Ver -->|Pass| Perf["PerformanceAnalyzer + Manifest (server/performance.ts)"]
  Ver -->|Fail| Rec["Bounded Recovery (Max 2 Attempts + Snapshots)"]
  Rec --> Ver
```

### Multi-Agent Execution & Bounded Recovery Sequence

```mermaid
sequenceDiagram
  autonumber
  actor Operator
  participant API as HTTP/SSE Server
  participant Orch as XadenOrchestrator
  participant Specs as DAG Specialists
  participant WS as WorkspaceController
  participant QA as VerificationRunner (Ronan)

  Operator->>API: POST /api/runs { prompt, executionMode }
  API-->>Operator: 202 Accepted + SSE run-updated
  Orch->>Specs: Batch parallel ready tasks (compiled UPSTREAM_HANDOFFS)
  Specs-->>Orch: JSON Handoff + optional scoped proposedFiles
  Orch->>WS: acquireLocks() -> writeTextAtomic() -> releaseLocks()
  Orch->>QA: tsc --noEmit + vite build + Playwright Desktop/Mobile
  alt Any QA Check Fails
    QA-->>Orch: Unresolved failures + stderr trace
    Orch->>WS: attemptBuiltInRepair() / Specialist diagnosis (bounded <= 2 retries)
    Orch->>QA: Re-verify repaired workspace
  end
  QA-->>Orch: VerificationReport (passed: true) + PerformanceBaseline
  Orch-->>Operator: SSE telemetry + persisted .xaden/manifest.json + HANDOVER.md
```

For full module-by-module design notes, see [`ARCHITECTURE.md`](ARCHITECTURE.md).

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Specialist Roster & Contracts

Each specialist in [`src/core/specialists.ts`](src/core/specialists.ts) declares explicit input requirements, output contracts, execution timeouts, retry ceilings, file limits, and verification requirements:

| ID | Name | Role | Work Kind | Max Duration | Retries | Max Files / Task | Primary Owned Scopes |
| --- | --- | --- | --- | ---: | ---: | ---: | --- |
| `xaden` | **XADEN** | Chief Orchestrator | `planning` | 120s | 2 | 25 | DAG architecture, locks, recovery arbitration |
| `zade` | **ZADE** | 3D & Graphics Specialist | `implementation` | 90s | 2 | 10 | `src/scene/buildScene.ts`, `src/engine3d/` |
| `warner` | **WARNER** | Application Architect | `integration` | 90s | 2 | 16 | `src/App.tsx`, `src/state/appStore.ts`, `server/appServer.mjs` |
| `michael` | **MICHAEL** | UI/UX & Visual Systems | `implementation` | 60s | 2 | 8 | `src/styles/theme.css`, `src/components/HudControls.tsx` |
| `damon` | **DAMON** | Performance Engineer | `implementation` | 60s | 2 | 6 | `src/performance/adaptiveConfig.ts` |
| `ronan` | **RONAN** | QA, Debug & Reliability | `verification` | 120s | 3 | 6 | `tests/verify.mjs`, `tsc`, Vite, Playwright QA |
| `christian` | **CHRISTIAN** | Research & Docs | `advisory` / `implementation` | 60s | 2 | 6 | `package.json`, `ARCHITECTURE.md`, `.xaden/HANDOVER.md` |

Custom worker specialists can be registered dynamically via `POST /api/plugins/specialists` (validated by `/^[a-z][a-z0-9_-]{1,31}$/`; overriding orchestrator `xaden` is forbidden).

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Supported Domains & Tech Stack Selection

`analyzeIntent()` and `selectTechnologyStack()` in [`src/core/planner.ts`](src/core/planner.ts) classify prompts across **13 3D application domains** and choose dependencies cleanly instead of forcing unnecessary backend or physics overhead:

| Domain ID | Trigger Examples | Default Render Engine | Default Physics | Backend When Requested |
| --- | --- | --- | --- | --- |
| `solar-system` | Planets, orbital mechanics, cosmos | `three` | `verlet-particles` | `none` |
| `configurator` | Car configurator, customizer | `three` | `none` | `node-http-json` / `node-http-sqlite` |
| `ecommerce-3d` | 3D store, catalog, cart, checkout | `three` | `none` | `node-http-json` / `node-http-sqlite` |
| `architecture-viz` | City visualization, urban blocks, interiors | `three` | `none` (`webgpu-with-webgl2-fallback`) | Optional |
| `game-3d` | Arena game, player controls, score | `three` | `kinematic-aabb` | Optional / Realtime |
| `desktop-os` | Operating system desktop, spatial windows | `three` | `none` | `localStorage` / Optional API |
| `scientific-sim` | Fluid/wave/climate physics simulation | `three` | `verlet-particles` | Optional |
| `virtual-lab` | Chemistry/physics workbench, experiments | `three` | `kinematic-aabb` | Optional |
| `data-viz` | 3D spatial metrics, charts, dashboards | `three` | `none` | Optional API |
| `digital-twin` | Factory/IoT sensor twin, alerts | `three` | `none` | Optional telemetry API |
| `education-3d` | Anatomy, classroom, interactive tutorials | `three` | `none` | Optional progress store |
| `portfolio` | Futuristic showcase, personal site | `three` | `none` | `none` |
| `general-3d` | Open-ended interactive 3D studio | `three` | `none` | `none` |

Explicit prompt keywords (`react three fiber` / `r3f`, `rapier`, `cannon`, `babylon`, `playcanvas`) select the corresponding stack configuration automatically.

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## 5-Tier Adaptive 3D Rendering Pipeline

<p align="center">
  <img src="docs/assets/adaptive-tiers.svg" alt="XADEN 5-Tier Adaptive Rendering Pipeline" width="100%" />
</p>

[`src/core/profiles.ts`](src/core/profiles.ts) and [`src/engine3d/adaptiveController.ts`](src/engine3d/adaptiveController.ts) adjust GPU load cleanly across hardware tiers, downgrading on sustained frame drops (`< 28 FPS`) and throttling software rasterizers (`SwiftShader`, `llvmpipe`), `Save-Data`, low battery (`< 20%`), `prefers-reduced-motion`, or low-memory viewports:

| Profile | DPR Range | Shadows | Shadow Map | AA | Post / Bloom | Particles | Geometry Detail | Texture Scale | Max Point Lights | Target Rate | Demand Render |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | --- |
| `ultra` | `1.0 – 2.0` | On | `2048px` | On | On / On | `100%` | `100%` | `100%` | `6` | `60 Hz` | `false` |
| `high` | `1.0 – 1.5` | On | `1024px` | On | On / On | `75%` | `85%` | `100%` | `4` | `60 Hz` | `false` |
| `balanced` | `1.0 – 1.25` | On | `512px` | On | Off / Off | `50%` | `65%` | `75%` | `3` | `60 Hz` | `false` |
| `performance` | `0.85 – 1.0` | Off | `0px` | Off | Off / Off | `30%` | `45%` | `50%` | `2` | `30 Hz` | `false` |
| `low` | `0.75 – 1.0` | Off | `0px` | Off | Off / Off | `15%` | `25%` | `25%` | `1` | `24 Hz` | `true` |

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Model-Agnostic Execution Adapters

[`server/adapters.ts`](server/adapters.ts) routes specialist prompts through `ModelAdapterRegistry`:

| Mode Flag / Enum | Adapter Class | Behavior & Configuration |
| --- | --- | --- |
| `auto` | `ModelAdapterRegistry` | Respects `XADEN_MODEL_PROVIDER` if set; otherwise selects `agy-cli` → `gemini-rest` → `openai-compatible` → `deterministic`. |
| `agy` | `AgyCliExecutionAdapter` | Runs `agy --agent <id> --mode plan --disable-slash-commands --output-format json --json-schema ...` with multi-turn JSON envelope parsing (`advisoryOnly: true`). |
| `openai-compatible` | `OpenAICompatibleAdapter` | Calls `${XADEN_OPENAI_BASE_URL}/chat/completions` (`https://api.openai.com/v1` default, or Ollama/vLLM/LM Studio base URLs) with strict JSON response formatting and scoped `proposedFiles`. |
| `gemini-rest` | `GeminiRestAdapter` | Calls `${XADEN_GEMINI_BASE_URL}/models/${XADEN_GEMINI_MODEL}:generateContent` (`gemini-2.5-flash` default) authenticating strictly via `x-goog-api-key` headers (never query-string keys). |
| `deterministic` | Built-in Engine | Zero-API deterministic planning, 3D scaffolding, `tsc`/Vite/Playwright QA verification, and handover generation. |

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## HTTP + SSE API Reference

All Control Server routes are implemented in [`server/httpServer.ts`](server/httpServer.ts) on `127.0.0.1:4242` (`XADEN_PORT`) with local-origin CORS enforcement (`localhost` / `127.0.0.1` / `XADEN_ALLOWED_ORIGINS`) and `1 MB` JSON body limits:

| Method & Route | Description |
| --- | --- |
| `GET /api/health` | Server health, version (`2.6.0`), `agyAvailable`, adapter availability array, and `workspaceRoot`. |
| `GET /api/state` | Full hydrated snapshot: specialists, live OS telemetry, active run, run history, logs, plugins, and workspace inspection. |
| `GET /api/events` | Server-Sent Events stream emitting `state`, `log`, `run-updated`, `task-updated`, `handoff`, `approval-required`, `verification`, and `telemetry`. |
| `GET /api/projects/inspect?dir=<rel>` | Lexically sandboxed workspace inspection (`403` on path traversal), file list, `package.json`, and reconciled `.xaden/manifest.json`. |
| `GET /api/demos` | Lists built flagship demos under `demos/` with manifest, `hasDist` readiness, latest verification, and baseline telemetry. |
| `GET /api/benchmarks` | Serves machine-readable `BENCHMARKS.json` metrics when generated. |
| `POST /api/runs` | Validates `prompt` (3–4000 chars), `executionMode`, and `targetProjectDir`; launches a background DAG run (`202`). |
| `POST /api/runs/:id/{pause,resume,cancel}` | Controls live DAG execution state and persists to `.xaden-state/`. |
| `POST /api/runs/:id/checkpoints` | Captures a workspace snapshot checkpoint (`{ label }`) -> `201`. |
| `POST /api/runs/:id/rollback` | Restores workspace files and DAG state to a given `checkpointId`. |
| `POST /api/runs/:id/tasks/:taskId/retry` | Re-queues a failed task, unblocks downstream `blocked` tasks, and resumes execution. |
| `POST /api/runs/:id/approvals/:aprId` | Records `approved` or `rejected` decision for guarded tasks and resumes on approval. |
| `POST /api/projects/verify` | Executes real `tsc`, build, and Playwright verification on the target workspace and records performance baselines. |
| `POST /api/profile` | Switches server telemetry quality tier (`ultra`, `high`, `balanced`, `performance`, `low`). |
| `POST /api/plugins/specialists` | Registers a schema-validated custom worker specialist (`400` on invalid ID or `xaden` overwrite). |

---

## CLI & NPM Scripts

| Command | Action |
| --- | --- |
| `npm run dev` | Start Vite frontend dev server (`http://127.0.0.1:5173`, proxying `/api` -> `http://127.0.0.1:4242`). |
| `npm run server` | Compile server TypeScript and launch HTTP + SSE Control Server on `127.0.0.1:4242`. |
| `npm run build` | Run strict `tsc -b`, `tsc -p tsconfig.server.json`, and Vite production build (`dist/` + `dist-server/`). |
| `npm run lint` | Run ESLint across `src/`, `server/`, `cli/`, and `tests/`. |
| `npm test` | Build server TypeScript and run all Node test suites (`dist-server/tests/*.test.js`). |
| `npm run demos` | Regenerate all 3 flagship demos via `XadenOrchestrator` and run end-to-end Playwright + backend QA. |
| `npm run benchmark` | Measure builds, bundles, and desktop/mobile Chromium FPS across profiles -> `BENCHMARKS.json` & `BENCHMARKS.md`. |
| `node tests/acceptance.mjs` | Run end-to-end A–H acceptance suite (including live parallel `agy` CLI specialists when present). |
| `npm run xaden -- <cmd>` | Direct CLI: `status`, `doctor`, `server`, `run`, `resume`, `verify`, `benchmark`. |

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Benchmarks & Verification Evidence

Reproducible benchmarks live in [`BENCHMARKS.md`](BENCHMARKS.md) and [`BENCHMARKS.json`](BENCHMARKS.json), measured on Linux x64 (`Intel Core i3-1005G1`, 4 cores, Node v20.20.2, headless Chromium with **software WebGL `SwiftShader`** rasterization):

- **Unit & Integration Test Suite (`npm test`):** **19/19 passed** (`0 failed, 0 skipped` in `24,906 ms`) covering DAG acyclicity, file-ownership locking, security sandboxing, `OpenAICompatibleAdapter` & `GeminiRestAdapter` handoff routing and `filesScope` confinement, `retryTask`, approval gates, pause/resume across server restart, TS failure recovery, local-origin CORS validation, and all 5 render quality tiers.
- **Acceptance Suite (`node tests/acceptance.mjs`, Tests A–H):** All 8 acceptance scenarios passed cleanly including full-stack checkout API persistence, bounded TS error recovery (`1 recovery attempt`), and live parallel `agy` CLI execution across `zade`, `michael`, `damon`, and `warner` (`103,236` tokens across `5` handoffs).
- **Neural Core Control Center (`dist/`):**
  - Cold initial JS transferred: `311,578 B` (`304.1 KB` reported in `BENCHMARKS.md` prior to UI polish) vs. `737.32 kB` (`187.09 kB` gzip) deferred `three-core` and `131.14 kB` (`41.10 kB` gzip) `three-loaders`.
- **Flagship Demos (`Ultra` → `Low` under software SwiftShader):**

| Demo | Initial JS | Total JS | `Ultra` Desktop | `Balanced` Desktop | `Low` Desktop | Mobile (`390×844`) | Mobile Overflow |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `architectural-world` | `231.6 KB` | `798.4 KB` | `7.3 FPS` | `6.7 FPS` | `10.9 FPS` | `17.4 FPS` | `false` |
| `spatial-desktop` | `231.4 KB` | `798.2 KB` | `19.8 FPS` | `20.2 FPS` | `58.1 FPS` | `31.1 FPS` | `false` |
| `commerce-3d` | `231.6 KB` | `798.4 KB` | `30.9 FPS` | `30.0 FPS` | `52.0 FPS` | `60.6 FPS` | `false` |

> [!NOTE]
> Software-rasterized Chromium metrics (`SwiftShader`) measure CPU rasterization throughput and adaptive scaling deltas; physical discrete or mobile GPUs achieve substantially higher raw frame rates.

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Security Controls & Known Limitations

### Security (`SECURITY.md`)
- Workspace boundary resolution rejects traversal (`..`), symlink escapes, and sensitive secret files (`.env`, `.pem`, `.key`, `.git/`) via `WorkspaceBoundaryError` (`403`).
- `validateCommandPolicy()` flags destructive or piped-shell commands, routing high-risk actions through mandatory human approval gates.
- `redactSecrets()` masks OpenAI, Gemini (`AIza...`), AWS, GitHub, Bearer, and JWT secrets across logs, handoffs, and HTTP error responses.
- `httpServer.ts` and generated `server/appServer.mjs` enforce local-origin CORS whitelists, schema checks, and `1 MB` body size caps.

### Honest Supported Limitations
1. **Executable Engines:** `Three.js` and `React Three Fiber` are built-in executable engines. `Babylon.js` and `PlayCanvas` are registered in `PluginRegistry` as architecture descriptors (`builtinExecutable: false`).
2. **CLI Planning vs. File Writes:** `AgyCliExecutionAdapter` invokes `agy --mode plan` (`advisoryOnly: true`); file writes and bounded repairs run centrally through `WorkspaceController` and scaffolding generators (or bounded `proposedFiles` from REST adapters).
3. **Chunk Size Warning:** Vite's default `500 kB` chunk-size warning threshold is intentionally kept unraised; `three-core` (`737.32 kB` minified / `187.09 kB` gzip) exceeds it while remaining strictly deferred (`modulePreload: false`) off initial load.
4. **Demo Runner Default:** `npm run demos` invokes `deterministic` orchestration by default for offline reproducibility (`node scripts/generateDemos.mjs --mode=auto` enables configured LLM dispatch).

<p align="center">
  <img src="docs/assets/section-divider.svg" alt="" width="100%" />
</p>

## Repository Structure

```text
.
├── .github/workflows/ci.yml    # GitHub Actions lint, test, build & demo verification CI
├── BENCHMARKS.json / .md       # Reproducible machine- and human-readable telemetry reports
├── ARCHITECTURE.md / SECURITY.md / CONTRIBUTING.md / LICENSE
├── .env.example                # Safe provider/port configuration template
├── benchmarks/runBenchmarks.mjs
├── cli/xaden.ts                # CLI entrypoint (status, doctor, run, verify, benchmark, server)
├── demos/
│   ├── architectural-world/    # Flagship Demo 1: Interactive 3D city & terrain visualization
│   ├── spatial-desktop/        # Flagship Demo 2: Draggable floating OS windows over 3D
│   └── commerce-3d/            # Flagship Demo 3: Full-stack 3D hardware storefront + API
├── docs/
│   ├── assets/                 # Custom vector hero banner, tier chart & dividers (.svg)
│   └── screenshots/            # Verified Chromium UI & demo captures (.png)
├── scripts/
│   ├── generateDemos.mjs       # Reproducible multi-demo generator + E2E QA suite
│   └── captureScreenshots.mjs  # Automated Playwright screenshot generator
├── server/
│   ├── adapters.ts             # agy-cli, openai-compatible, gemini-rest & registry
│   ├── httpServer.ts           # Hardened HTTP + SSE Control Server
│   ├── orchestrator.ts         # XadenOrchestrator DAG execution & bounded recovery
│   ├── performance.ts          # Production dist chunk & baseline comparison analyzer
│   ├── persistence.ts          # Atomic disk state, checkpoints & hash-reconciled manifests
│   ├── verifier.ts             # tsc, build, and Playwright verification runner
│   └── workspace.ts            # Path-sandboxed atomic file locks & snapshot rollback
├── src/
│   ├── core/                   # DAG, planner, specialists, profiles, plugins, security, types
│   ├── engine3d/               # UniversalSceneEngine, capabilities, procedural builders, assets
│   ├── generators/             # Blueprint compiler & domain app/backend scaffolding
│   ├── components/             # Neural Core HUD, R3F 3D Synapse Mesh, DAG, Delivery & Studio
│   └── services/xadenClient.ts # Typed EventSource + REST frontend client
└── tests/                      # 19 Node unit/integration tests + A-H acceptance suite
```

---

## Quick Start & GitHub Deployment

### Run Locally

```bash
npm install
cp .env.example .env            # Optional: set XADEN_MODEL_PROVIDER / API keys
npm run build
npm run server                  # Serves Neural Core Control Center & API at http://127.0.0.1:4242
```

### Push to a New GitHub Repository

```bash
# Clean repository branch & remote push (after creating an empty repo on GitHub)
git branch -M main
git remote add origin https://github.com/<your-username>/xaden-neural-core.git
git push -u origin main
```

GitHub Actions (`.github/workflows/ci.yml`) will automatically execute `npm run lint`, `npm test`, `npm run build`, and `npm run demos` cleanly on push!

---

Released under the [MIT License](LICENSE).
