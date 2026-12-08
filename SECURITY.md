# XADEN Security Model & Controls

Xaden implements multiple layers of security to keep autonomous generation bounded within the target project workspace. Its security model combines workspace isolation, path sanitization, risk-tiered approvals, command allowlisting, secret redaction, and strict HTTP origin validation.

---

## 1. Workspace Sandboxing

**Implementation:** `src/core/security.ts`, `server/workspace.ts`

- **Lexical & Symlink Boundary Resolution:** `WorkspaceController.resolveSafePath()` normalizes and resolves candidate paths. It rejects empty paths, NUL bytes, parent-directory traversal (`..`), and symlink escapes outside `workspaceRoot`, raising `WorkspaceBoundaryError` (HTTP `403`).

- **Sensitive Artifact Denylist:** Direct reads and writes involving `.env`, `.env.*`, `.pem`, `.key`, `.git/`, and credential paths inside target workspaces are blocked by policy, except explicitly permitted non-secret template examples such as `.env.example`.

- **Per-Task File Locking:** Concurrent DAG tasks must acquire exclusive locks through `acquireLocks` over their declared `filesScope` before writing files. File updates use atomic temporary-file-and-rename operations through `writeTextAtomic`.

---

## 2. Command Policy & Human Approval Gates

- **Command Policy Validation:** `validateCommandPolicy()` inspects execution commands against explicit block patterns covering destructive root deletion, fork bombs, piped remote-shell execution (`curl ... | sh`), raw disk writes, privilege escalation, and unauthorized arbitrary network transfers.

- **Risk Classification:** `classifyActionRisk()` categorizes operations into six risk levels:
  - `READ`
  - `WRITE`
  - `EXECUTE`
  - `NETWORK`
  - `EXTERNAL`
  - `DESTRUCTIVE`

- **Human Approval Gates:** High-risk operations (`EXTERNAL`, `DESTRUCTIVE`, or runs flagged with `forceApprovalForWrite`) pause in `awaiting_approval` until an operator submits `approved` or `rejected` through Neural Core or the endpoint:

  `POST /api/runs/:id/approvals/:aprId`

---

## 3. Secret Redaction & Key Handling

- **Secret Redaction:** `redactSecrets()` scrubs recognized credential patterns before persisting logs, handoffs, or returning HTTP error payloads. Supported patterns include:
  - OpenAI/Anthropic-style tokens (`sk-...`)
  - Google/Gemini keys (`AIza...`)
  - GitHub personal access tokens (`ghp_...`, `github_pat_...`)
  - AWS access keys (`AKIA...`)
  - JSON Web Tokens (JWTs)
  - Bearer authorization headers
  - Password and token assignments

- **Gemini Credential Handling:** `GeminiRestAdapter` transmits credentials through the `x-goog-api-key` request header rather than URL query parameters such as `?key=`, reducing the risk of credentials appearing in HTTP access logs and error URLs.

---

## 4. HTTP Control Server Hardening

**Implementation:** `server/httpServer.ts`

- **Origin Whitelisting:** Cross-origin requests are denied (`403`) unless the `Origin` header matches `localhost`, `127.0.0.1`, `[::1]`, or an exact entry in `XADEN_ALLOWED_ORIGINS`. No permissive wildcard (`*`) is used. Same-origin requests and non-browser CLI tools are handled without requiring a wildcard origin policy.

- **Payload Limits & Schema Validation:** JSON request bodies are limited to `1 MB` (`413`). Malformed JSON and invalid field types return `400`. Custom specialist registration prevents overwriting the orchestrator identity `xaden` and rejects malformed specialist IDs.

- **Generated Backend Server Protection:** The commerce demo backend (`demos/commerce-3d/server/appServer.mjs`) binds to `127.0.0.1` by default, restricts CORS origins to local hosts, enforces `1 MB` request-body limits, and validates POST order schemas before modifying `.data/store.json`.

---

## Reporting a Vulnerability

If you discover a workspace sandbox escape, command-policy bypass, or credential leak:

1. Do not publish credentials, access tokens, or sensitive reproduction data in public issue trackers.
2. Prepare a minimal, sanitized reproduction report.
3. Identify the affected component or file, where possible, including `src/core/security.ts` or files under `server/`.
4. Submit the report privately to the project owner, Sakho115, through an appropriate private communication channel.

Please avoid publicly disclosing exploitable vulnerabilities before the issue has been investigated and addressed.

---

## Security Disclaimer

These controls describe the intended security mechanisms of Xaden. Their presence does not guarantee that every attack, vulnerability, or unauthorized operation is prevented.

Security claims should be supported by implementation review and reproducible tests. Reported controls and verified protections should be distinguished clearly.
