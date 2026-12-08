# Contributing to XADEN

Xaden is a public, proprietary, view-only project owned by **Sakho115**.

External contributions—including pull requests, patches, documentation changes, assets, and other submissions—are not accepted without prior written authorization from Sakho115.

Do not submit contributions unless written authorization has been granted.

Public access to this repository does not imply permission to contribute, modify, reuse, or redistribute any project materials.

If you have received written authorization, coordinate the scope and submission method directly with Sakho115 before making or submitting changes.

Any authorized contribution remains subject to its applicable written terms. This document does not transfer ownership or grant any license.

See [LICENSE](LICENSE) for the complete proprietary view-only terms.

---

## Local Development Workflow

The following commands are provided as descriptive references for authorized review only. They do not constitute permission to modify, reuse, or redistribute Xaden.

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

The following standards document existing project conventions. They do not authorize external modifications.

1. **Strict TypeScript:** Both `tsconfig.app.json` and `tsconfig.server.json` compile with `strict: true`, `noUnusedLocals: true`, and `noUnusedParameters: true`.

2. **React & Hook Purity:** Follow React Compiler and `eslint-plugin-react-hooks` constraints. Avoid impure operations such as `Math.random()` or ref mutations during rendering.

3. **3D Resource Disposal:** Every WebGL geometry, material, texture, observer, animation frame, and event listener registered inside `src/engine3d/` or `src/generators/` must be disposed of deterministically.

4. **Honest Telemetry & Documentation:** Distinguish measured values (`status: "measured"`) from unavailable or estimated metrics (`MeasuredValue<T>`). Report bundle warnings transparently.

5. **Verification Reference:** The repository's current verification commands are:
   - `npm run lint`
   - `npm test`
   - `npm run build`
   - `npm run demos`
   - `node tests/acceptance.mjs`

---

## Ownership & Permissions

All original Xaden source code, architecture, documentation, visual assets, and branding are reserved to Sakho115, subject to applicable third-party rights and licenses.

No rights are granted through this document beyond the permissions explicitly stated in the repository's LICENSE.

For authorization or licensing enquiries, contact the project owner through the official GitHub repository.
