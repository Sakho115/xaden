# Contributing to XADEN

Contributions that improve orchestration reliability, specialist contracts, 3D adaptive rendering quality, test coverage, or documentation are welcome.

---

## Local Development Workflow

```bash
npm install
npm run lint               # ESLint across src/, server/, cli/, tests/
npm run build              # TypeScript build (app + server) and Vite dist/
npm test                   # Unit & integration test suite (node --test)
npm run demos              # Regenerate and Playwright-verify flagship demos
npm run benchmark          # Refresh BENCHMARKS.json & BENCHMARKS.md
node tests/acceptance.mjs  # End-to-end acceptance suite A-H
```

---

## Coding Standards

1. **Strict TypeScript**: Both `tsconfig.app.json` and `tsconfig.server.json` compile with `strict: true`, `noUnusedLocals: true`, and `noUnusedParameters: true`. Relative imports in `src/core/`, `src/generators/`, `server/`, `cli/`, and `tests/` use explicit `.js` extensions for Node ESM (`module: "nodenext"`).
2. **React & Hook Purity**: Follow React Compiler / `eslint-plugin-react-hooks` constraints cleanly (avoid impure calls like `Math.random()` or ref mutations inside render).
3. **3D Resource Disposal**: Every WebGL geometry, material, texture, observer, animation frame, and event listener registered inside `src/engine3d/` or `src/generators/` must dispose deterministically on unmount.
4. **Honest Telemetry & Docs**: Distinguish measured values (`status: "measured"`) from unavailable/estimated metrics (`MeasuredValue<T>`), never raise `vite` chunk warning limits to hide bundle size, and never commit `.env` credentials, host-specific absolute paths, or temporary runtime folders (`.xaden-state/`, `.data/`, `.tmp-*`).
5. **Pre-PR Verification Checklist**:
   - `npm run lint` passes with zero errors or warnings.
   - `npm test` passes completely with zero skipped tests.
   - `npm run build` succeeds without TypeScript errors.
   - If modifying scaffolding, 3D engine tiers, or orchestration: `npm run demos` and `node tests/acceptance.mjs` pass cleanly.
