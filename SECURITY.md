# XADEN Security Model & Controls

Xaden combines workspace isolation, path sanitization, risk-tiered approvals, command allowlisting, secret redaction, and strict HTTP origin validation to keep autonomous generation bounded inside the target project workspace.

---

## 1. Workspace Sandboxing (`src/core/security.ts`, `server/workspace.ts`)

- **Lexical & Symlink Boundary Resolution**: `WorkspaceController.resolveSafePath()` normalizes and resolves candidate paths and rejects empty paths, NUL bytes, parent directory traversal (`..`), and symlink escapes outside `workspaceRoot` with `WorkspaceBoundaryError` (HTTP `403`).
- **Sensitive Artifact Denylist**: Direct reads/writes to `.env`, `.env.*`, `.pem`, `.key`, `.git/`, or credential paths inside target workspaces are blocked by policy unless explicitly exempted in non-secret template examples (`.env.example`).
- **Per-Task File Locking**: Concurrent DAG tasks must acquire exclusive locks (`acquireLocks`) over their `filesScope` before writing atomic temp-then-rename files (`writeTextAtomic`).

---

## 2. Command Policy & Human Approval Gates

- **`validateCommandPolicy()`** inspects execution commands against explicit block patterns (destructive root deletion, fork bombs, piped remote shell execution `curl ... | sh`, raw disk writes, privilege escalation, and arbitrary network transfers unless authorized).
- **`classifyActionRisk()`** categorizes prompts into `READ | WRITE | EXECUTE | NETWORK | EXTERNAL | DESTRUCTIVE`. High-risk operations (`EXTERNAL`, `DESTRUCTIVE`, or runs flagged `forceApprovalForWrite`) pause cleanly in `awaiting_approval` until an operator submits `approved` or `rejected` through Neural Core or `POST /api/runs/:id/approvals/:aprId`.

---

## 3. Secret Redaction & Key Handling

- **`redactSecrets()`** scrubs OpenAI/Anthropic-style tokens (`sk-...`), Google/Gemini keys (`AIza...`), GitHub PATs (`ghp_...`, `github_pat_...`), AWS keys (`AKIA...`), JWTs, Bearer headers, and password/token assignments before persisting logs, handoffs, or returning HTTP error payloads.
- **`GeminiRestAdapter`** transmits credentials strictly via the `x-goog-api-key` request header rather than `?key=` query parameters so keys never appear in HTTP access logs or error URLs.

---

## 4. HTTP Control Server Hardening (`server/httpServer.ts`)

- **Origin Whitelisting**: Cross-origin requests are denied (`403`) unless the `Origin` header matches `localhost`, `127.0.0.1`, `[::1]`, or an exact entry in `XADEN_ALLOWED_ORIGINS`. Same-origin and non-browser CLI tools receive no permissive wildcard `*`.
- **Payload Caps & Schema Checks**: JSON request bodies are capped at `1 MB` (`413`), malformed JSON or wrong field types return `400`, and custom specialist registration forbids overwriting orchestrator `xaden` or malformed specialist IDs.
- **Generated Backend Servers (`demos/commerce-3d/server/appServer.mjs`)**: Bind to `127.0.0.1` by default, restrict CORS origins to local hosts, enforce `1 MB` body caps, and validate POST order schemas before mutating `.data/store.json`.

---

## Reporting a Vulnerability

If you discover a sandbox escape, command policy bypass, or credential leak, please avoid posting reproduction secrets in public issue trackers and open a minimal reproduction report referencing the affected file under `src/core/security.ts` or `server/`.
