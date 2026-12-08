# Contributing to XADEN

Xaden is a public, proprietary, view-only project. External contributions, including pull requests, patches, documentation changes, assets, and other submissions, are not accepted without prior written authorization from Sakho115. Do not submit a contribution unless that authorization has been granted in writing. Public access to this repository does not imply permission to contribute or grant rights in project materials.

If you have written authorization, coordinate the scope and submission method with Sakho115 before making or submitting changes. Any authorized contribution remains subject to its applicable written terms; this document does not transfer ownership or grant any license.

See [LICENSE](LICENSE) for the view-only terms.

---

## Local Development Workflow

The commands below are descriptive reference for authorized review only. They are not an invitation or authorization to modify, reuse, or redistribute this project.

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

These standards describe existing project conventions and do not authorize external changes:

1. **Strict TypeScript**: Both `tsconfig.app.json` and `tsconfig.server.json` compile with `strict: true`, `noUnusedLocals: true`, and `noUnusedParameters: true`.
2. **React & Hook Purity**: Follow React Compiler / `eslint-plugin-react-hooks` constraints cleanly (avoid impure calls like `Math.random()` or ref mutations inside render).
3. **3D Resource Disposal**: Every WebGL geometry, material, texture, observer, animation frame, and event listener registered inside `src/engine3d/` or `src/generators/` must dispose deterministically.
4. **Honest Telemetry & Docs**: Distinguish measured values (`status: "measured"`) from unavailable/estimated metrics (`MeasuredValue<T>`), and report bundle warnings transparently.
5. **Verification Reference**: The repository's current checks are `npm run lint`, `npm test`, `npm run build`, `npm run demos`, and `node tests/acceptance.mjs`.
