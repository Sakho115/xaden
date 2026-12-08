# XADEN // NEURAL CORE v2.6

**An Autonomous, Multi-Agent 3D Architecture & Application Engineering Framework**

Xaden orchestrates specialized planning, 3D graphics, application engineering, UX design, performance, QA verification, and research agents over a deterministic Directed Acyclic Graph (DAG) runtime to generate, integrate, verify, and deliver interactive WebGL2/WebGPU-ready React + TypeScript + Three.js applications alongside a live Control Center (**Neural Core**).

---

## Key Capabilities

- **DAG-Based Multi-Agent Orchestration (`src/core/`, `server/orchestrator.ts`)**:
  - Formal per-specialist capability contracts (`inputRequirements`, `outputContract`, `executionLimits`, `errorHandlingPolicy`, `verificationRequirements`).
  - Topological batching with cycle validation, dependency propagation, parallel non-overlapping file-ownership locks (`WorkspaceController`), and structured JSON upstream handoffs (`UPSTREAM_HANDOFFS`).
  - Explicit differentiation between read-only `planning` / `advisory` steps (`task.advisoryOnly`) and workspace-modifying `implementation` / `integration` / `verification` tasks.
  - Persistent runs, checkpoints, disk-reconciled project manifests, pause/resume across server restarts, task retry (`POST /api/runs/:id/tasks/:taskId/retry`), and snapshot rollback.
- **Model-Agnostic Provider Adapters (`server/adapters.ts`)**:
  - `agy-cli` (`AgyCliExecutionAdapter` — invokes `agy --agent <id> --mode plan --output-format json --json-schema ...`)
  - `openai-compatible` (`OpenAICompatibleAdapter` — works with OpenAI, Ollama, vLLM, LM Studio, or any compatible `/v1/chat/completions` endpoint)
  - `gemini-rest` (`GeminiRestAdapter` — native Gemini REST API via `x-goog-api-key` header)
  - `deterministic` (Built-in zero-credential architectural synthesis and scaffolding engine)
- **Universal Procedural 3D Engine & 5-Tier Adaptive Rendering (`src/engine3d/`)**:
  - `Ultra`, `High`, `Balanced`, `Performance`, and `Low` quality profiles scaling DPR clamping, shadow maps, segment counts, city instance grids, particle draw ranges, and target frame intervals.
  - Browser capability probing (`WebGL1`, `WebGL2`, `WebGPU`, `WEBGL_debug_renderer_info`, `deviceMemory`, `hardwareConcurrency`, `prefers-reduced-motion`, `saveData`).
  - Deferred dynamic loading of 3D viewports so initial navigation bundles stay compact (`304.1 KB` initial JS on Neural Core; `580.4 KB` saved on generated app initial loads).
- **Automated Verification & Bounded Failure Recovery (`server/verifier.ts`, `server/orchestrator.ts`)**:
  - Executes `tsc --noEmit`, `vite build`, bundle analysis (`PerformanceAnalyzer`), and live headless Playwright Chromium/Firefox verification (3D canvas dimensions, zero console/page errors, desktop + mobile layout overflow, frame pacing), booting bundled `server/appServer.mjs` automatically for full-stack apps.
- **Security Boundaries (`src/core/security.ts`, `server/httpServer.ts`)**:
  - Path traversal prevention, `.env`/secret file write protection, command risk classification with human approval gates (`AWAITING_APPROVAL`), automated secret redaction (`redactSecrets`), strict POST payload validation, and local origin CORS whitelisting.

---

## Visual Overview

| Neural Core 3D Synapse Mesh | Execution DAG & Handoffs | Adaptive 3D Studio |
| --- | --- | --- |
| ![Neural Core 3D Synapse Mesh](docs/screenshots/neural-core.png) | ![Execution DAG View](docs/screenshots/execution-graph.png) | ![Adaptive 3D Studio](docs/screenshots/adaptive-studio.png) |

---

## Flagship Demos (Generated & Verified by Xaden)

Three distinct flagship applications in [`demos/`](demos/) are generated through `XadenOrchestrator`, compiled, and verified end-to-end via Playwright (`npm run demos`):

| Demo | Domain | Highlight Features | Screenshot |
| --- | --- | --- | --- |
| [`demos/architectural-world`](demos/architectural-world) | `architecture-viz` | Procedural multi-octave basin terrain, instanced downtown avenues, civic pavilion & waterfront tower landmarks, dynamic sun elevation/azimuth sliders, 5-tier LOD/shadow/particle scaling. | ![Architectural World Demo](docs/screenshots/demo-architectural-world.png) |
| [`demos/spatial-desktop`](demos/spatial-desktop) | `desktop-os` | Draggable/focusable/minimizable spatial windows (`XSH Terminal` with live commands, `localStorage`-persisted `Spatial Notes`, `Telemetry Monitor`, `3D Kernel Studio`) + bottom taskbar dock over a 3D kernel canvas. | ![Spatial Desktop Demo](docs/screenshots/demo-spatial-desktop.png) |
| [`demos/commerce-3d`](demos/commerce-3d) | `ecommerce-3d` | Four distinct procedural hardware silhouettes (Watch, XR Visor, Acoustic Tower, Control Dock), finish material presets, category/search filtering, cart checkout, and `node:http` REST persistence (`/api/products`, `/api/orders`, `.data/store.json`). | ![3D E-Commerce Demo](docs/screenshots/demo-commerce-3d.png) |

---

## Architecture

```mermaid
flowchart LR
  User["User / CLI / Neural Core UI"] -->|Directive & Mode| API["HTTP + SSE Server (server/httpServer.ts)"]
  API --> Orch["XadenOrchestrator (server/orchestrator.ts)"]
  Orch --> Planner["Intent & Tech Stack Planner (src/core/planner.ts)"]
  Planner --> DAG["DAG Scheduler & Locks (src/core/dag.ts)"]
  DAG --> Adapters["Model Adapters: agy | openai-compatible | gemini-rest | deterministic"]
  DAG --> WS["WorkspaceController (server/workspace.ts)"]
  Orch --> Scaffold["Blueprint & Scaffold Generators (src/generators/)"]
  Scaffold --> Verifier["VerificationRunner: tsc + vite build + Playwright (server/verifier.ts)"]
  Verifier --> Perf["PerformanceAnalyzer (server/performance.ts)"]
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for deep technical details and module responsibilities.

---

## Installation & Quick Start

**Prerequisites:** Node.js 20+, npm, and Playwright browsers (`npx playwright install chromium firefox`) for browser verification and benchmarks.

```bash
npm install
cp .env.example .env   # Optional: configure model provider keys or port
npm run build          # Type-check React app + server and build Vite dist/
npm run server         # Start Xaden HTTP + SSE server (http://127.0.0.1:4242)
```

For Vite hot-reload development alongside the live control server:

```bash
# Terminal 1
npm run server

# Terminal 2
npm run dev            # http://127.0.0.1:5173 (proxies /api to 127.0.0.1:4242)
```

---

## CLI & API Commands

```bash
npm run xaden -- doctor
npm run xaden -- status
npm run xaden -- run "Create an architectural visualization of a city" --mode deterministic --dir generated-apps/city-viz --browser
npm run xaden -- verify --dir generated-apps/city-viz --browser
npm run xaden -- benchmark

npm run demos          # Regenerate & E2E verify all 3 flagship demos
npm run benchmark      # Run reproducible benchmarks -> BENCHMARKS.json & BENCHMARKS.md
npm test               # Run ESLint/server TS build + Node unit & integration suite
node tests/acceptance.mjs  # Run end-to-end acceptance tests A-H
```

---

## Configuration (Environment Variables)

See [`.env.example`](.env.example). All model API credentials are optional; when unconfigured, Xaden runs in `deterministic` mode or dispatches to local `agy` CLI when present.

- `XADEN_PORT` (default `4242`) / `XADEN_API_URL` (default `http://127.0.0.1:4242`)
- `XADEN_MODEL_PROVIDER`: `auto | agy | openai-compatible | gemini-rest | deterministic`
- `XADEN_OPENAI_BASE_URL`, `XADEN_OPENAI_API_KEY`, `XADEN_OPENAI_MODEL`
- `GEMINI_API_KEY`, `XADEN_GEMINI_MODEL`
- `XADEN_ALLOWED_ORIGINS`: comma-separated extra browser origins permitted in addition to `localhost` / `127.0.0.1`

---

## Benchmarks & Test Results

Measured on Linux x64 (Intel Core i3-1005G1, 4 cores, Node v20.20.2, headless Chromium with software WebGL SwiftShader rasterization) — full details and methodology live in [`BENCHMARKS.md`](BENCHMARKS.md) and [`BENCHMARKS.json`](BENCHMARKS.json):

- **Unit & Integration Suite (`npm test`)**: 19/19 passed (0 failed, 0 skipped) covering DAG cycles, file ownership locks, domain planning, adapter routing, retry, approval gates, recovery, CORS & API validation, and all 5 render quality profiles.
- **Acceptance Suite (`node tests/acceptance.mjs`)**: Tests A–H passed including live parallel `agy` CLI multi-specialist dispatch, pause/resume continuation, recovery, and Playwright desktop/mobile bundle savings (`580,393 bytes` deferred on generated apps).
- **Neural Core Initial Load**: `304.1 KB` cold initial JS vs `769.0 KB` deferred 3D Studio JS (`1528.9 KB` total static dist JS).
- **Adaptive Scaling on Flagship Demos (`Ultra` -> `Low` on software WebGL)**:
  - `spatial-desktop`: `19.8 FPS` -> `58.1 FPS`
  - `commerce-3d`: `30.9 FPS` -> `52.0 FPS`
  - `architectural-world`: `7.3 FPS` -> `10.9 FPS` (`17.4 FPS` mobile)

---

## Known Limitations & Boundaries

Xaden prioritizes honest architectural boundaries over hidden fallbacks:

1. **Executable Rendering Engines**: `Three.js` and `React Three Fiber` are live executable engines. `Babylon.js` and `PlayCanvas` are registered as architecture descriptors (`builtinExecutable: false`) and require installing those engines before direct code generation.
2. **CLI vs REST Specialist Dispatch**: `AgyCliExecutionAdapter` invokes `agy --mode plan` in read-only advisory mode (`advisoryOnly: true`); file materialization and targeted TS repairs flow through `WorkspaceController` and `src/generators/`. `OpenAICompatibleAdapter` and `GeminiRestAdapter` support optional schema-validated `proposedFiles` bounded strictly to each task's `filesScope`.
3. **Chunk Size Warning**: Neural Core's deferred `three-core` vendor chunk (`720.0 KB` / `737.32 kB` minified, `187.09 kB` gzip) exceeds Vite's default 500 KB warning threshold while remaining 100% excluded from initial page load (`modulePreload: false`). Heavy loaders (`GLTFLoader`, `OBJLoader`, `FBXLoader`, `SVGLoader`) are split into a separate `three-loaders` chunk (`131.14 kB`).
4. **Hardware vs CI Rasterization**: Automated CI/Playwright frame measurements run on software WebGL (`SwiftShader`). Dedicated physical desktop and mobile hardware testing provides complementary GPU thermal and fill-rate validation.

---

## Security & Contributing

- Security policy, sandboxing invariants, and reporting instructions: [`SECURITY.md`](SECURITY.md)
- Development workflow, testing standards, and PR checklist: [`CONTRIBUTING.md`](CONTRIBUTING.md)
